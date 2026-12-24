import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useExpenseRange } from '../features/expenses/useExpenseRange';
import { operationDay } from '../features/trips/lifecycle';
import { ModalDialog } from '../shared/ui/ModalDialog';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import type { Expense } from '../types';

export default function ExpenseTracker({ revision, onAddExpense, gasUnitCost, writable }: {
  revision: number;
  onAddExpense: (expense: Omit<Expense, 'id' | 'date' | 'owner_id'>) => Promise<void>;
  gasUnitCost: number;
  writable: boolean;
}) {
  const [showAddGas, setShowAddGas] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  async function handleAddGas() {
    setIsSaving(true);
    setError('');
    try {
      await onAddExpense({ type: 'gas', amount: gasUnitCost });
      setShowAddGas(false);
    } catch {
      setError('No pudimos registrar la carga. Podés volver a intentarlo.');
    } finally { setIsSaving(false); }
  }
  const today = operationDay();
  const history = useExpenseRange(today, today, revision, true, 'gas');
  const todayExpenses = history.rows;
  const amount = (cost: number) => cost.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return <section aria-labelledby="fuel-title" className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="ui-subtitle" id="fuel-title">Gastos de combustible</h2>
      {history.totals && <button type="button" className="ui-button ui-primary" disabled={!writable} onClick={() => { setError(''); setShowAddGas(true); }}>
        <Plus size={16} aria-hidden /> Registrar carga
      </button>}
    </header>
    <RequestFeedback loading={history.loading} error={history.error} onRetry={history.refresh} loadingText="Cargando gastos de hoy…" />
    {history.totals && <>
    <dl className="grid gap-2 sm:grid-cols-2">
      <div className="ui-card p-3"><dt className="ui-muted text-sm">Gasto de hoy</dt><dd className="text-xl font-bold tabular-nums">{amount(history.totals.amount)}</dd></div>
      <div className="ui-card p-3"><dt className="ui-muted text-sm">Cargas registradas</dt><dd className="text-xl font-bold tabular-nums">{history.totals.count}</dd></div>
    </dl>
    {todayExpenses.length === 0 ? <p className="ui-empty text-sm">Todavía no registraste cargas hoy.</p> :
      <ul className="space-y-2" aria-label="Cargas de hoy">
        {todayExpenses.map((expense, index) => <li key={expense.id ?? `${expense.owner_id}-${expense.date}-${index}`}
          className="ui-card flex flex-wrap justify-between gap-2 p-3 text-sm">Carga de combustible <strong>{amount(expense.amount)}</strong></li>)}
      </ul>}
    <RequestFeedback error={history.pageError} loading={history.pageLoading} onRetry={() => void history.loadMore()} />
    {history.hasMore && !history.pageError && <button type="button" className="ui-button" disabled={history.pageLoading} onClick={() => void history.loadMore()}>Cargar más cargas</button>}
    </>}
    {showAddGas && <ModalDialog titleId="new-fuel-title" onClose={() => { if (!isSaving) setShowAddGas(false); }} className="max-w-md p-4 sm:p-6">
      <h3 id="new-fuel-title" className="ui-subtitle">Registrar carga de combustible</h3>
      <p className="ui-notice mt-3" data-tone="info">Costo configurado por carga: <strong>{amount(gasUnitCost)}</strong></p>
      <RequestFeedback error={error} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="ui-button" data-initial-focus onClick={() => setShowAddGas(false)} disabled={isSaving}>Cancelar</button>
        <button type="button" className="ui-button ui-primary" onClick={() => void handleAddGas()} disabled={isSaving || !writable}>{isSaving ? 'Registrando…' : 'Registrar'}</button>
      </div>
    </ModalDialog>}
  </section>;
}
