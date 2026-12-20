-- No historic quote is silently re-denominated.
alter table public."Trips" add column price_currency text check (price_currency = 'ARS');
create schema if not exists taxi_private;
revoke all on schema taxi_private from public, anon, authenticated;

create function taxi_private.passenger_key(p_credential text) returns text
language sql stable set search_path = '' as $$
  select case
    when auth.uid() is not null then
      case when p_credential = auth.uid()::text
        and exists (select 1 from public.customer_profiles c where c.user_id = auth.uid())
        and not exists (select 1 from public."UsersProfile" d where d.owner_id = auth.uid())
      then auth.uid()::text end
    when p_credential ~ '^guest_[0-9a-f]{64}$' then
      'g2:' || encode(sha256(convert_to(p_credential, 'UTF8')), 'hex')
  end;
$$;
revoke all on function taxi_private.passenger_key(text) from public;

create index taxi_driver_recent_requests on public."Trips"(owner_id, created_at desc) where customer_id is not null;

create or replace function public.request_trip(
  p_customer_id text, p_owner_id uuid, p_name text, p_pickup text, p_destination text,
  p_passenger_phone text default null, p_preferred_time text default null
) returns table(trip_id bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  passenger text := taxi_private.passenger_key(p_customer_id);
  t public."Trips";
begin
  if passenger is null then raise insufficient_privilege using message = 'Customer session required'; end if;
  if p_owner_id is null or coalesce(length(trim(p_name)), 0) not between 1 and 100
    or coalesce(length(trim(p_pickup)), 0) not between 1 and 300
    or coalesce(length(trim(p_destination)), 0) not between 1 and 300
    or coalesce(length(p_preferred_time), 0) > 80
    or (nullif(trim(p_passenger_phone), '') is not null and length(trim(p_passenger_phone)) > 32)
    or (nullif(trim(p_passenger_phone), '') is not null and trim(p_passenger_phone) !~ '^\+?[0-9 ()-]{6,31}$')
  then raise invalid_parameter_value using message = 'Invalid reservation data'; end if;
  perform pg_advisory_xact_lock(hashtextextended('taxi:passenger:' || passenger, 0));
  perform pg_advisory_xact_lock(hashtextextended('taxi:driver:' || p_owner_id::text, 1));
  select * into t from public."Trips" r
    where r.customer_id = passenger and r.owner_id = p_owner_id and r.done = 'pending'
      and r.created_at > now() - interval '1 minute'
      and r.name = trim(p_name) and r.pickup = trim(p_pickup) and r.destination = trim(p_destination)
      and r.passenger_phone is not distinct from nullif(trim(p_passenger_phone), '')
      and r.preferred_time is not distinct from nullif(trim(p_preferred_time), '')
    order by r.id desc limit 1;
  if found then return query select t.id, t.created_at; return; end if;
  if (select count(*) from public."Trips" r where r.customer_id = passenger and r.created_at > now() - interval '5 minutes') >= 4
    or (select count(*) from public."Trips" r where r.owner_id = p_owner_id and r.customer_id is not null and r.created_at > now() - interval '5 minutes') >= 40
  then raise sqlstate 'PT429' using message = 'Too many reservations'; end if;
  if not exists(select 1 from public."UsersProfile" d where d.owner_id = p_owner_id and d.available is true)
  then raise invalid_parameter_value using message = 'Driver unavailable'; end if;
  insert into public."Trips"(owner_id, customer_id, name, pickup, destination, passenger_phone, preferred_time)
    values(p_owner_id, passenger, trim(p_name), trim(p_pickup), trim(p_destination),
      nullif(trim(p_passenger_phone), ''), nullif(trim(p_preferred_time), ''))
    returning * into t;
  return query select t.id, t.created_at;
end;
$$;

drop function public.get_customer_last_trip(text);
create function public.get_customer_last_trip(p_customer_id text)
returns table(trip_id bigint, done text, created_at timestamptz, owner_id uuid, pickup text,
  destination text, preferred_time text, price double precision, driver_name text, driver_available boolean, price_currency text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.done, t.created_at, t.owner_id, t.pickup, t.destination, t.preferred_time,
    t.price::double precision, coalesce(p."displayName", p.username, 'Conductor'), p.available, t.price_currency
  from public."Trips" t join public."UsersProfile" p on p.owner_id = t.owner_id
  where t.customer_id = taxi_private.passenger_key(p_customer_id)
    and (auth.uid() is not null or t.created_at > now() - interval '24 hours')
  order by t.created_at desc, t.id desc limit 1;
$$;

revoke all on function public.get_customer_last_trip(text) from public, anon, authenticated;
grant execute on function public.get_customer_last_trip(text) to anon, authenticated;

-- Manual driver entries remain available. Client association and lifecycle fields are server-owned.
revoke insert, update on public."Trips" from authenticated;
grant insert (owner_id, name, address, pickup, destination, price) on public."Trips" to authenticated;
drop policy "drivers insert own trips" on public."Trips";
drop policy "drivers update own trips" on public."Trips";
create policy "drivers insert own trips" on public."Trips" for insert to authenticated
  with check ((select auth.uid()) = owner_id and exists (
    select 1 from public."UsersProfile" p where p.owner_id = (select auth.uid())
  ));
create function public.transition_driver_trip(p_trip_id bigint, p_status text, p_price numeric default null)
returns setof public."Trips"
language plpgsql security definer set search_path = '' as $$
declare t public."Trips";
begin
  if auth.uid() is null or not exists(select 1 from public."UsersProfile" d where d.owner_id = auth.uid())
    then raise insufficient_privilege; end if;
  if p_status is null or p_status not in ('completed','cancelled') or
    (p_price is not null and not (p_price > 0 and p_price <= 9999999999.99 and p_price = round(p_price, 2)))
    then raise invalid_parameter_value; end if;
  select * into t from public."Trips" r where r.id = p_trip_id and r.owner_id = auth.uid() for update;
  if not found then return; end if;
  if p_status = t.done and (p_price is null or p_price = t.price) then return next t; return; end if;
  if t.done <> 'pending' or (p_status = 'completed' and t.customer_id is not null and p_price is null)
    or (p_price is not null and (p_status <> 'completed' or t.customer_id is null))
    then raise sqlstate 'PT409' using message = 'Trip changed or price missing'; end if;
  update public."Trips" set done = p_status, price = coalesce(p_price, t.price),
    price_currency = case when t.customer_id is not null and p_status = 'completed' then 'ARS' else t.price_currency end
    where id = t.id returning * into t;
  return next t;
end;
$$;
revoke all on function public.transition_driver_trip(bigint,text,numeric) from public, anon, authenticated;
grant execute on function public.transition_driver_trip(bigint,text,numeric) to authenticated;

-- One checkout per quote. On an uncertain provider response, do not create a second checkout automatically.
create table taxi_private.payment_intents(
  id uuid primary key default gen_random_uuid(),
  trip_id bigint not null unique references public."Trips"(id),
  customer_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency = 'ARS'),
  created_at timestamptz not null default now(),
  checkout_url text,
  preference_id text unique,
  needs_review boolean not null default false
);
create index taxi_payments_by_customer on taxi_private.payment_intents(customer_id, created_at desc);
create table taxi_private.payment_attempts(
  provider_payment_id text primary key,
  intent_id uuid not null references taxi_private.payment_intents(id),
  status text not null,
  provider_updated_at timestamptz not null,
  refunded_amount numeric(12,2) not null
);
create index taxi_attempts_by_intent on taxi_private.payment_attempts(intent_id, provider_updated_at desc);
create table taxi_private.payment_events(
  provider_payment_id text not null references taxi_private.payment_attempts(provider_payment_id),
  provider_updated_at timestamptz not null,
  status text not null,
  refunded_amount numeric(12,2) not null,
  recorded_at timestamptz not null default now(),
  primary key(provider_payment_id, provider_updated_at)
);
alter table taxi_private.payment_intents enable row level security;
alter table taxi_private.payment_attempts enable row level security;
alter table taxi_private.payment_events enable row level security;

create function public.begin_trip_checkout(p_trip_id bigint, p_customer uuid)
returns table(intent_id uuid, amount numeric, currency text, checkout_url text, newly_created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  t public."Trips";
  payment taxi_private.payment_intents;
begin
  if p_customer is null or not exists(select 1 from public.customer_profiles c where c.user_id = p_customer)
    or exists(select 1 from public."UsersProfile" d where d.owner_id = p_customer) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('taxi:checkout:' || p_customer::text, 2));
  select * into t from public."Trips" r where r.id = p_trip_id and r.customer_id = p_customer::text for update;
  if not found or t.done <> 'completed' or t.price is null or t.price <= 0 or t.price_currency is distinct from 'ARS'
    then return; end if;
  select * into payment from taxi_private.payment_intents p where p.trip_id = t.id;
  if found then
    if payment.needs_review or exists(
      select 1 from taxi_private.payment_attempts a where a.intent_id = payment.id
        and a.status not in ('rejected','cancelled')
    ) then return; end if;
    return query select payment.id, payment.amount, payment.currency, payment.checkout_url, false;
    return;
  end if;
  if exists(select 1 from public.payments old where old.trip_id = t.id) then return; end if;
  if (select count(*) from taxi_private.payment_intents p where p.customer_id = p_customer
    and p.created_at > now() - interval '10 minutes') >= 5
    then raise sqlstate 'PT429' using message = 'Too many checkout attempts'; end if;
  insert into taxi_private.payment_intents(trip_id, customer_id, amount, currency)
    values(t.id, p_customer, t.price, t.price_currency) returning * into payment;
  return query select payment.id, payment.amount, payment.currency, payment.checkout_url, true;
end;
$$;

create function public.store_trip_checkout(p_intent uuid, p_url text, p_preference text) returns void
language sql security definer set search_path = '' as $$
  update taxi_private.payment_intents set checkout_url = p_url, preference_id = p_preference
  where id = p_intent and preference_id is null;
$$;

create function public.record_trip_payment(
  p_intent uuid, p_id text, p_amount numeric, p_currency text, p_status text,
  p_updated timestamptz, p_refunded numeric
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  payment taxi_private.payment_intents;
  previous taxi_private.payment_attempts;
begin
  select * into payment from taxi_private.payment_intents where id = p_intent for update;
  if not found then return 'unmatched'; end if;
  if p_amount is distinct from payment.amount or p_currency is distinct from payment.currency
    or p_refunded is null or p_refunded < 0 or p_refunded > p_amount or p_updated is null
    or p_status is null or p_status not in ('pending','in_process','authorized','approved','rejected',
      'cancelled','refunded','charged_back','in_mediation')
  then
    update taxi_private.payment_intents set needs_review = true where id = p_intent;
    return 'review';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('taxi:mp:' || p_id, 3));
  select * into previous from taxi_private.payment_attempts where provider_payment_id = p_id;
  if found then
    if previous.intent_id <> p_intent then
      update taxi_private.payment_intents set needs_review = true where id = p_intent;
      return 'review';
    end if;
    if previous.provider_updated_at >= p_updated then return 'duplicate_or_old'; end if;
  end if;
  insert into taxi_private.payment_attempts(provider_payment_id,intent_id,status,provider_updated_at,refunded_amount)
    values(p_id,p_intent,p_status,p_updated,p_refunded)
    on conflict(provider_payment_id) do update set status=excluded.status,
      provider_updated_at=excluded.provider_updated_at,refunded_amount=excluded.refunded_amount;
  insert into taxi_private.payment_events(provider_payment_id,provider_updated_at,status,refunded_amount)
    values(p_id,p_updated,p_status,p_refunded);
  if (select count(*) from taxi_private.payment_attempts where intent_id = p_intent
    and status in ('approved','refunded','charged_back','in_mediation')) > 1
    then update taxi_private.payment_intents set needs_review = true where id = p_intent; return 'review'; end if;
  return 'saved';
end;
$$;

create function public.get_trip_payment(p_trip_id bigint)
returns table(status text, amount numeric, currency text, refunded_amount numeric)
language sql stable security definer set search_path = '' as $$
  select case when p.needs_review then 'review'
              when a.status = 'approved' and a.refunded_amount = p.amount then 'refunded'
              when a.status = 'approved' and a.refunded_amount > 0 then 'partially_refunded'
              else coalesce(a.status,'verifying') end, p.amount, p.currency, coalesce(a.refunded_amount,0)
  from taxi_private.payment_intents p
  join public."Trips" t on t.id = p.trip_id and t.customer_id = p.customer_id::text
  left join lateral (
    select x.status,x.refunded_amount from taxi_private.payment_attempts x where x.intent_id = p.id
    order by (x.status in ('approved','refunded','charged_back','in_mediation')) desc,
      (x.status in ('pending','authorized','in_process')) desc, x.provider_updated_at desc, x.provider_payment_id desc
    limit 1
  ) a on true
  where p.trip_id = p_trip_id and p.customer_id = auth.uid();
$$;

drop function public.get_payment_result(text);
revoke all on function public.get_trip_payment(bigint) from public, anon, authenticated;
grant execute on function public.get_trip_payment(bigint) to authenticated;
revoke all on function public.begin_trip_checkout(bigint,uuid),
  public.store_trip_checkout(uuid,text,text),
  public.record_trip_payment(uuid,text,numeric,text,text,timestamptz,numeric) from public, anon, authenticated;
grant execute on function public.begin_trip_checkout(bigint,uuid),
  public.store_trip_checkout(uuid,text,text),
  public.record_trip_payment(uuid,text,numeric,text,text,timestamptz,numeric) to service_role;

notify pgrst, 'reload schema';
