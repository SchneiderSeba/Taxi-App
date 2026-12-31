begin;
do $$
begin
  if has_function_privilege('anon','public.myadmin_telemetry_snapshot()','EXECUTE')
    or has_function_privilege('authenticated','public.myadmin_telemetry_snapshot()','EXECUTE')
    or not has_function_privilege('service_role','public.myadmin_telemetry_snapshot()','EXECUTE') then
    raise exception 'Unexpected telemetry grants';
  end if;
end $$;

insert into auth.users(id,email) values
 ('50000000-0000-4000-8000-000000000001','telemetry-one@example.invalid'),
 ('50000000-0000-4000-8000-000000000002','telemetry-two@example.invalid');
insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate",available) values
 ('50000000-0000-4000-8000-000000000001','Test one','telemetry-one@example.invalid','Synthetic','TST-A',true),
 ('50000000-0000-4000-8000-000000000002','Test two','telemetry-two@example.invalid','Synthetic','TST-B',false);
insert into public."Trips"(owner_id,customer_id,name,done,status,expires_at) values
 ('50000000-0000-4000-8000-000000000001','guest-a','Synthetic A','pending','accepted',now()+interval '10 minutes'),
 ('50000000-0000-4000-8000-000000000002','guest-b','Synthetic B','pending','requested',now()+interval '10 minutes'),
 ('50000000-0000-4000-8000-000000000002','guest-c','Synthetic C','pending','requested',now()-interval '10 minutes'),
 ('50000000-0000-4000-8000-000000000002',null,'Synthetic manual','pending','requested',null);

set local role service_role;
do $$
declare result jsonb;
begin
  select public.myadmin_telemetry_snapshot() into result;
  if result->'metrics' <> '{"active_trips":1,"pending_trip_requests":1,"available_drivers":1}'::jsonb
    or not result ? 'captured_at' or (select count(*) from jsonb_object_keys(result)) <> 2 then
    raise exception 'Unexpected telemetry snapshot: %', result;
  end if;
end $$;
reset role;
rollback;
