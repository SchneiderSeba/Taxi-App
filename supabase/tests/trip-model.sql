-- Synthetic migrations/contract integration. No production or real positions.
begin;
insert into auth.users(id,email) values
 ('a5000000-0000-4000-8000-000000000001','model-driver@example.test'),
 ('a5000000-0000-4000-8000-000000000002','model-passenger@example.test'),
 ('a5000000-0000-4000-8000-000000000003','model-other@example.test'),
 ('a5000000-0000-4000-8000-000000000004','model-other-driver@example.test');
insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate") values
 ('a5000000-0000-4000-8000-000000000001','A','model-driver@example.test','A','A-TEST'),
 ('a5000000-0000-4000-8000-000000000004','B','model-other-driver@example.test','B','B-TEST');
insert into public.customer_profiles(user_id,full_name) values
 ('a5000000-0000-4000-8000-000000000002','Passenger'),('a5000000-0000-4000-8000-000000000003','Other');

do $$
declare v bigint; v2 bigint; d bigint;
begin
  insert into taxi_private.vehicles(plate,label) values ('TAXI-A','Taxi original') returning id into v;
  insert into taxi_private.vehicles(plate,label) values ('TAXI-B','Taxi suplente') returning id into v2;
  insert into taxi_private.tracking_devices(technical_ref) values ('synthetic-device') returning id into d;
  perform set_config('taxi.model.v',v::text,true);
  perform set_config('taxi.model.v2',v2::text,true);
  perform set_config('taxi.model.device',d::text,true);
end$$;
set local role service_role;
do $$
declare v bigint := current_setting('taxi.model.v')::bigint; d bigint := current_setting('taxi.model.device')::bigint;
  driver uuid := 'a5000000-0000-4000-8000-000000000001';
begin
  perform public.taxi_assign_vehicle(driver,v,driver);
  perform set_config('taxi.model.link',public.taxi_assign_device(d,v,driver)::text,true);
  begin
    perform public.taxi_assign_vehicle('a5000000-0000-4000-8000-000000000004',v,driver);
    raise exception 'vehicle assigned twice';
  exception when sqlstate 'PT409' then null;
  end;
end$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
do $$
declare t bigint; driver uuid := 'a5000000-0000-4000-8000-000000000001';
begin
  select trip_id into strict t from public.request_trip_with_places(auth.uid()::text,driver,'José Pérez','Córdoba','Plaza central',
    p_pickup_ref=>'place_a',p_destination_ref=>'place_b');
  if (select trip_id from public.request_trip_with_places(auth.uid()::text,driver,'José Pérez','Córdoba','Plaza central',
    p_pickup_ref=>'different'))<>t then raise exception 'reservation not idempotent'; end if;
  if not exists(select from public.taxi_customer_trip_details(auth.uid()::text,t) where pickup_ref='place_a' and destination_ref='place_b')
    then raise exception 'place reference not retained'; end if;
  if has_function_privilege(current_user,'public.taxi_record_location(bigint,bigint,double precision,double precision,timestamptz)','execute')
    or has_function_privilege(current_user,'public.taxi_assign_vehicle(uuid,bigint,uuid)','execute')
    or exists(select from public.taxi_search_driver_trips('all','José'))
    then raise exception 'passenger has driver/ingest access'; end if;
  perform set_config('taxi.model.trip',t::text,true);
end$$;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
do $$
declare t bigint := current_setting('taxi.model.trip')::bigint; s bigint;
begin
  perform public.advance_driver_trip(t,'requested','accepted',gen_random_uuid(),110);
  perform public.advance_driver_trip(t,'accepted','en_route',gen_random_uuid());
  begin
    perform public.taxi_start_location(t,false,'device');
    raise exception 'sharing started without consent';
  exception when insufficient_privilege then null;
  end;
  s := public.taxi_start_location(t,true,'device');
  perform set_config('taxi.model.session',s::text,true);
end$$;
reset role;
set local role service_role;
do $$
declare s bigint := current_setting('taxi.model.session')::bigint;
  l bigint := current_setting('taxi.model.link')::bigint; now_stamp timestamptz := clock_timestamp();
begin
  if public.taxi_record_location(s,l+100,1,2,now_stamp) or
    public.taxi_record_location(s,l,100,2,now_stamp) or
    public.taxi_record_location(s,l,1,2,now_stamp+interval '1 day') then raise exception 'invalid point accepted'; end if;
  if not public.taxi_record_location(s,l,10,20,now_stamp) then raise exception 'valid point rejected'; end if;
  if public.taxi_record_location(s,l,11,22,now_stamp) then raise exception 'duplicate moved marker'; end if;
end$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000003',true);
do $$
declare t bigint := current_setting('taxi.model.trip')::bigint;
begin
  if exists(select from public.taxi_passenger_latest_location(t)) or exists(select from public.taxi_customer_trip_details(auth.uid()::text,t))
    then raise exception 'another passenger could read private trip details'; end if;
