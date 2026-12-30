import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA, RailUtil } from '../../src/rail-data.js';
import { computeLineCandidates, DEFAULT_MAX_SNAP_DIST_KM } from '../../src/line-snap.js';

test('computeLineCandidates snaps Taipei Main Station to nearby lines sorted by distance', () => {
  const taipeiMain = { lat: 25.0478, lng: 121.5170 };
  const { candidates, offRail } = computeLineCandidates(taipeiMain, RAIL_DATA.taiwan.lines, RailUtil);

  assert.equal(offRail, null);
  assert.ok(candidates.length > 0, 'Expected at least one candidate near Taipei Main Station');
  for (let i = 0; i < candidates.length; i++) {
    assert.ok(candidates[i].dist <= DEFAULT_MAX_SNAP_DIST_KM);
    if (i > 0) {
      assert.ok(candidates[i].dist >= candidates[i - 1].dist, 'Candidates must be sorted ascending by distance');
    }
  }
});

test('computeLineCandidates reports offRail when location is far from all lines', () => {
  const ocean = { lat: 22.0, lng: 125.0 };
  const { candidates, offRail } = computeLineCandidates(ocean, RAIL_DATA.taiwan.lines, RailUtil);

  assert.deepEqual(candidates, []);
  assert.ok(offRail, 'Expected offRail metadata');
  assert.ok(offRail.dist > DEFAULT_MAX_SNAP_DIST_KM);
  assert.ok(typeof offRail.lineName === 'string' && offRail.lineName.length > 0);
});

test('computeLineCandidates handles missing location or empty line list', () => {
  assert.deepEqual(computeLineCandidates(null, RAIL_DATA.taiwan.lines, RailUtil), { candidates: [], offRail: null });
  assert.deepEqual(computeLineCandidates({ lat: 25.0478, lng: 121.5170 }, [], RailUtil), { candidates: [], offRail: null });
});
