import { clientSupaBase } from '../../supabase/client';
import type { Profile, TripStatus } from '../../types';
import { parseStatus } from '../trips/lifecycle';

export type CustomerTrip = {
  tripId: number;
  driverName: string;
  pickup?: string;
  destination?: string;
  preferredTime?: string;
  createdAt: string;
  updatedAt?: string;
  scheduledAt?: string;
  scheduledTimezone?: string;
  expiresAt?: string;
  status: TripStatus;
  price?: number;
  currency?: string;
  driverAvailable?: boolean;
};

export type CustomerTripRequest = {
  customerId: string;
  ownerId: string;
  passengerName: string;
  pickup: string;
  destination: string;
  pickupRef?: string;
  destinationRef?: string;
  phone?: string;
  preferredTime?: string;
};

export async function listAvailableDrivers(signal: AbortSignal): Promise<Profile[]> {
  const { data, error } = await clientSupaBase.rpc('list_available_drivers', {}).abortSignal(signal);
  if (error) throw error;
  return data.map((driver) => ({
    id: driver.id,
    owner_id: driver.owner_id,
    username: driver.username,
    displayName: driver.displayName || undefined,
    carModel: driver.carModel || undefined,
    carPlate: driver.carPlate || undefined,
    pictureUrl: driver.pictureUrl || undefined,
    available: driver.available,
    created_at: driver.created_at,
  }));
}

export async function getLastCustomerTrip(customerId: string, tripId?: number): Promise<CustomerTrip | null> {
  const { data, error } = await clientSupaBase
    .rpc('get_customer_last_trip', { p_customer_id: customerId, p_trip_id: tripId })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    tripId: data.trip_id,
    driverName: data.driver_name || 'Conductor',
    pickup: data.pickup || undefined,
    destination: data.destination || undefined,
    preferredTime: data.preferred_time || undefined,
    createdAt: data.created_at,
    status: parseStatus(data.status),
    updatedAt: data.status_updated_at ?? undefined,
    scheduledAt: data.scheduled_at ?? undefined,
    scheduledTimezone: data.scheduled_timezone ?? undefined,
    expiresAt: data.expires_at ?? undefined,
    currency: data.price_currency ?? undefined,
    price: data.price ?? undefined,
    driverAvailable: data.driver_available ?? false,
  };
}

export async function requestCustomerTrip(request: CustomerTripRequest) {
  const args = {
    p_customer_id: request.customerId,
    p_owner_id: request.ownerId,
    p_name: request.passengerName.trim(),
    p_pickup: request.pickup.trim(),
    p_destination: request.destination.trim(),
    p_passenger_phone: request.phone?.trim() || undefined,
    p_preferred_time: request.preferredTime?.trim() || undefined,
  };
  const query = request.pickupRef || request.destinationRef
    ? clientSupaBase.rpc('request_trip_with_places', { ...args, p_pickup_ref: request.pickupRef, p_destination_ref: request.destinationRef })
    : clientSupaBase.rpc('request_trip', args);
  const { data, error } = await query.single();
  if (error?.code === 'PT409') throw new Error('Ya tenés una reserva activa. Revisala antes de enviar otra.');
  if (error?.code === 'PT429') throw new Error('Demasiadas solicitudes. Espera unos minutos.');
  if (error?.code === '22023') throw new Error('Revisá los datos, el horario permitido y la disponibilidad del conductor.');
  if (error) throw new Error('No pudimos enviar la solicitud. Intenta nuevamente.');
  return data;
}

export async function cancelCustomerTrip(customerId: string, trip: CustomerTrip, requestId: string) {
  const { data, error } = await clientSupaBase.rpc('cancel_customer_trip', {
    p_customer_id: customerId, p_trip_id: trip.tripId, p_expected: trip.status, p_request: requestId,
  });
  if (error || !data) throw new Error('No se pudo cancelar. El estado puede haber cambiado; volvé a verificarlo.');
}

export function subscribeToCustomerTrip(id: number, onChange: () => void, onState: (ready: boolean) => void) {
  const channel = clientSupaBase.channel(`customer-activity:${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'taxi_trip_activity', filter: `trip_id=eq.${id}` }, onChange)
    .subscribe(status => onState(status === 'SUBSCRIBED'));
  return () => { void clientSupaBase.removeChannel(channel); };
}

export async function getCustomerTripDetails(customerId: string, tripId: number, signal: AbortSignal) {
  const { data, error } = await clientSupaBase.rpc('taxi_customer_trip_details', {
    p_customer_id: customerId, p_trip_id: tripId,
  }).abortSignal(signal).maybeSingle();
  if (error) throw error;
  return data;
}
