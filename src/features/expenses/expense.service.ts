import { clientSupaBase } from '../../supabase/client';
import type { TablesInsert } from '../../supabase/database.types';
import { parseExpenseRow } from '../../shared/lib/domainParsers';
import { operationDay } from '../trips/lifecycle';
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

export async function createExpense(
  ownerId: string,
  expense: Omit<Expense, 'id' | 'date' | 'owner_id'>,
): Promise<Expense> {
  const payload: TablesInsert<'Expenses'> = {
    owner_id: ownerId,
    type: expense.type,
    amount: expense.amount,
    date: operationDay(),
  };
  const { data, error } = await clientSupaBase.from('Expenses').insert(payload).select().single();
  if (error) throw error;
  return parseExpenseRow(data);
}
