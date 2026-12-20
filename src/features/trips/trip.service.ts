import { clientSupaBase } from '../../supabase/client';
import { parseTripRow } from '../../shared/lib/domainParsers';
import type { Trip, TripStatus } from '../../types';
import { activeStatuses } from './lifecycle';

export type NewDriverTrip = Pick<Trip, 'name' | 'price' | 'address' | 'pickup' | 'destination'>;
export type HistoryCursor = { createdAt: string; id: number };
const size = 25;
const fields = 'id,owner_id,name,address,price,price_currency,done,created_at,pickup,destination,passenger_phone,preferred_time,status,status_updated_at,scheduled_at,scheduled_timezone,expires_at,passenger_request';
const fromTrips = () => clientSupaBase.from('Trips').select(fields);
type ReadRow = Parameters<typeof parseTripRow>[0];
const historyStatuses = '(requested,accepted,en_route,arrived,in_progress)';

function before(cursor: HistoryCursor) {
  // Postgres may return six fractional digits; converting via Date truncates them.
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.createdAt) || !Number.isSafeInteger(cursor.id))
    throw new Error('Cursor de viajes inválido.');
  return `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`;
}

export async function listActiveTrips(ownerId: string): Promise<Trip[]> {
  const active: Trip[] = [];
  let cursor: HistoryCursor | undefined;
  do {
    let query = fromTrips().eq('owner_id', ownerId)
      .in('status', activeStatuses)
      .or(`status.neq.requested,expires_at.is.null,expires_at.gt.now`);
    if (cursor) query = query.or(before(cursor));
    const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(250).overrideTypes<ReadRow[], { merge: false }>();
    if (error) throw error;
    active.push(...data.map(parseTripRow));
    const last: ReadRow | undefined = data[data.length - 1];
    cursor = data.length === 250 && last ? { createdAt: last.created_at, id: last.id } : undefined;
  } while (cursor);
  return active;
}

export async function listTripHistory(ownerId: string, cursor?: HistoryCursor) {
  let query = fromTrips().eq('owner_id', ownerId)
    .or(`status.not.in.${historyStatuses},and(status.eq.requested,expires_at.lte.now)`);
  if (cursor) query = query.or(before(cursor));
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(size + 1).overrideTypes<ReadRow[], { merge: false }>();
  if (error) throw error;
  const rows = data.slice(0, size);
  const last = rows[rows.length - 1];
  return { rows: rows.map(parseTripRow), next: data.length > size && last ? { createdAt: last.created_at, id: last.id } : undefined };
}

export async function getDriverTrip(ownerId: string, id: number) {
  const { data, error } = await fromTrips().eq('owner_id', ownerId).eq('id', id).maybeSingle().overrideTypes<ReadRow | null, { merge: false }>();
  if (error) throw error;
  return data ? parseTripRow(data) : null;
}

export async function createDriverTrip(ownerId: string, trip: NewDriverTrip) {
  const { data, error } = await clientSupaBase.from('Trips').insert({
    owner_id: ownerId, name: trip.name, price: trip.price ?? null, address: trip.address ?? null,
    pickup: trip.pickup ?? null, destination: trip.destination ?? null,
  }).select('id').single();
  if (error) throw error;
  return getDriverTrip(ownerId, data.id);
}

export async function updateDriverTrip(id: number, expected: TripStatus, next: TripStatus, requestId: string, price?: number) {
  const { error } = await clientSupaBase.rpc('advance_driver_trip', {
    p_trip_id: id, p_expected: expected, p_next: next, p_request: requestId,
    ...(price === undefined ? {} : { p_price: price }),
  });
  if (error?.code === 'PT409') throw new Error('El viaje cambió, venció o ya tenés otro viaje en curso.');
  if (error?.code === '22023') throw new Error('Ingresá una tarifa válida en ARS.');
  if (error) throw error;
}

export function subscribeToDriverTrips(ownerId: string, onChange: (id: number) => void, onState: (ready: boolean) => void) {
  const channel = clientSupaBase.channel(`driver-activity:${ownerId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'taxi_trip_activity', filter: `driver_id=eq.${ownerId}` }, event => {
      if ('trip_id' in event.new && typeof event.new.trip_id === 'number') onChange(event.new.trip_id);
    }).subscribe(status => onState(status === 'SUBSCRIBED'));
  return () => { void clientSupaBase.removeChannel(channel); };
}
