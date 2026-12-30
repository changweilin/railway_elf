// Pure O(log S) passing-time calculator for upcoming trains at snapped line positions.
const EPS_KM = 1e-6;
const DEFAULT_GRACE_MS = 30 * 1000;

/**
 * Find the first segment index whose canonical km range brackets `km`.
 * Uses O(log S) binary search exploiting monotonic canonical km ordering
 * (ascending for downbound, descending for upbound).
 */
export function findSegmentIndexForKm(segs, km) {
  const n = segs.length;
  if (n === 0) return -1;

  const ascending = segs[0].kmStartCanonical <= segs[0].kmEndCanonical;
  if (ascending) {
    if (km < segs[0].kmStartCanonical - EPS_KM || km > segs[n - 1].kmEndCanonical + EPS_KM) {
      return -1;
    }
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (segs[mid].kmEndCanonical >= km - EPS_KM) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    const seg = segs[lo];
    return km >= seg.kmStartCanonical - EPS_KM && km <= seg.kmEndCanonical + EPS_KM ? lo : -1;
  }

  // Descending (upbound)
  if (km > segs[0].kmStartCanonical + EPS_KM || km < segs[n - 1].kmEndCanonical - EPS_KM) {
    return -1;
  }
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (segs[mid].kmEndCanonical <= km + EPS_KM) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  const seg = segs[lo];
  return km <= seg.kmStartCanonical + EPS_KM && km >= seg.kmEndCanonical - EPS_KM ? lo : -1;
}

/**
 * Compute upcoming train passing times for all candidate snapped lines.
 * Drops trains that passed more than `graceMs` before `targetTime`, sorted ascending by `passTime`.
 */
export function computeTrainPasses(dayTrains, candidateByLine, targetTime, RailUtil, graceMs = DEFAULT_GRACE_MS) {
  const out = [];
  const targetMs = targetTime.getTime();

  for (let tIdx = 0; tIdx < dayTrains.length; tIdx++) {
    const train = dayTrains[tIdx];
    const snap = candidateByLine.get(train.line.id);
    if (!snap) continue;

    const segs = train.segments;
    const i = findSegmentIndexForKm(segs, snap.km);
    if (i < 0) continue;

    const stops = train.stops;
    const seg = segs[i];
    let passTime;

    // Snap-on-station handling: if the snap point sits at the segment's
    // start station with nonzero dwell, passTime = arrival of that station.
    if (Math.abs(snap.km - seg.kmStartCanonical) < EPS_KM && stops[i].dwellSec > 0) {
      passTime = stops[i].arrival;
    } else {
      const xLocalKm = Math.abs(snap.km - seg.kmStartCanonical);
      const tau = RailUtil.timeAtKmInProfile(seg.kin, xLocalKm * 1000);
      passTime = new Date(seg.tDepart.getTime() + tau * 1000);
    }

    if (passTime.getTime() - targetMs < -graceMs) continue;
    out.push({
      ...train,
      passTime,
      prevStop: stops[i],
      nextStop: stops[i + 1],
      snap,
    });
  }

  out.sort((a, b) => a.passTime - b.passTime);
  return out;
}
