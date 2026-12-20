import { useEffect, useState, useRef } from 'react';
import { useAuth } from '../auth/useAuth';
import type { HistoryCursor } from './trip.service';
import { searchDriverTrips, type DriverSearchRow, type DriverTripFilter } from './driver-search.service';

interface PageState {
  key: string;
  rows: DriverSearchRow[];
  next?: HistoryCursor;
  error?: string;
}

export function useDriverSearch(filter: DriverTripFilter, draft: string, tripRevision: string) {
  const { user, accountType } = useAuth();
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState<PageState>();
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState('');
  const pageRequest = useRef<AbortController>();
  const term = draft.trim();
  const ownerId = accountType === 'driver' ? user?.id : undefined;
  const key = JSON.stringify([ownerId, filter, term, tripRevision, refresh]);
  const current = page?.key === key ? page : undefined;

  useEffect(() => {
    if (!ownerId) return;
    setPaging(false);
    setPageError('');
    const controller = new AbortController();
    const debounce = window.setTimeout(async () => {
      try {
        const result = await searchDriverTrips(filter, term, controller.signal);
        if (!controller.signal.aborted) setPage({ key, ...result });
      } catch {
        if (!controller.signal.aborted) setPage({ key, rows: [], error: 'No pudimos consultar tus viajes.' });
      }
    }, term ? 240 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(debounce);
      pageRequest.current?.abort();
      pageRequest.current = undefined;
    };
  }, [filter, key, ownerId, term]);

  async function loadMore() {
    if (!current?.next || pageRequest.current) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setPaging(true);
    setPageError('');
    try {
      const result = await searchDriverTrips(filter, term, controller.signal, current.next);
      if (!controller.signal.aborted) {
        const known = new Set(current.rows.map(row => row.id));
        setPage({ key, rows: [...current.rows, ...result.rows.filter(row => !known.has(row.id))], next: result.next });
      }
    } catch {
      if (!controller.signal.aborted) setPageError('No pudimos cargar más viajes.');
    } finally {
      if (pageRequest.current === controller) {
        pageRequest.current = undefined;
        setPaging(false);
      }
    }
  }

  return { rows: current?.rows ?? [], loading: !current && Boolean(ownerId), paging, hasMore: Boolean(current?.next),
    error: current?.error, pageError, loadMore, retry: () => setRefresh(previous => previous + 1) };
}
