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

  const l9Trains = TrainGen.generate('korea', testDate, ['Seoul-Metro-9']);
  const l9Fast = l9Trains.filter((t) => t.type === 'Line 9 Fast');
  const l9All = l9Trains.filter((t) => t.type === '9호선');
  assert.ok(l9Fast.length > 0 && l9All.length > 0);
  assert.equal(l9Fast[0].stops.length, 16, 'Line 9 Fast express should have 16 stops');
  assert.ok(l9Fast[0].stops.length < l9All[0].stops.length);

  const arexTrains = TrainGen.generate('korea', testDate, ['AREX']);
  const arexDirect = arexTrains.filter((t) => t.type === 'AREX 직통');
  const arexAll = arexTrains.filter((t) => t.type === 'AREX');
  assert.ok(arexDirect.length > 0 && arexAll.length > 0, 'Expected both AREX direct and all-stop trains');
  assert.equal(arexDirect[0].stops.length, 3, 'AREX direct should stop only at Seoul, T1, and T2');
  const directDur = arexDirect[0].stops[2].arrival.getTime() - arexDirect[0].stops[0].departure.getTime();
  const allDur = arexAll[0].stops[arexAll[0].stops.length - 1].arrival.getTime() - arexAll[0].stops[0].departure.getTime();
  assert.ok(directDur < allDur, 'AREX direct travel time must be faster than all-stop AREX');

  const erlTrains = TrainGen.generate('malaysia', testDate, ['ERL-KLIA-Ekspres', 'ERL-KLIA-Transit']);
  const ekspres = erlTrains.filter((t) => t.line.id === 'ERL-KLIA-Ekspres');
  const transit = erlTrains.filter((t) => t.line.id === 'ERL-KLIA-Transit');
  assert.ok(ekspres.length > 0 && transit.length > 0);
  const maxEkspresDepMin = Math.max(...ekspres.map((t) => t.stops[0].departure.getHours() * 60 + t.stops[0].departure.getMinutes()));
  const maxTransitDepMin = Math.max(...transit.map((t) => t.stops[0].departure.getHours() * 60 + t.stops[0].departure.getMinutes()));
  assert.ok(maxEkspresDepMin < 23 * 60, `ERL-KLIA-Ekspres should stop before 23:00 (got ${maxEkspresDepMin} min)`);
  assert.ok(maxTransitDepMin >= 23 * 60, `ERL-KLIA-Transit should operate past 23:00 (got ${maxTransitDepMin} min)`);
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
