-- Isolated database after all migrations. No provider requests or production data.
begin;
insert into auth.users(id,email) values
 ('a2000000-0000-4000-8000-000000000001','l-driver@example.test'),
 ('a2000000-0000-4000-8000-000000000002','l-customer@example.test'),
 ('a2000000-0000-4000-8000-000000000003','l-other@example.test');
insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate")
values ('a2000000-0000-4000-8000-000000000001','Driver','l-driver@example.test','Taxi','L-TEST');
insert into public.customer_profiles(user_id,full_name) values
 ('a2000000-0000-4000-8000-000000000002','Customer'),
 ('a2000000-0000-4000-8000-000000000003','Other');

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$
declare driver constant uuid := 'a2000000-0000-4000-8000-000000000001';
        id bigint;
        local_time text := to_char((now()+interval '20 minutes') at time zone 'America/Argentina/Buenos_Aires','YYYY-MM-DD"T"HH24:MI');
begin
  select trip_id into strict id from public.request_trip(auth.uid()::text,driver,'Client','Start','Finish',null,local_time);
  perform set_config('taxi_test.trip',id::text,true);
  if id <> (select trip_id from public.request_trip(auth.uid()::text,driver,'Client','Start','Finish',null,local_time))
    then raise exception 'request retry duplicated'; end if;
  if not exists(select from public.get_customer_last_trip(auth.uid()::text,id)
      where status='requested' and scheduled_timezone='America/Argentina/Buenos_Aires'
       and scheduled_at=local_time::timestamp at time zone scheduled_timezone and status_updated_at is not null)
    then raise exception 'schedule/clock not persisted'; end if;
  begin
    perform public.request_trip(auth.uid()::text,driver,'Client','Another route','Finish');
    raise exception 'second reservation was created';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.advance_driver_trip(id,'requested','accepted',gen_random_uuid(),110);
    raise exception 'customer could accept';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.taxi_trip_activity where trip_id=id)<>1 then raise exception 'customer cannot read own signal'; end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000003',true);
do $$
declare id bigint := current_setting('taxi_test.trip')::bigint;
begin
  if exists(select from public.taxi_trip_activity where trip_id=id)
    or exists(select from public.get_customer_last_trip(auth.uid()::text,id))
    or public.cancel_customer_trip(auth.uid()::text,id,'requested',gen_random_uuid())
    then raise exception 'unrelated customer saw or wrote the reservation'; end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
do $$
declare id bigint := current_setting('taxi_test.trip')::bigint;
        manual public."Trips"; retry constant uuid := 'a2000000-0000-4000-8000-000000000010';
begin
  insert into public."Trips"(owner_id,name,price) values(auth.uid(),'Manual',12) returning * into manual;
  perform set_config('taxi_test.manual',manual.id::text,true);
  if manual.passenger_request or manual.expires_at is not null or manual.price_currency<>'ARS'
    then raise exception 'manual provenance, expiry or currency invalid'; end if;
  begin
    perform public.advance_driver_trip(id,'requested','completed',gen_random_uuid());
    raise exception 'skipped lifecycle';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.advance_driver_trip(id,'requested','accepted',retry,110.50);
  perform public.advance_driver_trip(id,'requested','accepted',retry,110.50);
  begin
    perform public.advance_driver_trip(manual.id,'requested','accepted',gen_random_uuid());
    raise exception 'accepted two open trips';
  exception when sqlstate 'PT409' then null;
  end;
  if exists(select from public."Trips" where "Trips".id=current_setting('taxi_test.trip')::bigint and (done='completed' or completed_at is not null))
    then raise exception 'acceptance looked like completion'; end if;
  if exists(select from public.taxi_driver_daily_totals(current_date-2,current_date+2))
    then raise exception 'acceptance counted as earnings'; end if;
  begin
    perform public.advance_driver_trip(id,'accepted','en_route',gen_random_uuid(),150);
    raise exception 'accepted quote was mutable';
  exception when invalid_parameter_value then null;
  end;
end $$;

reset role;
set local role service_role;
do $$
begin
  if exists(select from public.begin_trip_checkout(current_setting('taxi_test.trip')::bigint,'a2000000-0000-4000-8000-000000000002'))
    then raise exception 'checkout started before service'; end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
