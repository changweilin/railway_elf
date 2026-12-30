import test from 'node:test';
import assert from 'node:assert/strict';
import { formatClock, formatCountdown, sameDayISO } from '../../src/app-format.js';

test('formatClock zero-pads hours and minutes', () => {
  assert.equal(formatClock(new Date('2026-06-15T05:07:00')), '05:07');
  assert.equal(formatClock(new Date('2026-06-15T23:59:00')), '23:59');
});

test('sameDayISO formats YYYY-MM-DD with zero padding', () => {
  assert.equal(sameDayISO(new Date('2026-01-05T12:00:00')), '2026-01-05');
  assert.equal(sameDayISO(new Date('2026-12-30T12:00:00')), '2026-12-30');
});

test('formatCountdown covers past, imminent, minutes, and hours buckets', () => {
  assert.deepEqual(formatCountdown(-90 * 60_000), { text: '已過', unit: '時', cls: 'past' });
  assert.deepEqual(formatCountdown(-5 * 60_000), { text: '-5', unit: '分', cls: 'past' });
  assert.deepEqual(formatCountdown(20_000), { text: '現', unit: '即將通過', cls: 'imminent' });
  assert.deepEqual(formatCountdown(3 * 60_000), { text: '3', unit: '分鐘後', cls: 'imminent' });
  assert.deepEqual(formatCountdown(15 * 60_000), { text: '15', unit: '分鐘', cls: '' });
  assert.deepEqual(formatCountdown(125 * 60_000), { text: '2:05', unit: '小時後', cls: '' });
});
