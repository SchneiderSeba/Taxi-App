import { clientSupaBase } from '../../supabase/client';
import { parseExpenseRow } from '../../shared/lib/domainParsers';
import { FuelIntentRejected, type FuelExpenseIntent } from './fuel-intent';
import type { Expense } from '../../types';

export type ExpenseTotals = { count: number; amount: number };
export type ExpenseCursor = { date: string; id: number };

export async function expenseTotals(ownerId: string, from: string, to: string, signal: AbortSignal, type?: string): Promise<ExpenseTotals> {
  const { data, error } = await clientSupaBase.rpc('taxi_expense_totals', {
    p_owner: ownerId, p_from: from, p_to: to, p_type: type,
  }).abortSignal(signal);
  if (error) throw error;
  const row = data?.[0];
  if (data?.length !== 1 || !row || row.expense_count === null || row.expense_total === null ||
      !Number.isSafeInteger(Number(row.expense_count)) || Number(row.expense_count) < 0 ||
      !Number.isFinite(Number(row.expense_total))) throw new Error('Resumen de gastos inválido.');
  return { count: Number(row.expense_count), amount: Number(row.expense_total) };
}

export async function expensePage(ownerId: string, from: string, to: string, signal: AbortSignal, type?: string, cursor?: ExpenseCursor) {
  const { data, error } = await clientSupaBase.rpc('taxi_expense_page', {
    p_owner: ownerId, p_from: from, p_to: to, p_type: type,
    p_before_date: cursor?.date, p_before_id: cursor?.id,
  }).abortSignal(signal);
  if (error) throw error;
  if (!Array.isArray(data) || data.some(row => row.owner_id !== ownerId)) throw new Error('Historial de gastos inválido.');
  const rows = data.slice(0, 25).map(parseExpenseRow);
  const last = rows[rows.length - 1];
  return { rows, next: data.length > 25 && last?.id !== undefined ? { date: last.date, id: last.id } : undefined };
}

export async function createExpense(ownerId: string, intent: FuelExpenseIntent): Promise<Expense> {
  if (!navigator.onLine || intent.ownerId !== ownerId) throw new Error('Cuenta sin confirmar.');
  const { data, error } = await clientSupaBase.rpc('taxi_register_fuel_expense', {
    p_owner: ownerId, p_request: intent.requestId, p_day: intent.day, p_amount: intent.amount,
  });
  if (error?.code === '22023' && error.message === 'fuel_intent_rejected') throw new FuelIntentRejected();
  if (error) throw error;
  const row = data?.[0];
  if (data?.length !== 1 || !row || row.owner_id !== ownerId || row.request_id !== intent.requestId ||
    row.date !== intent.day || row.type !== 'gas') throw new Error('No se confirmó la carga.');
  return parseExpenseRow(row);
}
