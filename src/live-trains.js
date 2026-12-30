// Pure, O(log S + log N) live-train evaluator extracted from src/app-core.js.
// Locates each running train's active stop/segment via binary search and
// computes both lat/lng and travel bearing in a single RailUtil lookup.

function findActiveStopIndex(stops, T) {
  let lo = 0, hi = stops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (stops[mid].arrival.getTime() <= T) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function computeLiveTrains(dayTrains, targetTime, mapVisibleLineIds, mapViewport, RailUtil) {
  if (!dayTrains || dayTrains.length === 0) return [];
  const T = targetTime.getTime();
  const result = [];

  for (let idx = 0; idx < dayTrains.length; idx++) {
    const train = dayTrains[idx];
    if (mapVisibleLineIds && !mapVisibleLineIds.has(train.line.id)) continue;
    const start = train.startTime.getTime();
    const end = train.endTime.getTime();
    if (T < start || T > end) continue;

    const stops = train.stops;
    const segs = train.segments;
    if (!stops || stops.length === 0) continue;

    const i = findActiveStopIndex(stops, T);
    const s = stops[i];
    let phase = null;
    let km = null;

    if (s.dwellSec > 0 && T >= s.arrival.getTime() && T <= s.departure.getTime()) {
      phase = 'dwelling';
      km = s.km;
    } else if (i < segs.length) {
      const seg = segs[i];
      const tD = seg.tDepart.getTime();
      const tA = seg.tArrive.getTime();
      if (T >= tD && T <= tA) {
        const tau = (T - tD) / 1000;
        const xLocalKm = RailUtil.kmAtTimeInProfile(seg.kin, tau) / 1000;
        const dirSign = seg.kmEndCanonical >= seg.kmStartCanonical ? 1 : -1;
        km = seg.kmStartCanonical + dirSign * xLocalKm;
        phase = 'running';
      }
    }
    if (km == null) continue;

    const { lat, lng, headingDeg } = RailUtil.positionAndHeadingAtKm(train.line, km, train.direction);
    const pos = { lat, lng };
    if (mapViewport && !RailUtil.pointInBounds(pos, mapViewport)) continue;

    result.push({ ...train, livePos: pos, liveKm: km, phase, heading: headingDeg });
  }
  return result;
}
