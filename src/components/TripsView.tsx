import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { Trip, TripStatus } from '../types';
import { isActive } from '../features/trips/lifecycle';
import type { NewDriverTrip } from '../features/trips/trip.service';
import AddTripModal from './AddTripModal';
import TripCard from './TripCard';

const panel = 'ui-panel space-y-3 p-4 sm:p-5';
const urgency: Partial<Record<TripStatus, number>> = { requested: 0, arrived: 1, in_progress: 2, en_route: 3, accepted: 4 };

export default function TripsView({ trips, onAddTrip, onUpdateTripStatus, loadHistory, hasMoreHistory, loadingHistory }: {
  trips: Trip[];
  onAddTrip: (trip: NewDriverTrip) => Promise<void>;
  onUpdateTripStatus: (trip: Trip, status: TripStatus, price?: number) => Promise<void>;
  loadHistory: () => Promise<void>;
  hasMoreHistory: boolean;
  loadingHistory: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const activeTitle = useRef<HTMLHeadingElement>(null);
  const { hash, key } = useLocation();
  const active = trips.filter(trip => isActive(trip.status)).sort((a, b) =>
    (urgency[a.status] ?? 9) - (urgency[b.status] ?? 9)
    || (Date.parse(a.scheduledAt ?? a.created_at ?? '') || 0) - (Date.parse(b.scheduledAt ?? b.created_at ?? '') || 0),
  );
  const targetId = /^#active-trip-([1-9]\d{0,15})$/.exec(hash)?.[1];
  const targetExists = targetId !== undefined && active.some(trip => String(trip.id) === targetId);
  useEffect(() => {
    if (hash !== '#active-trips' && targetId === undefined) return;
    const target = (targetExists ? document.getElementById(`active-trip-${targetId}`) : null) ?? activeTitle.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }, [hash, key, targetExists, targetId]);
  const history = trips.filter(trip => !isActive(trip.status));
  return <div className="space-y-6">
    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="ui-title">Tus viajes</h1>
          <p className="ui-muted mt-2 text-sm">Primero, las solicitudes y viajes que necesitan una acción.</p>
        </div>
        <button type="button" className="ui-button ui-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> Agregar viaje</button>
      </div>
      <Link to="/driver/profile" className="ui-link inline-flex min-h-11 items-center text-sm">Ir al historial con filtros</Link>
    </section>
    <section className={panel} aria-labelledby="active-trips">
      <h2 className="ui-subtitle" tabIndex={-1} ref={activeTitle} id="active-trips">Solicitudes y viajes activos ({active.length})</h2>
      {!active.length && <p className="ui-empty">No hay viajes activos.</p>}
      {active.map(trip => <TripCard key={trip.id} trip={trip} onUpdateStatus={onUpdateTripStatus} />)}
    </section>
    <section className={panel}>
      <h2 className="ui-subtitle">Historial</h2>
      {!history.length && <p className="ui-empty">No hay viajes en el historial.</p>}
      {history.map(trip => <TripCard key={trip.id} trip={trip} onUpdateStatus={onUpdateTripStatus} />)}
      {hasMoreHistory && <button className="ui-button" disabled={loadingHistory} onClick={() => void loadHistory()}>{loadingHistory ? 'Cargando…' : 'Cargar más viajes'}</button>}
    </section>
    {adding && <AddTripModal onClose={() => setAdding(false)} onAdd={onAddTrip} />}
  </div>;
}
