-- Staging-style fixture: approved identity is provisioned by an administrator,
-- the authenticated app role cannot provision itself, and sees only its own profile.
begin;
insert into auth.users(id,email) values
 ('a3000000-0000-4000-8000-000000000001','approved-driver@example.test'),
 ('a3000000-0000-4000-8000-000000000002','passenger@example.test');
insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate",available)
values ('a3000000-0000-4000-8000-000000000001','Approved driver','approved-driver@example.test','Taxi','APPROVED',false);

set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000002',true);
do $$begin
  if exists(select from public."UsersProfile") then
    raise exception 'unapproved user can see a private driver profile';
  end if;
  begin
    insert into public."UsersProfile"(owner_id,username,email,"carModel","carPlate")
    values(auth.uid(),'Unapproved','passenger@example.test','Taxi','UNAPPROVED');
    raise exception 'passenger self-registered a driver profile';
  exception when insufficient_privilege then null;
  end;
end$$;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);
do $$begin
  if not exists(select from public."UsersProfile" where owner_id=auth.uid() and not available) then
    raise exception 'approved driver profile not resolved';
  end if;
end$$;
-- Existing settings entity has unique ownership and private RLS.
insert into public.usersettings(owner_id) values(auth.uid()) on conflict(owner_id) do nothing;
update public.usersettings set gas_unit_cost=987 where owner_id=auth.uid();
insert into public.usersettings(owner_id) values(auth.uid()) on conflict(owner_id) do nothing;
do $$begin
  if (select gas_unit_cost from public.usersettings where owner_id=auth.uid()) <> 987 then
    raise exception 'default initialization replaced saved configuration';
  end if;
end$$;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000002',true);
do $$begin
  if exists(select from public.usersettings) then
    raise exception 'second account can see first account settings';
  end if;
  begin
    insert into public.usersettings(owner_id,gas_unit_cost)
    values('a3000000-0000-4000-8000-000000000001',999);
    raise exception 'second account can write first account settings';
  exception when insufficient_privilege then null;
  end;
end$$;
rollback;
