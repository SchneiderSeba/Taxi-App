alter table public."Trips"
  add column status text,
  add column status_updated_at timestamptz,
  add column scheduled_at timestamptz,
  add column scheduled_timezone text,
  add column expires_at timestamptz,
  add column completed_at timestamptz,
  add column passenger_request boolean generated always as (customer_id is not null) stored;

update public."Trips" set status = case done
  when 'completed' then 'legacy_unverified' when 'cancelled' then 'cancelled' else 'requested' end,
  expires_at = case when done = 'pending' and customer_id is not null then now() + interval '30 minutes' end;
alter table public."Trips" alter column status set default 'requested',
  alter column status set not null,
  alter column status_updated_at set default now(),
  alter column expires_at set default (now() + interval '30 minutes'),
  add constraint taxi_trip_status check (status in (
    'requested','accepted','en_route','arrived','in_progress','completed','cancelled','no_show','expired','legacy_unverified'
  )),
  add constraint taxi_trip_completed_time check ((status='completed')=(completed_at is not null));

create unique index taxi_driver_one_active_run on public."Trips"(owner_id)
  where status in ('accepted','en_route','arrived','in_progress');
create index taxi_driver_trip_cursor on public."Trips"(owner_id, created_at desc, id desc);
create index taxi_driver_active_cursor on public."Trips"(owner_id,created_at desc,id desc)
  where status in ('requested','accepted','en_route','arrived','in_progress');
create index taxi_driver_completed_time on public."Trips"(owner_id, completed_at) where status='completed';
create index taxi_reservation_expiry on public."Trips"(expires_at,id) where status='requested' and customer_id is not null;

create table taxi_private.trip_status_events(
  id bigint generated always as identity primary key,
  trip_id bigint not null references public."Trips"(id),
  request_id uuid not null,
  actor text not null,
  from_status text,
  to_status text not null,
  occurred_at timestamptz not null default now(),
  unique(trip_id,request_id)
);
alter table taxi_private.trip_status_events enable row level security;

-- A private read model for Realtime: notifications carry only an identifier/revision,
-- not locations, passenger contact, tariff or transition data.
create table public.taxi_trip_activity(
  trip_id bigint primary key references public."Trips"(id) on delete cascade,
  driver_id uuid not null,
  customer_user_id uuid,
  revision bigint not null default 1
);
alter table public.taxi_trip_activity enable row level security;
revoke all on public.taxi_trip_activity from public, anon, authenticated;
grant select on public.taxi_trip_activity to authenticated;
create policy taxi_trip_activity_participants on public.taxi_trip_activity for select to authenticated
  using ((select auth.uid()) = driver_id or (select auth.uid()) = customer_user_id);
create index taxi_trip_activity_driver on public.taxi_trip_activity(driver_id);
create index taxi_trip_activity_customer on public.taxi_trip_activity(customer_user_id) where customer_user_id is not null;
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime')
    and not exists(select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='taxi_trip_activity') then
    alter publication supabase_realtime add table public.taxi_trip_activity;
  end if;
  if exists(select from pg_publication_tables where pubname='supabase_realtime'
     and schemaname='public' and tablename='Trips') then
    alter publication supabase_realtime drop table public."Trips";
  end if;
end $$;

create function taxi_private.trip_activity_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.taxi_trip_activity(trip_id,driver_id,customer_user_id)
  values(new.id,new.owner_id,case when new.customer_id ~ '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$'
         then new.customer_id::uuid end)
  on conflict(trip_id) do update set revision=public.taxi_trip_activity.revision+1;
  return new;
end $$;
revoke all on function taxi_private.trip_activity_trigger() from public, anon, authenticated;
create trigger taxi_trip_signal after insert or update of status on public."Trips"
  for each row execute function taxi_private.trip_activity_trigger();

create function taxi_private.prepare_trip() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.customer_id is null then
    new.expires_at := null;
    if new.price is not null then
      if not (new.price > 0 and new.price <= 9999999999.99 and new.price = round(new.price::numeric,2)) then
        raise invalid_parameter_value using message='Valid ARS quote required';
      end if;
      new.price_currency := 'ARS';
    end if;
  end if;
  return new;
