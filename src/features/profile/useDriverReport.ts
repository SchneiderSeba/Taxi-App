import { useEffect, useState } from 'react';
import { clientSupaBase } from '../../supabase/client';
import { useAuth } from '../auth/useAuth';
import { validReportRange, type ReportDay } from './driver-report';

export function useDriverReport(from: string, to: string) {
  const { user, accountType } = useAuth();
  const valid = validReportRange(from, to);
  const scope = valid && accountType === 'driver' && user ? `${user.id}/${from}/${to}` : null;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; days: ReportDay[]; error: string | null } | null>(null);
  const key = scope ? `${scope}/${revision}` : null;
  useEffect(() => {
    if (!key) return;
    let active = true;
    const controller = new AbortController();
    const failure = () => {
      if (active) setResult({ key, error: 'No se pudo cargar el reporte.', days: [] });
    };
    void clientSupaBase.rpc('taxi_driver_daily_totals', { p_from: from, p_to: to }).abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (error) failure();
        else if (active) setResult({ key, days: data ?? [], error: null });
      }, failure);
    return () => { active = false; controller.abort(); };
  }, [from, to, key]);

  const current = result?.key === key ? result : null;
  return { valid, days: current?.days ?? [], error: current?.error, loading: Boolean(key && !current), refresh: () => setRevision(previous => previous + 1) };
}
