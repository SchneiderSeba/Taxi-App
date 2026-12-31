import { createTelemetryHandler } from "./handler.ts";

// This endpoint uses its own explicit, constant-time checked capability. It
// never accepts a driver's/passenger's JWT or exposes the service-role key.
Deno.serve(createTelemetryHandler({ env: (key) => Deno.env.get(key) }));
