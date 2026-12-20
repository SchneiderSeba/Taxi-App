import { useState } from 'react';
import type { Trip, TripStatus } from '../types';
import { driverNextAction, formatTripTime, isActive } from '../features/trips/lifecycle';
import { formatTripAmount } from '../features/trips/money';
import { TripStatusBadge } from '../shared/ui/TripStatusBadge';
import { ConfirmAction } from '../shared/ui/ConfirmAction';
import { RequestFeedback } from '../shared/ui/RequestFeedback';

export default function TripCard({ trip, onUpdateStatus }: {
  trip: Trip; onUpdateStatus: (trip: Trip, status: TripStatus, price?: number) => Promise<void>;
}) {
  const [quote, setQuote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = driverNextAction(trip.status);
  const waitingForSchedule = trip.status === 'accepted' && !!trip.scheduledAt && Date.parse(trip.scheduledAt) > Date.now() + 3_600_000;
  const needsQuote = trip.status === 'requested' && trip.passengerRequest;
  async function update(target: TripStatus, price?: number) {
    setBusy(true); setError('');
    try { await onUpdateStatus(trip, target, price); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar el viaje.'); }
    finally { setBusy(false); }
  }
  return <article className="ui-card space-y-3 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold" id={isActive(trip.status) ? `active-trip-${trip.id}` : undefined} tabIndex={isActive(trip.status) ? -1 : undefined}>{trip.name}</h3>
      <TripStatusBadge status={trip.status} />
    </div>
    <dl className="grid gap-2 text-sm sm:grid-cols-3">
      <div><dt className="ui-muted font-medium">Origen</dt><dd>{trip.pickup || 'No informado'}</dd></div>
      <div><dt className="ui-muted font-medium">Destino</dt><dd>{trip.destination || trip.address || 'No informado'}</dd></div>
      <div><dt className="ui-muted font-medium">{trip.scheduledAt ? 'Programado (Buenos Aires)' : trip.preferred_time ? 'Horario histórico sin verificar' : 'Registrado (Buenos Aires)'}</dt>
        <dd>{trip.scheduledAt ? formatTripTime(trip.scheduledAt, trip.scheduledTimezone) : trip.preferred_time || (trip.created_at ? formatTripTime(trip.created_at) : 'Sin registro')}</dd></div>
    </dl>
    {trip.passenger_phone && <p className="ui-muted text-sm">Teléfono: {trip.passenger_phone}</p>}
    {trip.statusUpdatedAt && <p className="ui-muted text-sm">Actualizado: {formatTripTime(trip.statusUpdatedAt)}</p>}
    {trip.price !== undefined && <p className="text-sm">Tarifa: {formatTripAmount(trip.price, trip.price_currency)}</p>}
    {waitingForSchedule && <p className="ui-notice" data-tone="info">Podés salir hacia el origen hasta una hora antes del horario programado.</p>}
    {next && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      void update(next.next, needsQuote ? Number(quote) : undefined);
    }}>
      {needsQuote && <label className="grid gap-1 text-sm">Tarifa cotizada (ARS)
        <input required type="number" step="0.01" min="0.01" max="9999999999.99" value={quote} onChange={event => setQuote(event.target.value)} className="ui-field w-full" />
      </label>}
      <button disabled={busy} className="ui-button ui-primary">{next.action}</button>
    </form>}
    {next && <div className="flex flex-wrap gap-2">
      {trip.status === 'arrived' && <ConfirmAction label="Pasajero ausente" question="¿Marcar al pasajero como ausente?" confirmLabel="Confirmar ausencia" disabled={busy} onConfirm={() => void update('no_show')} />}
      {trip.status !== 'in_progress' && <ConfirmAction label="Cancelar viaje" question="¿Cancelar este viaje?" confirmLabel="Sí, cancelar viaje" disabled={busy} onConfirm={() => void update('cancelled')} />}
    </div>}
    <RequestFeedback error={error} />
  </article>;
}
