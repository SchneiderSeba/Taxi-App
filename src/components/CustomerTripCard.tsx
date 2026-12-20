import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCustomerTripDetails, type CustomerTrip } from '../features/drivers/driver.service';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import { MercadoPagoButton } from '../features/payments/components/MercadoPagoButton';
import { formatTripTime, passengerCanCancel, passengerMilestones, statusLabel } from '../features/trips/lifecycle';

import { formatTripAmount, tripCurrency } from '../features/trips/money';

const GoogleMainMap = lazy(() => import('./Maps/GoogleMainMap'));

export default function CustomerTripCard({ lastRequest: trip, customerId, canPay, onCancel }: {
  lastRequest: CustomerTrip; customerId: string; canPay: boolean; onCancel: () => Promise<void>;
}) {
  const milestoneIndex = passengerMilestones.findIndex(value => value === trip.status);
  const [mapOpen, setMapOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ key: string; data: Awaited<ReturnType<typeof getCustomerTripDetails>> }>();
  const accepted = !['requested', 'expired', 'legacy_unverified'].includes(trip.status);
  const detailKey = `${trip.tripId}:${accepted}`;
  const shouldRead = mapOpen || accepted;
  useEffect(() => {
    if (!shouldRead || detail?.key === detailKey) return;
    const controller = new AbortController();
    const update = (data: Awaited<ReturnType<typeof getCustomerTripDetails>>) => {
      if (!controller.signal.aborted) setDetail({ key: detailKey, data });
    };
    void getCustomerTripDetails(customerId, trip.tripId, controller.signal).then(update).catch(() => update(null));
    return () => controller.abort();
  }, [customerId, detail?.key, detailKey, shouldRead, trip.tripId]);
  const details = detail?.key === detailKey ? detail.data : undefined;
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
      {milestoneIndex >= 0 && <ol aria-label="Etapas del viaje" className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {passengerMilestones.map((status, index) => <li key={status} aria-current={index === milestoneIndex ? 'step' : undefined}
          className="rounded-lg border border-slate-400/40 px-2 py-1 aria-[current=step]:border-emerald-600 aria-[current=step]:font-bold">
          <span className="sr-only">{index < milestoneIndex ? 'Etapa completada: ' : index > milestoneIndex ? 'Pendiente: ' : 'Etapa actual: '}</span>
          {index + 1}. {statusLabel[status]}
        </li>)}
      </ol>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="font-bold">Origen</dt><dd>{trip.pickup}</dd></div>
        <div><dt className="font-bold">Destino</dt><dd>{trip.destination}</dd></div>
        <div><dt className="font-bold">Solicitado</dt><dd>{formatTripTime(trip.createdAt)} (Buenos Aires)</dd></div>
        <div><dt className="font-bold">Última actualización</dt><dd>{trip.updatedAt ? formatTripTime(trip.updatedAt) : 'Sin registro'}</dd></div>
        {trip.scheduledAt ? <div><dt className="font-bold">Programado (Buenos Aires)</dt><dd>{formatTripTime(trip.scheduledAt, trip.scheduledTimezone)}</dd></div>
          : trip.preferredTime && <div><dt className="font-bold">Horario histórico sin verificar</dt><dd>{trip.preferredTime}</dd></div>}
        {details?.vehicle_label && <div><dt className="font-bold">Vehículo asignado al aceptar</dt>
          <dd>{details.vehicle_label} ({details.vehicle_plate})</dd></div>}
        {trip.price !== undefined && <div><dt className="font-bold">Tarifa cotizada</dt><dd>{formatTripAmount(trip.price, trip.currency)}</dd></div>}
      </dl>
      {trip.status === 'legacy_unverified' && <p className="text-sm">El registro anterior no confirma que se haya prestado el servicio.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {passengerCanCancel(trip.status) && <button className="min-h-11 rounded-lg border px-3" disabled={cancelling} onClick={() => void cancel()}>Cancelar reserva</button>}
        {trip.status === 'completed' && !canPay && <p className="text-sm">Las reservas como invitado no admiten pago en línea.</p>}
        {trip.status === 'completed' && canPay && trip.currency === tripCurrency && (trip.price ?? 0) > 0 && <MercadoPagoButton tripId={trip.tripId} />}
        {canPay && (trip.status === 'completed' || trip.status === 'legacy_unverified') && <Link className="underline" to={`/payment?trip=${trip.tripId}`}>Estado del pago</Link>}
        {trip.pickup && trip.destination && <button className="min-h-11 rounded-lg border px-3" aria-expanded={mapOpen} aria-controls="customer-route" onClick={() => setMapOpen(open => !open)}>{mapOpen ? 'Ocultar ruta' : 'Ver ruta'}</button>}
      </div>
      <RequestFeedback error={error} />
      {mapOpen && trip.pickup && trip.destination && <div id="customer-route" className="space-y-2">
        <p className="text-sm">Ruta estimada, sin ubicación en vivo. Estado: {statusLabel[trip.status]}.
          Última actualización: {trip.updatedAt ? `${formatTripTime(trip.updatedAt)} (Buenos Aires)` : 'sin registro'}.</p>
        {details === undefined ? <RequestFeedback loading loadingText="Consultando los puntos de la ruta…" /> :
          <Suspense fallback={<RequestFeedback loading loadingText="Cargando mapa…" />}>
            <GoogleMainMap startAddress={trip.pickup} destinationAddress={trip.destination}
              startRef={details?.pickup_ref} destinationRef={details?.destination_ref} />
          </Suspense>}
      </div>}
    </article>
  </section>;
}