end$$;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
do $$
declare t bigint := current_setting('taxi.model.trip')::bigint;
begin
  if not exists(select from public.taxi_passenger_latest_location(t) where latitude=10 and longitude=20 and received_at>=measured_at)
    then raise exception 'passenger could not see recent point'; end if;
  if not exists(select from public.taxi_customer_trip_details(auth.uid()::text,t) where vehicle_plate='TAXI-A')
    then raise exception 'vehicle snapshot not available'; end if;
end$$;
reset role;
update taxi_private.trip_location_sessions set measured_at=clock_timestamp()-interval '6 minutes',
    received_at=clock_timestamp()-interval '6 minutes' where id=current_setting('taxi.model.session')::bigint;
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
do $$begin
  if exists(select from public.taxi_passenger_latest_location(current_setting('taxi.model.trip')::bigint))
    then raise exception 'stale point still visible'; end if;
end$$;
set local role service_role;
do $$begin
  if public.taxi_purge_location_sessions()<>1 or public.taxi_purge_location_sessions()<>0 then
    raise exception 'retention sweep not idempotent'; end if;
end$$;
select public.taxi_revoke_device(current_setting('taxi.model.device')::bigint,'a5000000-0000-4000-8000-000000000001');
select public.taxi_assign_vehicle('a5000000-0000-4000-8000-000000000001', current_setting('taxi.model.v2')::bigint,'a5000000-0000-4000-8000-000000000001');
do $$begin
  if public.taxi_record_location(current_setting('taxi.model.session')::bigint,current_setting('taxi.model.link')::bigint,10,20,clock_timestamp())
    then raise exception 'revoked device still reports'; end if;
end$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
do $$
declare t bigint := current_setting('taxi.model.trip')::bigint; s bigint;
begin
  s := public.taxi_start_location(t,true,'browser');
  if not public.taxi_stop_location(t) or public.taxi_stop_location(t) then raise exception 'manual stop not effective'; end if;
  s := public.taxi_start_location(t,true,'browser');
  perform set_config('taxi.model.browser',s::text,true);
  perform public.advance_driver_trip(t,'en_route','arrived',gen_random_uuid());
  perform public.advance_driver_trip(t,'arrived','in_progress',gen_random_uuid());
  perform public.advance_driver_trip(t,'in_progress','completed',gen_random_uuid());
end$$;
reset role;
do $$
declare t bigint := current_setting('taxi.model.trip')::bigint;
begin
  if not exists(select from taxi_private.trip_status_events where trip_id=t and from_status is null and to_status='requested')
    or not exists(select from taxi_private.trip_vehicle where trip_id=t and plate_at_acceptance='TAXI-A')
    or not exists(select from taxi_private.trip_location_sessions where id=current_setting('taxi.model.browser')::bigint and end_reason='left_approach')
    or exists(select from taxi_private.trip_location_sessions where trip_id=t and latitude is not null)
    then raise exception 'audit, closure or immutable snapshot broken'; end if;
  insert into public."Trips"(owner_id,name,address,created_at,status,done) select
    'a5000000-0000-4000-8000-000000000001','Archivo histórico','Paraná 18','2025-01-01 12:00:00.123456+00','legacy_unverified','completed'
    from generate_series(1,28);
  insert into public."Trips"(owner_id,name,address) values
    ('a5000000-0000-4000-8000-000000000001','Viaje pendiente','Córdoba 100%'),
    ('a5000000-0000-4000-8000-000000000004','Viaje pendiente','Córdoba 100%');
end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
do $$
declare boundary record; t bigint := current_setting('taxi.model.trip')::bigint;
begin
  if not exists(select from public.taxi_search_driver_trips('completed','jose pere') where id=t)
    or (select count(*) from public.taxi_search_driver_trips('pending','cordoba 100%'))<>1
    or exists(select from public.taxi_search_driver_trips('pending','plaza'))
    or (select count(*) from public.taxi_search_driver_trips('closed','parana'))<>26
    then raise exception 'search, classification, or owner scope mismatch'; end if;
  select * into boundary from public.taxi_search_driver_trips('closed','parana') offset 24 limit 1;
  if (select count(*) from public.taxi_search_driver_trips('closed','parana',boundary.created_at,boundary.id))<>3
    or exists(select from public.taxi_search_driver_trips('closed','parana',boundary.created_at,boundary.id) where id>=boundary.id)
    then raise exception 'search cursor skipped or duplicated an item'; end if;
end$$;
reset role;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$begin
  if has_function_privilege(current_user,'public.taxi_passenger_latest_location(bigint)','execute')
     or has_function_privilege(current_user,'public.taxi_search_driver_trips(text,text,timestamptz,bigint)','execute')
  then raise exception 'anonymous tracking or history access'; end if;
end$$;
rollback;
