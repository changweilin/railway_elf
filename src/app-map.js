// Map component — Leaflet integration
import React, { useState, useEffect, useRef, useMemo } from "react";
import L from "leaflet";
import { RAIL_DATA, RailUtil } from "./rail-data.js";
import {
  TRAIN_ICON_KIND_SIZE,
  preloadTrainIcons,
  resolveTrainIcon,
  trainKindPriority,
} from "./train-icon-registry.js";
import { Icon } from "./ui-icons.js";
import { TrainModal } from "./app-train-modal.js";
import { TrainSheet, TrainCard } from "./app-train-sheet.js";
import { formatClock, formatCountdown, sameDayISO } from "./app-format.js";
import {
  trainMarkerDensityForZoom,
  getBufferedViewport,
  sameViewport,
  pointLat,
  pointLng,
  pointToLatLng,
  pointInViewport,
  segmentIntersectsViewport,
  slicePolylineToViewport,
} from "./map-viewport.js";

// Warm the browser cache on script load so the first marker render finds the
// PNG already decoded — otherwise the icon pops in a frame later.
preloadTrainIcons();

const MAP_VIEWPORT_BUFFER_RATIO = 0.35;
const VIEWPORT_DEBOUNCE_MS = 120;
const STATION_DOT_MIN_ZOOM = 10;
const TRAIN_DETAIL_MIN_ZOOM = 12;
const MAP_BASE_LAYER_OPTIONS = [
  { key: 'streets', label: '街道', icon: 'me-layer-streets' },
  { key: 'terrain', label: '登山/戶外', icon: 'me-layer-topo' },
  { key: 'satellite', label: '衛星', icon: 'me-layer-satellite' },
];

// Viewport geometry helpers imported from ./map-viewport.js

function buildTrainMarkerHtml(train, region, showDetails = true) {
  const heading = (typeof train.heading === 'number' && isFinite(train.heading)) ? train.heading : 0;
  const dimmed = train.phase === 'dwelling' ? ' dwelling' : '';
  const dirCls = train.direction === 'up' ? ' northbound' : ' southbound';
  const detailCls = showDetails ? '' : ' labels-hidden';
  const entry = resolveTrainIcon(train, region);
  const size = (entry && TRAIN_ICON_KIND_SIZE[entry.kind]) || 34;
  const half = size / 2;
  const labelTop = half + 4;
  const inner = entry
    ? `<img src="${entry.src}" alt="" draggable="false" />`
    // Fallback for any future type missing from the map: a coloured dot so the
    // train still appears, with badge colour as the visual cue.
    : `<div class="train-icon-fallback" style="background:${train.badgeColor}"></div>`;
  return `<div class="train-marker-v2${dirCls}${dimmed}${detailCls}" style="--col:${train.badgeColor};--rot:${heading.toFixed(1)}deg">
    <div class="train-icon" style="width:${size}px;height:${size}px;left:${-half}px;top:${-half}px">${inner}</div>
    <div class="train-marker-label" style="top:${labelTop}px">${train.badge} ${train.number}</div>
  </div>`;
}

function shouldKeepTrainPoint(point, size, padPx) {
  return point.x >= -padPx && point.x <= size.x + padPx &&
    point.y >= -padPx && point.y <= size.y + padPx;
}

