import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { serviceErrorMessage } from '../../lib/serviceError';
import type { Trip, TripStatus } from '../../types';
import { useAuth } from '../auth/useAuth';
import { effectiveStatus, isActive } from './lifecycle';
import { createDriverTrip, getDriverTrip, listActiveTrips, listTripHistory, subscribeToDriverTrips, updateDriverTrip, type HistoryCursor, type NewDriverTrip } from './trip.service';
import { TripsContext } from './trips-context';

const describe = (e: unknown) => serviceErrorMessage(e instanceof Error ? e : null);
const merge = (previous: Trip[], incoming: Trip[]) => {
  const rows = new Map(previous.map(trip => [trip.id, trip]));
  for (const trip of incoming) {
    const existing = rows.get(trip.id);
    if (!existing || (trip.statusUpdatedAt ?? '') >= (existing.statusUpdatedAt ?? '')) rows.set(trip.id, trip);
  }
  return [...rows.values()].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id);
};

export function TripsProvider({ children }: { children: ReactNode }) {
  const { user, accountType } = useAuth();
  const ownerId = accountType === 'driver' ? user?.id : undefined;
  const [scope, setScope] = useState<string>();
  const [rows, setRows] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<HistoryCursor>();
  const reload = useRef<() => Promise<void>>(async () => {});
  const pendingAction = useRef(new Map<string, string>());
  const generation = useRef(0);

  useEffect(() => {
    const currentGeneration = ++generation.current;
    const valid = () => generation.current === currentGeneration;
    setScope(ownerId); setRows([]); setCursor(undefined); setError(null); setLoadingHistory(false);
    pendingAction.current.clear();
    if (!ownerId) { setLoading(false); return; }
    const driver = ownerId;
    let busy = false;
    let connected = false;
    let first = true;
    const changes = new Set<number>();
    let changeTimer: number | undefined;
    let reconcileAgain = false;

    const reconcile = async () => {
      if (!valid() || document.hidden || !navigator.onLine) { if (first) setLoading(false); return; }
      if (busy) { reconcileAgain = true; return; }
      busy = true;
      if (first) setLoading(true);
      try {
        const [active, history] = await Promise.all([listActiveTrips(driver), listTripHistory(driver)]);
        if (!valid()) return;
        const previousActive = first ? [] : await Promise.all(activeRef.current
          .filter(trip => !active.some(row => row.id === trip.id) && !history.rows.some(row => row.id === trip.id))
          .map(trip => getDriverTrip(driver, trip.id)));
        if (!valid()) return;
        setRows(previous => merge(previous, [...active, ...history.rows, ...previousActive.filter((t): t is Trip => !!t)]));
        if (first) setCursor(history.next);
        first = false;
        setError(null);
      } catch (e) { if (valid()) setError(describe(e)); }
      finally {
        busy = false;
        if (valid()) {
          setLoading(false);
          if (reconcileAgain) { reconcileAgain = false; void reconcile(); }
        }
      }
    };
    reload.current = reconcile;
    const onResume = () => { if (!document.hidden && navigator.onLine) void reconcile(); };
    void reconcile();
    const stop = subscribeToDriverTrips(driver, id => {
      changes.add(id);
      window.clearTimeout(changeTimer);
      changeTimer = window.setTimeout(() => {
        if (!valid() || document.hidden || !navigator.onLine) return;
        const ids = [...changes]; changes.clear();
        // A burst (e.g. expiry sweep) uses a bounded snapshot instead of N requests.
        if (ids.length > 10) { void reconcile(); return; }
        void Promise.all(ids.map(id => getDriverTrip(driver, id)))
          .then(items => { if (valid()) setRows(previous => merge(previous, items.filter((t): t is Trip => !!t))); })
          .catch(() => { void reconcile(); });
      }, 120);
    }, ready => {
      if (!valid()) return;
      connected = ready;
      if (ready && !first) onResume();
      else if (ready && busy) reconcileAgain = true;
    });
    const timer = window.setInterval(() => {
      if (!connected) onResume();
      if (valid() && !document.hidden) setRows(previous => {
        if (!previous.some(t => effectiveStatus(t.status, t.expiresAt) !== t.status)) return previous;
        return previous.map(t => ({ ...t, status: effectiveStatus(t.status, t.expiresAt) }));
      });
    }, 30_000);
    window.addEventListener('online', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      generation.current = currentGeneration + 1;
      stop(); window.clearTimeout(changeTimer); window.clearInterval(timer);
      window.removeEventListener('online', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [ownerId]);

  const trips = useMemo(() => scope === ownerId ? rows : [], [scope, ownerId, rows]);
  const activeRef = useRef<Trip[]>([]);
  useEffect(() => { activeRef.current = trips.filter(trip => isActive(trip.status)); }, [trips]);

  const refreshTrips = useCallback(() => reload.current(), []);
  const loadHistory = async () => {
    if (!ownerId || scope !== ownerId || !cursor || loadingHistory) return;
    const started = generation.current;
    setLoadingHistory(true);
    try {
      const result = await listTripHistory(ownerId, cursor);
      if (started === generation.current) {
        setRows(previous => merge(previous, result.rows)); setCursor(result.next); setError(null);
      }
    } catch (e) { if (started === generation.current) setError(describe(e)); }
    finally { if (started === generation.current) setLoadingHistory(false); }
  };

  const addTrip = async (trip: NewDriverTrip) => {
    if (!ownerId) throw new Error('La sesión de conductor ya no está disponible.');
    const started = generation.current;
    const created = await createDriverTrip(ownerId, trip);
    if (created && started === generation.current) setRows(previous => merge(previous, [created]));
  };
  const updateTrip = async (trip: Trip, status: TripStatus, price?: number) => {
    if (!ownerId || trip.owner_id !== ownerId) throw new Error('La sesión de conductor ya no está disponible.');
    const started = generation.current;
    const key = [trip.id, trip.status, status, price].join(':');
    const requestId = pendingAction.current.get(key) ?? crypto.randomUUID();
    pendingAction.current.set(key, requestId);
    try {
      await updateDriverTrip(trip.id, trip.status, status, requestId, price);
      pendingAction.current.delete(key);
    } finally {
      const updated = await getDriverTrip(ownerId, trip.id).catch(() => null);
      if (updated && started === generation.current) setRows(previous => merge(previous, [updated]));
    }
  };

  return <TripsContext.Provider value={{ trips, loading, error, refreshTrips, addTrip, updateTrip, loadHistory, hasMoreHistory: !!cursor, loadingHistory }}>{children}</TripsContext.Provider>;
}
