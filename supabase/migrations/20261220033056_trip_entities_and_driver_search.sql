-- Additive rollout: no existing writes or reads change their signatures.
create table taxi_private.vehicles (
  id bigint generated always as identity primary key,
  plate text not null unique check (char_length(btrim(plate)) between 1 and 16 and plate=upper(btrim(plate))),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table taxi_private.vehicle_drivers (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references taxi_private.vehicles(id),
  driver_id uuid not null references public."UsersProfile"(owner_id),
  starts_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz,
  assigned_by uuid not null,
  ended_by uuid,
  check (ends_at is null or ends_at >= starts_at),
  check ((ends_at is null) = (ended_by is null))
);
create unique index taxi_one_driver_per_vehicle on taxi_private.vehicle_drivers(vehicle_id) where ends_at is null;
create unique index taxi_one_vehicle_per_driver on taxi_private.vehicle_drivers(driver_id) where ends_at is null;
create index taxi_vehicle_driver_history on taxi_private.vehicle_drivers(driver_id,starts_at desc);
create index taxi_vehicle_assignment_history on taxi_private.vehicle_drivers(vehicle_id,starts_at desc);

create table taxi_private.tracking_devices (
  id bigint generated always as identity primary key,
  technical_ref text not null unique check (char_length(btrim(technical_ref)) between 1 and 180),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid,
  check ((revoked_at is null) = (revoked_by is null))
);
create table taxi_private.vehicle_devices (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references taxi_private.vehicles(id),
  device_id bigint not null references taxi_private.tracking_devices(id),
  starts_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz,
  assigned_by uuid not null,
  ended_by uuid,
  check (ends_at is null or ends_at >= starts_at),
  check ((ends_at is null) = (ended_by is null))
);
create unique index taxi_one_device_per_vehicle on taxi_private.vehicle_devices(vehicle_id) where ends_at is null;
create unique index taxi_one_vehicle_per_device on taxi_private.vehicle_devices(device_id) where ends_at is null;
create index taxi_vehicle_device_history on taxi_private.vehicle_devices(vehicle_id,starts_at desc);
create index taxi_device_assignment_history on taxi_private.vehicle_devices(device_id,starts_at desc);

-- Frozen at acceptance. A later assignment never reattributes the reservation.
create table taxi_private.trip_vehicle (
  trip_id bigint primary key references public."Trips"(id),
  assignment_id bigint not null references taxi_private.vehicle_drivers(id),
  plate_at_acceptance text not null,
  label_at_acceptance text not null,
  assigned_at timestamptz not null default clock_timestamp()
);
create index taxi_trip_vehicle_assignment on taxi_private.trip_vehicle(assignment_id,trip_id);
create table taxi_private.trip_place_refs (
  trip_id bigint primary key references public."Trips"(id) on delete cascade,
  pickup_ref text,
  destination_ref text,
  check (pickup_ref is not null or destination_ref is not null),
  check (pickup_ref is null or pickup_ref ~ '^[A-Za-z0-9_-]{1,255}$'),
  check (destination_ref is null or destination_ref ~ '^[A-Za-z0-9_-]{1,255}$')
);

-- This is an opt-in approach session, not a journey archive. No raw point history.
create table taxi_private.trip_location_sessions (
  id bigint generated always as identity primary key,
  trip_id bigint not null references public."Trips"(id),
  driver_id uuid not null,
  device_assignment_id bigint references taxi_private.vehicle_devices(id),
  source text not null check (source in ('browser','device')),
  consented_at timestamptz not null,
  ended_at timestamptz,
  end_reason text check (end_reason in ('driver_stopped','left_approach','device_revoked','device_reassigned','vehicle_reassigned','consent_expired')),
  latitude double precision,
  longitude double precision,
  measured_at timestamptz,
  received_at timestamptz,
  check ((source='device') = (device_assignment_id is not null)),
  check ((ended_at is null) = (end_reason is null)),
  check (ended_at is null or ended_at>=consented_at),
  check (ended_at is null or (latitude is null and longitude is null and measured_at is null and received_at is null)),
  check (latitude between -90 and 90 and longitude between -180 and 180
    or (latitude is null and longitude is null)),
  check ((latitude is null) = (longitude is null)),
  check ((measured_at is null) = (received_at is null)),
  check ((latitude is null) = (measured_at is null))
);
create unique index taxi_one_location_session_per_trip on taxi_private.trip_location_sessions(trip_id) where ended_at is null;
create index taxi_trip_location_session_history on taxi_private.trip_location_sessions(trip_id,consented_at desc);
create index taxi_live_session_expiry on taxi_private.trip_location_sessions(consented_at) where ended_at is null;
create index taxi_live_session_device on taxi_private.trip_location_sessions(device_assignment_id)
  where ended_at is null and device_assignment_id is not null;

alter table taxi_private.vehicles enable row level security;
alter table taxi_private.vehicle_drivers enable row level security;
alter table taxi_private.tracking_devices enable row level security;
alter table taxi_private.vehicle_devices enable row level security;
alter table taxi_private.trip_vehicle enable row level security;
alter table taxi_private.trip_place_refs enable row level security;
alter table taxi_private.trip_location_sessions enable row level security;
revoke all on taxi_private.vehicles,taxi_private.vehicle_drivers,taxi_private.tracking_devices,
  taxi_private.vehicle_devices,taxi_private.trip_vehicle,taxi_private.trip_place_refs,taxi_private.trip_location_sessions
  from public, anon, authenticated, service_role;

-- Provision vehicle/device identifiers via trusted operations. End the old
-- assignment, do not edit it in place. The actor is supplied by the admin server.
create function public.taxi_assign_vehicle(p_driver uuid,p_vehicle bigint,p_actor uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare prev taxi_private.vehicle_drivers; assigned bigint; ts timestamptz;
begin
  if p_actor is null or p_driver is null then raise invalid_parameter_value; end if;
  perform 1 from public."UsersProfile" where owner_id=p_driver for update;
  if not found then raise foreign_key_violation; end if;
  select * into prev from taxi_private.vehicle_drivers a where a.driver_id=p_driver and a.ends_at is null for update;
  if prev.id is not null and p_vehicle is not distinct from prev.vehicle_id then return prev.id; end if;
  if p_vehicle is not null then
    perform 1 from taxi_private.vehicles where id=p_vehicle for update;
    if not found then raise foreign_key_violation; end if;
    if exists(select from taxi_private.vehicle_drivers v where v.vehicle_id=p_vehicle and v.ends_at is null)
      then raise sqlstate 'PT409' using message='Vehicle already assigned'; end if;
  end if;
  ts := clock_timestamp();
  if prev.id is not null then
    update taxi_private.vehicle_drivers set ends_at=ts,ended_by=p_actor where id=prev.id;
    update taxi_private.trip_location_sessions s set ended_at=greatest(ts,s.consented_at),end_reason='vehicle_reassigned',
      latitude=null,longitude=null,measured_at=null,received_at=null
    from taxi_private.trip_vehicle v where v.assignment_id=prev.id and v.trip_id=s.trip_id and s.ended_at is null and s.source='device';
  end if;
  if p_vehicle is null then return null; end if;
  insert into taxi_private.vehicle_drivers(vehicle_id,driver_id,starts_at,assigned_by)
    values(p_vehicle,p_driver,ts,p_actor) returning id into assigned;
  return assigned;
end $$;

create function public.taxi_assign_device(p_device bigint,p_vehicle bigint,p_actor uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare prev taxi_private.vehicle_devices; assigned bigint; ts timestamptz;
begin
  if p_actor is null or p_device is null then raise invalid_parameter_value; end if;
  perform 1 from taxi_private.tracking_devices where id=p_device and revoked_at is null for update;
  if not found then raise sqlstate 'PT409' using message='Device missing or revoked'; end if;
  select * into prev from taxi_private.vehicle_devices a where a.device_id=p_device and a.ends_at is null for update;
  if prev.id is not null and p_vehicle is not distinct from prev.vehicle_id then return prev.id; end if;
  if p_vehicle is not null then
    perform 1 from taxi_private.vehicles where id=p_vehicle for update;
    if not found then raise foreign_key_violation; end if;
    if exists(select from taxi_private.vehicle_devices v where v.vehicle_id=p_vehicle and v.ends_at is null)
      then raise sqlstate 'PT409' using message='Vehicle already has a device'; end if;
  end if;
  ts := clock_timestamp();
  if prev.id is not null then
    update taxi_private.vehicle_devices set ends_at=ts,ended_by=p_actor where id=prev.id;
    update taxi_private.trip_location_sessions s set ended_at=greatest(ts,s.consented_at),end_reason='device_reassigned',
      latitude=null,longitude=null,measured_at=null,received_at=null
    where s.device_assignment_id=prev.id and s.ended_at is null;
  end if;
  if p_vehicle is null then return null; end if;
  insert into taxi_private.vehicle_devices(vehicle_id,device_id,starts_at,assigned_by)
    values(p_vehicle,p_device,ts,p_actor) returning id into assigned;
  return assigned;
end $$;

create function public.taxi_revoke_device(p_device bigint,p_actor uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare ts timestamptz := clock_timestamp(); link bigint;
begin
  if p_actor is null then raise invalid_parameter_value; end if;
  update taxi_private.tracking_devices set revoked_at=ts,revoked_by=p_actor where id=p_device and revoked_at is null;
  if not found then return false; end if;
  update taxi_private.vehicle_devices set ends_at=greatest(ts,starts_at),ended_by=p_actor
    where device_id=p_device and ends_at is null returning id into link;
  update taxi_private.trip_location_sessions s set ended_at=greatest(ts,s.consented_at),end_reason='device_revoked',
    latitude=null,longitude=null,measured_at=null,received_at=null
    where s.device_assignment_id=link and s.ended_at is null;
  return true;
end $$;

create function taxi_private.trip_model_on_transition()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    -- The initial row did not have an event before this migration. Do not invent
    -- historical events for preexisting data. Guest tokens and contacts stay out.
    if new.status='requested' then
      insert into taxi_private.trip_status_events(trip_id,request_id,actor,from_status,to_status,occurred_at)
        values(new.id,gen_random_uuid(),case when new.customer_id is null then 'driver:'||new.owner_id
          when new.customer_id ~ '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$' then 'passenger:'||new.customer_id else 'guest' end,null,new.status,new.created_at);
    end if;
    return new;
  end if;
  if old.status is distinct from new.status and new.status='accepted' then
    insert into taxi_private.trip_vehicle(trip_id,assignment_id,plate_at_acceptance,label_at_acceptance)
      select new.id,a.id,v.plate,v.label from taxi_private.vehicle_drivers a
        join taxi_private.vehicles v on v.id=a.vehicle_id
        where a.driver_id=new.owner_id and a.ends_at is null
      on conflict (trip_id) do nothing;
  end if;
  if old.status='en_route' and new.status<>'en_route' then
    update taxi_private.trip_location_sessions set ended_at=clock_timestamp(),end_reason='left_approach',
      latitude=null,longitude=null,measured_at=null,received_at=null
      where trip_id=new.id and ended_at is null;
  end if;
  return new;
end $$;
create trigger taxi_trip_data_lifecycle after insert or update of status on public."Trips" for each row
  execute function taxi_private.trip_model_on_transition();

-- Keep the existing guarded reservation and pricing contract intact.
create function public.request_trip_with_places(p_customer_id text,p_owner_id uuid,p_name text,
  p_pickup text,p_destination text,p_passenger_phone text default null,p_preferred_time text default null,
  p_pickup_ref text default null,p_destination_ref text default null)
returns table(trip_id bigint,created_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare result record;
begin
  if (p_pickup_ref is not null and p_pickup_ref !~ '^[A-Za-z0-9_-]{1,255}$') or
     (p_destination_ref is not null and p_destination_ref !~ '^[A-Za-z0-9_-]{1,255}$') then
    raise invalid_parameter_value using message='Invalid place reference';
  end if;
  select * into strict result from public.request_trip(p_customer_id,p_owner_id,p_name,p_pickup,p_destination,p_passenger_phone,p_preferred_time);
  if p_pickup_ref is not null or p_destination_ref is not null then
    insert into taxi_private.trip_place_refs(trip_id,pickup_ref,destination_ref)
      values(result.trip_id,p_pickup_ref,p_destination_ref) on conflict on constraint trip_place_refs_pkey do nothing;
  end if;
  return query select result.trip_id,result.created_at;
end $$;

create function public.taxi_customer_trip_details(p_customer_id text,p_trip_id bigint)
returns table(pickup_ref text,destination_ref text,vehicle_label text,vehicle_plate text)
language sql stable security definer set search_path='' as $$
  select g.pickup_ref,g.destination_ref,v.label_at_acceptance,v.plate_at_acceptance
  from public."Trips" t
  left join taxi_private.trip_place_refs g on g.trip_id=t.id
  left join taxi_private.trip_vehicle v on v.trip_id=t.id
  where t.id=p_trip_id and t.customer_id=taxi_private.passenger_key(p_customer_id)
    and (auth.uid() is not null or t.created_at>now()-interval '24 hours')
$$;

-- An opted-in driver can revoke consent at any time. Ingest is server-only.
create function public.taxi_start_location(p_trip bigint,p_consent boolean,p_source text)
returns bigint language plpgsql security definer set search_path='' as $$
declare who uuid := auth.uid(); t public."Trips"; link bigint; session_id bigint;
begin
  if who is null or p_consent is distinct from true or p_source is null or p_source not in ('browser','device')
    then raise insufficient_privilege; end if;
  select * into t from public."Trips" where id=p_trip and owner_id=who for update;
  if not found or t.status<>'en_route' or t.customer_id is null
    or t.customer_id !~ '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$'
    then raise insufficient_privilege; end if;
  if p_source='device' then
    select l.id into link from taxi_private.trip_vehicle v
      join taxi_private.vehicle_drivers a on a.id=v.assignment_id and a.ends_at is null
      join taxi_private.vehicle_devices l on l.vehicle_id=a.vehicle_id and l.ends_at is null
      join taxi_private.tracking_devices d on d.id=l.device_id and d.revoked_at is null
      where v.trip_id=p_trip for share of a,l,d;
    if link is null then raise sqlstate 'PT409' using message='No assigned device'; end if;
  end if;
  update taxi_private.trip_location_sessions s set ended_at=clock_timestamp(),end_reason='consent_expired',
    latitude=null,longitude=null,measured_at=null,received_at=null
    where s.trip_id=p_trip and s.ended_at is null and s.consented_at<=clock_timestamp()-interval '1 hour';
  select id into session_id from taxi_private.trip_location_sessions s where s.trip_id=p_trip and s.ended_at is null and s.source=p_source;
  if session_id is not null then return session_id; end if;
  if exists(select from taxi_private.trip_location_sessions s where s.trip_id=p_trip and s.ended_at is null)
    then raise sqlstate 'PT409' using message='Stop current sharing before changing source'; end if;
  insert into taxi_private.trip_location_sessions(trip_id,driver_id,source,device_assignment_id,consented_at)
    values(p_trip,who,p_source,link,clock_timestamp()) returning id into session_id;
  return session_id;
end $$;

create function public.taxi_stop_location(p_trip bigint)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public."Trips" where id=p_trip and owner_id=auth.uid() for update;
  if not found then raise insufficient_privilege; end if;
  update taxi_private.trip_location_sessions set ended_at=clock_timestamp(),end_reason='driver_stopped',
    latitude=null,longitude=null,measured_at=null,received_at=null
    where trip_id=p_trip and ended_at is null;
  return found;
end $$;

create function public.taxi_record_location(p_session bigint,p_device_assignment bigint,
  p_lat double precision,p_lon double precision,p_measured timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare ts timestamptz := clock_timestamp();
begin
  if p_lat is null or p_lon is null or p_measured is null or
     not (p_lat between -90 and 90 and p_lon between -180 and 180
       and p_measured between ts-interval '2 minutes' and ts+interval '5 seconds') then return false; end if;
  update taxi_private.trip_location_sessions s set latitude=p_lat,longitude=p_lon,
    measured_at=p_measured,received_at=ts
    where s.id=p_session and s.ended_at is null and s.device_assignment_id is not distinct from p_device_assignment
      and s.consented_at>ts-interval '1 hour' and p_measured>=s.consented_at and (s.measured_at is null or p_measured>s.measured_at)
      and exists(select from public."Trips" t where t.id=s.trip_id and t.status='en_route')
      and (s.source='browser' or exists(
        select from taxi_private.trip_vehicle v
        join taxi_private.vehicle_drivers a on a.id=v.assignment_id and a.ends_at is null
        join taxi_private.vehicle_devices l on l.id=s.device_assignment_id and l.vehicle_id=a.vehicle_id and l.ends_at is null
        join taxi_private.tracking_devices d on d.id=l.device_id and d.revoked_at is null where v.trip_id=s.trip_id
      ));
  return found;
end $$;

create function public.taxi_passenger_latest_location(p_trip bigint)
returns table(latitude double precision,longitude double precision,measured_at timestamptz,received_at timestamptz)
language sql stable security definer set search_path='' as $$
  select s.latitude,s.longitude,s.measured_at,s.received_at
    from taxi_private.trip_location_sessions s join public."Trips" t on t.id=s.trip_id
    where auth.uid() is not null and t.customer_id=auth.uid()::text
      and t.id=p_trip and t.status='en_route' and s.ended_at is null
      and s.consented_at>statement_timestamp()-interval '1 hour'
      and s.measured_at>=statement_timestamp()-interval '30 seconds'
      and s.received_at>=statement_timestamp()-interval '30 seconds'
$$;

-- Schedule in staging before enabling ingestion. Removes the last stored point
-- even when the driver goes offline and never completes the service.
create function public.taxi_purge_location_sessions()
returns integer language sql security definer set search_path='' as $$
  with purged as (
    update taxi_private.trip_location_sessions s set
      ended_at=case when s.consented_at<=statement_timestamp()-interval '1 hour' then statement_timestamp() end,
      end_reason=case when s.consented_at<=statement_timestamp()-interval '1 hour' then 'consent_expired' end,
      latitude=null,longitude=null,measured_at=null,received_at=null
    where s.ended_at is null
      and (s.consented_at<=statement_timestamp()-interval '1 hour' or s.measured_at<=statement_timestamp()-interval '5 minutes')
    returning 1
  ) select count(*)::integer from purged
$$;
revoke all on function public.taxi_purge_location_sessions() from public, anon, authenticated;
grant execute on function public.taxi_purge_location_sessions() to service_role;

-- Driver-only history search with full account coverage and stable cursor.
-- strpos treats punctuation and wildcard characters as literal text.
create function public.taxi_search_driver_trips(p_state text default 'all',p_query text default '',
  p_before_time timestamptz default null,p_before_id bigint default null)
returns table(id bigint,name text,pickup text,destination text,created_at timestamptz,status text,price numeric,price_currency text)
language sql stable security invoker set search_path='' as $$
  with input as (
    select translate(lower(btrim(left(coalesce(p_query,''),100))),'áéíóúüñ','aeiouun') as term
  )
  select t.id,t.name,t.pickup,coalesce(t.destination,t.address),t.created_at,s.current_status,
    t.price::numeric,t.price_currency
  from public."Trips" t
  cross join input
  cross join lateral (select case when t.status='requested' and t.expires_at<=now() then 'expired' else t.status end as current_status) s
  where t.owner_id=(select auth.uid())
    and ((p_before_time is null and p_before_id is null) or (t.created_at,t.id)<(p_before_time,p_before_id))
    and (p_state='all'
      or p_state='pending' and s.current_status in ('requested','accepted','en_route','arrived','in_progress')
      or p_state='completed' and s.current_status='completed'
      or p_state='closed' and s.current_status in ('cancelled','no_show','expired','legacy_unverified'))
    and (input.term='' or strpos(translate(lower(concat_ws(' ',t.name,t.pickup,t.destination,t.address,t.id::text)),
      'áéíóúüñ','aeiouun'),input.term)>0)
  order by t.created_at desc,t.id desc limit 26
$$;

revoke all on function taxi_private.trip_model_on_transition() from public, anon, authenticated, service_role;
revoke all on function public.taxi_assign_vehicle(uuid,bigint,uuid),public.taxi_assign_device(bigint,bigint,uuid),
  public.taxi_revoke_device(bigint,uuid),public.taxi_record_location(bigint,bigint,double precision,double precision,timestamptz)
  from public, anon, authenticated;
grant execute on function public.taxi_assign_vehicle(uuid,bigint,uuid),public.taxi_assign_device(bigint,bigint,uuid),
  public.taxi_revoke_device(bigint,uuid),public.taxi_record_location(bigint,bigint,double precision,double precision,timestamptz)
  to service_role;
revoke all on function public.taxi_start_location(bigint,boolean,text),public.taxi_stop_location(bigint),
  public.taxi_passenger_latest_location(bigint),public.taxi_search_driver_trips(text,text,timestamptz,bigint)
  from public, anon, authenticated;
grant execute on function public.taxi_start_location(bigint,boolean,text),public.taxi_stop_location(bigint),
  public.taxi_passenger_latest_location(bigint),public.taxi_search_driver_trips(text,text,timestamptz,bigint)
  to authenticated;
revoke all on function public.request_trip_with_places(text,uuid,text,text,text,text,text,text,text),
  public.taxi_customer_trip_details(text,bigint) from public, anon, authenticated;
grant execute on function public.request_trip_with_places(text,uuid,text,text,text,text,text,text,text),
  public.taxi_customer_trip_details(text,bigint) to anon, authenticated;

notify pgrst,'reload schema';
