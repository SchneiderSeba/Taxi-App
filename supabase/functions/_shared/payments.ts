const utf8 = new TextEncoder();
const ARS_CHECKOUT_HOSTS = new Set(['www.mercadopago.com.ar', 'sandbox.mercadopago.com.ar']);

export function secureCheckoutUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.port === '' && !url.username && !url.password &&
      ARS_CHECKOUT_HOSTS.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export function parseProviderPayment(value: unknown, id: string, collectorId: string, liveMode: boolean) {
  if (!value || typeof value !== 'object') return null;
  const p = value as Record<string, unknown>;
  if (String(p.id) !== id || String(p.collector_id) !== collectorId || p.live_mode !== liveMode ||
    typeof p.external_reference !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.external_reference) ||
    !p.metadata || typeof p.metadata !== 'object' ||
    (p.metadata as Record<string, unknown>).taxi_intent_id !== p.external_reference ||
    typeof p.transaction_amount !== 'number' || !Number.isFinite(p.transaction_amount) ||
    typeof p.currency_id !== 'string' || typeof p.status !== 'string' ||
    typeof p.date_last_updated !== 'string' || !Number.isFinite(Date.parse(p.date_last_updated)) ||
    (p.transaction_amount_refunded != null && typeof p.transaction_amount_refunded !== 'number')) return null;
  return {
    p_intent: p.external_reference, p_id: id, p_amount: p.transaction_amount,
    p_currency: p.currency_id, p_status: p.status, p_updated: p.date_last_updated,
    p_refunded: p.transaction_amount_refunded ?? 0,
  };
}

export async function verifyPaymentNotification(request: Request, secret: string, now = Date.now()) {
  const url = new URL(request.url);
  const ids = url.searchParams.getAll('data.id');
  const id = ids[0];
  const requestId = request.headers.get('x-request-id');
  const signature = request.headers.get('x-signature');
  if (ids.length !== 1 || !/^\d{1,24}$/.test(id) || !requestId ||
    !/^[A-Za-z0-9._-]{1,128}$/.test(requestId) || !secret || !signature || signature.length > 512) return null;
  const fields = signature.split(',').map(part => part.trim());
  const timestamps = fields.filter(part => part.startsWith('ts='));
  const signatures = fields.filter(part => part.startsWith('v1='));
  if (timestamps.length !== 1 || signatures.length !== 1) return null;
  const ts = timestamps[0].slice(3);
  const hex = signatures[0].slice(3);
  if (!/^(\d{10}|\d{13})$/.test(ts) || !/^[a-f0-9]{64}$/i.test(hex)) return null;
  // Providers can send either seconds or milliseconds. Allow legitimate retries but not future-dated signatures.
  const millis = Number(ts) * (ts.length === 10 ? 1000 : 1);
  if (millis > now + 5 * 60_000 || millis < now - 7 * 24 * 60 * 60_000) return null;
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = Uint8Array.from(hex.match(/../g)!, value => Number.parseInt(value, 16));
  const ok = await crypto.subtle.verify('HMAC', key, bytes, utf8.encode(`id:${id};request-id:${requestId};ts:${ts};`));
  return ok ? id : null;
}
