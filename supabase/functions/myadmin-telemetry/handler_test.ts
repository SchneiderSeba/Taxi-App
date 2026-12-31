import test from "node:test";
import assert from "node:assert/strict";
import { createTelemetryHandler } from "./handler.ts";

const TOKEN = "synthetic-telemetry-only-token-0123456789";
const ENV: Record<string, string> = {
  MYADMIN_TELEMETRY_ENABLED: "true", MYADMIN_TELEMETRY_ENV: "production",
  MYADMIN_TELEMETRY_READ_TOKEN: TOKEN, SUPABASE_URL: "https://supabase.example.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "synthetic-exclusive-server-key",
};
const initial = Date.parse("2026-12-30T12:00:00.000Z");
const base = "https://supabase.example.invalid/functions/v1/myadmin-telemetry";
const metrics = { active_trips: 3, pending_trip_requests: 1, available_drivers: 4 };
const snapshot = () => ({ captured_at: new Date(initial).toISOString(), metrics });
const request = (token = TOKEN, method = "GET", url = base) =>
  new Request(url, { method, headers: { authorization: "Bearer " + token } });
function build(overrides: Record<string,string> = {}, responder?: () => Response | Promise<Response>) {
  let calls = 0, time = initial;
  const config = { ...ENV, ...overrides };
  const handler = createTelemetryHandler({
    env: (k) => config[k],
    now: () => time,
    fetcher: (async (url, opts) => {
      calls++;
      assert.equal(String(url), "https://supabase.example.invalid/rest/v1/rpc/myadmin_telemetry_snapshot");
      assert.equal(opts?.method, "POST");
      assert.equal(opts?.redirect, "error");
      assert.equal((opts?.headers as Record<string,string>).authorization, "Bearer " + ENV.SUPABASE_SERVICE_ROLE_KEY);
      return responder ? responder() : Response.json(snapshot());
    }) as typeof fetch,
  });
  return { handler, calls: () => calls, advance: (ms: number) => { time += ms; } };
}

test("disabled or missing configuration fails closed, no database calls", async () => {
  for (const config of [{MYADMIN_TELEMETRY_ENABLED:"false"},{MYADMIN_TELEMETRY_READ_TOKEN:""},
    {MYADMIN_TELEMETRY_ENV:""},{MYADMIN_TELEMETRY_INTERVAL_SECONDS:"1"}]) {
    const { handler, calls }=build(config);
    assert.equal((await handler(request())).status,404);
    assert.equal(calls(),0);
  }
});
test("method, path, query and bearer validation occur before database access", async () => {
  const {handler,calls}=build();
  assert.equal((await handler(request("wrong"))).status,401);
  assert.equal((await handler(request(TOKEN,"POST"))).status,405);
  assert.equal((await handler(request(TOKEN,"GET",base+"?debug=1"))).status,404);
  assert.equal((await handler(request(TOKEN,"GET",base+"/secret"))).status,404);
  assert.equal(calls(),0);
});
test("successful snapshot returns only three gauges and safe collector metadata", async () => {
  const {handler,calls}=build();
  const response=await handler(request());
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  const body=await response.json();
  assert.equal(body.application,"taxi-app");
  assert.equal(body.service,"backend");
  assert.equal(body.environment,"production");
  assert.equal(body.schema_version,1);
  assert.equal(body.counter_mode,"cumulative");
  assert.match(body.instance_id,/^[0-9a-f-]{36}$/);
  assert.match(body.batch_id,/^[0-9a-f-]{36}$/);
  assert.equal(body.captured_at,snapshot().captured_at);
  assert.deepEqual(body.metrics,metrics);
  assert.deepEqual(body.dependencies,{supabase:"up"});
  assert.ok(!JSON.stringify(body).includes(TOKEN));
  assert.ok(!JSON.stringify(body).includes(ENV.SUPABASE_SERVICE_ROLE_KEY));
  assert.equal(calls(),1);
});
test("parallel polls deduplicate database read; short cache preserves timestamp and batch ID", async () => {
  const {handler,calls,advance}=build({},async()=>{
    await new Promise(resolve=>setTimeout(resolve,20));
    return Response.json(snapshot());
  });
  const a=await Promise.all([handler(request()),handler(request())]);
  const [first,second]=await Promise.all(a.map(r=>r.json()));
  assert.deepEqual(first,second);
  assert.equal(calls(),1);
  const cached=await (await handler(request())).json();
  assert.equal(cached.batch_id,first.batch_id);
  advance(5001);
  const next=await (await handler(request())).json();
  assert.notEqual(next.batch_id,first.batch_id);
  assert.equal(next.instance_id,first.instance_id);
  assert.equal(calls(),2);
});
test("failure, extra keys, invalid gauges and oversized response are never fabricated as zero",async()=>{
  for(const responder of [
    ()=>new Response("database-private-details",{status:500}),
    ()=>Response.json({...snapshot(),internal:"secret"}),
    ()=>Response.json({...snapshot(),metrics:{...metrics,active_trips:-1}}),
    ()=>Response.json({...snapshot(),metrics:{...metrics,active_trips:100001}}),
    ()=>Response.json({...snapshot(),metrics:{...metrics,customer:"name"}}),
    ()=>new Response(" ".repeat(2049)),
  ]) {
    const {handler}=build({},responder);
    const response=await handler(request());
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:"unavailable"});
  }
});
test("an expired cached capture is never reused on a failed new request",async()=>{
  let count=0;
  const {handler,advance}=build({},()=>++count===1?Response.json(snapshot()):new Response("",{status:500}));
  assert.equal((await handler(request())).status,200);
  advance(6000);
  assert.equal((await handler(request())).status,503);
});
