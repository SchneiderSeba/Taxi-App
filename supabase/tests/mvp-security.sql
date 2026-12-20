-- Historical checkpoint test: isolated DB migrated through 20261220025139 only. See mvp-lifecycle.sql for the current schema.
begin;
insert into auth.users(id,email) values
 ('a1000000-0000-4000-8000-000000000001','mvp-driver@example.test'),
 ('a1000000-0000-4000-8000-000000000002','mvp-passenger@example.test'),
 ('a1000000-0000-4000-8000-000000000003','mvp-other@example.test');
insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate")
values ('a1000000-0000-4000-8000-000000000001','Demo','mvp-driver@example.test','Demo taxi','MVP-TEST');
insert into public.customer_profiles(user_id,full_name) values
 ('a1000000-0000-4000-8000-000000000002','Demo passenger'),
 ('a1000000-0000-4000-8000-000000000003','Another passenger');

set local role anon;
do $$
declare
  driver constant uuid := 'a1000000-0000-4000-8000-000000000001';
  guest constant text := 'guest_' || repeat('a',64);
  reservation bigint;
begin
  select trip_id into strict reservation from public.request_trip(guest,driver,'Guest','Start','Finish');
  if (select trip_id from public.request_trip(guest,driver,'Guest','Start','Finish')) <> reservation
    then raise exception 'duplicate guest retry'; end if;
  if (select trip_id from public.get_customer_last_trip(guest)) <> reservation
    then raise exception 'guest cannot recover their reservation'; end if;
  if exists(select from public.get_customer_last_trip('guest_' || repeat('b',64)))
    then raise exception 'guest scope not isolated'; end if;
  if has_function_privilege(current_user,'public.get_trip_payment(bigint)','execute')
    then raise exception 'anonymous receipt permission'; end if;
end $$;

reset role;
update public."Trips" set created_at = now() - interval '25 hours' where customer_id like 'g2:%';
set local role anon;
do $$ begin
  if exists(select from public.get_customer_last_trip('guest_' || repeat('a',64)))
    then raise exception 'guest access did not expire'; end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
do $$
declare drive constant uuid := 'a1000000-0000-4000-8000-000000000001';
  passenger constant text := 'a1000000-0000-4000-8000-000000000002';
  t bigint;
begin
  select trip_id into strict t from public.request_trip(passenger,drive,'Customer','Pickup','Dropoff');
  perform set_config('taxi_mvp.trip',t::text,true);
  perform public.request_trip(passenger,drive,'Customer','Spot 2','Dropoff');
  perform public.request_trip(passenger,drive,'Customer','Spot 3','Dropoff');
  perform public.request_trip(passenger,drive,'Customer','Spot 4','Dropoff');
  begin
    perform public.request_trip(passenger,drive,'Customer','Spot 5','Dropoff');
    raise exception 'reservation quota not enforced';
  exception when sqlstate 'PT429' then null;
  end;
  if has_function_privilege(current_user,'public.begin_trip_checkout(bigint,uuid)','execute')
    then raise exception 'browser can call privileged checkout directly'; end if;
  begin
    perform public.transition_driver_trip(t,'completed',110);
    raise exception 'passenger could accept';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$
declare t bigint := current_setting('taxi_mvp.trip')::bigint; result public."Trips";
begin
  insert into public."Expenses"(owner_id,type,amount) values(auth.uid(),'fuel',15);
  insert into public.usersettings(owner_id,gas_unit_cost) values(auth.uid(),35);
  if not exists(select from public."Expenses" where owner_id=auth.uid() and amount=15)
    or not exists(select from public.usersettings where owner_id=auth.uid() and gas_unit_cost=35)
    then raise exception 'driver finances regression'; end if;
  insert into public."Trips"(owner_id,name,address,price) values(auth.uid(),'Manual','Street',10)
    returning * into result;
  if result.done <> 'pending' or result.customer_id is not null then raise exception 'manual trip changed'; end if;
  select * into strict result from public.transition_driver_trip(t,'completed',110);
  if result.price <> 110 or result.price_currency <> 'ARS' then raise exception 'quote not anchored'; end if;
  perform public.transition_driver_trip(t,'completed',110);
  begin
    perform public.transition_driver_trip(t,'cancelled');
    raise exception 'terminal transition accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    update public."Trips" set price=1 where id=t;
    raise exception 'direct price mutation allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role service_role;
do $$
declare t bigint := current_setting('taxi_mvp.trip')::bigint;
  passenger constant uuid := 'a1000000-0000-4000-8000-000000000002';
  payment record;
  result text;
begin
  select * into strict payment from public.begin_trip_checkout(t,passenger);
  if not payment.newly_created or payment.amount <> 110 then raise exception 'invalid checkout'; end if;
  if (select newly_created from public.begin_trip_checkout(t,passenger))
    then raise exception 'duplicate checkout'; end if;
  if exists(select from public.begin_trip_checkout(t,'a1000000-0000-4000-8000-000000000003'))
    then raise exception 'checkout disclosed to other account'; end if;
  perform public.store_trip_checkout(payment.intent_id,'https://sandbox.mercadopago.com.ar/test','test-pref');
  if (select checkout_url from public.begin_trip_checkout(t,passenger)) is distinct from 'https://sandbox.mercadopago.com.ar/test'
    then raise exception 'checkout URL was not reused'; end if;
  result := public.record_trip_payment(payment.intent_id,'mvp-fixture',110,'ARS','approved','2026-01-02T00:00:00Z',0);
  if result <> 'saved' then raise exception 'payment event not recorded'; end if;
  result := public.record_trip_payment(payment.intent_id,'mvp-fixture',110,'ARS','pending','2026-01-01T00:00:00Z',0);
  if result <> 'duplicate_or_old' then raise exception 'old provider event overwrote payment'; end if;
  result := public.record_trip_payment(payment.intent_id,'mvp-fixture',110,'ARS','approved','2026-01-02T00:00:00Z',0);
  if result <> 'duplicate_or_old' then raise exception 'duplicate provider event recorded'; end if;
  result := public.record_trip_payment(payment.intent_id,'mvp-fixture',110,'ARS','approved','2026-01-03T00:00:00Z',5);
  if result <> 'saved' then raise exception 'partial refund not recorded'; end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
do $$ declare t bigint := current_setting('taxi_mvp.trip')::bigint; begin
  if (select status from public.get_trip_payment(t)) is distinct from 'partially_refunded'
    then raise exception 'owner did not see reconciled refund'; end if;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
do $$ declare t bigint := current_setting('taxi_mvp.trip')::bigint; begin
  if exists(select from public.get_trip_payment(t)) then raise exception 'cross-account receipt access'; end if;
end $$;
reset role;
select set_config('taxi_mvp.intent',(select id::text from taxi_private.payment_intents
  where trip_id=current_setting('taxi_mvp.trip')::bigint),true);
set local role service_role;
do $$ declare result text; intent uuid := current_setting('taxi_mvp.intent')::uuid; begin
  result := public.record_trip_payment(intent,'mvp-mismatch',1,'USD','approved','2026-01-03T00:00:00Z',0);
  if result <> 'review' then raise exception 'amount/currency mismatch not isolated'; end if;
end $$;
reset role;
-- Operator inspection is privileged; app roles have no table grants.
do $$ begin
  if (select count(*) from taxi_private.payment_events where provider_payment_id='mvp-fixture') <> 2
    then raise exception 'invalid total of persisted events'; end if;
  if not (select needs_review from taxi_private.payment_intents where trip_id=current_setting('taxi_mvp.trip')::bigint)
    then raise exception 'invalid payment not flagged for review'; end if;
end $$;
rollback;
