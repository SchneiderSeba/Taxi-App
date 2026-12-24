import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useExpenseRange } from '../features/expenses/useExpenseRange';
import { operationDay } from '../features/trips/lifecycle';
import { ModalDialog } from '../shared/ui/ModalDialog';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import { clearPendingFuel, FuelIntentRejected, loadPendingFuel, prepareFuelIntent, type FuelExpenseIntent } from '../features/expenses/fuel-intent';

export default function ExpenseTracker({ ownerId, revision, onAddExpense, gasUnitCost, writable }: {
  ownerId: string;
  revision: number;
  onAddExpense: (expense: FuelExpenseIntent) => Promise<void>;
  gasUnitCost: number;
  writable: boolean;
}) {
  const [showAddGas, setShowAddGas] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(() => loadPendingFuel(ownerId));
  const saving = useRef(false);
  async function handleAddGas() {
    if (!writable || !navigator.onLine || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setError('');
    let intent: FuelExpenseIntent | undefined;
    try {
      intent = prepareFuelIntent(ownerId, operationDay(), gasUnitCost);
      setPending({ intent, unreadable: false });
      await onAddExpense(intent);
      clearPendingFuel(intent);
      setPending(loadPendingFuel(ownerId));
      setShowAddGas(false);
    } catch (failure) {
      if (intent && failure instanceof FuelIntentRejected) {
        clearPendingFuel(intent);
        setPending(loadPendingFuel(ownerId));
        setError('El servidor rechazó la carga. Revisá la configuración o fecha antes de iniciar otro registro.');
      } else {
        setPending(loadPendingFuel(ownerId));
        setError(intent ? 'No pudimos confirmar la carga. Reintentá este mismo registro sin crear otro.' :
          'No pudimos preparar el registro. No se envió ninguna carga.');
      }
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }
  const today = operationDay();
  const history = useExpenseRange(today, today, revision, true, 'gas');
  const todayExpenses = history.rows;
  const amount = (cost: number) => cost.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return <section aria-labelledby="fuel-title" className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="ui-subtitle" id="fuel-title">Gastos de combustible</h2>
      {(history.totals || pending.intent) && <button type="button" className="ui-button ui-primary" disabled={!writable || pending.unreadable} onClick={() => { setError(''); setShowAddGas(true); }}>
        <Plus size={16} aria-hidden /> {pending.intent ? "Resolver carga pendiente" : "Registrar carga"}
      </button>}
    </header>
    {pending.intent && <p role="status" className="ui-notice">Hay una carga pendiente de confirmar del {pending.intent.day}. No se reenviará automáticamente.</p>}
    {pending.unreadable && <p role="alert" className="ui-notice">No se pudo leer el intento pendiente de esta cuenta. No se iniciará otro registro.</p>}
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
      <p className="ui-notice mt-3" data-tone="info">{pending.intent ? "Costo del intento pendiente:" : "Costo configurado por carga:"} <strong>{amount(pending.intent?.amount ?? gasUnitCost)}</strong></p>
      <RequestFeedback error={error} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="ui-button" data-initial-focus onClick={() => setShowAddGas(false)} disabled={isSaving}>{pending.intent ? "Cerrar" : "Cancelar"}</button>
        <button type="button" className="ui-button ui-primary" onClick={() => void handleAddGas()} disabled={isSaving || !writable || pending.unreadable}>{isSaving ? 'Registrando…' : pending.intent ? 'Reintentar registro' : 'Registrar'}</button>
      </div>
    </ModalDialog>}
  </section>;
}
