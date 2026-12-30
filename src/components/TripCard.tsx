import { useEffect, useState } from 'react';
import type { Trip, TripStatus } from '../types';
import { departureWaitMs, driverNextAction, formatDepartureWait, formatTripTime, isActive } from '../features/trips/lifecycle';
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
  const departureScheduledAt = trip.status === 'accepted' ? trip.scheduledAt : undefined;
  const [now, setNow] = useState(Date.now);
  const wait = departureWaitMs(departureScheduledAt, now);
  const waitingForSchedule = wait === null || wait > 0;
  useEffect(() => {
    if (!departureScheduledAt) return;
    let timer: number | undefined;
    const tick = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const remaining = departureWaitMs(departureScheduledAt, current);
      if (remaining !== null && !document.hidden)
        timer = window.setTimeout(tick, remaining > 0 ? Math.min(remaining, 1000) : 15_000);
    };
    tick();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [departureScheduledAt]);
  const needsQuote = trip.status === 'requested' && trip.passengerRequest;
  async function update(target: TripStatus, price?: number) {
    if (busy) return;
    if (target === 'en_route') {
      // A stale render or keyboard/programmatic form submission must not bypass
      // the local window. The RPC independently enforces the real server time.
      const currentWait = departureWaitMs(trip.scheduledAt);
      if (currentWait === null || currentWait > 0) {
        setNow(Date.now());
        return;
      }
    }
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
        <dd>{trip.scheduledAt ? (Number.isFinite(Date.parse(trip.scheduledAt)) ? formatTripTime(trip.scheduledAt, trip.scheduledTimezone) : 'Horario no válido') : trip.preferred_time || (trip.created_at ? formatTripTime(trip.created_at) : 'Sin registro')}</dd></div>
    </dl>
    {trip.passenger_phone && <p className="ui-muted text-sm">Teléfono: {trip.passenger_phone}</p>}
    {trip.statusUpdatedAt && <p className="ui-muted text-sm">Actualizado: {formatTripTime(trip.statusUpdatedAt)}</p>}
    {trip.price !== undefined && <p className="text-sm">Tarifa: {formatTripAmount(trip.price, trip.price_currency)}</p>}
    {waitingForSchedule && <p className="ui-notice" data-tone="info" id={`departure-window-${trip.id}`}>
      {wait === null ? 'No pudimos verificar el horario programado. Actualizá el viaje antes de salir.' : <>
        Podés salir hacia el origen desde una hora antes del horario programado.
        <span className="block font-medium" role="timer" aria-label="Tiempo hasta la salida permitida">Faltan {formatDepartureWait(wait)}.</span>
      </>}
    </p>}
    {departureScheduledAt && !waitingForSchedule && <p role="status" className="text-sm ui-muted">Ya podés iniciar el camino hacia el origen.</p>}
    {next && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (!busy && !waitingForSchedule) void update(next.next, needsQuote ? Number(quote) : undefined);
    }}>
      {needsQuote && <label className="grid gap-1 text-sm">Tarifa cotizada (ARS)
        <input required type="number" step="0.01" min="0.01" max="9999999999.99" value={quote} onChange={event => setQuote(event.target.value)} className="ui-field w-full" />
      </label>}
      <button disabled={busy || waitingForSchedule} aria-describedby={waitingForSchedule ? `departure-window-${trip.id}` : undefined} className="ui-button ui-primary">{next.action}</button>
    </form>}
    {next && <div className="flex flex-wrap gap-2">
      {trip.status === 'arrived' && <ConfirmAction label="Pasajero ausente" question="¿Marcar al pasajero como ausente?" confirmLabel="Confirmar ausencia" disabled={busy} onConfirm={() => void update('no_show')} />}
      {trip.status !== 'in_progress' && <ConfirmAction label="Cancelar viaje" question="¿Cancelar este viaje?" confirmLabel="Sí, cancelar viaje" disabled={busy} onConfirm={() => void update('cancelled')} />}
    </div>}
    <RequestFeedback error={error} />
  </article>;
}
