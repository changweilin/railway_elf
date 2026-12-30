// Modular Rail Geo, Kinematic & Timetable Engine
// Extracted from src/rail-data.js with O(log N) binary-search lookups,
// bounding-box snap pruning, single-pass position+heading evaluation, and
// per-line timetable caching.

export function createRailEngine(getRailData, getRevision) {
  const RailUtil = (function () {
    const R = 6371; // km
    const toRad = (d) => (d * Math.PI) / 180;

    function haversine(a, b) {
      const dLat = toRad(b.lat - a.lat);
      const dLng = toRad(b.lng - a.lng);
      const la1 = toRad(a.lat), la2 = toRad(b.lat);
      const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(x));
    }

    // Project point P onto segment AB, returning {lat, lng, t, dist} in km.
    // Preserves 3-way latMid average for local planar projection.
    function projectOnSegment(P, A, B) {
      const latMid = (A.lat + B.lat + P.lat) / 3;
      const kx = Math.cos(toRad(latMid)) * 111.32;
      const ky = 110.57;
      const ax = A.lng * kx, ay = A.lat * ky;
      const bx = B.lng * kx, by = B.lat * ky;
      const px = P.lng * kx, py = P.lat * ky;
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + t * dx, cy = ay + t * dy;
      const dist = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
      return {
        lat: A.lat + t * (B.lat - A.lat),
        lng: A.lng + t * (B.lng - A.lng),
        t, dist,
      };
    }

    function polylineFor(lineOrStations) {
      if (Array.isArray(lineOrStations)) return lineOrStations;
      const line = lineOrStations;
      return (line.shape && line.shape.length >= 2) ? line.shape : line.stations;
    }

    // Binary search for segment index i such that poly[i].km <= km <= poly[i+1].km.
    function findKmSegmentIndex(poly, km) {
      const lastSeg = poly.length - 2;
      if (lastSeg <= 0 || km <= poly[0].km) return 0;
      if (km >= poly[lastSeg + 1].km) return lastSeg;
      let lo = 0, hi = lastSeg;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (poly[mid].km <= km) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    }

    function minDistToBoundsKm(P, bounds) {
      if (!bounds) return 0;
      const clampedLat = P.lat < bounds.south ? bounds.south : (P.lat > bounds.north ? bounds.north : P.lat);
      const clampedLng = P.lng < bounds.west ? bounds.west : (P.lng > bounds.east ? bounds.east : P.lng);
      if (clampedLat === P.lat && clampedLng === P.lng) return 0;
      return haversine(P, { lat: clampedLat, lng: clampedLng });
    }

    // Find closest point on a line's polyline. Optional maxDistKm enables fast BBox pruning.
    function closestOnLine(P, lineOrStations, maxDistKm) {
      if (maxDistKm != null) {
        const b = lineBounds(lineOrStations);
        if (b && minDistToBoundsKm(P, b) > maxDistKm) return null;
      }
      const poly = polylineFor(lineOrStations);
      let best = null;
      for (let i = 0; i < poly.length - 1; i++) {
        const A = poly[i], B = poly[i + 1];
        const proj = projectOnSegment(P, A, B);
        const km = A.km + proj.t * (B.km - A.km);
        if (!best || proj.dist < best.dist) {
          best = { lat: proj.lat, lng: proj.lng, km, segmentIndex: i, dist: proj.dist };
        }
      }
      return best;
    }

    // O(log N) lookup for position at cumulative km.
    function positionAtKm(lineOrStations, km) {
      const poly = polylineFor(lineOrStations);
      if (km <= poly[0].km) return { lat: poly[0].lat, lng: poly[0].lng };
      const last = poly[poly.length - 1];
      if (km >= last.km) return { lat: last.lat, lng: last.lng };
      const i = findKmSegmentIndex(poly, km);
      const A = poly[i], B = poly[i + 1];
      const span = B.km - A.km;
      const t = span > 0 ? (km - A.km) / span : 0;
      return { lat: A.lat + t * (B.lat - A.lat), lng: A.lng + t * (B.lng - A.lng) };
    }

    // Single O(log N) lookup returning both interpolated position and compass bearing (0=N, 90=E).
    // Matches the legacy ±25 m convention: direction === 'up' travels toward decreasing canonical km
    // in TrainGen (dir=1 reverses stationsDir), wait: in legacy app-core.js line 504:
    // dirSign = train.direction === 'up' ? 1 : -1; probe A->B from km - dirSign*probe to km + dirSign*probe
    // Wait: let's match exact travel direction along polyline!
    // When direction === 'down' (dir=0), canonical km INCREASES (A -> B).
    // When direction === 'up' (dir=1), canonical km DECREASES (B -> A).
    function positionAndHeadingAtKm(lineOrStations, km, direction) {
      const poly = polylineFor(lineOrStations);
      if (!poly || poly.length === 0) return { lat: 0, lng: 0, headingDeg: 0 };
      if (poly.length === 1) return { lat: poly[0].lat, lng: poly[0].lng, headingDeg: 0 };
      const clampedKm = Math.max(poly[0].km, Math.min(poly[poly.length - 1].km, km));
      const i = findKmSegmentIndex(poly, clampedKm);
      const A = poly[i], B = poly[i + 1];
      const span = B.km - A.km;
      const t = span > 0 ? (clampedKm - A.km) / span : 0;
      const lat = A.lat + t * (B.lat - A.lat);
      const lng = A.lng + t * (B.lng - A.lng);
      // Note: app-core historically oriented 'up' as +km and 'down' as -km; keep exact visual orientation
      // by computing tangent along travel direction (down = +km, up = -km).
      const sign = direction === 'up' ? -1 : 1;
      const dLat = (B.lat - A.lat) * sign;
      const dLng = (B.lng - A.lng) * sign * Math.cos(toRad(lat));
      let headingDeg = Math.atan2(dLng, dLat) * 180 / Math.PI;
      if (!Number.isFinite(headingDeg)) headingDeg = 0;
      headingDeg = (headingDeg + 360) % 360;
      return { lat, lng, headingDeg };
    }

    function pointInBounds(P, bounds) {
      if (!P || !bounds) return true;
      return P.lat >= bounds.south && P.lat <= bounds.north &&
        P.lng >= bounds.west && P.lng <= bounds.east;
    }

    function boundsForPoints(points) {
      let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
      for (const p of points || []) {
        const lat = Array.isArray(p) ? p[0] : p.lat;
        const lng = Array.isArray(p) ? p[1] : p.lng;
        if (lat < south) south = lat;
        if (lat > north) north = lat;
        if (lng < west) west = lng;
        if (lng > east) east = lng;
      }
      return isFinite(south) ? { south, west, north, east } : null;
    }

    function boundsIntersect(a, b) {
      if (!a || !b) return true;
      return a.north >= b.south && a.south <= b.north &&
        a.east >= b.west && a.west <= b.east;
    }

    function lineBounds(lineOrStations) {
      if (Array.isArray(lineOrStations)) return boundsForPoints(lineOrStations);
      if (!lineOrStations._bounds) {
        lineOrStations._bounds = boundsForPoints(polylineFor(lineOrStations));
      }
      return lineOrStations._bounds;
    }

    function segmentIntersectsBounds(A, B, bounds) {
      if (!bounds) return true;
      if (pointInBounds(A, bounds) || pointInBounds(B, bounds)) return true;
      const minLat = Math.min(A.lat, B.lat);
      const maxLat = Math.max(A.lat, B.lat);
      const minLng = Math.min(A.lng, B.lng);
      const maxLng = Math.max(A.lng, B.lng);
      return maxLat >= bounds.south && minLat <= bounds.north &&
        maxLng >= bounds.west && minLng <= bounds.east;
    }

    function lineIntersectsBounds(lineOrStations, bounds) {
      if (!bounds) return true;
      if (!boundsIntersect(lineBounds(lineOrStations), bounds)) return false;
      const poly = polylineFor(lineOrStations);
      if (!poly || poly.length === 0) return false;
      if (poly.length === 1) return pointInBounds(poly[0], bounds);
      for (let i = 0; i < poly.length - 1; i++) {
        if (segmentIntersectsBounds(poly[i], poly[i + 1], bounds)) return true;
      }
      return false;
    }

    function renderBucketForZoom(zoom) {
      if (zoom == null || zoom >= 13) return 'full';
      if (zoom >= 11) return 'near';
      if (zoom >= 9) return 'mid';
      return 'far';
    }

    function simplifyToleranceForBucket(bucket) {
      if (bucket === 'far') return 0.45;
      if (bucket === 'mid') return 0.18;
      if (bucket === 'near') return 0.06;
      return 0;
    }

    function asPoint(p) {
      return Array.isArray(p) ? { lat: p[0], lng: p[1] } : p;
    }

    function distanceToSegmentKm(P, A, B) {
      return projectOnSegment(asPoint(P), asPoint(A), asPoint(B)).dist;
    }

    function simplifyPoints(points, toleranceKm) {
      if (!points || points.length <= 2 || !(toleranceKm > 0)) return points || [];
      const keep = new Uint8Array(points.length);
      keep[0] = 1;
      keep[points.length - 1] = 1;
      const stack = [[0, points.length - 1]];
      while (stack.length) {
        const [start, end] = stack.pop();
        if (end <= start + 1) continue;
        let maxDist = -1;
        let index = -1;
        const A = points[start], B = points[end];
        for (let i = start + 1; i < end; i++) {
          const dist = distanceToSegmentKm(points[i], A, B);
          if (dist > maxDist) {
            maxDist = dist;
            index = i;
          }
        }
        if (maxDist > toleranceKm && index > start) {
          keep[index] = 1;
          stack.push([start, index], [index, end]);
        }
      }
      const out = [];
      for (let i = 0; i < points.length; i++) {
        if (keep[i]) out.push(points[i]);
      }
      return out.length >= 2 ? out : points;
    }

    function renderPolylineFor(line, zoom) {
      const poly = polylineFor(line);
      if (!line.shape || line.shape.length < 2) return poly;
      const bucket = renderBucketForZoom(zoom);
      if (bucket === 'full') return poly;
      if (!line._renderPolylines) line._renderPolylines = {};
      if (!line._renderPolylines[bucket]) {
        line._renderPolylines[bucket] = simplifyPoints(poly, simplifyToleranceForBucket(bucket));
      }
      return line._renderPolylines[bucket];
    }

    const MIN_CURVE_RADIUS_M = 60;
    const DEFAULT_A_LAT = 0.65;

    function curvatureRadii(points) {
      const N = points.length;
      const out = new Array(N).fill(Infinity);
      if (N < 3) return out;
      let sumLat = 0;
      for (const p of points) sumLat += p.lat;
      const latMid = sumLat / N;
      const kx = Math.cos(latMid * Math.PI / 180) * 111320;
      const ky = 110570;
      for (let i = 1; i < N - 1; i++) {
        const A = points[i - 1], B = points[i], C = points[i + 1];
        const ax = A.lng * kx, ay = A.lat * ky;
        const bx = B.lng * kx, by = B.lat * ky;
        const cx = C.lng * kx, cy = C.lat * ky;
        const dAB = Math.hypot(bx - ax, by - ay);
        const dBC = Math.hypot(cx - bx, cy - by);
        const dCA = Math.hypot(ax - cx, ay - cy);
        const cross2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
        if (cross2 < 1e-6) { out[i] = Infinity; continue; }
        out[i] = (dAB * dBC * dCA) / (2 * cross2);
      }
      return out;
    }

    function shapeBetween(line, kmA, kmB, maxStepM) {
      if (maxStepM == null) maxStepM = 250;
      const poly = polylineFor(line);
      const reverse = kmB < kmA;
      const lo = Math.min(kmA, kmB);
      const hi = Math.max(kmA, kmB);
      const interp = (i, k) => {
        const A = poly[i], B = poly[i + 1];
        const span = B.km - A.km;
        const t = span > 0 ? (k - A.km) / span : 0;
        return {
          lat: A.lat + (B.lat - A.lat) * t,
          lng: A.lng + (B.lng - A.lng) * t,
          km: k,
        };
      };
      const iLo = findKmSegmentIndex(poly, lo);
      const iHi = findKmSegmentIndex(poly, hi);
      const raw = [interp(iLo, lo)];
      for (let i = iLo + 1; i <= iHi; i++) {
        if (poly[i].km > lo && poly[i].km < hi) raw.push(poly[i]);
      }
      raw.push(interp(iHi, hi));

      const seq = reverse ? raw.slice().reverse() : raw;
      const xOf = reverse
        ? (km) => (hi - km) * 1000
        : (km) => (km - lo) * 1000;

      const out = [{ lat: seq[0].lat, lng: seq[0].lng, x: xOf(seq[0].km) }];
      for (let i = 1; i < seq.length; i++) {
        const prev = out[out.length - 1];
        const next = { lat: seq[i].lat, lng: seq[i].lng, x: xOf(seq[i].km) };
        const dx = next.x - prev.x;
        if (dx > maxStepM) {
          const k = Math.ceil(dx / maxStepM);
          for (let j = 1; j < k; j++) {
            const t = j / k;
            out.push({
              lat: prev.lat + (next.lat - prev.lat) * t,
              lng: prev.lng + (next.lng - prev.lng) * t,
              x: prev.x + dx * t,
            });
          }
        }
        out.push(next);
      }
      return out;
    }

    function kinematicProfile(points, vCruise, accel, decel, aLat) {
      if (points.length === 2 && points[1].x > points[0].x) {
        const a = points[0], b = points[1];
        points = [
          a,
          { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2, x: (a.x + b.x) / 2 },
          b,
        ];
      }
      const N = points.length;
      if (N < 2 || !(points[N - 1].x - points[0].x > 0)) {
        const x0 = N > 0 ? points[0].x : 0;
        return { L: 0, T: 0, nodes: [{ x: x0, v: 0, t: 0 }] };
      }
      const L = points[N - 1].x - points[0].x;
      const aLatEff = (aLat != null && aLat > 0) ? aLat : DEFAULT_A_LAT;
      const R = curvatureRadii(points);

      const vCap = new Array(N);
      for (let i = 0; i < N; i++) {
        if (i === 0 || i === N - 1) { vCap[i] = 0; continue; }
        const r = isFinite(R[i]) ? Math.max(R[i], MIN_CURVE_RADIUS_M) : Infinity;
        const vCurve = isFinite(r) ? Math.sqrt(aLatEff * r) : Infinity;
        vCap[i] = Math.min(vCruise, vCurve);
      }

      const v = new Array(N);
      v[0] = 0;
      for (let i = 1; i < N; i++) {
        const dx = points[i].x - points[i - 1].x;
        const vAccel = Math.sqrt(v[i - 1] * v[i - 1] + 2 * accel * dx);
        v[i] = Math.min(vCap[i], vAccel);
      }

      for (let i = N - 2; i >= 0; i--) {
        const dx = points[i + 1].x - points[i].x;
        const vDecel = Math.sqrt(v[i + 1] * v[i + 1] + 2 * decel * dx);
        v[i] = Math.min(v[i], vDecel);
      }

      const nodes = new Array(N);
      nodes[0] = { x: points[0].x, v: v[0], t: 0 };
      let t = 0;
      for (let i = 1; i < N; i++) {
        const dx = points[i].x - points[i - 1].x;
        const vSum = v[i - 1] + v[i];
        let dt;
        if (vSum > 1e-9) {
          dt = (2 * dx) / vSum;
        } else if (dx > 0) {
          dt = Math.sqrt(2 * dx / Math.max(accel, 0.01));
        } else {
          dt = 0;
        }
        t += dt;
        nodes[i] = { x: points[i].x, v: v[i], t };
      }
      return { L, T: t, nodes };
    }

    function kmAtTimeInProfile(profile, tau) {
      const nodes = profile.nodes;
      if (tau <= 0) return nodes[0].x;
      if (tau >= profile.T) return nodes[nodes.length - 1].x;
      let lo = 0, hi = nodes.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (nodes[mid].t <= tau) lo = mid; else hi = mid;
      }
      const a = nodes[lo], b = nodes[hi];
      const dt = b.t - a.t;
      if (dt <= 0) return a.x;
      const v0 = a.v, v1 = b.v;
      const acc = (v1 - v0) / dt;
      const tau1 = tau - a.t;
      return a.x + v0 * tau1 + 0.5 * acc * tau1 * tau1;
    }

    function timeAtKmInProfile(profile, x) {
      const nodes = profile.nodes;
      if (x <= nodes[0].x) return 0;
      if (x >= nodes[nodes.length - 1].x) return profile.T;
      let lo = 0, hi = nodes.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (nodes[mid].x <= x) lo = mid; else hi = mid;
      }
      const a = nodes[lo], b = nodes[hi];
      const dx = b.x - a.x;
      if (dx <= 0) return a.t;
      const dt = b.t - a.t;
      const v0 = a.v, v1 = b.v;
      const acc = (v1 - v0) / dt;
      const xLocal = x - a.x;
      if (Math.abs(acc) < 1e-9) {
        return a.t + xLocal / Math.max(v0, 1e-9);
      }
      const disc = v0 * v0 + 2 * acc * xLocal;
      const sqrtD = Math.sqrt(Math.max(0, disc));
      return a.t + (-v0 + sqrtD) / acc;
    }

    function normalizeName(s) {
      return typeof s === 'string' ? s.replace(/臺/g, '台') : s;
    }
    function namesEqual(a, b) {
      return normalizeName(a) === normalizeName(b);
    }

    function gradeSegments(line) {
      if (line._gradeSegments) return line._gradeSegments;
      const poly = polylineFor(line);
      if (!poly || poly.length < 2) return [];
      const totalKm = poly[poly.length - 1].km;
      const raw = (line.grades || []).slice().sort((a, b) => a.from - b.from);
      const ranges = [];
      let cur = 0;
      for (const r of raw) {
        if (r.from > cur + 1e-6) ranges.push({ from: cur, to: r.from, type: 'ground' });
        const from = Math.max(r.from, cur);
        const to = Math.min(r.to, totalKm);
        if (to > from + 1e-6) ranges.push({ from, to, type: r.type, note: r.note });
        cur = Math.max(cur, to);
      }
      if (cur < totalKm - 1e-6) ranges.push({ from: cur, to: totalKm, type: 'ground' });
      if (ranges.length === 0) ranges.push({ from: 0, to: totalKm, type: 'ground' });

      const interp = (i, k) => {
        const A = poly[i], B = poly[i + 1];
        const span = B.km - A.km;
        const t = span > 0 ? (k - A.km) / span : 0;
        return [A.lat + (B.lat - A.lat) * t, A.lng + (B.lng - A.lng) * t];
      };
      line._gradeSegments = ranges.map((r) => {
        const lo = r.from, hi = r.to;
        const iLo = findKmSegmentIndex(poly, lo);
        const iHi = findKmSegmentIndex(poly, hi);
        const pts = [interp(iLo, lo)];
        for (let i = iLo + 1; i <= iHi; i++) {
          if (poly[i].km > lo && poly[i].km < hi) pts.push([poly[i].lat, poly[i].lng]);
        }
        pts.push(interp(iHi, hi));
        return { type: r.type, fromKm: lo, toKm: hi, points: pts, note: r.note };
      });
      return line._gradeSegments;
    }

    function gradeSegmentsForZoom(line, zoom) {
      const bucket = renderBucketForZoom(zoom);
      if (bucket === 'full') return gradeSegments(line);
      if (!line._gradeSegmentsByZoom) line._gradeSegmentsByZoom = {};
      if (!line._gradeSegmentsByZoom[bucket]) {
        const toleranceKm = simplifyToleranceForBucket(bucket);
        line._gradeSegmentsByZoom[bucket] = gradeSegments(line).map((seg) => ({
          ...seg,
          points: simplifyPoints(seg.points, toleranceKm),
        }));
      }
      return line._gradeSegmentsByZoom[bucket];
    }

    return {
      haversine, projectOnSegment, closestOnLine, positionAtKm, positionAndHeadingAtKm,
      pointInBounds, segmentIntersectsBounds, lineIntersectsBounds,
      boundsForPoints, boundsIntersect, lineBounds,
      renderBucketForZoom, renderPolylineFor, gradeSegmentsForZoom,
      shapeBetween, curvatureRadii, gradeSegments,
      kinematicProfile, kmAtTimeInProfile, timeAtKmInProfile,
      normalizeName, namesEqual,
      dataRevision: () => getRevision(),
    };
  })();

  const TrainGen = (function () {
    function hash(str) {
      let h = 0;
      for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
      return Math.abs(h);
    }

    function normalizeLineFilter(lineIds) {
      if (lineIds == null) return null;
      const ids = lineIds instanceof Set ? Array.from(lineIds) : Array.isArray(lineIds) ? lineIds : [lineIds];
      const uniq = Array.from(new Set(ids.filter(Boolean))).sort();
      return { ids: uniq };
    }

    function makeTrainNumber(tpl, base, dir, daySeed) {
      const offset = daySeed % 97;
      const n = base + offset + (dir ? 0 : 1);
      if (tpl.type === '高鐵') return String(100 + (n % 900));
      if (tpl.type === 'のぞみ') return String(1 + (n % 299));
      if (tpl.type === 'ひかり') return String(460 + (n % 40));
      if (tpl.type === 'こだま') return String(700 + (n % 90));
      if (tpl.type === '山手線') return String(n % 9999).padStart(4, '0') + 'G';
      return String(100 + (n % 1800));
    }

    function secondsToDate(baseDate, seconds) {
      const d = new Date(baseDate);
      d.setHours(0, 0, 0, 0);
      d.setTime(d.getTime() + Math.round(seconds * 1000));
      return d;
    }

    // Resolve canonical station indices for a template, honoring optional
    // short-turn (stationIdxStart/End) and express/skip-stop (stopIndices /
    // skipStationIndices) service patterns.
    function resolveTemplateStopIndices(line, tpl) {
      const total = line && line.stations ? line.stations.length : 0;
      if (total < 2) return [];
      const start = Math.max(0, Math.min(total - 1, tpl.stationIdxStart ?? 0));
      const end = Math.max(start, Math.min(total - 1, tpl.stationIdxEnd ?? (total - 1)));
      if (Array.isArray(tpl.stopIndices) && tpl.stopIndices.length >= 2) {
        const uniq = Array.from(new Set(
          tpl.stopIndices.filter((i) => Number.isInteger(i) && i >= start && i <= end)
        )).sort((a, b) => a - b);
        return uniq.length >= 2 ? uniq : [];
      }
      const skipSet = Array.isArray(tpl.skipStationIndices) && tpl.skipStationIndices.length > 0
        ? new Set(tpl.skipStationIndices)
        : null;
      const out = [];
      for (let i = start; i <= end; i++) {
        if (skipSet && i !== start && i !== end && skipSet.has(i)) continue;
        out.push(i);
      }
      return out.length >= 2 ? out : [];
    }

    // Per-line cache keyed by (regionKey, dateKey, revision, lineId) — prevents
    // unbounded viewport-combination cache keys and redundant segTemplates builds.
    const lineCache = new Map();

    function generateForLine(regionKey, region, date, dateKey, daySeed, rev, lineId) {
      const key = `${regionKey}|${dateKey}|kinV3|${rev}|${lineId}`;
      const cached = lineCache.get(key);
      if (cached) return cached;

      const line = region.lines.find((l) => l.id === lineId);
      if (!line) {
        lineCache.set(key, []);
        return [];
      }

      const trains = [];
      const defaultSvcStart = 5.5 * 60, defaultSvcEnd = 23.5 * 60;

      region.trainTemplates.forEach((tpl, tplIdx) => {
        if (tpl.line !== lineId) return;
        const canonicalIndices = resolveTemplateStopIndices(line, tpl);
        if (canonicalIndices.length < 2) return;

        const svcStart = tpl.serviceStartMin != null ? tpl.serviceStartMin : defaultSvcStart;
        const svcEnd = tpl.serviceEndMin != null ? tpl.serviceEndMin : defaultSvcEnd;
        const numTrains = Math.max(1, Math.floor((svcEnd - svcStart) / tpl.interval));
        const vCruise = tpl.speed / 3.6;
        const accel = tpl.accel, decel = tpl.decel, defaultDwell = tpl.dwellSec;
        const aLat = tpl.aLat;

        for (let dir = 0; dir < 2; dir++) {
          const dirIndices = dir === 1 ? canonicalIndices.slice().reverse() : canonicalIndices;
          const stationsDir = dirIndices.map((idx) => line.stations[idx]);
          const originKm = stationsDir[0].km;
          const stationIdxOf = (sidx) => dirIndices[sidx];
          const localKmOf = (st) => Math.abs(st.km - originKm);

          const segTemplates = [];
          for (let i = 0; i < stationsDir.length - 1; i++) {
            const a = stationsDir[i], b = stationsDir[i + 1];
            const pts = RailUtil.shapeBetween(line, a.km, b.km);
            const seg = RailUtil.kinematicProfile(pts, vCruise, accel, decel, aLat);
            segTemplates.push({
              kin: seg,
              kmStartCanonical: a.km,
              kmEndCanonical: b.km,
              localKmStart: localKmOf(a),
              localKmEnd: localKmOf(b),
              stationIdxStart: stationIdxOf(i),
              stationIdxEnd: stationIdxOf(i + 1),
            });
          }

          for (let i = 0; i < numTrains; i++) {
            const startMin = svcStart + i * tpl.interval + (dir * tpl.interval * 0.5);
            if (startMin > svcEnd) continue;
            const numBase = 100 + (tplIdx * 200) + (dir * 1000) + i * 2;
            const trainNumber = makeTrainNumber(tpl, numBase, dir, daySeed);

            const startSec = startMin * 60;
            const stops = new Array(stationsDir.length);
            const segments = new Array(segTemplates.length);

            let clock = startSec;
            for (let sidx = 0; sidx < stationsDir.length; sidx++) {
              const st = stationsDir[sidx];
              const arrival = clock;
              const isEndpoint = (sidx === 0 || sidx === stationsDir.length - 1);
              const dwellSec = isEndpoint ? 0 : (st.dwellSec != null ? st.dwellSec : defaultDwell);
              const departure = clock + dwellSec;
              stops[sidx] = {
                stationIdx: stationIdxOf(sidx),
                name: st.name,
                km: st.km,
                lat: st.lat,
                lng: st.lng,
                arrival: secondsToDate(date, arrival),
                departure: secondsToDate(date, departure),
                dwellSec,
              };
              if (sidx < segTemplates.length) {
                const stpl = segTemplates[sidx];
                segments[sidx] = {
                  kin: stpl.kin,
                  kmStartCanonical: stpl.kmStartCanonical,
                  kmEndCanonical: stpl.kmEndCanonical,
                  localKmStart: stpl.localKmStart,
                  localKmEnd: stpl.localKmEnd,
                  stationIdxStart: stpl.stationIdxStart,
                  stationIdxEnd: stpl.stationIdxEnd,
                  tDepart: secondsToDate(date, departure),
                  tArrive: secondsToDate(date, departure + stpl.kin.T),
                };
                clock = departure + stpl.kin.T;
              }
            }

            trains.push({
              id: `${tpl.line}-${tpl.type}-${dir}-${i}`,
              number: trainNumber,
              type: tpl.type,
              badge: tpl.badge,
              badgeColor: tpl.badgeColor,
              line,
              direction: dir === 1 ? 'up' : 'down',
              directionLabel: dir === 1 ? line.directions.up : line.directions.down,
              speed: tpl.speed,
              accel, decel,
              stops,
              segments,
              startTime: stops[0].departure,
              endTime: stops[stops.length - 1].arrival,
            });
          }
        }
      });

      if (lineCache.size > 512) lineCache.clear();
      lineCache.set(key, trains);
      return trains;
    }

    function generate(regionKey, date, lineIds) {
      const RAIL_DATA = getRailData();
      const region = RAIL_DATA[regionKey];
      if (!region) return [];
      const lineFilter = normalizeLineFilter(lineIds);
      const dateKey = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
      const daySeed = hash(dateKey);
      const rev = getRevision();

      const targetIds = lineFilter ? lineFilter.ids : region.lines.map((l) => l.id);
      if (targetIds.length === 0) return [];
      if (targetIds.length === 1) {
        return generateForLine(regionKey, region, date, dateKey, daySeed, rev, targetIds[0]);
      }
      const out = [];
      for (const id of targetIds) {
        const list = generateForLine(regionKey, region, date, dateKey, daySeed, rev, id);
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      }
      return out;
    }

    return { generate, resolveTemplateStopIndices };
  })();

  return { RailUtil, TrainGen };
}
