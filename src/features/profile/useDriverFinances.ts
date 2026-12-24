import { useCallback, useEffect, useRef, useState } from 'react';
import type { Expense, UserSettings } from '../../types';
import { createExpense } from '../expenses/expense.service';
import { useAuth } from '../auth/useAuth';
import { getDriverSettings, isNetworkUnavailable, loadCachedSettings, saveDriverSettings } from '../settings/settings.service';

type FinanceState = {
  owner?: string;
  settings: UserSettings | null;
  source: 'server' | 'cache' | null;
  settingsLoading: boolean;
  settingsError: string | null;
};

const empty = (owner?: string): FinanceState => ({
  owner, settings: null, source: null,
  settingsLoading: !!owner, settingsError: null,
});

export function useDriverFinances() {
  const { user, accountType } = useAuth();
  const ownerId = accountType === 'driver' ? user?.id : undefined;
  const [state, setState] = useState<FinanceState>(() => empty(ownerId));
  const [revision, setRevision] = useState(0);
  const [expenseRevision, setExpenseRevision] = useState(0);
  const epoch = useRef(0);
  const retry = useCallback(() => setRevision(x => x + 1), []);
  const current = state.owner === ownerId ? state : empty(ownerId);
  // Hide old account data during the render before effects have run.
  if (state.owner !== ownerId) setState(empty(ownerId));

  useEffect(() => {
    window.addEventListener('online', retry);
    window.addEventListener('offline', retry);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('offline', retry);
    };
  }, [retry]);

  useEffect(() => {
    const generation = ++epoch.current;
    const apply = (patch: Partial<FinanceState>) => {
      if (epoch.current === generation) setState(s => s.owner === ownerId ? { ...s, ...patch } : s);
    };
    setState(empty(ownerId));
    if (!ownerId) return;
    if (!navigator.onLine) {
      const cached = loadCachedSettings(ownerId);
      apply({ settings: cached, source: cached ? 'cache' : null,
        settingsLoading: false,
        settingsError: cached ? null : 'No hay configuración guardada para esta cuenta sin conexión.' });
    } else {
      void getDriverSettings(ownerId).then(settings => apply({ settings, source: 'server' }))
        .catch((error: unknown) => {
          const cached = isNetworkUnavailable(error) ? loadCachedSettings(ownerId) : null;
          apply({ settings: cached, source: cached ? 'cache' : null,
            settingsError: cached ? null : 'No pudimos cargar la configuración de tu cuenta.' });
        }).finally(() => apply({ settingsLoading: false }));

    }
    return () => { epoch.current = generation + 1; };
  }, [ownerId, revision]);

  const writable = !!ownerId && current.source === 'server' && !current.settingsLoading && navigator.onLine;
  const addExpense = useCallback(async (expense: Omit<Expense, 'id' | 'date' | 'owner_id'>) => {
    if (!ownerId || !writable || !navigator.onLine || !current.settings) throw new Error('Conectate para confirmar los datos de tu cuenta.');
    const generation = epoch.current;
    await createExpense(ownerId, expense.type === 'gas' ? { ...expense, amount: current.settings.gasUnitCost } : expense);
    if (epoch.current === generation) setExpenseRevision(value => value + 1);
  }, [ownerId, writable, current.settings]);

  const updateSettings = useCallback(async (nextSettings: UserSettings) => {
    if (!ownerId || !writable || !navigator.onLine) throw new Error('Conectate para guardar la configuración.');
    const generation = epoch.current;
    const saved = await saveDriverSettings(ownerId, nextSettings);
    if (epoch.current === generation) setState(s => s.owner === ownerId ? { ...s, settings: saved } : s);
  }, [ownerId, writable]);

  return { expenseRevision, settings: current.settings,
    source: current.source, writable, retry,
    loading: current.settingsLoading,
    error: current.settingsError, addExpense, updateSettings };
}
