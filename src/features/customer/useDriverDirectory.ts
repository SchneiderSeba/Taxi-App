import { useCallback, useEffect, useRef, useState } from 'react';
import type { Profile } from '../../types';
import { serviceErrorMessage } from '../../lib/serviceError';
import { listAvailableDrivers } from '../drivers/driver.service';

const OFFLINE_MESSAGE = 'Sin conexión. Volvé a consultar el catálogo al recuperar internet.';

export function useDriverDirectory() {
  const [snapshot, setSnapshot] = useState<Profile[] | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const sequence = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  // Synchronously deny actions while a request is pending or unavailable,
  // even before React has rendered the corresponding disabled buttons.
  const confirmed = useRef<Profile[] | null>(null);

  const invalidate = useCallback(() => {
    sequence.current++;
    inFlight.current?.abort();
    inFlight.current = null;
    confirmed.current = null;
  }, []);

  const onOffline = useCallback(() => {
    invalidate();
    setRefreshing(false);
    setListError(OFFLINE_MESSAGE);
  }, [invalidate]);

  const loadDrivers = useCallback(async () => {
    if (!navigator.onLine) { onOffline(); return; }
    invalidate();
    const request = sequence.current;
    const controller = new AbortController();
    inFlight.current = controller;
    setRefreshing(true);
    setListError(null);
    try {
      const next = await listAvailableDrivers(controller.signal);
      if (sequence.current === request) {
        if (!navigator.onLine) { onOffline(); return; }
        confirmed.current = next;
        setSnapshot(next);
      }
    } catch (error) {
      if (sequence.current === request) setListError(serviceErrorMessage(
        error instanceof Error ? error : null,
        'No pudimos cargar la lista de conductores. Intenta nuevamente en unos segundos.'
      ));
    } finally {
      if (sequence.current === request) {
        inFlight.current = null;
        setRefreshing(false);
      }
    }
  }, [invalidate, onOffline]);

  const canReserveDriver = useCallback((ownerId: string) => navigator.onLine &&
    !!confirmed.current?.some(driver => driver.owner_id === ownerId && driver.available), []);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && navigator.onLine && !inFlight.current) void loadDrivers();
    };
    void loadDrivers();
    const interval = window.setInterval(refresh, 90_000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      invalidate();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [invalidate, loadDrivers, onOffline]);

  return {
    drivers: snapshot ?? [],
    hasSnapshot: snapshot !== null,
    loading: snapshot === null && refreshing,
    refreshing,
    confirmedAvailability: snapshot !== null && !refreshing && !listError,
    listError,
    loadDrivers,
    canReserveDriver,
  };
}
