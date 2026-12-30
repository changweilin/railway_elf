# Railway Elf Backlog (Active TODOs)

Consolidated active backlog. Historical batch logs, completed items (such as `Hanoi-Metro-3`, already implemented in `src/rail-data.js`), and obsolete model-routing SOPs have been retired.

## P0 — Service Patterns & Core UX

- [x] **Express / Skip-Stop / Short-Turn Engine Support**: `TrainGen` (`src/rail-engine.js`) now honors `stationIdxStart`/`stationIdxEnd` (immediately activating short-turn runs for `Seoul-Metro-9`, `Gyeongui-Jungang`, `Gyeongchun`), `stopIndices`, `skipStationIndices`, and `serviceStartMin`/`serviceEndMin`.
- [x] **Seoul Line 9 Express (`Line 9 Fast`)**: Upgraded to the real 16-stop Gimpo Airport ↔ VHS Medical Center express pattern via `stopIndices`.
- [x] **AREX Direct (`AREX 직통`)**: Added 3-stop Seoul ↔ Incheon Airport T1/T2 express template (`stopIndices: [0, 12, 13]`) with synced icon registry & map.
- [x] **ERL KLIA Ekspres Service Window (`ERL-KLIA-Ekspres` / `ERL-KLIA-Transit`)**: Configured `serviceStartMin`/`serviceEndMin` so express runs 05:00–23:00 while `ERL-KLIA-Transit` covers all-stop late-night service through 24:00.
- [x] **11+ Region Selector Scalability**: Grouped region selector into `<optgroup>` sections via `REGION_GROUPS` (`src/region-config.js`) for clean scaling past 15 regions.

## P1 — Network Expansion & Upcoming Lines

- [x] **Approved Single-Line Regional Seeds**:
  - [x] Germany (`ICE-Berlin-Munich`, VDE 8)
  - [x] France (`TGV-Paris-Lyon`, LGV Sud-Est)
  - [x] UK (`ECML-London-Edinburgh`, East Coast Main Line)
  - [x] Netherlands (`NS-ICD-HSL-Zuid`, Intercity Direct)
  - [x] India (`IR-Rajdhani-Delhi-Mumbai`, Rajdhani Express 12952)
  - [x] Scandinavia (`SJ-Stockholm-Copenhagen`, SJ Southern Main Line)
  - Russia: `monitor-blocked` (do not implement until unblocked).
- [ ] **Upcoming Lines to Monitor & Add Upon Opening**:
  - `SG-MY-RTS-Link` (Johor Bahru–Singapore RTS Link, target end of 2026)
  - `BKK-MRT-Orange` (Bangkok MRT Orange Line)
  - `SG-MRT-Cross-Island` (Singapore Cross Island Line)
  - `Penang-Mutiara-LRT` (Penang Mutiara Line)

## P2 — Track Geometry & Detour Tail Fixes

- [x] **`TRA-East` Tail Detour**: Resolved 7.886 km abandoned tail past 臺東 via `trimToStations: true` in `scripts/fetch-rail-shapes.mjs` (`366.39 → 358.506 km`, `940 → 914 pts`, `maxOffset` unchanged at `0.256 km`).
- [x] **Remaining P3 Tail Lines**: Rebuilt the 6 non-guardrail lines with head/tail gap > 1.0 km via `trimToStations: true` (`THSR`: 352.207 → 349.222 km, `TRA-Coast`: 84.762 → 83.275 km, `KTX-Honam`: 423.895 → 422.448 km, `KTX-Jeolla`: 388.239 → 386.791 km, `KTX-Gyeongjeon`: 426.304 → 424.669 km, `SRT-Gyeongjeon`: 467.064 → 466.029 km); all 6 now have ~0 km head/tail gaps with snapshot updated. Only guardrail-excluded `SG-MRT-Downtown` (1.422 km head gap) remains > 1.0 km.
- [x] **Medium-Offset Audit**: Verified across all 129 lines — 0 lines currently have `maxOffset` between 0.75 km and 1.0 km (highest is `Beijing-Shanghai-HSR` at `0.680 km`, followed by `Beijing-Guangzhou-HSR` at `0.597 km`).

### Geometry Guardrail (Do NOT Apply Detour Removal)

The following lines contain real-world hairpins, zig-zags, or loops and must remain excluded from automated detour stripping:
- `Alishan-Forest`
- `SG-MRT-Downtown`
- `Busan-Metro-1`
- `KL-Kelana-Jaya`
