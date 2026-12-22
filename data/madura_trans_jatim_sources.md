# Madura (`madura`) — Trans Jatim Koridor 5 Cakraningrat Sources

Activated in migration `086_add_madura_trans_jatim_connectivity.sql` (Phase 15.10B, verified `2026-12-22`).

## Scope & Classification
- **Region:** `madura` (`Madura`, Jawa, timezone `Asia/Jakarta` / WIB UTC+7, coverage `limited_corridor`, connected to the Java–Bali–Sumatra `CONNECTED_REGION_GROUPS` via the real cross-region `TJ-K5` ride edges at `Terminal Purabaya`).
- **Operator:** Dinas Perhubungan Provinsi Jawa Timur (Trans Jatim).
- **Route:** `TJ-K5` (`madura:tj:k5`), `Trans Jatim K5 Cakraningrat (Purabaya – Bangkalan)`, mode `trans_jatim`, classification `ESTIMATED`.
- **Directions activated (2 — terminal-to-terminal partial coverage):**
  - Direction `0`: `Terminal Purabaya` (`sby:tj:11126772859`) → `Terminal Bangkalan` (`madura:tj:bangkalan`), `59.00 km` road distance, est. `100 min`.
  - Direction `1`: `Terminal Bangkalan` (`madura:tj:bangkalan`) → `Terminal Purabaya` (`sby:tj:11126772859`), `59.00 km` road distance, est. `100 min`.
- **Service window:** Daily `05:00–21:00 WIB` (`day_type = 'all'`, `start_minute = 300`, `end_minute = 1260`, `is_assumed = FALSE`), estimated headway `18 min` (`headway_estimated = TRUE`, representing reported `15–20 min` / `~13 min` peak).
- **Fare:** `MADURA-TRANS-JATIM` flat `Rp5.000` general cashless fare (QRIS / e-money); eligible student/santri/senior/disability `Rp2.500` fare is informational only and not automatically applied. Existing `JTM-TRANS-JATIM` (`surabaya_raya`) is untouched.

## Operational Sources
1. **Primary Operational Guide (published `2026-09-15`):**
   - URL: https://www.idntimes.com/travel/destination/cara-ke-bangkalan-dari-terminal-bungurasih-naik-trans-jatim-mudah-untuk-pemula-c1c2-01-gcvvx-n46cnw
   - Claims: Bidirectional `Terminal Bungurasih (Purabaya) ↔ Terminal Bangkalan` via Jembatan Suramadu, daily `05:00–21:00 WIB`, headway `15–20 min`, ~`59 km` road distance, ~`100 min` travel time, cashless payment `Rp5.000` general / `Rp2.500` eligible student/santri.
2. **Corroborating Government / ANTARA Reporting:**
   - URL: https://jatim.antaranews.com/berita/812099/dishub-siapkan-koridor-v-trans-jatim-untuk-tingkatkan-pelayanan-masyarakat
   - Claims: Confirms Dishub Jatim Koridor V Surabaya–Bangkalan service establishment and daily `05:00–21:00 WIB` operating hours.

## Geographic Evidence & Attribution
Geography © OpenStreetMap contributors (ODbL 1.0), verified via OSM API v0.6 on `2026-12-22`:
- **Terminal Purabaya (`sby:tj:11126772859`):** Existing active `trans_jatim` stop in `surabaya_raya` (`-7.3520631, 112.7244465`), reused directly with zero duplication and zero artificial transfers.
- **Terminal Bangkalan (`madura:tj:bangkalan`):** OSM `way/548083065` (`-7.0526345, 112.7326847`, `highway=service`, `name=Terminal Bangkalan`, Bangkalan, Madura), representative terminal boarding point.
- **Distance:** Source-supported road distance `59.00 km` via Jembatan Suramadu (distinct from straight-line geodesic distance `~33.3 km`). No `route_shapes` fabricated.

## Known Uncertainty & Deferred Scope
- **Partial coverage:** Only terminal-to-terminal stops (`Terminal Purabaya ↔ Terminal Bangkalan`) are modeled; ~30–36 intermediate corridor stops/rambu and Jembatan Suramadu are deferred until verified per-stop OSM coordinates and sequence are audited.
- **Estimated timing:** Travel time (`100 min`) and headway (`18 min`, `headway_estimated = TRUE`) are estimated; published `21:00 WIB` reflects general operating hours rather than a guaranteed final departure at every stop.
- **Deferred Madura corridors:** ASDP Ujung–Kamal ferry, DAMRI Malang–Surabaya–Pamekasan–Sumenep, and Kalianget island ferries remain deferred per Phase 15.10A.
