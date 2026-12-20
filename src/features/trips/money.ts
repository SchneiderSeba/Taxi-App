// The current DB contract only verifies ARS. Never infer a currency for legacy records.
export const tripCurrency = 'ARS' as const;
export type VerifiedCurrency = typeof tripCurrency;

export function formatTripAmount(amount: number, currency?: string | null) {
  if (currency !== tripCurrency) return `${amount} ${currency ?? '(moneda no verificada)'}`;
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);
}
