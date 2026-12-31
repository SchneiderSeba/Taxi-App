import { createHash, timingSafeEqual } from "node:crypto";

type Env = (key: string) => string | undefined;
type Deps = { env: Env; fetcher?: typeof fetch; now?: () => number };
const KEYS = ["active_trips", "pending_trip_requests", "available_drivers"] as const;
const TOKEN = /^[A-Za-z0-9_-]{32,256}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/;
const COMMIT = /^(?:[a-f0-9]{7,64}|unknown)$/;
const ROUTES = new Set(["/myadmin-telemetry", "/functions/v1/myadmin-telemetry"]);
const HEADERS = { "cache-control": "no-store", "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff" };
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();
const valid = (re: RegExp, value: string | undefined): value is string =>
  typeof value === "string" && !/[\r\n]/.test(value) && re.test(value);
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}
async function smallJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("empty");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) throw new Error("oversize");
      chunks.push(value);
    }
    const joined = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) { joined.set(chunk, at); at += chunk.byteLength; }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(joined));
  } finally { await reader.cancel().catch(() => undefined); }
}

export function createTelemetryHandler({ env, fetcher = fetch, now = Date.now }: Deps) {
  // Deno Edge workers are ephemeral. This UUID identifies only this isolate;
  // no process counters or cross-isolate uptime are exported.
  const instanceId = crypto.randomUUID();
  let last: { payload: object; readAt: number } | null = null;
  let inFlight: Promise<object> | null = null;

  async function snapshot(base: string, key: string, interval: number) {
    const start = now();
    const response = await fetcher(new URL("/rest/v1/rpc/myadmin_telemetry_snapshot", base), {
      method: "POST",
      headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json" },
      body: "{}", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) { await response.body?.cancel().catch(() => undefined); throw new Error("database"); }
    const data = await smallJson(response);
    if (!object(data) || Object.keys(data).length !== 2 || !object(data.metrics) ||
        Object.keys(data.metrics).length !== KEYS.length || typeof data.captured_at !== "string" ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(data.captured_at)) throw new Error("shape");
    const timestamp = new Date(data.captured_at);
    if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== data.captured_at ||
        timestamp.getTime() < start - 60_000 || timestamp.getTime() > now() + 60_000) throw new Error("timestamp");
    const metrics: Record<string, number> = {};
    for (const key of KEYS) {
      const n = data.metrics[key];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > 100000) throw new Error("metric");
      metrics[key] = n;
    }
    const version = env("MYADMIN_TELEMETRY_VERSION"), commit = env("MYADMIN_TELEMETRY_COMMIT");
    const payload = {
      schema_version: 1, batch_id: crypto.randomUUID(), captured_at: data.captured_at,
      application: "taxi-app", service: "backend", environment: env("MYADMIN_TELEMETRY_ENV"),
      version: valid(VERSION, version) ? version : "unknown",
      commit: valid(COMMIT, commit) ? commit : "unknown",
      interval_seconds: interval, counter_mode: "cumulative", instance_id: instanceId,
      metrics, dependencies: { supabase: "up" },
    };
    last = { payload, readAt: now() };
    return payload;
  }

  return async (request: Request): Promise<Response> => {
    const token = env("MYADMIN_TELEMETRY_READ_TOKEN");
    const environment = env("MYADMIN_TELEMETRY_ENV");
    const interval = Number(env("MYADMIN_TELEMETRY_INTERVAL_SECONDS") ?? "60");
    const url = new URL(request.url);
    if (!ROUTES.has(url.pathname) || url.search || url.hash ||
        env("MYADMIN_TELEMETRY_ENABLED") !== "true" || !valid(TOKEN, token) ||
        !["production", "staging", "development"].includes(environment ?? "") ||
        !Number.isInteger(interval) || interval < 30 || interval > 3600) return reply(404, { error: "not_found" });
    if (request.method !== "GET") return reply(405, { error: "method_not_allowed" });
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ") || !valid(TOKEN, authorization.slice(7)) ||
        !timingSafeEqual(digest(token), digest(authorization.slice(7)))) return reply(401, { error: "unauthorized" });
    const base = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
    // Disallow telemetry credentials coinciding with privileged backend keys.
    if (!base || !key || timingSafeEqual(digest(token), digest(key))) return reply(503, { error: "unavailable" });
    try {
      // Only a short per-isolate duplicate cache; it preserves capture time and
      // batch ID. Requests cannot force refresh or reset counters.
      const current = now();
      if (last && current >= last.readAt && current - last.readAt < 5000) return reply(200, last.payload);
      if (!inFlight) inFlight = snapshot(base, key, interval).finally(() => { inFlight = null; });
      return reply(200, await inFlight);
    } catch {
      return reply(503, { error: "unavailable" });
    }
  };
}
