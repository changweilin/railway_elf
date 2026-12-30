import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA, RailUtil, TrainGen } from '../../src/rail-data.js';
import { computeLiveTrains } from '../../src/live-trains.js';

test('computeLiveTrains evaluates running/dwelling trains with valid positions and headings', () => {
  const date = new Date('2026-06-15T12:00:00');
  const lineId = RAIL_DATA.taiwan.lines[0].id;
  const dayTrains = TrainGen.generate('taiwan', date, [lineId]);
  const live = computeLiveTrains(dayTrains, date, new Set([lineId]), null, RailUtil);

  assert.ok(live.length > 0, 'Expected active trains at 12:00');
  for (const t of live) {
    assert.ok(t.phase === 'running' || t.phase === 'dwelling');
    assert.ok(Number.isFinite(t.livePos.lat) && Number.isFinite(t.livePos.lng));
    assert.ok(Number.isFinite(t.heading) && t.heading >= 0 && t.heading < 360);
  }
});

test('computeLiveTrains filters out trains outside viewport bounds', () => {
  const date = new Date('2026-06-15T12:00:00');
  const lineId = RAIL_DATA.taiwan.lines[0].id;
  const dayTrains = TrainGen.generate('taiwan', date, [lineId]);
  const emptyBounds = { south: -10, north: -9, west: -10, east: -9 };
  const live = computeLiveTrains(dayTrains, date, new Set([lineId]), emptyBounds, RailUtil);
  assert.equal(live.length, 0);
});
