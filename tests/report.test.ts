import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeRecordedExpenses, summarizeReport, validReportRange } from '../src/features/profile/driver-report.ts';
import { driverNextAction, passengerCanCancel } from '../src/features/trips/lifecycle.ts';
import { formatTripAmount } from '../src/features/trips/money.ts';

test('verified online gross/refunds stay separate from quoted fares and manual expenses', () => {
  const result = summarizeReport([
    { day: '2026-12-01', served: 1, service_value: 30, online_gross: 0.1, online_refunded: 0 },
    { day: '2026-12-02', served: 2, service_value: 75.5, online_gross: 0.2, online_refunded: 0.05 },
    { day: '2026-12-03', served: 1, service_value: 80, online_gross: 0, online_refunded: 0 },
  ]);
  assert.equal(result.served, 4);
  assert.deepEqual(result.byCurrency.ARS, { serviceValue: 185.5, gross: 0.3, refunded: 0.05, net: 0.25 });
  assert.match(formatTripAmount(90), /moneda no verificada/);
  assert.match(formatTripAmount(90, 'ARS'), /ARS/);
});
test('date bounds include both endpoints and exclude costs outside the period', () => {
  assert.equal(validReportRange('2026-12-02', '2026-12-01'), false);
  assert.equal(validReportRange('', '2026-12-01'), false);
  assert.equal(validReportRange('2025-01-01', '2026-12-01'), false);
  assert.equal(validReportRange('2026-12-01', '2026-12-03'), true);
  assert.deepEqual(summarizeRecordedExpenses([
    { id: 1, owner_id: 'D', type: 'fuel', amount: 3, date: '2026-12-01' },
    { id: 2, owner_id: 'D', type: 'fuel', amount: 5, date: '2026-12-03' },
    { id: 3, owner_id: 'D', type: 'fuel', amount: 50, date: '2026-12-04' },
  ], '2026-12-01', '2026-12-03'), { count: 2, amount: 8 });
});
test('labels are presentation, not status transitions', () => {
  assert.equal(driverNextAction('en_route')?.next, 'arrived');
  assert.equal(driverNextAction('completed'), undefined);
  assert.equal(passengerCanCancel('accepted'), true);
  assert.equal(passengerCanCancel('en_route'), false);
});