function filterLiveTrainsForMap(liveTrains, map, viewport, location, region) {
  if (!liveTrains || liveTrains.length === 0) return [];
  const zoom = viewport ? viewport.zoom : map.getZoom();
  const density = trainMarkerDensityForZoom(zoom);
  const size = map.getSize();
  const center = map.getCenter();
  const focus = location || { lat: center.lat, lng: center.lng };

  const candidates = [];
  for (let i = 0; i < liveTrains.length; i++) {
    const train = liveTrains[i];
    if (!train.livePos) continue;
    const point = map.latLngToContainerPoint([train.livePos.lat, train.livePos.lng]);
    if (!shouldKeepTrainPoint(point, size, density.screenPadPx)) continue;
    const focusDist = RailUtil.haversine(focus, train.livePos);
    const centerDist = RailUtil.haversine({ lat: center.lat, lng: center.lng }, train.livePos);
    const score =
      focusDist * 100 +
      centerDist * 12 -
      trainKindPriority(train, region) -
      (train.phase === 'dwelling' ? 8 : 0);
    candidates.push({ train, point, score, order: i });
  }
  if (candidates.length <= 1) return candidates.map(c => c.train);

  candidates.sort((a, b) => (a.score - b.score) || (a.order - b.order));

  const accepted = [];
  const cells = new Map();
  const cellSize = density.minGapPx;
  const minGapSq = density.minGapPx * density.minGapPx;

  const cellKey = (x, y) => `${x}:${y}`;
  const hasCollision = (candidate) => {
    const cx = Math.floor(candidate.point.x / cellSize);
    const cy = Math.floor(candidate.point.y / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = cells.get(cellKey(cx + dx, cy + dy));
        if (!bucket) continue;
        for (const other of bucket) {
          const px = candidate.point.x - other.point.x;
          const py = candidate.point.y - other.point.y;
          if (px * px + py * py < minGapSq) return true;
        }
      }
    }
    return false;
  };

  for (const candidate of candidates) {
    if (accepted.length >= density.maxMarkers) break;
    if (hasCollision(candidate)) continue;
    accepted.push(candidate);
    const cx = Math.floor(candidate.point.x / cellSize);
    const cy = Math.floor(candidate.point.y / cellSize);
    const key = cellKey(cx, cy);
    const bucket = cells.get(key);
    if (bucket) bucket.push(candidate);
    else cells.set(key, [candidate]);
  }

  accepted.sort((a, b) => a.order - b.order);
  return accepted.map(c => c.train);
}

