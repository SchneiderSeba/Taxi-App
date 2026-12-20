import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ThemeButton } from '../shared/ui/ThemeButton';
import { useAuth } from '../features/auth/useAuth';
import { getPaymentResult, type PaymentResult } from '../features/payments/payment.service';

const labels: Record<string, string> = {
  approved: 'Pago aprobado', pending: 'Pago pendiente', in_process: 'Pago pendiente',
  authorized: 'Pago autorizado, pendiente de confirmación', rejected: 'Pago rechazado',
  cancelled: 'Pago cancelado', refunded: 'Pago reembolsado', partially_refunded: 'Pago reembolsado parcialmente',
  charged_back: 'Pago con contracargo', in_mediation: 'Pago en disputa', review: 'Pago en revisión',
};

export const Payment = () => {
  const [search] = useSearchParams();
  const rawTrip = search.get('trip');
  const tripId = rawTrip && /^[1-9]\d{0,15}$/.test(rawTrip) && Number.isSafeInteger(Number(rawTrip)) ? Number(rawTrip) : null;
  const { accountType, isInitializing, user } = useAuth();
  const scope = !isInitializing && accountType === 'customer' && user && tripId ? `${user.id}:${tripId}` : null;
  const [refresh, setRefresh] = useState(0);
  const [snapshot, setSnapshot] = useState<{ scope: string; version: number; result: PaymentResult | null; failed?: boolean } | null>(null);
  const visible = snapshot?.scope === scope && snapshot?.version === refresh ? snapshot : null;

  useEffect(() => {
    if (!scope || !tripId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    async function check(id: number, currentScope: string) {
      try {
        const result = await getPaymentResult(id);
        if (!active) return;
        setSnapshot({ scope: currentScope, version: refresh, result });
        if (['verifying','pending','in_process','authorized'].includes(result?.status ?? '') && ++checks < 8)
          timer = setTimeout(() => { void check(id, currentScope); }, 3000);
      } catch {
        if (active) setSnapshot({ scope: currentScope, version: refresh, result: null, failed: true });
      }
    }
    void check(tripId, scope);
    return () => { active = false; clearTimeout(timer); };
  }, [scope, tripId, refresh]);

  const result = visible?.result;
  const message = isInitializing ? 'Restaurando tu sesión…'
    : !tripId ? 'Abre el estado del pago desde tu reserva.'
    : !scope ? 'Inicia sesión con la cuenta que solicitó el viaje.'
    : visible?.failed ? 'No pudimos verificar el pago. No vuelvas a pagar hasta consultar su estado.'
    : visible && !result ? 'No hay un pago disponible para esta cuenta y reserva.'
    : labels[result?.status ?? ''] ?? 'Verificando el pago…';
  const verifying = !!scope && !visible?.failed && (!visible || ['verifying', 'pending', 'in_process', 'authorized', 'review'].includes(result?.status ?? ''));
  const money = (amount: number) => new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', currencyDisplay: 'code',
  }).format(amount);

  return (
    <main className="ui-page min-h-screen px-4 py-6 sm:py-10">
      <section className="ui-panel mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-2"><h1 className="ui-title">Resultado del pago</h1><ThemeButton /></header>
        <p role="status" className="ui-notice" data-tone={visible?.failed ? 'danger' : result?.status === 'approved' ? 'success' : verifying ? 'warning' : 'neutral'}>{message}</p>
        {verifying && <p className="ui-muted text-sm">No hagas otro pago. Podés volver a consultar el estado desde esta pantalla.</p>}
        {result && <p>Importe de la reserva: {money(result.amount)}.</p>}
        {result && result.refunded_amount > 0 && <p>Importe reembolsado: {money(result.refunded_amount)}.</p>}
        <div className="flex flex-wrap gap-4">
          {scope && <button className="ui-button" type="button" onClick={() => setRefresh(previous => previous + 1)}>Volver a consultar</button>}
          {!isInitializing && !user && tripId && <Link className="ui-button" to="/customer/login">Iniciar sesión</Link>}
          <Link className="ui-button" to="/customer">Volver a mis solicitudes</Link>
        </div>
      </section>
    </main>
  );
};
