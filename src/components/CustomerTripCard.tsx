import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCustomerTripDetails, type CustomerTrip } from '../features/drivers/driver.service';
import { ConfirmAction } from '../shared/ui/ConfirmAction';
import { TripStatusBadge } from '../shared/ui/TripStatusBadge';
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
  type TripDetails = Awaited<ReturnType<typeof getCustomerTripDetails>>;
  const [detail, setDetail] = useState<{ key: string; status: 'loading' | 'ready' | 'error'; data?: TripDetails }>();
  const [detailRevision, setDetailRevision] = useState(0);
  const accepted = !['requested', 'expired', 'legacy_unverified'].includes(trip.status);
  const detailKey = JSON.stringify([customerId, trip.tripId]);
  const shouldRead = mapOpen || accepted;
  const scopedDetail = detail?.key === detailKey ? detail : undefined;
  const details = scopedDetail?.data;
  useEffect(() => {
    if (!shouldRead) return;
    const controller = new AbortController();
    setDetail(current => ({
      key: detailKey, status: 'loading', data: current?.key === detailKey ? current.data : undefined,
    }));
    void getCustomerTripDetails(customerId, trip.tripId, controller.signal).then(data => {
      if (!controller.signal.aborted) setDetail({ key: detailKey, status: 'ready', data });
    }).catch(() => {
      if (!controller.signal.aborted) setDetail(current => ({
        key: detailKey, status: 'error', data: current?.key === detailKey ? current.data : undefined,
      }));
    });
    return () => controller.abort();
  }, [customerId, detailKey, detailRevision, shouldRead, trip.tripId, trip.status]);

  useEffect(() => {
    if (!shouldRead || scopedDetail?.status !== 'error') return;
    const retry = () => setDetailRevision(value => value + 1);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [shouldRead, scopedDetail?.status]);

  function toggleMap() {
    // When the map was closed while details failed, reopening retries the same
    // reservation rather than caching the failure forever or falling back to text.
    if (!mapOpen && (scopedDetail?.status === 'error' || scopedDetail?.data === null))
      setDetailRevision(value => value + 1);
    setMapOpen(open => !open);
  }
  async function cancel() {
    setCancelling(true); setError('');
    try { await onCancel(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cancelar.'); }
    finally { setCancelling(false); }
  }
  return <section className="mx-auto max-w-4xl px-4 pb-8">
    <article className="ui-panel space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="ui-muted text-sm">Estado de tu solicitud</p><h2 className="ui-subtitle">{trip.driverName}</h2></div>
        <TripStatusBadge status={trip.status} live />
      </div>
      {trip.status === 'requested' && <p className="ui-notice" data-tone="info">Esperá la respuesta del conductor. El estado se actualiza acá.</p>}
      {milestoneIndex >= 0 && <ol aria-label="Etapas del viaje" className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {passengerMilestones.map((status, index) => <li key={status} aria-current={index === milestoneIndex ? 'step' : undefined}
          className="ui-card px-2 py-1 aria-[current=step]:font-bold aria-[current=step]:border-[var(--focus)]">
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
        {shouldRead && details?.vehicle_label && <div><dt className="font-bold">Vehículo asignado al aceptar</dt>
          <dd>{details.vehicle_label} ({details.vehicle_plate})</dd></div>}
        {trip.price !== undefined && <div><dt className="font-bold">Tarifa cotizada</dt><dd>{formatTripAmount(trip.price, trip.currency)}</dd></div>}
      </dl>
      {trip.status === 'legacy_unverified' && <p className="text-sm">El registro anterior no confirma que se haya prestado el servicio.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {passengerCanCancel(trip.status) && <ConfirmAction label="Cancelar reserva" question="¿Cancelar esta reserva?" confirmLabel="Sí, cancelar reserva" disabled={cancelling} onConfirm={() => void cancel()} />}
        {trip.status === 'completed' && !canPay && <p className="text-sm">Las reservas como invitado no admiten pago en línea.</p>}
        {trip.status === 'completed' && canPay && trip.currency === tripCurrency && (trip.price ?? 0) > 0 && <MercadoPagoButton tripId={trip.tripId} />}
        {canPay && (trip.status === 'completed' || trip.status === 'legacy_unverified') && <Link className="ui-button" to={`/payment?trip=${trip.tripId}`}>Estado del pago</Link>}
        {trip.pickup && trip.destination && <button className="ui-button" aria-expanded={mapOpen} aria-controls="customer-route" onClick={toggleMap}>{mapOpen ? 'Ocultar ruta' : 'Ver ruta'}</button>}
      </div>
      <RequestFeedback error={error} />
      {shouldRead && (!scopedDetail || scopedDetail.status === 'loading') &&
        <RequestFeedback loading loadingText={details ? 'Actualizando detalles de la reserva…' : 'Consultando los detalles de la reserva…'} />}
      {shouldRead && scopedDetail?.status === 'error' && <div className="ui-notice" data-tone="danger">
        <p role="alert">No pudimos consultar los detalles de la reserva.{details && ' Mostramos los últimos detalles confirmados; pueden estar desactualizados.'}</p>
        <button type="button" className="mt-2 ui-button" onClick={() => setDetailRevision(value => value + 1)}>Reintentar detalles</button>
      </div>}
      {shouldRead && scopedDetail?.status === 'ready' && details === null && <div className="ui-notice" data-tone="info">
        <p role="status">No hay detalles disponibles para esta reserva.</p>
        <button type="button" className="mt-2 ui-button" onClick={() => setDetailRevision(value => value + 1)}>Volver a consultar detalles</button>
      </div>}
      {mapOpen && trip.pickup && trip.destination && <div id="customer-route" className="space-y-2">
        <p className="text-sm">Ruta estimada, sin ubicación en vivo. Estado: {statusLabel[trip.status]}.
          Última actualización: {trip.updatedAt ? `${formatTripTime(trip.updatedAt)} (Buenos Aires)` : 'sin registro'}.</p>
        {details && <Suspense fallback={<RequestFeedback loading loadingText="Cargando mapa…" />}>
            <GoogleMainMap startAddress={trip.pickup} destinationAddress={trip.destination}
              startRef={details?.pickup_ref} destinationRef={details?.destination_ref} />
          </Suspense>}
      </div>}
    </article>
  </section>;
}
