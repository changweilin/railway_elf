// Pure map viewport geometry, zoom marker density, and polyline clipping helpers.

export const MAP_VIEWPORT_BUFFER_RATIO = 0.35;

export function trainMarkerDensityForZoom(zoom) {
  if (zoom == null) return { maxMarkers: 120, minGapPx: 24, screenPadPx: 48 };
  if (zoom >= 15) return { maxMarkers: 220, minGapPx: 16, screenPadPx: 64 };
  if (zoom >= 13) return { maxMarkers: 160, minGapPx: 20, screenPadPx: 56 };
  if (zoom >= 12) return { maxMarkers: 130, minGapPx: 24, screenPadPx: 56 };
  if (zoom >= 11) return { maxMarkers: 110, minGapPx: 28, screenPadPx: 48 };
  return { maxMarkers: 80, minGapPx: 34, screenPadPx: 40 };
}

export function getBufferedViewport(map, bufferRatio = MAP_VIEWPORT_BUFFER_RATIO) {
  const bounds = map.getBounds().pad(bufferRatio);
  return {
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast(),
    zoom: map.getZoom(),
  };
}

export function sameViewport(a, b) {
  if (!a || !b) return false;
  const eps = 0.00001;
  return a.zoom === b.zoom &&
    Math.abs(a.south - b.south) < eps &&
    Math.abs(a.west - b.west) < eps &&
    Math.abs(a.north - b.north) < eps &&
    Math.abs(a.east - b.east) < eps;
}

export function pointLat(p) {
  return Array.isArray(p) ? p[0] : p.lat;
}

export function pointLng(p) {
  return Array.isArray(p) ? p[1] : p.lng;
}

export function pointToLatLng(p) {
  return [pointLat(p), pointLng(p)];
}

export function pointInViewport(p, viewport) {
  if (!viewport) return true;
  const lat = pointLat(p);
  const lng = pointLng(p);
  return lat >= viewport.south && lat <= viewport.north &&
    lng >= viewport.west && lng <= viewport.east;
}

export function segmentIntersectsViewport(a, b, viewport) {
  if (!viewport) return true;
  if (pointInViewport(a, viewport) || pointInViewport(b, viewport)) return true;
  const minLat = Math.min(pointLat(a), pointLat(b));
  const maxLat = Math.max(pointLat(a), pointLat(b));
  const minLng = Math.min(pointLng(a), pointLng(b));
  const maxLng = Math.max(pointLng(a), pointLng(b));
  return maxLat >= viewport.south && minLat <= viewport.north &&
    maxLng >= viewport.west && minLng <= viewport.east;
}

export function slicePolylineToViewport(polyline, viewport) {
  if (!polyline || polyline.length < 2) return [];
  if (!viewport) return [polyline.map(pointToLatLng)];
  const segments = [];
  let current = [];
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    if (segmentIntersectsViewport(a, b, viewport)) {
      if (current.length === 0) current.push(pointToLatLng(a));
      current.push(pointToLatLng(b));
    } else if (current.length > 0) {
      if (current.length >= 2) segments.push(current);
      current = [];
    }
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}
