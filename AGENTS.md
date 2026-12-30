# Railway Elf Project Guide

Concise operating contract for maintaining and extending Railway Elf.

## Project Shape

- Static React 18 + Leaflet 1.9.4 app built by Vite 5. Source files are plain ES modules using `React.createElement` (no JSX or TypeScript unless explicitly requested).
- Covers 11 East & Southeast Asia rail regions (`taiwan`, `japan`, `korea`, `hongkong`, `china`, `singapore`, `malaysia`, `thailand`, `indonesia`, `philippines`, `vietnam`) with lazy-loaded per-region shape chunks in `src/rail-shapes/*.generated.js`.
- Core source modules:
  - `src/app-core.js`: app state, toolbar, panels, search, favorites, and keyboard shortcuts.
  - `src/app-map.js`: Leaflet map lifecycle, tile layers, markers, and gestures.
  - `src/app-train-sheet.js`: bottom `TrainSheet`, empty-state renderer, and `TrainCard`.
  - `src/app-train-modal.js`: standalone `TrainModal` detail dialog & stop timetable.
  - `src/app-help-modal.js`: standalone Help / About / keyboard-shortcuts modal.
  - `src/ui-icons.js`: shared `Icon` SVG sprite helper (keeps `app-core.js` and `app-map.js` acyclic).
  - `src/region-config.js`: canonical 11-region default viewports, Nominatim locales, and `REGION_GROUPS`.
  - `src/poi-format.js`: reverse-geocoding POI / station display name formatting.
  - `src/rail-data.js`: hand-curated rail line/station data and lazy shape loader (delegates engine math to `src/rail-engine.js`).
  - `src/rail-engine.js`: `RailUtil` (geo/kinematic math with $O(\log N)$ binary search) and `TrainGen` (per-line cached timetable generator supporting short-turn, `stopIndices`, `skipStationIndices`, and `serviceStartMin`/`serviceEndMin`).
  - `src/live-trains.js`: $O(\log S + \log N)$ live train position/heading evaluator.
  - `src/train-passes.js`: $O(\log S)$ upcoming train pass-time calculator.
  - `src/line-snap.js`: nearest rail line snapping & multi-line candidate clustering.
  - `src/map-viewport.js`: viewport geometry, zoom marker density, and polyline clipping helpers.
  - `src/train-icon-registry.js`: train sprite icon resolver.
- Generated files (`src/rail-data.generated.js`, `src/rail-shapes/*.generated.js`, `scripts/line-shape-snapshot.json`) must be updated via scripts, never hand-edited.
- Active backlog lives in `doc/todo.md`.

## Guardrails

- Keep `km` units throughout `RailUtil`, shape scripts, and app snap thresholds.
- Keep `latMid` 3-way average in planar projection helpers and preserve loop lines' repeated start/end stations unless the route model is explicitly redesigned.
- Keep Leaflet objects in React refs and clean them up in effects.
- If station names or coordinates change, regenerate shapes so station `km` and generated shape data stay aligned.
- Never apply automated detour removal to genuine hairpin/loop lines (`Alishan-Forest`, `SG-MRT-Downtown`, `Busan-Metro-1`, `KL-Kelana-Jaya`).

## Verification Commands

Run the narrowest relevant checks before finishing (on Windows PowerShell, use `npm.cmd` if execution policy blocks `npm`):

- Fast static & unit suite: `npm run check:all` (`check:shapes`, `check:timing`, `check:train-icons`, `test:unit`).
- Production build & E2E smoke: `npm run build && npm run test:smoke`.
- Rebuild rail shapes: `npm run build:rail-data` (or `:tw` / `:jp`).
- Rebuild train icons: `npm run build:train-icons`.