do $$
declare id bigint := current_setting('taxi_test.trip')::bigint; manual bigint := current_setting('taxi_test.manual')::bigint;
begin
  perform public.advance_driver_trip(id,'accepted','en_route',gen_random_uuid());
  perform public.advance_driver_trip(id,'en_route','arrived',gen_random_uuid());
  perform public.advance_driver_trip(id,'arrived','in_progress',gen_random_uuid());
  perform public.advance_driver_trip(id,'in_progress','completed',gen_random_uuid());
  perform public.advance_driver_trip(manual,'requested','accepted',gen_random_uuid());
  perform public.advance_driver_trip(manual,'accepted','en_route',gen_random_uuid());
  perform public.advance_driver_trip(manual,'en_route','arrived',gen_random_uuid());
  perform public.advance_driver_trip(manual,'arrived','no_show',gen_random_uuid());
end $$;
reset role;

do $$
declare trip bigint := current_setting('taxi_test.trip')::bigint; intent uuid;
begin
  if (select count(*) from taxi_private.trip_status_events where trip_id=trip and from_status is not null)<>5
    then raise exception 'audit missing or duplicate'; end if;
  if (select revision from public.taxi_trip_activity where trip_id=trip)<>6
    then raise exception 'realtime revision did not reflect committed status change'; end if;
  -- 02:50 UTC on Jan 1 is 23:50 on Dec 31 in Buenos Aires.
  update public."Trips" set completed_at='2026-01-01 02:50:00+00' where id=trip;
  insert into taxi_private.payment_intents(trip_id,customer_id,amount,currency)
   values(trip,'a2000000-0000-4000-8000-000000000002',110.50,'ARS') returning id into intent;
  insert into taxi_private.payment_attempts(provider_payment_id,intent_id,status,provider_updated_at,refunded_amount)
    values('l-test-transaction',intent,'approved',now(),10.50);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
do $$
begin
  if not exists(select from public.taxi_driver_daily_totals('2025-12-01','2025-12-31')
    where day='2025-12-31' and served=1 and service_value=110.50 and online_gross=110.50 and online_refunded=10.50)
    or exists(select from public.taxi_driver_daily_totals('2026-01-01','2026-01-31'))
    then raise exception 'incorrect ARS or month boundary totals'; end if;
end $$;
reset role;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
declare driver constant uuid := 'a2000000-0000-4000-8000-000000000001';
        guest constant text := 'guest_'||repeat('c',64); id bigint;
        req uuid := gen_random_uuid();
begin
  if has_table_privilege('anon','public.taxi_trip_activity','select') then raise exception 'anonymous realtime'; end if;
  select trip_id into strict id from public.request_trip(guest,driver,'Guest','Start','Finish');
  if public.cancel_customer_trip('guest_'||repeat('d',64),id,'requested',req)
    then raise exception 'other guest cancelled'; end if;
  if not public.cancel_customer_trip(guest,id,'requested',req) or not public.cancel_customer_trip(guest,id,'requested',req)
    then raise exception 'guest cancellation not idempotent'; end if;
  select trip_id into strict id from public.request_trip(guest,driver,'Guest','Start 2','Finish');
  perform set_config('taxi_test.expiry',id::text,true);
end $$;
reset role;
update public."Trips" set expires_at=now()-interval '1 second' where id=current_setting('taxi_test.expiry')::bigint;
set local role service_role;
do $$ begin
  if public.expire_taxi_requests()<>1 or public.expire_taxi_requests()<>0 then raise exception 'expiry sweep not idempotent'; end if;
end $$;
reset role;

do $$
declare total bigint; distinct_ids bigint; page_count integer;
begin
  insert into public."Trips"(owner_id,name,done,status,created_at,status_updated_at)
  select 'a2000000-0000-4000-8000-000000000001','Synthetic','completed','legacy_unverified',
    '2024-01-01 00:00:00.123456+00',null from generate_series(1,151);
  with recursive pages as (
    (select id,created_at,1 page from public."Trips" where status='legacy_unverified' and name='Synthetic'
      order by created_at desc,id desc limit 25)
    union all
    select next.id,next.created_at,next.page
    from (select min(id) id, max(created_at) created_at, max(page) page from (select * from pages) current_page) boundary
    cross join lateral (select id,created_at,boundary.page+1 as page from public."Trips"
      where status='legacy_unverified' and name='Synthetic' and (created_at,id)<(boundary.created_at,boundary.id)
      order by created_at desc,id desc limit 25) next
  )
  select count(*),count(distinct id),max(page) into total,distinct_ids,page_count from pages;
  if total<>151 or distinct_ids<>151 or page_count<>7 then raise exception 'history cursor lost or repeated trips'; end if;
end $$;
rollback;
