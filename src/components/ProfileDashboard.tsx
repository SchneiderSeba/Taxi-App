import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatTripTime, parseStatus, statusLabel } from '../features/trips/lifecycle';
import type { DriverTripFilter } from '../features/trips/driver-search.service';
import { useDriverSearch } from '../features/trips/useDriverSearch';
import { formatTripAmount } from '../features/trips/money';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import type { Trip } from '../types';

const options: { value: DriverTripFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes y en curso' },
  { value: 'completed', label: 'Finalizados' },
  { value: 'closed', label: 'Otros cierres' },
];

export default function ProfileDashboard({ trips }: { trips: Trip[] }) {
  const [filter, setFilter] = useState<DriverTripFilter>('all');
  const [query, setQuery] = useState('');
  const revision = trips.slice(0, 25).map(trip => `${trip.id}:${trip.statusUpdatedAt ?? trip.status}`).join(',');
  const { rows, loading, paging, hasMore, error, pageError, loadMore, retry } = useDriverSearch(filter, query, revision);
  const filtered = filter !== 'all' || query.trim() !== '';
  const inputStyle = 'min-h-11 w-full rounded-lg border border-slate-400/50 bg-white px-3 text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500 dark:bg-slate-950 dark:text-white';
  return <section className="space-y-3 rounded-2xl bg-white/70 p-5 text-slate-950 dark:bg-slate-900/80 dark:text-white" aria-labelledby="profile-trip-history">
    <h2 id="profile-trip-history" className="text-xl font-bold">Historial de viajes</h2>
    <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
      <label className="grid gap-1 text-sm font-medium">Buscar viaje
        <input type="search" maxLength={100} value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Nombre, origen, destino o número" className={inputStyle} />
      </label>
      <label className="grid gap-1 text-sm font-medium">Estado
        <select value={filter} onChange={event => setFilter(event.target.value as DriverTripFilter)} className={inputStyle}>
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <button type="button" disabled={!filtered} onClick={() => { setQuery(''); setFilter('all'); }}
        className="min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50">Limpiar filtros</button>
    </div>
    <RequestFeedback loading={loading} error={error} onRetry={retry} loadingText="Buscando viajes…" />
    {!loading && !error && <>
      <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{rows.length
        ? `${rows.length} ${rows.length === 1 ? 'viaje mostrado' : 'viajes mostrados'}`
        : filtered ? 'No encontramos viajes con estos filtros.' : 'Todavía no hay viajes en el historial.'}</p>
      <ul className="divide-y divide-slate-500/30">{rows.map(trip => <li key={trip.id} className="flex flex-wrap justify-between gap-2 py-2">
        <div className="max-w-full break-words"><p className="font-semibold">{trip.name} <span className="font-normal">#${trip.id}</span></p>
          <p className="text-sm">{[trip.pickup, trip.destination].filter(Boolean).join(' → ')}</p>
          <p className="text-sm">{formatTripTime(trip.created_at)}</p></div>
        <div>{statusLabel[parseStatus(trip.status)]}{trip.price !== null && <div className="text-sm">Tarifa: {formatTripAmount(trip.price, trip.price_currency)}</div>}</div>
      </li>)}</ul>
      <RequestFeedback error={pageError} onRetry={() => void loadMore()} />
      {hasMore && !pageError && <button type="button" disabled={paging} onClick={() => void loadMore()}
        className="min-h-11 rounded-lg border px-3 text-sm font-semibold">{paging ? 'Cargando…' : 'Cargar más viajes'}</button>}
    </>}
    <Link to="/driver/trips" className="inline-block py-2 underline">Gestionar viajes</Link>
  </section>;
}
