import { useState } from 'react';
import type { Trip, TripStatus } from '../types';
import { formatArs, formatTripTime, statusLabel } from '../features/trips/lifecycle';

const advance: Partial<Record<TripStatus, [TripStatus, string]>> = {
  requested: ['accepted', 'Aceptar'], accepted: ['en_route', 'Salir hacia el origen'],
  en_route: ['arrived', 'Marcar llegada'], arrived: ['in_progress', 'Iniciar viaje'],
  in_progress: ['completed', 'Finalizar viaje'],
};

export default function TripCard({ trip, onUpdateStatus }: {
  trip: Trip; onUpdateStatus: (trip: Trip, status: TripStatus, price?: number) => Promise<void>;
}) {
  const [quote, setQuote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = advance[trip.status];
  const waitingForSchedule = trip.status === 'accepted' && !!trip.scheduledAt && Date.parse(trip.scheduledAt) > Date.now() + 3_600_000;
  const needsQuote = trip.status === 'requested' && trip.passengerRequest;
  async function update(target: TripStatus, price?: number) {
    setBusy(true); setError('');
    try { await onUpdateStatus(trip, target, price); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar el viaje.'); }
    finally { setBusy(false); }
  }
  return <article className="space-y-2 rounded-xl border border-emerald-900/15 bg-white/65 p-4 text-slate-900 dark:border-white/10 dark:bg-slate-900/65 dark:text-white">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{trip.name}</h3>
      <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900">{statusLabel[trip.status]}</span>
    </div>
    {trip.pickup && <p>Origen: {trip.pickup}</p>}
    {(trip.destination || trip.address) && <p>Destino: {trip.destination || trip.address}</p>}
    {trip.passenger_phone && <p>Teléfono: {trip.passenger_phone}</p>}
    {trip.created_at && <p className="text-sm">Registrado: {formatTripTime(trip.created_at)}</p>}
    {trip.statusUpdatedAt && <p className="text-sm">Actualizado: {formatTripTime(trip.statusUpdatedAt)}</p>}
    {trip.scheduledAt ? <p>Programado: {formatTripTime(trip.scheduledAt, trip.scheduledTimezone)} (Buenos Aires)</p>
      : trip.preferred_time && <p>Horario histórico (sin verificar): {trip.preferred_time}</p>}
    {trip.price !== undefined && <p>Tarifa: {trip.price_currency === 'ARS' ? formatArs(trip.price) : `${trip.price} ${trip.price_currency ?? '(moneda no verificada)'}`}</p>}
    {next && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      void update(next[0], needsQuote ? Number(quote) : undefined);
    }}>
      {needsQuote && <label className="grid gap-1 text-sm">Tarifa cotizada (ARS)
        <input required type="number" step="0.01" min="0.01" max="9999999999.99" value={quote} onChange={event => setQuote(event.target.value)} className="rounded-lg border px-2 py-2 text-slate-950" />
      </label>}
      <button disabled={busy} className="min-h-11 rounded-lg bg-emerald-700 px-3 font-semibold text-white">{next[1]}</button>
      {trip.status === 'arrived' && <button type="button" disabled={busy} className="min-h-11 rounded-lg border px-3" onClick={() => void update('no_show')}>Pasajero ausente</button>}
      {trip.status !== 'in_progress' && <button type="button" disabled={busy} className="min-h-11 rounded-lg border px-3" onClick={() => { if (window.confirm('¿Cancelar este viaje?')) void update('cancelled'); }}>Cancelar</button>}
    </form>}
    {waitingForSchedule && <p className="text-sm">Podés salir hacia el origen hasta una hora antes del horario programado.</p>}
    {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
  </article>;
}
