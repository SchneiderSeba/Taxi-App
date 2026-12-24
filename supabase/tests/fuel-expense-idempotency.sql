begin;
insert into auth.users(id,email) values
 ('a5000000-0000-4000-8000-000000000001','fuel-a@example.test'),
 ('a5000000-0000-4000-8000-000000000002','fuel-b@example.test');
insert into public.usersettings(owner_id,gas_unit_cost) values
 ('a5000000-0000-4000-8000-000000000001',75),
 ('a5000000-0000-4000-8000-000000000002',95);
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
do $$
declare first_id bigint; replay_id bigint; second_id bigint; total record;
begin
  select id into first_id from public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000001','2026-03-01',75);
  update public.usersettings set gas_unit_cost=90 where owner_id=auth.uid();
  select id into replay_id from public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000001','2026-03-01',75);
  if first_id is null or first_id is distinct from replay_id then raise exception 'Retry changed the record'; end if;
  begin
    perform public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000001','2026-03-01',90);
    raise exception 'Changed amount reused UUID';
  exception when unique_violation then null; end;
  begin
    perform public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000001','2026-03-02',75);
    raise exception 'Changed date reused UUID';
  exception when unique_violation then null; end;
  begin
    perform public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000002','2026-03-01',75);
    raise exception 'New intent used old configured price';
  exception when invalid_parameter_value then null; end;
  select id into second_id from public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000002','2026-03-01',90);
  if second_id is null or first_id=second_id then raise exception 'Distinct intent not recorded'; end if;
  select * into total from public.taxi_expense_totals(auth.uid(),'2026-03-01','2026-03-01','gas');
  if total.expense_count <> 2 or total.expense_total <> 165 then raise exception 'Wrong fuel totals %',total; end if;
  begin
    perform public.taxi_register_fuel_expense('a5000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000001','2026-03-01',95);
    raise exception 'Foreign owner allowed';
  exception when insufficient_privilege then null; end;
  -- Old application versions can still insert a record without the new column.
  insert into public."Expenses"(owner_id,type,date,amount) values(auth.uid(),'gas','2026-03-01',90);
  if (select count(*) from public."Expenses" where request_id is null) <> 1 then raise exception 'Legacy compatibility broken'; end if;
end$$;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000002',true);
do $$begin
  perform public.taxi_register_fuel_expense(auth.uid(),'b5000000-0000-4000-8000-000000000001','2026-03-01',95);
  if (select count(*) from public."Expenses") <> 1 or
     (select expense_total from public.taxi_expense_totals(auth.uid(),'2026-03-01','2026-03-01')) <> 95
     then raise exception 'Owner isolation broken'; end if;
end$$;
set local role anon;
do $$begin
  if has_function_privilege('public.taxi_register_fuel_expense(uuid,uuid,date,numeric)','execute') then raise exception 'Anonymous write access'; end if;
end$$;
rollback;
