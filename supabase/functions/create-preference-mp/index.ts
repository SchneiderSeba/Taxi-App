import { createClient } from 'npm:@supabase/supabase-js@2.84.0';
import { secureCheckoutUrl } from '../_shared/payments.ts';

Deno.serve(async (request) => {
  const configuredOrigin = Deno.env.get('APP_URL');
  let origin: string;
  try {
    origin = new URL(configuredOrigin ?? '').origin;
  } catch {
    return new Response('Checkout unavailable', { status: 503 });
  }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const json = (body: object, status = 200) => Response.json(body, { status, headers });

  const requestedOrigin = request.headers.get('Origin');
  if (requestedOrigin && requestedOrigin !== origin) return json({ error: 'Origen no permitido' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const bearer = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer) return json({ error: 'Inicia sesión para pagar' }, 401);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const mpToken = Deno.env.get('MP_ACCESS_TOKEN');
  const mode = Deno.env.get('MP_MODE');
  if (Deno.env.get('MP_CHECKOUT_ENABLED') !== 'true' || !supabaseUrl || !serviceKey || !mpToken ||
      (mode !== 'test' && mode !== 'live') || !Deno.env.get('MP_WEBHOOK_SECRET') || !Deno.env.get('MP_COLLECTOR_ID')) {
    return json({ error: 'Los pagos en línea todavía no están habilitados' }, 503);
  }

  try {
    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    // Gateway JWT verification is disabled for compatibility with both signing-key modes.
    // Always validate the caller against Supabase Auth before using the privileged DB client.
    const { data: { user }, error: authError } = await supabase.auth.getUser(bearer);
    if (authError || !user || user.is_anonymous) return json({ error: 'Inicia sesión para pagar' }, 401);
    const raw = await request.text();
    if (raw.length > 1024) return json({ error: 'Solicitud inválida' }, 400);
    let tripId: unknown;
    try { tripId = JSON.parse(raw)?.trip_id; } catch { return json({ error: 'Solicitud inválida' }, 400); }
    if (typeof tripId !== 'number' || !Number.isSafeInteger(tripId) || tripId < 1)
      return json({ error: 'Solicitud inválida' }, 400);

    const { data: intent, error } = await supabase.rpc('begin_trip_checkout', {
      p_trip_id: tripId, p_customer: user.id,
    }).maybeSingle<{ intent_id: string; amount: number; currency: string; checkout_url: string | null; newly_created: boolean }>();
    if (error?.code === 'PT429') return json({ error: 'Demasiados intentos. Espera unos minutos.' }, 429);
    if (error) return json({ error: 'No pudimos consultar el pago' }, 502);
    if (!intent) return json({ error: 'No hay un cobro disponible para este viaje' }, 409);
    if (!intent.newly_created) {
      const url = secureCheckoutUrl(intent.checkout_url);
      return url ? json({ init_point: url }) : json({ error: 'El cobro está en verificación. No vuelvas a pagar.' }, 409);
    }

    const returnUrl = new URL('/payment', origin);
    returnUrl.searchParams.set('trip', String(tripId));
    const prefResponse = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${mpToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        items: [{ title: 'Viaje en taxi', quantity: 1, unit_price: intent.amount, currency_id: intent.currency }],
        external_reference: intent.intent_id,
        metadata: { taxi_intent_id: intent.intent_id },
        back_urls: { success: returnUrl.href, failure: returnUrl.href, pending: returnUrl.href },
        notification_url: `${supabaseUrl}/functions/v1/mp-webhook?source_news=webhooks`,
        auto_return: 'approved',
      }),
    });
    if (!prefResponse.ok) {
      console.warn('checkout_provider_response', { status: prefResponse.status });
      return json({ error: 'No pudimos confirmar el inicio del cobro. No se generará otro automáticamente.' }, 502);
    }
    const preference = await prefResponse.json();
    const checkout = secureCheckoutUrl(mode === 'test' ? preference.sandbox_init_point : preference.init_point);
    if (!checkout || typeof preference.id !== 'string' || !preference.id || preference.id.length > 160)
      return json({ error: 'No pudimos verificar el enlace de pago' }, 502);
    const saved = await supabase.rpc('store_trip_checkout', {
      p_intent: intent.intent_id, p_url: checkout, p_preference: preference.id,
    });
    return saved.error ? json({ error: 'El cobro requiere revisión. No vuelvas a pagar.' }, 502) : json({ init_point: checkout });
  } catch {
    console.warn('checkout_unavailable');
    return json({ error: 'No pudimos iniciar el cobro. Comprueba el estado antes de reintentar.' }, 502);
  }
});
