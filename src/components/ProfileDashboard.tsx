import { Link } from 'react-router-dom';
import { formatTripTime, isActive, parseStatus } from '../features/trips/lifecycle';
import type { DriverTripFilter } from '../features/trips/driver-search.service';
import { useDriverSearch } from '../features/trips/useDriverSearch';
import { formatTripAmount } from '../features/trips/money';
import { TripStatusBadge } from '../shared/ui/TripStatusBadge';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import type { Trip } from '../types';

const options: { value: DriverTripFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes y en curso' },
  { value: 'completed', label: 'Finalizados' },
  { value: 'closed', label: 'Otros cierres' },
];

export default function ProfileDashboard({ trips, filter, query, onChange }: {
  trips: Trip[]; filter: DriverTripFilter; query: string; onChange: (filter: DriverTripFilter, query: string) => void;
}) {
  const revision = trips.slice(0, 25).map(trip => `${trip.id}:${trip.statusUpdatedAt ?? trip.status}`).join(',');
  const { rows, loading, paging, hasMore, error, pageError, loadMore, retry } = useDriverSearch(filter, query, revision);
  const filtered = filter !== 'all' || query.trim() !== '';
  return <section className="space-y-4" aria-labelledby="profile-trip-history">
    <h2 id="profile-trip-history" className="ui-subtitle">Historial de viajes</h2>
    <div className="ui-toolbar grid items-end gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
      <label className="grid gap-1 text-sm font-medium">Buscar viaje
        <input type="search" maxLength={100} value={query} onChange={event => onChange(filter, event.target.value)}
          placeholder="Nombre, origen, destino o número" className="ui-field w-full" />
      </label>
      <label className="grid gap-1 text-sm font-medium">Estado
        <select value={filter} onChange={event => onChange(event.target.value as DriverTripFilter, query)} className="ui-field w-full">
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <button type="button" disabled={!filtered} onClick={() => onChange('all', '')}
        className="ui-button">Limpiar filtros</button>
    </div>
    <RequestFeedback loading={loading} error={error} onRetry={retry} loadingText="Buscando viajes…" />
    {!loading && !error && <>
      <p role="status" className={rows.length ? "ui-muted text-sm" : "ui-empty text-sm"}>{rows.length
        ? `${rows.length} ${rows.length === 1 ? 'viaje mostrado' : 'viajes mostrados'}`
        : filtered ? 'No encontramos viajes con estos filtros.' : 'Todavía no hay viajes en el historial.'}</p>
      <ul className="space-y-2">{rows.map(trip => <li key={trip.id} className="ui-card flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="max-w-full break-words"><p className="font-semibold">{trip.name} <span className="font-normal">#{trip.id}</span></p>
          <p className="text-sm">{[trip.pickup, trip.destination].filter(Boolean).join(' → ')}</p>
          <p className="text-sm">{formatTripTime(trip.created_at)}</p></div>
        <div className="space-y-1">
          <TripStatusBadge status={parseStatus(trip.status)} />
          {trip.price !== null && <div className="text-sm">Tarifa: {formatTripAmount(trip.price, trip.price_currency)}</div>}
          {isActive(parseStatus(trip.status)) && <div><Link className="ui-link inline-flex min-h-11 items-center text-sm"
            to={`/driver/trips#active-trip-${trip.id}`} aria-label={`Gestionar viaje ${trip.id}`}>Gestionar viaje</Link></div>}
        </div>
      </li>)}</ul>
      <RequestFeedback error={pageError} onRetry={() => void loadMore()} />
      {hasMore && !pageError && <button type="button" disabled={paging} onClick={() => void loadMore()}
        className="ui-button">{paging ? 'Cargando…' : 'Cargar más viajes'}</button>}
    </>}
    <Link to="/driver/trips#active-trips" className="ui-button">Ir a viajes activos</Link>
  </section>;
}
