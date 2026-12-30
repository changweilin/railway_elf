import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA, TrainGen } from '../../src/rail-data.js';

const testDate = new Date('2026-06-15T12:00:00');

test('TrainGen.generate produces monotonic stops/segments and reuses per-line cache', () => {
  const lineA = RAIL_DATA.taiwan.lines[0].id;
  const lineB = RAIL_DATA.taiwan.lines[1].id;

  const onlyA = TrainGen.generate('taiwan', testDate, [lineA]);
  assert.ok(onlyA.length > 0, 'Expected trains for lineA');

  const both = TrainGen.generate('taiwan', testDate, [lineA, lineB]);
  assert.ok(both.length > onlyA.length, 'Expected combined train list');

  const reused = both.find((t) => t.id === onlyA[0].id);
  assert.strictEqual(reused, onlyA[0], 'Expected cached train objects to be reused across line subsets');

  const sample = onlyA[0];
  assert.ok(sample.stops.length >= 2);
  assert.equal(sample.segments.length, sample.stops.length - 1);
  for (let i = 1; i < sample.stops.length; i++) {
    assert.ok(
      sample.stops[i].arrival.getTime() >= sample.stops[i - 1].departure.getTime(),
      'Stop times must be non-decreasing'
    );
  }
});

test('TrainGen honors short-turn stationIdxStart/stationIdxEnd on Korea lines', () => {
  const gjTrains = TrainGen.generate('korea', testDate, ['Gyeongui-Jungang']);
  const shortTurns = gjTrains.filter((t) => t.type === 'Gyeongui short-turn');
  const fullRuns = gjTrains.filter((t) => t.type === '경의중앙선');
  assert.ok(shortTurns.length > 0 && fullRuns.length > 0);
  assert.equal(shortTurns[0].stops.length, 24, 'Short-turn 0..23 must have 24 stops');
  assert.ok(fullRuns[0].stops.length > shortTurns[0].stops.length, 'Full run should have more stops than short-turn');
  assert.equal(shortTurns[0].stops[0].stationIdx, 0);
  assert.equal(shortTurns[0].stops[23].stationIdx, 23);
});

test('TrainGen.resolveTemplateStopIndices supports stopIndices and skipStationIndices', () => {
  const line = RAIL_DATA.korea.lines.find((l) => l.id === 'AREX');
  assert.ok(line, 'AREX line should exist');

  const direct = TrainGen.resolveTemplateStopIndices(line, { stopIndices: [0, 12, 13] });
  assert.deepEqual(direct, [0, 12, 13]);

  const skipMid = TrainGen.resolveTemplateStopIndices(line, { skipStationIndices: [1, 2, 3] });
  assert.equal(skipMid[0], 0);
  assert.equal(skipMid[skipMid.length - 1], line.stations.length - 1);
  assert.ok(!skipMid.includes(1) && !skipMid.includes(2) && !skipMid.includes(3));
});

test('TrainGen.generate returns empty array for empty filter or unknown region', () => {
  assert.deepEqual(TrainGen.generate('taiwan', testDate, []), []);
  assert.deepEqual(TrainGen.generate('nonexistent', testDate), []);
});
