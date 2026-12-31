-- Service-only aggregate gauges, derived from one PostgreSQL MVCC snapshot.
-- No data mutation, no payment or location access. Bound each count at 100001
-- and refuse an incomplete aggregate instead of returning a fabricated count.
create index taxi_telemetry_available_driver_idx on public."UsersProfile"(available) where available;
create function public.myadmin_telemetry_snapshot() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  active_count bigint;
  pending_count bigint;
  available_count bigint;
begin
  select count(*) into active_count from (
    select 1 from public."Trips"
      where status in ('accepted','en_route','arrived','in_progress') limit 100001
  ) t;
  select count(*) into pending_count from (
    select 1 from public."Trips"
      where status = 'requested' and customer_id is not null
        and (expires_at is null or expires_at > statement_timestamp()) limit 100001
  ) t;
  select count(*) into available_count from (
    select 1 from public."UsersProfile" where available limit 100001
  ) d;
  if greatest(active_count, pending_count, available_count) > 100000 then
    raise sqlstate '54000' using message = 'Telemetry capacity exceeded';
  end if;
  return jsonb_build_object(
    'captured_at', to_char(statement_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'metrics', jsonb_build_object('active_trips', active_count,
      'pending_trip_requests', pending_count, 'available_drivers', available_count)
  );
end $$;
revoke all on function public.myadmin_telemetry_snapshot() from public, anon, authenticated;
grant execute on function public.myadmin_telemetry_snapshot() to service_role;
-- The INVOKER needs only the columns actually queried. The existing roles and
-- table RLS policies are not changed; never enable this RPC for browser roles.
grant select(status, customer_id, expires_at) on public."Trips" to service_role;
grant select(available) on public."UsersProfile" to service_role;
