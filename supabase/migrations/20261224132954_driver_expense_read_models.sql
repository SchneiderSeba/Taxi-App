-- Additive read model: exact numeric aggregation and bounded keyset history,
-- using the caller's existing RLS privileges. Old clients remain compatible.
create index if not exists expenses_owner_date_id_idx
  on public."Expenses"(owner_id, date desc, id desc);

create function public.taxi_expense_totals(
  p_owner uuid, p_from date, p_to date, p_type text default null)
returns table(expense_count bigint, expense_total numeric)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Expense account does not match' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 370 then
    raise exception 'Invalid expense date range' using errcode = '22023';
  end if;
  -- Older installations may contain incomplete rows. Do not silently report
  -- a lower total when an expense cannot be assigned a date, amount or type.
  if exists (
    select from public."Expenses" e where e.owner_id = p_owner
      and (e.date is null or (e.date between p_from and p_to
        and (e.type is null or ((p_type is null or e.type = p_type) and e.amount is null))))
  ) then raise exception 'Incomplete expense records' using errcode = '22000'; end if;
  return query select count(*), coalesce(sum(e.amount), 0)
    from public."Expenses" e where e.owner_id = p_owner
      and e.date between p_from and p_to and (p_type is null or e.type = p_type);
end $$;

create function public.taxi_expense_page(
  p_owner uuid, p_from date, p_to date, p_type text default null,
  p_before_date date default null, p_before_id bigint default null)
returns setof public."Expenses"
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Expense account does not match' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 370
     or (p_before_date is null) <> (p_before_id is null) then
    raise exception 'Invalid expense date range or cursor' using errcode = '22023';
  end if;
  return query select e.* from public."Expenses" e
    where e.owner_id = p_owner and e.date between p_from and p_to
      and (p_type is null or e.type = p_type)
      and (p_before_date is null or (e.date, e.id) < (p_before_date, p_before_id))
    order by e.date desc, e.id desc limit 26;
end $$;

revoke all on function public.taxi_expense_totals(uuid,date,date,text) from public, anon, authenticated;
grant execute on function public.taxi_expense_totals(uuid,date,date,text) to authenticated;
revoke all on function public.taxi_expense_page(uuid,date,date,text,date,bigint) from public, anon, authenticated;
grant execute on function public.taxi_expense_page(uuid,date,date,text,date,bigint) to authenticated;
notify pgrst,'reload schema';
