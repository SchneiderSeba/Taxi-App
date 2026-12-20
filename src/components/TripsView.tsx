import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { Trip, TripStatus } from '../types';
import { isActive } from '../features/trips/lifecycle';
import type { NewDriverTrip } from '../features/trips/trip.service';
import AddTripModal from './AddTripModal';
import TripCard from './TripCard';

const panel = 'space-y-4 rounded-3xl border border-white/60 bg-white/65 p-5 shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/65';

export default function TripsView({ trips, onAddTrip, onUpdateTripStatus, loadHistory, hasMoreHistory, loadingHistory }: {
  trips: Trip[];
  onAddTrip: (trip: NewDriverTrip) => Promise<void>;
  onUpdateTripStatus: (trip: Trip, status: TripStatus, price?: number) => Promise<void>;
  loadHistory: () => Promise<void>;
  hasMoreHistory: boolean;
  loadingHistory: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const active = trips.filter(trip => isActive(trip.status));
  const history = trips.filter(trip => !isActive(trip.status));
  return <div className="space-y-6">
    <section className={panel}>
      <h1 className="text-3xl font-black dark:text-white">Tus viajes</h1>
      <p className="text-slate-700 dark:text-slate-300">Gestioná solicitudes y consultá el historial. Los cobros verificados se ven en el reporte.</p>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 font-bold text-white" onClick={() => setAdding(true)}><Plus size={18} /> Agregar viaje</button>
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold dark:text-white">Solicitudes y viajes activos ({active.length})</h2>
      {!active.length && <p className="dark:text-slate-300">No hay viajes activos.</p>}
      {active.map(trip => <TripCard key={trip.id} trip={trip} onUpdateStatus={onUpdateTripStatus} />)}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold dark:text-white">Historial</h2>
      {!history.length && <p className="dark:text-slate-300">No hay viajes en el historial.</p>}
      {history.map(trip => <TripCard key={trip.id} trip={trip} onUpdateStatus={onUpdateTripStatus} />)}
      {hasMoreHistory && <button className="min-h-11 rounded-lg border px-4 dark:text-white" disabled={loadingHistory} onClick={() => void loadHistory()}>{loadingHistory ? 'Cargando…' : 'Cargar más viajes'}</button>}
    </section>
    {adding && <AddTripModal onClose={() => setAdding(false)} onAdd={onAddTrip} />}
  </div>;
}
