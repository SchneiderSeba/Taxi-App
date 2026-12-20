import { Link } from 'react-router-dom';
import { formatTripTime, isActive, statusLabel } from '../features/trips/lifecycle';
import { formatTripAmount } from '../features/trips/money';
import type { Trip } from '../types';

export default function ProfileDashboard({ trips }: { trips: Trip[] }) {
  const recent = trips.filter(trip => !isActive(trip.status)).slice(0, 10);
  return <section className="space-y-3 rounded-2xl bg-white/70 p-5 text-slate-950 dark:bg-slate-900/80 dark:text-white">
    <h2 className="text-xl font-bold">Historial reciente</h2>
    {!recent.length && <p>No hay viajes en el historial.</p>}
    <ul className="divide-y divide-slate-500/30">{recent.map(trip => <li key={trip.id} className="flex flex-wrap justify-between gap-2 py-2">
      <div><p className="font-semibold">{trip.destination ?? trip.address ?? trip.name}</p>{trip.created_at && <p className="text-sm">{formatTripTime(trip.created_at)}</p>}</div>
      <div>{statusLabel[trip.status]}{trip.price !== undefined && <div className="text-sm">Tarifa: {formatTripAmount(trip.price, trip.price_currency)}</div>}</div>
    </li>)}</ul>
    <Link to="/driver/trips" className="inline-block py-2 underline">Ver historial completo</Link>
  </section>;
}
