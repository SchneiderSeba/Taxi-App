import { useCallback, useEffect, useRef, useState } from 'react';
import type { Profile } from '../../types';
import { serviceErrorMessage } from '../../lib/serviceError';
import { listAvailableDrivers } from '../drivers/driver.service';

export function useDriverDirectory() {
  const [drivers, setDrivers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const sequence = useRef(0);

  const loadDrivers = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setListError(null);
    try {
      const next = await listAvailableDrivers();
      if (sequence.current === request) setDrivers(next);
    } catch (error) {
      if (sequence.current === request) setListError(serviceErrorMessage(
        error instanceof Error ? error : null,
        'No pudimos cargar la lista de conductores. Intenta nuevamente en unos segundos.'
      ));
    } finally {
      if (sequence.current === request) setLoading(false);
    }
  }, []);

  const invalidate = useCallback(() => { sequence.current++; }, []);

  useEffect(() => {
    const refresh = () => { if (!document.hidden && navigator.onLine) void loadDrivers(); };
    void loadDrivers();
    const interval = window.setInterval(refresh, 90_000);
    window.addEventListener('online', refresh);
    return () => { invalidate(); window.clearInterval(interval); window.removeEventListener('online', refresh); };
  }, [invalidate, loadDrivers]);

  return { drivers, loading, listError, loadDrivers };
}
