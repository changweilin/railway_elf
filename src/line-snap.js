// Pure rail-line snapping & multi-line candidate clustering logic.
export const DEFAULT_MAX_SNAP_DIST_KM = 2;
export const DEFAULT_CANDIDATE_GRACE_KM = 1.0;

/**
 * Find all rail lines within snap tolerance of `location`, sorted by distance.
 * Returns `{ candidates, offRail }`:
 * - When no line is within `maxSnapDistKm`, `candidates` is empty and `offRail`
 *   reports the closest line's name and distance.
 * - Otherwise, returns all lines within `maxSnapDistKm` and within
 *   `best.dist + candidateGraceKm`.
 */
export function computeLineCandidates(
  location,
  visibleLines,
  RailUtil,
  { maxSnapDistKm = DEFAULT_MAX_SNAP_DIST_KM, candidateGraceKm = DEFAULT_CANDIDATE_GRACE_KM } = {},
) {
  if (!location || !visibleLines || visibleLines.length === 0) {
    return { candidates: [], offRail: null };
  }

  const all = visibleLines
    .map((line) => ({ ...RailUtil.closestOnLine(location, line), line }))
    .sort((a, b) => a.dist - b.dist);

  const best = all[0];
  if (!best) return { candidates: [], offRail: null };
  if (best.dist > maxSnapDistKm) {
    return { candidates: [], offRail: { lineName: best.line.name, dist: best.dist } };
  }

  const candidates = all.filter(
    (c) => c.dist <= maxSnapDistKm && c.dist <= best.dist + candidateGraceKm,
  );
  return { candidates, offRail: null };
}
