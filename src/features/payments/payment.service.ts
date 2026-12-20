import { clientSupaBase } from '../../supabase/client';

export type PaymentResult = { amount: number; status: string; currency: string; refunded_amount: number };

export async function createPaymentPreference(tripId: number): Promise<string> {
  const { data, error } = await clientSupaBase.functions.invoke('create-preference-mp', {
    body: { trip_id: tripId },
  });
  if (error) {
    const status = (error.context as Response | undefined)?.status;
    if (status === 503) throw new Error('Los pagos en línea todavía no están habilitados.');
    if (status === 401) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
    if (status === 409) throw new Error('No hay otro cobro disponible. Consulta el estado del pago.');
    if (status === 429) throw new Error('Demasiados intentos. Espera unos minutos.');
    throw new Error('No pudimos confirmar el inicio del pago. Consulta su estado antes de reintentar.');
  }
  try {
    if (typeof data?.init_point !== 'string') throw new Error();
    const url = new URL(data.init_point);
    if (url.protocol === 'https:' && url.port === '' && !url.username && !url.password &&
      ['www.mercadopago.com.ar', 'sandbox.mercadopago.com.ar'].includes(url.hostname)) return url.href;
  } catch { /* malformed response */ }
  throw new Error('No se recibió un enlace de pago válido.');
}

export async function getPaymentResult(tripId: number): Promise<PaymentResult | null> {
  const { data, error } = await clientSupaBase.rpc('get_trip_payment', { p_trip_id: tripId }).maybeSingle();
  if (error) throw error;
  return data;
}
