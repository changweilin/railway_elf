import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trainMarkerDensityForZoom,
  sameViewport,
  pointInViewport,
  segmentIntersectsViewport,
  slicePolylineToViewport,
} from '../../src/map-viewport.js';

const vp = { south: 25.0, north: 25.1, west: 121.5, east: 121.6, zoom: 13 };

test('trainMarkerDensityForZoom scales maxMarkers up and minGapPx down with zoom', () => {
  const z9 = trainMarkerDensityForZoom(9);
  const z13 = trainMarkerDensityForZoom(13);
  const z15 = trainMarkerDensityForZoom(15);
  assert.ok(z15.maxMarkers > z13.maxMarkers && z13.maxMarkers > z9.maxMarkers);
  assert.ok(z15.minGapPx < z13.minGapPx && z13.minGapPx < z9.minGapPx);
  assert.equal(trainMarkerDensityForZoom(null).maxMarkers, 120);
});

test('sameViewport checks zoom equality and coordinate epsilon', () => {
  assert.equal(sameViewport(vp, { ...vp, south: vp.south + 1e-6 }), true);
  assert.equal(sameViewport(vp, { ...vp, south: vp.south + 1e-3 }), false);
  assert.equal(sameViewport(vp, { ...vp, zoom: 14 }), false);
  assert.equal(sameViewport(vp, null), false);
});

test('pointInViewport and segmentIntersectsViewport handle array and object coords', () => {
  assert.equal(pointInViewport([25.05, 121.55], vp), true);
  assert.equal(pointInViewport({ lat: 24.9, lng: 121.55 }, vp), false);
  // Segment crossing viewport without either endpoint inside
  assert.equal(segmentIntersectsViewport([24.95, 121.55], [25.15, 121.55], vp), true);
  // Completely disjoint segment
  assert.equal(segmentIntersectsViewport([24.0, 120.0], [24.5, 120.5], vp), false);
});

test('slicePolylineToViewport splits polyline into contiguous visible sub-segments', () => {
  const poly = [
    [24.8, 121.55],
    [25.05, 121.55], // enters vp
    [25.2, 121.55],  // exits vp
    [25.3, 121.55],  // outside
    [25.08, 121.52], // re-enters vp
    [25.02, 121.52], // stays inside
  ];
  const slices = slicePolylineToViewport(poly, vp);
  assert.equal(slices.length, 2, 'Expected two disjoint visible polyline slices');
  assert.equal(slices[0].length, 3);
  assert.equal(slices[1].length, 3);
  assert.deepEqual(slicePolylineToViewport([[25.0, 121.5]], vp), []);
});
