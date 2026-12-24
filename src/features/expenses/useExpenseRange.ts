import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import type { Expense } from '../../types';
import { expensePage, expenseTotals, type ExpenseCursor, type ExpenseTotals } from './expense.service';

type Result = {
  key: string;
  totals: ExpenseTotals | null;
  rows: Expense[];
  next?: ExpenseCursor;
  error: string | null;
  pageError?: string;
};

export function useExpenseRange(from: string, to: string, revision: number, valid = true, type?: string) {
  const { user, accountType } = useAuth();
  const ownerId = accountType === 'driver' ? user?.id : undefined;
  const [reload, setReload] = useState(0);
  const scope = valid && ownerId ? JSON.stringify([ownerId, from, to, type ?? null, revision, reload]) : null;
  const [result, setResult] = useState<Result | null>(null);
  const [pageLoading, setPageLoading] = useState<string | null>(null);
  const pageRequest = useRef<AbortController | null>(null);
  const refresh = () => setReload(value => value + 1);

  useEffect(() => {
    const changed = () => setReload(value => value + 1);
    window.addEventListener('online', changed);
    window.addEventListener('offline', changed);
    return () => {
      window.removeEventListener('online', changed);
      window.removeEventListener('offline', changed);
    };
  }, []);
  useEffect(() => {
    if (!scope || !ownerId) return;
    setPageLoading(null);
    setResult(null);
    const controller = new AbortController();
    const publish = (next: Result) => { if (!controller.signal.aborted) setResult(next); };
    if (!navigator.onLine) publish({ key: scope, totals: null, rows: [], error: 'Historial de gastos no disponible sin conexión.' });
    else void Promise.all([
      expenseTotals(ownerId, from, to, controller.signal, type),
      expensePage(ownerId, from, to, controller.signal, type),
    ]).then(([totals, page]) => {
      publish({ key: scope, totals, ...page, error: null });
    }, () => publish({ key: scope, totals: null, rows: [], error: 'No pudimos consultar los gastos registrados.' }));
    return () => {
      controller.abort();
      pageRequest.current?.abort();
      pageRequest.current = null;
    };
  }, [scope, ownerId, from, to, type]);

  const current = result?.key === scope ? result : null;
  const loadMore = async () => {
    if (!ownerId || !scope || !current?.next || pageRequest.current || !navigator.onLine) return;
    const cursor = current.next;
    const controller = new AbortController();
    pageRequest.current = controller;
    setPageLoading(scope);
    try {
      const page = await expensePage(ownerId, from, to, controller.signal, type, cursor);
      if (!controller.signal.aborted) setResult(old => old?.key === scope
        ? { ...old, ...page, rows: [...old.rows, ...page.rows], pageError: undefined } : old);
    } catch {
      if (!controller.signal.aborted) setResult(old => old?.key === scope
        ? { ...old, pageError: 'No pudimos cargar más gastos. Los datos anteriores siguen disponibles.' } : old);
    } finally {
      if (pageRequest.current === controller) {
        pageRequest.current = null;
        setPageLoading(null);
      }
    }
  };

  return { totals: current?.totals ?? null, rows: current?.rows ?? [], hasMore: Boolean(current?.next),
    error: current?.error, loading: Boolean(scope && !current),
    pageLoading: pageLoading === scope, pageError: current?.pageError, refresh, loadMore };
}
