import { parseProviderPayment, secureCheckoutUrl, verifyPaymentNotification } from './payments.ts';

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`expected ${expected}, received ${actual}`);
}

Deno.test('a provider notification uses the documented signature and original identifier', async () => {
  const secret = 'local-test-only-secret';
  const now = 1760000000000;
  const ts = '1760000000';
  const requestId = 'synthetic-request-1';
  const paymentId = '90701';
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(`id:${paymentId};request-id:${requestId};ts:${ts};`));
  const signature = Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, '0')).join('');
  const headers = { 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${signature}` };
  const path = `https://fixture.invalid/mp-webhook?type=payment&data.id=${paymentId}`;
  equal(await verifyPaymentNotification(new Request(path, { headers }), secret, now), paymentId);
  equal(await verifyPaymentNotification(new Request(path, { headers }), 'different-secret', now), null);
  equal(await verifyPaymentNotification(new Request(path), secret, now), null);
  equal(await verifyPaymentNotification(new Request(path, { headers }), secret, now + 8 * 86400_000), null);
});

Deno.test('environment, collector and intent are required independently of provider status', () => {
  const reference = 'b1000000-0000-4000-8000-000000000001';
  const fixture = { id: 90701, collector_id: 400, live_mode: false, external_reference: reference,
    metadata: { taxi_intent_id: reference }, transaction_amount: 110, currency_id: 'ARS',
    status: 'approved', date_last_updated: '2026-01-02T00:00:00Z' };
  const parsed = parseProviderPayment(fixture, '90701', '400', false);
  equal(parsed?.p_intent, reference);
  equal(parsed?.p_amount, 110);
  equal(parseProviderPayment(fixture, '90701', '401', false), null);
  equal(parseProviderPayment(fixture, '90701', '400', true), null);
  equal(parseProviderPayment({ ...fixture, metadata: {} }, '90701', '400', false), null);
});

Deno.test('checkout URLs only redirect to verified Mercado Pago domains', () => {
  equal(secureCheckoutUrl('https://sandbox.mercadopago.com.ar/fixture'), 'https://sandbox.mercadopago.com.ar/fixture');
  equal(secureCheckoutUrl('https://www.mercadopago.com.ar/fixture'), 'https://www.mercadopago.com.ar/fixture');
  equal(secureCheckoutUrl('http://www.mercadopago.com.ar/fixture'), null);
  equal(secureCheckoutUrl('https://fixture.invalid/'), null);
});
