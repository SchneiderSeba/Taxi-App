import assert from 'node:assert/strict';
import test from 'node:test';
import { departureWaitMs, formatDepartureWait } from '../src/features/trips/lifecycle.ts';

test('scheduled departure opens exactly 60 minutes before the absolute time, regardless of zone', () => {
  const buenosAires = '2026-12-30T13:00:00-03:00';
  const instant = Date.parse('2026-12-30T15:00:00Z');
  assert.equal(departureWaitMs(buenosAires, instant - 1), 1);
  assert.equal(departureWaitMs(buenosAires, instant), 0);
  assert.equal(departureWaitMs(buenosAires, instant + 1), 0);
  assert.equal(departureWaitMs('2026-12-30T16:00:00Z', instant), 0);
  assert.equal(departureWaitMs(undefined, instant), 0);
  assert.equal(departureWaitMs('invalid', instant), null);
  assert.equal(formatDepartureWait(1), '1 s');
  assert.equal(formatDepartureWait(60_001), '1 min 1 s');
  assert.equal(formatDepartureWait(90_061_000), '1 d 1 h 1 min 1 s');
});
