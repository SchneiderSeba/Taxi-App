import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RequestStatusCard } from './CustomerView';
import { MercadoPagoButton } from '../features/payments/components/MercadoPagoButton';
import { formatArs, formatTripTime, statusLabel } from '../features/trips/lifecycle';

const GoogleMainMap = lazy(() => import('./Maps/GoogleMainMap'));

export default function CustomerTripCard({ lastRequest: trip, canPay, onCancel }: {
  lastRequest: RequestStatusCard; canPay: boolean; onCancel: () => Promise<void>;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  async function cancel() {
    if (!window.confirm('¿Cancelar esta reserva?')) return;
    setCancelling(true); setError('');
    try { await onCancel(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cancelar.'); }
    finally { setCancelling(false); }
  }
  return <section className="mx-auto max-w-4xl px-4 pb-8">
    <article className="space-y-4 rounded-2xl border border-emerald-200 bg-white/80 p-5 text-slate-950 shadow-md dark:border-emerald-800 dark:bg-gray-900 dark:text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm">Estado de tu solicitud</p><h3 className="text-xl font-bold">{trip.driverName}</h3></div>
        <span aria-live="polite" className="rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-900">{statusLabel[trip.status]}</span>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="font-bold">Origen</dt><dd>{trip.pickup}</dd></div>
        <div><dt className="font-bold">Destino</dt><dd>{trip.destination}</dd></div>
        <div><dt className="font-bold">Solicitado</dt><dd>{formatTripTime(trip.createdAt)} (Buenos Aires)</dd></div>
        <div><dt className="font-bold">Última actualización</dt><dd>{trip.updatedAt ? formatTripTime(trip.updatedAt) : 'Sin registro'}</dd></div>
        {trip.scheduledAt ? <div><dt className="font-bold">Programado (Buenos Aires)</dt><dd>{formatTripTime(trip.scheduledAt, trip.scheduledTimezone)}</dd></div>
          : trip.preferredTime && <div><dt className="font-bold">Horario histórico sin verificar</dt><dd>{trip.preferredTime}</dd></div>}
        {trip.price !== undefined && <div><dt className="font-bold">Tarifa cotizada</dt><dd>{trip.currency === 'ARS' ? formatArs(trip.price) : `${trip.price} ${trip.currency ?? '(moneda no verificada)'}`}</dd></div>}
      </dl>
      {trip.status === 'legacy_unverified' && <p className="text-sm">El registro anterior no confirma que se haya prestado el servicio.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {(trip.status === 'requested' || trip.status === 'accepted') && <button className="min-h-11 rounded-lg border px-3" disabled={cancelling} onClick={() => void cancel()}>Cancelar reserva</button>}
        {trip.status === 'completed' && !canPay && <p className="text-sm">Las reservas como invitado no admiten pago en línea.</p>}
        {trip.status === 'completed' && canPay && trip.currency === 'ARS' && (trip.price ?? 0) > 0 && <MercadoPagoButton tripId={trip.tripId} />}
        {canPay && (trip.status === 'completed' || trip.status === 'legacy_unverified') && <Link className="underline" to={`/payment?trip=${trip.tripId}`}>Estado del pago</Link>}
        {trip.pickup && trip.destination && <button className="min-h-11 rounded-lg border px-3" aria-expanded={mapOpen} aria-controls="customer-route" onClick={() => setMapOpen(open => !open)}>{mapOpen ? 'Ocultar ruta' : 'Ver ruta'}</button>}
      </div>
      {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
      {mapOpen && trip.pickup && trip.destination && <div id="customer-route"><Suspense fallback={<p role="status">Cargando mapa…</p>}>
        <GoogleMainMap startAddress={trip.pickup} destinationAddress={trip.destination} />
      </Suspense></div>}
    </article>
  </section>;
}
