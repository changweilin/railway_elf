import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA, RailUtil } from '../../src/rail-data.js';

const twLine = RAIL_DATA.taiwan.lines[0];

test('RailUtil.haversine computes plausible Taipei-Taichung distance in km', () => {
  const d = RailUtil.haversine({ lat: 25.0478, lng: 121.5170 }, { lat: 24.1368, lng: 120.6850 });
  assert.ok(d > 125 && d < 140, `Expected ~132 km, got ${d}`);
});

test('RailUtil.positionAtKm binary search matches endpoints and interpolates midpoint', () => {
  const first = twLine.stations[0];
  const last = twLine.stations[twLine.stations.length - 1];
  const pStart = RailUtil.positionAtKm(twLine, first.km);
  const pEnd = RailUtil.positionAtKm(twLine, last.km);
  assert.ok(Math.abs(pStart.lat - first.lat) < 1e-4);
  assert.ok(Math.abs(pEnd.lat - last.lat) < 1e-4);

  const midKm = (first.km + last.km) / 2;
  const pMid = RailUtil.positionAtKm(twLine, midKm);
  assert.ok(Number.isFinite(pMid.lat) && Number.isFinite(pMid.lng));
});

test('RailUtil.positionAndHeadingAtKm returns valid bearing and reverses for up vs down', () => {
  const midKm = (twLine.stations[0].km + twLine.stations[1].km) / 2;
  const down = RailUtil.positionAndHeadingAtKm(twLine, midKm, 'down');
  const up = RailUtil.positionAndHeadingAtKm(twLine, midKm, 'up');
  assert.ok(Math.abs(down.lat - up.lat) < 1e-9);
  assert.ok(Math.abs(down.lng - up.lng) < 1e-9);
  const delta = Math.abs(down.headingDeg - up.headingDeg) % 360;
  const diff = Math.abs(delta - 180);
  assert.ok(diff < 1e-6, `Expected opposite bearings, got ${down.headingDeg} vs ${up.headingDeg}`);
});

test('RailUtil.closestOnLine supports fast BBox pruning via maxDistKm', () => {
  const farPoint = { lat: 0, lng: 0 };
  assert.equal(RailUtil.closestOnLine(farPoint, twLine, 5), null);

  const nearPoint = { lat: twLine.stations[0].lat, lng: twLine.stations[0].lng };
  const hit = RailUtil.closestOnLine(nearPoint, twLine, 5);
  assert.ok(hit && hit.dist < 0.5, `Expected snap < 0.5 km, got ${hit?.dist}`);
});

test('RailUtil kinematic profile round-trips kmAtTimeInProfile and timeAtKmInProfile', () => {
  const a = twLine.stations[0];
  const b = twLine.stations[1];
  const pts = RailUtil.shapeBetween(twLine, a.km, b.km);
  const prof = RailUtil.kinematicProfile(pts, 110 / 3.6, 0.7, 0.8, 0.65);
  assert.ok(prof.L > 0 && prof.T > 0);
  const halfT = prof.T / 2;
  const x = RailUtil.kmAtTimeInProfile(prof, halfT);
  const tBack = RailUtil.timeAtKmInProfile(prof, x);
  assert.ok(Math.abs(tBack - halfT) < 1e-3, `Round-trip error: ${tBack} vs ${halfT}`);
});

test('RailUtil.normalizeName equates 臺 and 台', () => {
  assert.equal(RailUtil.normalizeName('臺北'), '台北');
  assert.equal(RailUtil.namesEqual('臺東', '台東'), true);
});
