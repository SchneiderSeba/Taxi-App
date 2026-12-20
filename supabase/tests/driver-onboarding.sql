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
rollback;
