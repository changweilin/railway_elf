import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA, RailUtil, TrainGen } from '../../src/rail-data.js';
import { computeTrainPasses, findSegmentIndexForKm } from '../../src/train-passes.js';

const testDate = new Date('2026-06-15T12:00:00');

test('computeTrainPasses computes sorted upcoming passes for both directions', () => {
  const line = RAIL_DATA.taiwan.lines[0];
  const dayTrains = TrainGen.generate('taiwan', testDate, [line.id]);
  assert.ok(dayTrains.length > 0);

  const totalKm = line.totalKm ?? line.stations[line.stations.length - 1].km;
  const midKm = totalKm * 0.5;
  const candidateByLine = new Map([[line.id, { line, km: midKm, distKm: 0.05 }]]);
  const passes = computeTrainPasses(dayTrains, candidateByLine, testDate, RailUtil);

  assert.ok(passes.length > 0, 'Expected upcoming train passes');
  const dirs = new Set(passes.map((p) => p.direction));
  assert.ok(dirs.has('down') && dirs.has('up'), 'Expected both down and up passes');

  for (let i = 0; i < passes.length; i++) {
    const p = passes[i];
    assert.ok(p.passTime.getTime() - testDate.getTime() >= -30 * 1000, 'Should honor 30s grace cutoff');
    assert.ok(p.prevStop && p.nextStop, 'Each pass should include prevStop and nextStop');
    if (i > 0) {
      assert.ok(p.passTime.getTime() >= passes[i - 1].passTime.getTime(), 'Passes must be sorted ascending');
    }
  }
});

test('findSegmentIndexForKm matches linear scan at start, station boundaries, and out-of-range', () => {
  const dayTrains = TrainGen.generate('korea', testDate, ['AREX']);
  const down = dayTrains.find((t) => t.direction === 'down' && t.type === 'AREX');
  const up = dayTrains.find((t) => t.direction === 'up' && t.type === 'AREX');
  assert.ok(down && up);

  // Start station and boundary
  assert.equal(findSegmentIndexForKm(down.segments, down.segments[0].kmStartCanonical), 0);
  assert.equal(findSegmentIndexForKm(down.segments, down.segments[0].kmEndCanonical), 0);
  assert.equal(findSegmentIndexForKm(down.segments, -5), -1);
  assert.equal(findSegmentIndexForKm(down.segments, down.segments[down.segments.length - 1].kmEndCanonical + 5), -1);

  assert.equal(findSegmentIndexForKm(up.segments, up.segments[0].kmStartCanonical), 0);
  assert.equal(findSegmentIndexForKm(up.segments, up.segments[0].kmEndCanonical), 0);
  assert.equal(findSegmentIndexForKm(up.segments, -5), -1);
});

test('computeTrainPasses uses station arrival time when snapped to dwell start station', () => {
  const dayTrains = TrainGen.generate('taiwan', testDate, [RAIL_DATA.taiwan.lines[0].id]);
  const sample = dayTrains.find((t) => t.direction === 'down' && t.stops[0].dwellSec > 0);
  if (!sample) return;

  const snapKm = sample.segments[0].kmStartCanonical;
  const candidateByLine = new Map([[sample.line.id, { line: sample.line, km: snapKm, distKm: 0 }]]);
  const targetBefore = new Date(sample.stops[0].arrival.getTime() - 60 * 1000);
  const passes = computeTrainPasses([sample], candidateByLine, targetBefore, RailUtil);
  assert.equal(passes.length, 1);
  assert.equal(passes[0].passTime.getTime(), sample.stops[0].arrival.getTime());
});
