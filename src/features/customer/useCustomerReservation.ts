import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelCustomerTrip, subscribeToCustomerTrip, getLastCustomerTrip, requestCustomerTrip,
  type CustomerTrip,
} from '../drivers/driver.service';
import { isActive } from '../trips/lifecycle';

export interface TripRequestForm {
  passengerName: string;
  pickup: string;
  destination: string;
  pickupRef?: string;
  destinationRef?: string;
  phone: string;
  preferredTime: string;
}

export const initialTripForm: TripRequestForm = {
  passengerName: '', pickup: '', destination: '', phone: '', preferredTime: '',
};

// The view mounts a new instance for each identity, so results from old writes
// cannot replace the new session's reservation, form, or feedback.
export function useCustomerReservation(customerId: string | null, canSubscribe: boolean) {
  const [lastRequest, setLastRequest] = useState<CustomerTrip | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const lastRequestId = useRef<number | undefined>(undefined);
  const cancelKey = useRef<{ tripId: number; status: string; key: string } | undefined>(undefined);
  const record = useCallback((trip: CustomerTrip | null) => {
    if (!trip) return;
    setLastRequest(current => {
      if (current && (current.tripId > trip.tripId ||
        (current.tripId === trip.tripId && (current.updatedAt ?? '') > (trip.updatedAt ?? '')))) return current;
      return trip;
    });
  }, []);

  useEffect(() => {
    if (!customerId) return;
    let valid = true;
    let inFlight = false;
    const refresh = async (explicit = false) => {
      if (inFlight || (!explicit && document.hidden)) return;
      inFlight = true;
      if (explicit) setReading(true);
      try {
        const trip = await getLastCustomerTrip(customerId);
        if (valid) { record(trip); setReadError(null); }
      } catch {
        if (valid) setReadError('No pudimos consultar el estado de tu reserva.');
      } finally {
        inFlight = false;
        if (valid) setReading(false);
      }
    };
    void refresh(true);
    const onResume = () => { if (navigator.onLine) void refresh(); };
    window.addEventListener('online', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => { valid = false; window.removeEventListener('online', onResume); document.removeEventListener('visibilitychange', onResume); };
  }, [customerId, record, revision]);

  const activeTripId = lastRequest && isActive(lastRequest.status) ? lastRequest.tripId : undefined;
  const expiresAt = lastRequest?.status === 'requested' ? lastRequest.expiresAt : undefined;
  useEffect(() => {
    if (!customerId || !activeTripId) return;
    const scope = customerId;
    const id = activeTripId;
    let valid = true;
    let connected = false;
    let running = false;
    let queued = false;
    let failures = 0;
    let timer: number | undefined;
    const canRead = () => valid && navigator.onLine && !document.hidden;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!canRead() || (connected && failures === 0)) return;
      timer = window.setTimeout(() => { void refresh(); }, Math.min(60_000, 10_000 * 2 ** failures));
    };
    const refresh = async () => {
      if (!canRead()) return;
      if (running) { queued = true; return; }
      running = true;
      window.clearTimeout(timer);
      try {
        const trip = await getLastCustomerTrip(scope, id);
        if (valid) { record(trip); setReadError(null); }
        failures = 0;
      } catch {
        failures = Math.min(3, failures + 1);
        if (valid && failures >= 2) setReadError('No pudimos actualizar el estado de tu reserva.');
      }
      finally {
        running = false;
        if (queued) { queued = false; void refresh(); }
        else schedule();
      }
    };
    const onResume = () => { if (canRead()) void refresh(); else window.clearTimeout(timer); };
    const stop = canSubscribe ? subscribeToCustomerTrip(id, onResume, ready => {
      connected = ready;
      if (ready) onResume(); else schedule();
    }) : undefined;
    // The initial identity snapshot already supplied the state; reconcile after subscribing
    // or when a local submission supplied only an optimistic snapshot.
    if (!expiresAt && lastRequestId.current === id) onResume(); else schedule();
    const expiry = expiresAt ? window.setTimeout(onResume, Math.max(100, Date.parse(expiresAt) - Date.now() + 100)) : undefined;
    window.addEventListener('online', onResume);
    window.addEventListener('offline', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      valid = false; stop?.(); window.clearTimeout(timer); window.clearTimeout(expiry);
      window.removeEventListener('online', onResume); window.removeEventListener('offline', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [customerId, activeTripId, expiresAt, canSubscribe, record]);

  async function cancelTrip() {
    if (!customerId || !lastRequest) return;
    if (cancelKey.current?.tripId !== lastRequest.tripId || cancelKey.current?.status !== lastRequest.status) {
      cancelKey.current = { tripId: lastRequest.tripId, status: lastRequest.status, key: crypto.randomUUID() };
    }
    try { await cancelCustomerTrip(customerId, lastRequest, cancelKey.current.key); }
    finally { record(await getLastCustomerTrip(customerId, lastRequest.tripId).catch(() => null)); }
  }

  async function submitTrip(ownerId: string, driverName: string, form: TripRequestForm) {
    if (!customerId) throw new Error('No pudimos inicializar tu solicitud. Recargá la página e intentá nuevamente.');
    const { passengerName, pickup, destination } = form;
    if (![passengerName, pickup, destination].every(field => field.trim())) {
      throw new Error('Nombre, punto de partida y destino son obligatorios.');
    }
    const data = await requestCustomerTrip({ customerId, ownerId, ...form });
    lastRequestId.current = data.trip_id;
    record({ tripId: data.trip_id, driverName, pickup, destination, createdAt: data.created_at, status: 'requested' });
  }

  return { lastRequest, reading, readError, reload: () => setRevision(value => value + 1), submitTrip, cancelTrip };
}
