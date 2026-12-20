import type { Database } from '../../supabase/database.types';
import type { Expense } from '../../types';
import { tripCurrency, type VerifiedCurrency } from '../trips/money.ts';

export type ReportDay = Database['public']['Functions']['taxi_driver_daily_totals']['Returns'][number];

export function validReportRange(from: string, to: string) {
  const length = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return length >= 0 && length <= 370;
}

const cents = (value: number) => Math.round(value * 100);

export function summarizeReport(days: readonly ReportDay[]) {
  // The RPC only returns explicit completed trips and verified payment attempts.
  // ARS is enforced by the payment/quote schema; keep this currency bucket separate
  // from manual expenses, which have no verified currency.
  const sums = days.reduce((sum, day) => ({
    served: sum.served + Number(day.served),
    value: sum.value + cents(Number(day.service_value)),
    gross: sum.gross + cents(Number(day.online_gross)),
    refunded: sum.refunded + cents(Number(day.online_refunded)),
  }), { served: 0, value: 0, gross: 0, refunded: 0 });
  const result: Record<VerifiedCurrency, { serviceValue: number; gross: number; refunded: number; net: number }> = {
    [tripCurrency]: { serviceValue: sums.value / 100, gross: sums.gross / 100, refunded: sums.refunded / 100, net: (sums.gross - sums.refunded) / 100 },
  };
  return { served: sums.served, byCurrency: result };
}

export function summarizeRecordedExpenses(expenses: readonly Expense[], from: string, to: string) {
  return expenses.filter(expense => expense.date >= from && expense.date <= to).reduce((sum, expense) => ({
    count: sum.count + 1,
    amount: sum.amount + expense.amount,
  }), { count: 0, amount: 0 });
}
