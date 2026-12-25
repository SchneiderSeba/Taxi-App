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
  const snapshot = useRef<CustomerTrip | null>(null);
  const accessVersion = useRef(0);
  const lastRequestId = useRef<number | undefined>(undefined);
  const cancelKey = useRef<{ tripId: number; status: string; key: string } | undefined>(undefined);
  // The ref is updated synchronously: a late read must never clear a newer
  // booking or restore data after access to the prior booking was lost.
  const clear = useCallback((expectedId: number) => {
    if (snapshot.current?.tripId !== expectedId) return;
    accessVersion.current++;
    snapshot.current = null;
    lastRequestId.current = undefined;
    cancelKey.current = undefined;
    setLastRequest(null);
    setReadError(null);
  }, []);
  const record = useCallback((trip: CustomerTrip) => {
    const current = snapshot.current;
    if (current && (current.tripId > trip.tripId ||
      (current.tripId === trip.tripId && (current.updatedAt ?? '') > (trip.updatedAt ?? '')))) return;
    if (!canSubscribe && Date.parse(trip.createdAt) + 86_400_000 <= Date.now()) {
      clear(trip.tripId);
      return;
    }
    snapshot.current = trip;
    setLastRequest(trip);
  }, [canSubscribe, clear]);
  const reconcile = useCallback((trip: CustomerTrip | null, expectedId: number | undefined, version: number) => {
    if (version !== accessVersion.current) return;
    if (trip) record(trip);
    else if (expectedId !== undefined) clear(expectedId);
    if (!snapshot.current || snapshot.current.tripId === (trip?.tripId ?? expectedId)) setReadError(null);
  }, [clear, record]);
  const guestDeadline = !canSubscribe && lastRequest ? Date.parse(lastRequest.createdAt) + 86_400_000 : undefined;
  const guestTripId = !canSubscribe ? lastRequest?.tripId : undefined;
  // Even a completed booking or an offline tab loses guest access after 24h.
  // No periodic query is needed for terminal reservations.
  useEffect(() => {
    if (guestDeadline === undefined || guestTripId === undefined) return;
    const expire = () => { if (Date.now() >= guestDeadline) clear(guestTripId); };
    const timer = window.setTimeout(expire, Math.max(0, guestDeadline - Date.now()));
    document.addEventListener('visibilitychange', expire);
    window.addEventListener('focus', expire);
    window.addEventListener('online', expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', expire);
      window.removeEventListener('focus', expire);
      window.removeEventListener('online', expire);
    };
  }, [guestDeadline, guestTripId, clear]);

  useEffect(() => {
    if (!customerId) return;
    let valid = true;
    let inFlight = false;
    const refresh = async (explicit = false) => {
      if (inFlight || (!explicit && document.hidden)) return;
      inFlight = true;
      if (explicit) setReading(true);
      const expectedId = snapshot.current?.tripId;
      const version = accessVersion.current;
      try {
        const trip = await getLastCustomerTrip(customerId);
        if (valid) reconcile(trip, expectedId, version);
      } catch {
        if (valid && version === accessVersion.current && snapshot.current?.tripId === expectedId)
          setReadError('No pudimos consultar el estado de tu reserva.');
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
  }, [customerId, reconcile, revision]);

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
    const canRead = () => valid && snapshot.current?.tripId === id && navigator.onLine && !document.hidden;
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
      const version = accessVersion.current;
      try {
        const trip = await getLastCustomerTrip(scope, id);
        if (valid) reconcile(trip, id, version);
        failures = 0;
      } catch {
        failures = Math.min(3, failures + 1);
        if (valid && failures >= 2 && version === accessVersion.current && snapshot.current?.tripId === id)
          setReadError('No pudimos actualizar el estado de tu reserva.');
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
  }, [customerId, activeTripId, expiresAt, canSubscribe, reconcile]);

  async function cancelTrip() {
    if (!customerId || !lastRequest) return;
    if (cancelKey.current?.tripId !== lastRequest.tripId || cancelKey.current?.status !== lastRequest.status) {
      cancelKey.current = { tripId: lastRequest.tripId, status: lastRequest.status, key: crypto.randomUUID() };
    }
    const id = lastRequest.tripId;
    const version = accessVersion.current;
    try { await cancelCustomerTrip(customerId, lastRequest, cancelKey.current.key); }
    finally {
      try { reconcile(await getLastCustomerTrip(customerId, id), id, version); }
      catch {
        if (version === accessVersion.current && snapshot.current?.tripId === id)
          setReadError('No pudimos actualizar el estado de tu reserva.');
      }
    }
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