function MapArea({ region, location, nearest, liveTrains, targetTime, now, quickPick, handleQuickPick, lastPredictPick, visibleLines, mapLayer, theme, mapBaseLayer = 'streets', setMapBaseLayer, showGrades, onMapClick, onLocate, flyTo, onTrainClick, onHudClick, pushNotice, onViewportChange }) {
  const hudMode = quickPick === 'now' ? 'now' : 'predict';
  const mapRef = useRef(null);
  const leafletRef = useRef(null);
  const userMarkerRef = useRef(null);
  const railLinesRef = useRef({});
  const prevLineRenderModeRef = useRef(null);
  const viewportRef = useRef(null);
  const [viewportTick, setViewportTick] = useState(0);
  const nearestMarkerRef = useRef(null);
  const connectorRef = useRef(null);
  const trainMarkersRef = useRef({});
  const onTrainClickRef = useRef(onTrainClick);
  onTrainClickRef.current = onTrainClick;
  const tileLayerRef = useRef(null);

  // Track whether the map has been framed once. Controls whether region
  // changes refit the wide bounds (subsequent switches) or defer to the
  // location-driven framing (first paint).
  const initialFramedRef = useRef(false);

  // Init Leaflet once
  useEffect(() => {
    if (!L) return;
    if (leafletRef.current) return;
    const initCenter = location ? [location.lat, location.lng] : RAIL_DATA[region].center;
    const initZoom = location ? 13 : RAIL_DATA[region].zoom;
    const map = L.map(mapRef.current, {
      center: initCenter,
      zoom: initZoom,
      zoomControl: true,
      attributionControl: true,
    });
    if (location) initialFramedRef.current = true;
    leafletRef.current = map;

    const publishViewport = () => {
      const next = getBufferedViewport(map);
      if (sameViewport(viewportRef.current, next)) return;
      viewportRef.current = next;
      setViewportTick(t => t + 1);
      if (onViewportChange) onViewportChange(next);
    };

    let viewportTimer = null;
    const scheduleViewport = () => {
      if (viewportTimer != null) clearTimeout(viewportTimer);
      viewportTimer = setTimeout(publishViewport, VIEWPORT_DEBOUNCE_MS);
    };

    const handleMapClick = (e) => {
      onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    };

    map.on('click', handleMapClick);
    map.on('moveend zoomend resize', scheduleViewport);
    publishViewport();

    return () => {
      if (viewportTimer != null) clearTimeout(viewportTimer);
      map.off('click', handleMapClick);
      map.off('moveend zoomend resize', scheduleViewport);
      map.remove();
      leafletRef.current = null;
    };
    // eslint-disable-next-line
  }, []);

  // Tile layer: base type is user-selectable; light/dark follows app theme.
  useEffect(() => {
    const map = leafletRef.current;
    if (!map) return;
    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);

    const streetTiles = mapLayer === 'dark'
      ? {
          url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          attr: '&copy; OpenStreetMap &copy; CARTO',
          options: { maxZoom: 19 },
        }
      : {
          url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
          attr: '&copy; OpenStreetMap &copy; CARTO',
          options: { maxZoom: 19 },
        };
    const tileOptions = {
      streets: streetTiles,
      terrain: {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attr: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
        options: { maxZoom: 19, maxNativeZoom: 17 },
      },
      satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attr: 'Tiles &copy; Esri',
        options: { maxZoom: 19 },
      },
    };
    const tiles = tileOptions[mapBaseLayer] || null;
    const resolvedTiles = tiles || streetTiles;
    const layer = L.tileLayer(resolvedTiles.url, {
      attribution: resolvedTiles.attr,
      className: `map-tiles map-tiles-${mapLayer} map-tiles-${mapBaseLayer} map-tiles-${mapBaseLayer}-${mapLayer}`,
      ...resolvedTiles.options,
    }).addTo(map);
    // Tile error reporting: count failures within a short window so a single
    // CDN hiccup or one missing zoom-19 tile does not spam the user. Only
    // surface a notice once we hit a real burst (≥ 3 failures inside 4 s),
    // and dedupe via the 'tile-error' notice key.
    let burstCount = 0;
    let burstTimer = null;
    const onTileError = () => {
      burstCount++;
      if (burstTimer == null) {
        burstTimer = setTimeout(() => {
          if (burstCount >= 3 && pushNotice) {
            pushNotice('部分地圖圖磚載入失敗,可能是網路不穩或圖磚服務暫時不可用。', { level: 'warn', key: 'tile-error', ttlMs: 6000 });
          }
          burstCount = 0;
          burstTimer = null;
        }, 4000);
      }
    };
    layer.on('tileerror', onTileError);
    tileLayerRef.current = layer;
    return () => {
      if (burstTimer != null) clearTimeout(burstTimer);
      layer.off('tileerror', onTileError);
      layer.remove();
    };
  }, [mapBaseLayer, mapLayer, pushNotice]);

  // Draw rail lines around the current viewport. The viewport includes a
  // buffer so panning does not reveal empty track while the next slice loads.
  useEffect(() => {
    const map = leafletRef.current;
    if (!map) return;
    const viewport = viewportRef.current || getBufferedViewport(map);
    const baseLines = visibleLines || RAIL_DATA[region].lines;
    const lines = viewport
      ? baseLines.filter(line => RailUtil.lineIntersectsBounds(line, viewport))
      : baseLines;
    const visibleIds = new Set(lines.map(l => l.id));
    const showStations = !viewport || viewport.zoom >= STATION_DOT_MIN_ZOOM;
    const detailBucket = RailUtil.renderBucketForZoom(viewport && viewport.zoom);
    const renderMode = `${mapLayer}:${showGrades ? 'grades' : 'plain'}:${showStations ? 'stations' : 'lines-only'}:${detailBucket}`;
    const stationFillColor = mapLayer === 'light' ? '#ffffff' : '#0f1117';

    const removeLineLayers = (id) => {
      const entry = railLinesRef.current[id];
      if (!entry) return;
      const layers = Array.isArray(entry) ? entry : entry.layers;
      layers.forEach(l => map.removeLayer(l));
      delete railLinesRef.current[id];
    };

    if (prevLineRenderModeRef.current !== renderMode) {
      Object.keys(railLinesRef.current).forEach(removeLineLayers);
      prevLineRenderModeRef.current = renderMode;
    }

    // Remove layers for lines that are no longer visible
    Object.keys(railLinesRef.current).forEach(id => {
      if (!visibleIds.has(id)) {
        removeLineLayers(id);
      }
    });

    // Add layers for newly-visible lines
    lines.forEach(line => {
      if (railLinesRef.current[line.id]) return;
      const hasShape = line.shape && line.shape.length >= 2;
      const poly = RailUtil.renderPolylineFor(line, viewport && viewport.zoom);
      const coords = slicePolylineToViewport(poly, viewport);
      const layers = [];

      if (showGrades) {
        // Per-segment styling. The glow is split per segment too — drawing it
        // continuously under the line would fill the dashes of underground
        // sections and wash out the contrast between grades.
        const segs = RailUtil.gradeSegmentsForZoom(line, viewport && viewport.zoom).flatMap(seg =>
          slicePolylineToViewport(seg.points, viewport).map(points => ({ ...seg, points }))
        );
        // First pass: under-layers (glow / trench / halo), so the main line
        // sits on top regardless of declaration order.
        segs.forEach(seg => {
          if (seg.type === 'ground' || seg.type === 'tunnel') {
            // Tunnel reuses the ground glow — the visual signal that the line
            // is hidden by topography (rather than by an urban project) is
            // the dashes alone, without a dark trench.
            layers.push(L.polyline(seg.points, { color: line.color, weight: 7, opacity: 0.18 }).addTo(map));
          } else if (seg.type === 'underground') {
            // Dark "trench" so the dashed line above reads as recessed track
            // — distinguishes 都會地下化 from a topographical tunnel.
            layers.push(L.polyline(seg.points, { color: '#0f1117', weight: 6, opacity: 0.85 }).addTo(map));
          } else if (seg.type === 'elevated') {
            // White halo so the elevated track reads as lifted off ground.
            layers.push(L.polyline(seg.points, { color: '#ffffff', weight: 9, opacity: 0.55 }).addTo(map));
          }
        });
        // Second pass: main coloured strokes.
        segs.forEach(seg => {
          const style = seg.type === 'underground'
            ? { color: line.color, weight: 3, opacity: 1, dashArray: '10,7' }
            : seg.type === 'tunnel'
              ? { color: line.color, weight: 3, opacity: 0.9, dashArray: '4,5' }
              : seg.type === 'elevated'
                ? { color: line.color, weight: 5, opacity: 1 }
                : { color: line.color, weight: 3, opacity: 0.95 };
          const main = L.polyline(seg.points, style).addTo(map);
          if (seg.note) {
            const label = { ground: '平面', underground: '地下化', tunnel: '隧道', elevated: '高架化' }[seg.type] || seg.type;
            main.bindTooltip(`${line.name} · ${label} · ${seg.note}`, { sticky: true, className: 'station-tip' });
          }
          layers.push(main);
        });
      } else {
        // Default rendering: continuous glow + single coloured spine.
        coords.forEach(points => {
          layers.push(L.polyline(points, { color: line.color, weight: 7, opacity: 0.18 }).addTo(map));
          layers.push(L.polyline(points, { color: line.color, weight: 3, opacity: 0.9 }).addTo(map));
        });
      }

      // When a real-world shape is present, station hand-coded lat/lng may drift
      // off the track polyline; snap dots to positionAtKm so they sit on the line.
      const stationDots = showStations
        ? line.stations.flatMap(s => {
            const pos = hasShape ? RailUtil.positionAtKm(line, s.km) : { lat: s.lat, lng: s.lng };
            if (viewport && !RailUtil.pointInBounds(pos, viewport)) return [];
            return [L.circleMarker([pos.lat, pos.lng], {
              radius: 3, color: line.color, fillColor: stationFillColor,
              fillOpacity: 1, weight: 2,
            }).bindTooltip(s.name, { direction: 'top', offset: [0,-4], className: 'station-tip' })
             .addTo(map)];
          })
        : [];
      railLinesRef.current[line.id] = { layers: [...layers, ...stationDots] };
    });
  }, [region, visibleLines, mapLayer, showGrades, viewportTick]);

  // Fit bounds only when the user explicitly switches region after the first
  // paint. The initial framing is handled by the location effect below so the
  // map opens centred on the user, not zoomed out to the whole network.
  useEffect(() => {
    const map = leafletRef.current;
    if (!map) return;
    if (!initialFramedRef.current) return;
    const allCoords = RAIL_DATA[region].lines.flatMap(l => l.stations.map(s => [s.lat, s.lng]));
    if (allCoords.length) map.fitBounds(allCoords, { padding: [40, 40] });
  }, [region]);

  // User location marker
  useEffect(() => {
    const map = leafletRef.current;
    if (!map || !location) return;
    if (userMarkerRef.current) userMarkerRef.current.remove();
    const icon = L.divIcon({
      className: '', html: '<div class="user-pin"></div>',
      iconSize: [22, 22], iconAnchor: [11, 11],
    });
    userMarkerRef.current = L.marker([location.lat, location.lng], { icon, zIndexOffset: 1000 })
      .addTo(map).bindTooltip(location.name, { direction: 'top', offset: [0, -12] });
  }, [location]);

  // Nearest rail point marker + connector line
  useEffect(() => {
    const map = leafletRef.current;
    if (!map) return;
    if (nearestMarkerRef.current) nearestMarkerRef.current.remove();
    if (connectorRef.current) connectorRef.current.remove();
    if (!nearest || !location) return;
    const icon = L.divIcon({
      className: '', html: '<div class="rail-pin"></div>',
      iconSize: [18, 18], iconAnchor: [9, 9],
    });
    nearestMarkerRef.current = L.marker([nearest.lat, nearest.lng], { icon, zIndexOffset: 900 })
      .addTo(map)
      .bindTooltip(`${nearest.line.name} · ${nearest.dist.toFixed(2)} km`,
        { direction: 'top', offset: [0, -10], permanent: false });
    // Dashed connector
    connectorRef.current = L.polyline(
      [[location.lat, location.lng], [nearest.lat, nearest.lng]],
      { color: '#fbbf24', weight: 2, opacity: 0.7, dashArray: '4,6' }
    ).addTo(map);
  }, [nearest, location]);

  // Live train markers
  useEffect(() => {
    const map = leafletRef.current;
    if (!map) return;
    const viewport = viewportRef.current || getBufferedViewport(map);
    const showTrainDetails = !viewport || viewport.zoom >= TRAIN_DETAIL_MIN_ZOOM;
    const visibleTrains = filterLiveTrainsForMap(liveTrains, map, viewport, location, region);
    // Remove those not present
    const currentIds = new Set(visibleTrains.map(t => t.id));
    Object.keys(trainMarkersRef.current).forEach(id => {
      if (!currentIds.has(id)) {
        trainMarkersRef.current[id].remove();
        delete trainMarkersRef.current[id];
      }
    });
    visibleTrains.forEach(train => {
      const heading = (typeof train.heading === 'number' && isFinite(train.heading)) ? train.heading : 0;
      const dwelling = train.phase === 'dwelling';
      const existing = trainMarkersRef.current[train.id];
      if (existing) {
        // Keep latest train snapshot on the marker so clicks never read stale state.
        existing._trainData = train;
        // Tick update: just move and rotate. Avoid setIcon — that swaps the
        // entire DOM and would re-decode the PNG every second, causing flicker.
        existing.setLatLng([train.livePos.lat, train.livePos.lng]);
        const el = existing.getElement();
        const wrapper = el && el.querySelector('.train-marker-v2');
        if (wrapper) {
          wrapper.style.setProperty('--rot', heading.toFixed(1) + 'deg');
          wrapper.classList.toggle('dwelling', dwelling);
          wrapper.classList.toggle('labels-hidden', !showTrainDetails);
        }
      } else {
        const icon = L.divIcon({
          className: '', html: buildTrainMarkerHtml(train, region, showTrainDetails),
          iconSize: [1,1], iconAnchor: [0, 0],
        });
        const m = L.marker([train.livePos.lat, train.livePos.lng], { icon, zIndexOffset: 500 })
          .addTo(map);
        m._trainData = train;
        m.on('click', () => onTrainClickRef.current && onTrainClickRef.current(m._trainData));
        trainMarkersRef.current[train.id] = m;
      }
    });
  }, [liveTrains, region, location && location.lat, location && location.lng, onTrainClick, viewportTick]);

  // Centre on the user's location whenever it changes. On first paint, also
  // bump the zoom up so the user lands on a usable street-level view instead
  // of the wide region-default zoom.
  useEffect(() => {
    const map = leafletRef.current;
    if (!map || !location) return;
    if (!initialFramedRef.current) {
      map.setView([location.lat, location.lng], 13, { animate: false });
      initialFramedRef.current = true;
      return;
    }
    const targetZoom = Math.max(map.getZoom() || 0, 13);
    map.flyTo([location.lat, location.lng], targetZoom, { duration: 0.6 });
  }, [location && location.lat, location && location.lng]);

  // FlyTo + zoom when GPS button pressed
  useEffect(() => {
    const map = leafletRef.current;
    if (!map || !flyTo) return;
    map.flyTo([flyTo.lat, flyTo.lng], Math.max(map.getZoom(), 14), { duration: 1.0 });
  }, [flyTo && flyTo.ts]);

  return React.createElement("div", { className: "map-area" },
    React.createElement("div", { id: "map", ref: mapRef }),
    React.createElement("div", { className: "map-hud" },
      React.createElement("div", { className: "map-hud-card map-hud-clock" },
        React.createElement("div", { className: "map-hud-tabs", role: "tablist" },
          React.createElement("button", {
            type: "button", role: "tab",
            className: "map-hud-tab " + (hudMode === 'now' ? 'active' : ''),
            "aria-selected": hudMode === 'now',
            onClick: (e) => {
              e.stopPropagation();
              if (handleQuickPick) handleQuickPick('now');
            },
          }, "現在"),
          React.createElement("button", {
            type: "button", role: "tab",
            className: "map-hud-tab " + (hudMode === 'predict' ? 'active' : ''),
            "aria-selected": hudMode === 'predict',
            onClick: (e) => {
              e.stopPropagation();
              // Switching from "now" → forecast: restore the bucket the user
              // last used (+30 / +1 小時 / 自訂), defaulting to +30 on first
              // toggle. Already-forecast modes stay put; the clock body opens
              // the panel when the user wants to fine-tune.
              if (handleQuickPick && quickPick === 'now') {
                handleQuickPick(lastPredictPick || '30');
              }
            },
          }, "預測"),
        ),
        React.createElement("button", {
          type: "button",
          className: "map-hud-clock-body",
          onClick: onHudClick,
          title: "點擊調整預測時間",
        },
          React.createElement("div", { className: "map-hud-clock-date" },
            sameDayISO(hudMode === 'now' ? (now || new Date()) : targetTime)),
          React.createElement("div", { className: "map-hud-clock-time" },
            formatClock(hudMode === 'now' ? (now || new Date()) : targetTime)),
        ),
      ),
    ),
    React.createElement("div", {
      className: "map-layer-switch",
      role: "group",
      "aria-label": "底圖圖層",
    },
      MAP_BASE_LAYER_OPTIONS.map(opt =>
        React.createElement("button", {
          key: opt.key,
          type: "button",
          className: "map-layer-btn " + (mapBaseLayer === opt.key ? "active" : ""),
          onClick: () => setMapBaseLayer && setMapBaseLayer(opt.key),
          title: opt.label,
          "aria-label": opt.label,
          "aria-pressed": mapBaseLayer === opt.key,
        },
          React.createElement(Icon, { id: opt.icon, size: 13 }),
          React.createElement("span", { className: "map-layer-label" }, opt.label),
        )
      ),
    ),
    React.createElement("div", { className: "map-fab-stack" },
      React.createElement("button", {
        className: "map-fab", title: "使用我的位置", onClick: onLocate,
      },
        React.createElement(Icon, { id: "me-locate", size: 20 }),
      ),
    ),
  );
}

// TrainSheet, TrainCard extracted to ./app-train-sheet.js and TrainModal to ./app-train-modal.js.

export { MapArea, TrainSheet, TrainCard, TrainModal };