end $$;
revoke all on function taxi_private.prepare_trip() from public, anon, authenticated;
create trigger taxi_trip_defaults before insert on public."Trips" for each row execute function taxi_private.prepare_trip();

alter function public.request_trip(text,uuid,text,text,text,text,text) rename to request_trip_guarded;
alter function public.request_trip_guarded(text,uuid,text,text,text,text,text) set schema taxi_private;
revoke all on function taxi_private.request_trip_guarded(text,uuid,text,text,text,text,text) from public, anon, authenticated;
create function public.request_trip(
  p_customer_id text,p_owner_id uuid,p_name text,p_pickup text,p_destination text,
  p_passenger_phone text default null,p_preferred_time text default null
) returns table(trip_id bigint,created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare local_time timestamp; absolute_time timestamptz; t_id bigint; t_created timestamptz;
  operation_zone constant text := 'America/Argentina/Buenos_Aires';
begin
  if nullif(trim(p_preferred_time),'') is not null then
    if p_preferred_time !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then
      raise invalid_parameter_value using message='Invalid schedule';
    end if;
    local_time := p_preferred_time::timestamp;
    absolute_time := local_time at time zone operation_zone;
    if absolute_time <= now() or absolute_time > now() + interval '90 days'
      or (auth.uid() is null and absolute_time > now() + interval '23 hours')
      or absolute_time at time zone operation_zone <> local_time then
      raise invalid_parameter_value using message='Invalid schedule';
    end if;
  end if;
  select r.trip_id,r.created_at into strict t_id,t_created from taxi_private.request_trip_guarded(
    p_customer_id,p_owner_id,p_name,p_pickup,p_destination,p_passenger_phone,p_preferred_time) r;
  -- The guarded request holds the passenger lock until commit. Keep only one live
  -- reservation per credential so the passenger never loses track of an active trip.
  if exists(select from public."Trips" t where t.id<>t_id
      and t.customer_id=taxi_private.passenger_key(p_customer_id)
      and (t.status in ('accepted','en_route','arrived','in_progress')
        or (t.status='requested' and (t.expires_at is null or t.expires_at>now()))))
    then raise sqlstate 'PT409' using message='Passenger already has an active trip'; end if;
  if absolute_time is not null then
    update public."Trips" set scheduled_at=absolute_time,scheduled_timezone=operation_zone
    where id=t_id and scheduled_at is null;
  end if;
  return query select t_id,t_created;
end $$;
revoke all on function public.request_trip(text,uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.request_trip(text,uuid,text,text,text,text,text) to anon, authenticated;

drop function public.get_customer_last_trip(text);
create function public.get_customer_last_trip(p_customer_id text,p_trip_id bigint default null)
returns table(trip_id bigint,done text,created_at timestamptz,owner_id uuid,pickup text,
  destination text,preferred_time text,price double precision,driver_name text,driver_available boolean,
  price_currency text,status text,status_updated_at timestamptz,scheduled_at timestamptz,scheduled_timezone text,
  expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id,t.done,t.created_at,t.owner_id,t.pickup,t.destination,t.preferred_time,t.price::double precision,
    coalesce(p."displayName",p.username,'Conductor'),p.available,t.price_currency,
    case when t.status='requested' and t.expires_at<=now() then 'expired' else t.status end,
    case when t.status='requested' and t.expires_at<=now() then t.expires_at else t.status_updated_at end,
    t.scheduled_at,t.scheduled_timezone,t.expires_at
  from public."Trips" t join public."UsersProfile" p on p.owner_id=t.owner_id
  where t.customer_id=taxi_private.passenger_key(p_customer_id) and (p_trip_id is null or t.id=p_trip_id)
    and (auth.uid() is not null or t.created_at > now()-interval '24 hours')
  order by (t.status in ('accepted','en_route','arrived','in_progress')
    or (t.status='requested' and (t.expires_at is null or t.expires_at>now()))) desc,
    t.created_at desc,t.id desc limit 1
$$;
revoke all on function public.get_customer_last_trip(text,bigint) from public, anon, authenticated;
grant execute on function public.get_customer_last_trip(text,bigint) to anon, authenticated;

-- Every transition locks the trip, validates the actor and uses an expected state.
-- The unique active-run index is the final guard against concurrent acceptance.
drop function public.transition_driver_trip(bigint,text,numeric);
create function public.advance_driver_trip(p_trip_id bigint,p_expected text,p_next text,p_request uuid,p_price numeric default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare t public."Trips"; prior taxi_private.trip_status_events; actor_id uuid := auth.uid();
begin
  if actor_id is null or not exists(select from public."UsersProfile" d where d.owner_id=actor_id)
    then raise insufficient_privilege; end if;
  if p_request is null or p_expected is null or p_next is null then raise invalid_parameter_value; end if;
  select * into t from public."Trips" r where r.id=p_trip_id and r.owner_id=actor_id for update;
  if not found then raise insufficient_privilege; end if;
  select * into prior from taxi_private.trip_status_events e where e.trip_id=t.id and e.request_id=p_request;
  if found then
    if prior.actor='driver:'||actor_id::text and prior.from_status=p_expected and prior.to_status=p_next
      and (p_next<>'accepted' or t.customer_id is null or p_price is not distinct from t.price::numeric) then
      return true;
    end if;
    raise sqlstate 'PT409' using message='Idempotency key already used';
  end if;
  if t.status<>p_expected or (t.expires_at<=now() and t.status='requested') then
    raise sqlstate 'PT409' using message='Trip expired or changed'; end if;
  if not (
    (t.status='requested' and p_next in ('accepted','cancelled')) or
    (t.status='accepted' and p_next in ('en_route','cancelled')) or
    (t.status='en_route' and p_next in ('arrived','cancelled')) or
    (t.status='arrived' and p_next in ('in_progress','no_show','cancelled')) or
    (t.status='in_progress' and p_next='completed')
  ) then raise sqlstate 'PT409' using message='Invalid trip transition'; end if;
  if p_next='en_route' and t.scheduled_at>now()+interval '60 minutes' then
    raise sqlstate 'PT409' using message='Scheduled trip cannot depart yet'; end if;
  if p_next='accepted' then
    if t.customer_id is not null and (p_price is null or not (p_price>0 and p_price<=9999999999.99 and round(p_price,2)=p_price))
      then raise invalid_parameter_value using message='Valid ARS quote required'; end if;
    if t.customer_id is null and p_price is not null then raise invalid_parameter_value; end if;
  elsif p_price is not null then raise invalid_parameter_value; end if;

  begin
    update public."Trips" as r set status=p_next,status_updated_at=now(),
      price=coalesce(p_price,t.price),price_currency=case when p_price is not null then 'ARS' else t.price_currency end,
      done=case when p_next='completed' then 'completed' when p_next in ('cancelled','no_show') then 'cancelled' else 'pending' end,
      completed_at=case when p_next='completed' then now() else null end
      where r.id=t.id returning * into t;
  exception when unique_violation then
    raise sqlstate 'PT409' using message='Driver already has an active trip';
  end;
  insert into taxi_private.trip_status_events(trip_id,request_id,actor,from_status,to_status)
    values(t.id,p_request,'driver:'||actor_id::text,p_expected,p_next);
  return true;
end $$;
revoke all on function public.advance_driver_trip(bigint,text,text,uuid,numeric) from public, anon, authenticated;
grant execute on function public.advance_driver_trip(bigint,text,text,uuid,numeric) to authenticated;

create function public.cancel_customer_trip(p_customer_id text,p_trip_id bigint,p_expected text,p_request uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare t public."Trips"; key text := taxi_private.passenger_key(p_customer_id); prior taxi_private.trip_status_events;
begin
  if key is null or p_request is null or p_expected is null then raise insufficient_privilege; end if;
  select * into t from public."Trips" r where r.id=p_trip_id and r.customer_id=key
    and (auth.uid() is not null or r.created_at>now()-interval '24 hours') for update;
  if not found then return false; end if;
  select * into prior from taxi_private.trip_status_events e where e.trip_id=t.id and e.request_id=p_request;
  if found then return prior.actor='passenger:'||key and prior.from_status=p_expected and prior.to_status='cancelled'; end if;
  if t.status<>p_expected or t.status not in ('requested','accepted')
    or (t.status='requested' and t.expires_at<=now()) then
    raise sqlstate 'PT409' using message='Trip cannot be cancelled at this stage';
  end if;
  update public."Trips" set status='cancelled',done='cancelled',status_updated_at=now() where id=t.id;
  insert into taxi_private.trip_status_events(trip_id,request_id,actor,from_status,to_status)
    values(t.id,p_request,'passenger:'||key,t.status,'cancelled');
  return true;
end $$;
revoke all on function public.cancel_customer_trip(text,bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.cancel_customer_trip(text,bigint,text,uuid) to anon, authenticated;

-- Idempotent sweep; callers already see expired requests even before maintenance runs.
create function public.expire_taxi_requests() returns integer
language sql security definer set search_path = '' as $$
  with batch as (
    select id from public."Trips" where status='requested' and expires_at<=now()
    order by expires_at,id for update skip locked limit 200
  ), updated as (
    update public."Trips" t set status='expired',done='cancelled',status_updated_at=t.expires_at
    from batch where t.id=batch.id returning t.id,t.status_updated_at
  ), logged as (
    insert into taxi_private.trip_status_events(trip_id,request_id,actor,from_status,to_status,occurred_at)
    select id,gen_random_uuid(),'system','requested','expired',status_updated_at from updated returning id
  )
  select count(*)::integer from logged
$$;
revoke all on function public.expire_taxi_requests() from public, anon, authenticated;
grant execute on function public.expire_taxi_requests() to service_role;

alter function public.begin_trip_checkout(bigint,uuid) rename to begin_trip_checkout_guarded;
alter function public.begin_trip_checkout_guarded(bigint,uuid) set schema taxi_private;
revoke all on function taxi_private.begin_trip_checkout_guarded(bigint,uuid) from public, anon, authenticated, service_role;
create function public.begin_trip_checkout(p_trip_id bigint,p_customer uuid)
returns table(intent_id uuid,amount numeric,currency text,checkout_url text,newly_created boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select from public."Trips" t where t.id=p_trip_id and t.status='completed' and t.completed_at is not null) then
    return query select * from taxi_private.begin_trip_checkout_guarded(p_trip_id,p_customer);
  end if;
end $$;
revoke all on function public.begin_trip_checkout(bigint,uuid) from public, anon, authenticated;
grant execute on function public.begin_trip_checkout(bigint,uuid) to service_role;

create function public.taxi_driver_daily_totals(p_from date,p_to date)
returns table(day date,served bigint,service_value numeric,online_gross numeric,online_refunded numeric)
language sql security definer stable set search_path = '' as $$
  select (t.completed_at at time zone 'America/Argentina/Buenos_Aires')::date,count(*),
    coalesce(sum(t.price) filter(where t.price_currency='ARS'),0),
    coalesce(sum(p.amount) filter(where a.status in ('approved','refunded','charged_back') and not p.needs_review),0),
    coalesce(sum(case when a.status in ('refunded','charged_back') then p.amount else a.refunded_amount end)
      filter(where a.status in ('approved','refunded','charged_back') and not p.needs_review),0)
  from public."Trips" t
  left join taxi_private.payment_intents p on p.trip_id=t.id
  left join lateral(
    select x.status,x.refunded_amount from taxi_private.payment_attempts x where x.intent_id=p.id
      and x.status in ('approved','refunded','charged_back','in_mediation')
    order by x.provider_updated_at desc,x.provider_payment_id desc limit 1
  ) a on true
  where auth.uid() is not null and t.owner_id=auth.uid() and t.status='completed'
    and p_to>=p_from and p_to-p_from<=370
    and t.completed_at >= p_from::timestamp at time zone 'America/Argentina/Buenos_Aires'
    and t.completed_at < (p_to+1)::timestamp at time zone 'America/Argentina/Buenos_Aires'
  group by 1 order by 1
$$;
revoke all on function public.taxi_driver_daily_totals(date,date) from public, anon, authenticated;
grant execute on function public.taxi_driver_daily_totals(date,date) to authenticated;

notify pgrst,'reload schema';
