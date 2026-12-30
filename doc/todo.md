# Railway Elf Backlog (Active TODOs)

Consolidated active backlog. Historical batch logs, completed items (such as `Hanoi-Metro-3`, already implemented in `src/rail-data.js`), and obsolete model-routing SOPs have been retired.

## P0 — Service Patterns & Core UX

- [x] **Express / Skip-Stop / Short-Turn Engine Support**: `TrainGen` (`src/rail-engine.js`) now honors `stationIdxStart`/`stationIdxEnd` (immediately activating short-turn runs for `Seoul-Metro-9`, `Gyeongui-Jungang`, `Gyeongchun`), `stopIndices`, `skipStationIndices`, and `serviceStartMin`/`serviceEndMin`.
- [ ] **Author Remaining Express / Branch Templates**: Add dedicated express templates (with matching icon registry entries) for:
  - `ERL-KLIA-Ekspres` (23:00+ all-stop window via `serviceStartMin`)
  - `AREX` direct (`stopIndices: [0, 12, 13]`)
  - `Seoul-Metro-9` express (`stopIndices`)
- [ ] **11+ Region Selector Scalability**: Monitor ergonomics as European/South Asian seed regions are added (consider region grouping or search if region count exceeds ~15).

## P1 — Network Expansion & Upcoming Lines

- [ ] **Approved Single-Line Regional Seeds**:
  - Germany, France, UK, Netherlands, India, Scandinavia (1–2 flagship corridors each).
  - Russia: `monitor-blocked` (do not implement until unblocked).
- [ ] **Upcoming Lines to Monitor & Add Upon Opening**:
  - `SG-MY-RTS-Link` (Johor Bahru–Singapore RTS Link, target end of 2026)
  - `BKK-MRT-Orange` (Bangkok MRT Orange Line)
  - `SG-MRT-Cross-Island` (Singapore Cross Island Line)
  - `Penang-Mutiara-LRT` (Penang Mutiara Line)

## P2 — Track Geometry & Detour Tail Fixes

- [ ] **`TRA-East` Tail Detour**: Resolve remaining 7.886 km tail offset.
- [ ] **Remaining P3 Tail Lines**: Address the 7 minor tail-offset lines tracked in shape diagnostics.
- [ ] **Medium-Offset Audit**: Review the 9 lines with `maxOffset` between 0.75 km and 1.0 km.

### Geometry Guardrail (Do NOT Apply Detour Removal)

The following lines contain real-world hairpins, zig-zags, or loops and must remain excluded from automated detour stripping:
- `Alishan-Forest`
- `SG-MRT-Downtown`
- `Busan-Metro-1`
- `KL-Kelana-Jaya`
