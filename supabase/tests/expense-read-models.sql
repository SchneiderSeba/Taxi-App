begin;
insert into auth.users(id,email) values
 ('a4000000-0000-4000-8000-000000000001','expense-a@example.test'),
 ('a4000000-0000-4000-8000-000000000002','expense-b@example.test');
insert into public."Expenses" (owner_id,type,amount,date)
select 'a4000000-0000-4000-8000-000000000001','gas',1.23,'2026-04-04'::date
from generate_series(1,1100);
insert into public."Expenses" (owner_id,type,amount,date) values
 ('a4000000-0000-4000-8000-000000000001','other',10,'2026-04-03'),
 ('a4000000-0000-4000-8000-000000000001','other',20,'2026-04-05'),
 ('a4000000-0000-4000-8000-000000000001','gas',999,'2026-04-06'),
 ('a4000000-0000-4000-8000-000000000002','gas',777,'2026-04-04');
set local role authenticated;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
do $$
declare
  total record;
  last_date date;
  last_id bigint;
  page_count integer;
  loaded integer := 0;
  seen bigint[] := array[]::bigint[];
  item record;
begin
  select * into total from public.taxi_expense_totals(auth.uid(),'2026-04-03','2026-04-05');
  if total.expense_count <> 1102 or total.expense_total <> 1383 then raise exception 'Incorrect complete range %', total; end if;
  select * into total from public.taxi_expense_totals(auth.uid(),'2026-04-04','2026-04-04','gas');
  if total.expense_count <> 1100 or total.expense_total <> 1353 then raise exception 'Incorrect operational day %', total; end if;
  select * into total from public.taxi_expense_totals(auth.uid(),'2026-04-01','2026-04-02');
  if total.expense_count <> 0 or total.expense_total <> 0 then raise exception 'Incorrect explicit zero'; end if;
  loop
    page_count := 0;
    for item in select * from public.taxi_expense_page(auth.uid(),'2026-04-03','2026-04-05',null,last_date,last_id) loop
      page_count := page_count + 1;
      exit when page_count > 25;
      if item.id = any(seen) or item.owner_id <> auth.uid() then raise exception 'Duplicate or foreign row'; end if;
      seen := array_append(seen,item.id);
      if last_date is not null and (item.date,item.id) >= (last_date,last_id) then raise exception 'Unstable cursor'; end if;
      last_date := item.date;
      last_id := item.id;
      loaded := loaded+1;
    end loop;
    exit when page_count < 26;
  end loop;
  if loaded <> 1102 then raise exception 'Pagination missed rows: %',loaded; end if;
  begin
    perform public.taxi_expense_totals('a4000000-0000-4000-8000-000000000002','2026-04-03','2026-04-05');
    raise exception 'Foreign totals permitted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.taxi_expense_page('a4000000-0000-4000-8000-000000000002','2026-04-03','2026-04-05');
    raise exception 'Foreign history permitted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.taxi_expense_totals(auth.uid(),'2026-04-05','2026-04-03');
    raise exception 'Invalid range permitted';
  exception when invalid_parameter_value then null; end;
end$$;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000002',true);
do $$begin
  if (select expense_total from public.taxi_expense_totals(auth.uid(),'2026-04-03','2026-04-05')) <> 777
    then raise exception 'Wrong owner totals'; end if;
end$$;
set local role anon;
do $$begin
  if has_function_privilege('public.taxi_expense_totals(uuid,date,date,text)','execute') or
     has_function_privilege('public.taxi_expense_page(uuid,date,date,text,date,bigint)','execute')
    then raise exception 'Anonymous read access'; end if;
end$$;
rollback;
