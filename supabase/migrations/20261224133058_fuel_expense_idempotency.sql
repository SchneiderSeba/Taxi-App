-- Additive: old records and older clients do not need a request ID.
alter table public."Expenses" add column if not exists request_id uuid;
create unique index if not exists expenses_owner_request_id_unique_idx
  on public."Expenses"(owner_id,request_id);

-- Serialize requests for a single owner and intent; the unique index enforces
-- integrity even for simultaneous retries. RLS stays in force.
create function public.taxi_register_fuel_expense(
  p_owner uuid,p_request uuid,p_day date,p_amount numeric)
returns setof public."Expenses"
language plpgsql volatile security invoker set search_path = '' as $$
declare
  saved public."Expenses"%rowtype;
  configured numeric;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Fuel account does not match' using errcode = '42501';
  end if;
  if p_request is null or p_day is null or not isfinite(p_day) or p_amount is null
     or p_amount < 0 or p_amount > 9999999999.99
     or p_day > (statement_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'fuel_intent_rejected' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text || '/' || p_request::text,0));
  select e.* into saved from public."Expenses" e
    where e.owner_id=p_owner and e.request_id=p_request;
  if not found then
    -- First registration must match the driver's confirmed database settings,
    -- not the browser cache. Legacy null cost uses the existing DB default.
    select coalesce(s.gas_unit_cost,50) into configured
      from public.usersettings s where s.owner_id=p_owner;
    if not found or configured < 0 or configured > 9999999999.99
       or round(configured,2) is distinct from round(p_amount,2) then
      raise exception 'fuel_intent_rejected' using errcode = '22023';
    end if;
    insert into public."Expenses"(owner_id,request_id,date,type,amount)
      values(p_owner,p_request,p_day,'gas',round(configured,2))
      on conflict (owner_id,request_id) do nothing returning * into saved;
    if not found then
      select e.* into saved from public."Expenses" e
        where e.owner_id=p_owner and e.request_id=p_request;
    end if;
  end if;
  if saved.id is null or saved.type is distinct from 'gas'
     or saved.date is distinct from p_day
     or saved.amount is distinct from round(p_amount,2) then
    raise exception 'fuel_intent_conflict' using errcode = '23505';
  end if;
  return next saved;
end $$;

revoke all on function public.taxi_register_fuel_expense(uuid,uuid,date,numeric) from public, anon, authenticated;
grant execute on function public.taxi_register_fuel_expense(uuid,uuid,date,numeric) to authenticated;
notify pgrst,'reload schema';
