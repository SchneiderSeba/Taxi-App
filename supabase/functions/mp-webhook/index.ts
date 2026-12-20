import { createClient } from 'npm:@supabase/supabase-js@2.84.0';
import { parseProviderPayment, verifyPaymentNotification } from '../_shared/payments.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const secret = Deno.env.get('MP_WEBHOOK_SECRET');
  const collector = Deno.env.get('MP_COLLECTOR_ID');
  const mpToken = Deno.env.get('MP_ACCESS_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const mode = Deno.env.get('MP_MODE');
  if (!secret || !collector || !mpToken || !supabaseUrl || !serviceKey || (mode !== 'test' && mode !== 'live'))
    return new Response(null, { status: 503 });

  try {
    const paymentId = await verifyPaymentNotification(request, secret);
    if (!paymentId) return new Response(null, { status: 401 });
    const topic = new URL(request.url).searchParams.get('type');
    if (topic && topic !== 'payment') return new Response(null, { status: 204 });
    const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const payment = parseProviderPayment(await response.json(), paymentId, collector, mode === 'live');
    if (!payment) {
      console.warn('payment_unmatched_provider_payload');
      return new Response(null, { status: 204 });
    }
    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase.rpc('record_trip_payment', payment);
    if (error) return new Response(null, { status: 503 });
    if (data === 'review' || data === 'unmatched') console.warn('payment_needs_reconciliation', { outcome: data });
    return new Response(null, { status: 204 });
  } catch {
    console.warn('payment_verification_unavailable');
    return new Response(null, { status: 503 });
  }
});
