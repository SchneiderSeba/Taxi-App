import { clientSupaBase } from '../../supabase/client';
import type { Database } from '../../supabase/database.types';
import type { HistoryCursor } from './trip.service';

export type DriverTripFilter = 'all' | 'pending' | 'completed' | 'closed';
export type DriverSearchRow = Database['public']['Functions']['taxi_search_driver_trips']['Returns'][number];

export async function searchDriverTrips(state: DriverTripFilter, query: string, signal: AbortSignal, cursor?: HistoryCursor) {
  const { data, error } = await clientSupaBase.rpc('taxi_search_driver_trips', {
    p_state: state, p_query: query, p_before_time: cursor?.createdAt, p_before_id: cursor?.id,
  }).abortSignal(signal);
  if (error) throw error;
  const rows = data.slice(0, 25);
  const last = rows[rows.length - 1];
  return { rows, next: data.length > 25 && last ? { createdAt: last.created_at, id: last.id } : undefined };
}
