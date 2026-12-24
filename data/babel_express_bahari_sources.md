# Bangka Belitung (`babel`) — Express Bahari Pangkalbalam–Tanjung Pandan Sources

Activated in migration `088_add_babel_express_bahari_connectivity.sql` (Phase 15.10D, verified `2026-12-22`).

## Scope & Classification
- **Region:** `babel` (`Bangka Belitung`, Sumatera, timezone `Asia/Jakarta` / WIB UTC+7, coverage `limited_corridor`, isolated island region #31 — dynamically discovered via `regions=all` with zero production TypeScript changes).
- **Operator:** PT Sakti Inti Makmur (Express Bahari, vessel e.g. Express Bahari 3E).
- **Route:** `EB-PGK-TJQ` (`babel:feri:express-bahari-pgk-tjq`), `Express Bahari (Pangkalbalam – Tanjung Pandan)`, mode `kapal_feri`, classification `ESTIMATED`.
- **Directions activated (2 — bidirectional):**
  - Direction `0`: `Pelabuhan Pangkalbalam` (`babel:feri:pangkalbalam`, `13:00 WIB`) → `Pelabuhan Tanjung Pandan` (`babel:feri:tanjung-pandan`, est. `17:30 WIB`, `270 min`), trip `EB-PGK-TJQ-1300`.
  - Direction `1`: `Pelabuhan Tanjung Pandan` (`07:00 WIB`) → `Pelabuhan Pangkalbalam` (est. `11:30 WIB`, `270 min`; Pelindo Dec 20, 2026 notes ~`12:00 WIB` / 5h), trip `EB-TJQ-PGK-0700`.
- **Calendar:** Four days per week — **Monday, Wednesday, Friday, Sunday** (`service_days = 43` = `1 + 2 + 8 + 32` in `getUTCDay` bitmask; Tuesday, Thursday, Saturday inactive), `valid_from = 2026-12-01`, `valid_until = NULL`, `time_estimated = TRUE`, `headway_estimated = FALSE`.
- **Fare (updated in `090_add_estimated_regional_fares.sql`, accessed `2026-12-24`):** `BABEL-EXPRESS-BAHARI-EXEC` (`Rp260.000` flat, **ESTIMATED** / `fare_estimated: true`, not an officially fixed tariff). Applies to general adult passenger **Executive (Eksekutif)** class on both directions (`Pelabuhan Pangkalbalam` ↔ `Pelabuhan Tanjung Pandan`, single-hop). Corroborated range: `Rp260.000–Rp262.000` (incl. Jasa Raharja insurance & port pass); VIP class `~Rp310.000–Rp312.000` is not modeled as base fare. Official `expressbahari.com` uses dynamic in-app pricing (`Cek Harga` / Express Bahari Mobile); seasonal Nataru/Lebaran surcharges and port fees may vary.
  - **Validity date note:** `valid_from = 2026-12-01` (`valid_to = NULL`) is an **assumed modeling baseline date** aligned with existing `route_trip_stops.valid_from` (migration `088`), not an official operator tariff decree effective date.
  - **Fare Sources (accessed `2026-12-24`):**
    - https://expressbahari.com/ (official operator catalogue; dynamic in-app booking confirmation)
    - https://rri.co.id/sungailiat/nataru/3005787/pelabuhan-pangkalbalam-hadapi-nataru-jadwal-tarif-normal (RRI Sungailiat: Pangkalbalam–Tanjung Pandan normal Executive/VIP fare corroboration)
    - https://sumsel.idntimes.com/travel/destination/tarif-dan-jadwal-kapal-rute-bangka-ke-belitung-pekan-ke-2-agustus-c1c2-01-pj4sw-ddqyxw (IDN Times Sumsel: Executive Rp260.000–Rp262.000 & VIP Rp310.000–Rp312.000 reference)

## Operational Sources
1. **Official Operator Route Catalogue (checked `2026-12-22`):**
   - URL: https://expressbahari.com/
   - Claims: Publishes regular weekly schedule `Pangkal Pinang - Belitung 13.00 - 17.30 Senin, Rabu, Jumat & Minggu` and `Belitung - Pangkal Pinang 07.00 - 11.30 Senin, Rabu, Jumat & Minggu`.
2. **Primary Port Authority / ANTARA Confirmation (published `2026-12-20`):**
   - URL: https://babel.antaranews.com/berita/603188/express-bahari-3-e-berangkatkan-315-penumpang-tujuan-pangkalbalam-pada-h-5-natal-2026
   - Claims: General Manager PT Pelindo Regional 2 Tanjungpandan confirms ongoing December 2026 operation of Express Bahari 3E 4×/week (`Senin, Rabu, Jumat, dan Minggu`), departing Tanjungpandan `07:00 WIB` and scheduled arrival Pangkalbalam `12:00 WIB`.

## Geographic Evidence & Attribution
Geography © OpenStreetMap contributors (ODbL 1.0), verified via OSM API v0.6 on `2026-12-22`:
- **Pelabuhan Pangkalbalam (`babel:feri:pangkalbalam`):** `node/9567197301` (`-2.0977384, 106.1296663`, `amenity=ferry_terminal`, `ferry=yes`, `public_transport=station`), corroborated by passenger terminal building `way/127623308` (`amenity=ferry_terminal`, `cargo=passengers`, `name=Terminal Penumpang`).
- **Pelabuhan Tanjung Pandan (`babel:feri:tanjung-pandan`):** `node/14075885701` (`-2.7438786, 107.6291246`, `amenity=ferry_terminal`, `name=Terminal Penumpang`), corroborated by `node/5262672631` (`Tanjung Pandan (Belitung)`, `public_transport=station`) and `node/14087444004` (`Bahari Express`, `http://www.expressbahari.com`).
- **Distance:** PostGIS straight-line geodesic distance `~181.43 km` across the Gaspar Strait (disclosed as straight-line estimate). No `route_shapes` and no artificial transfers.

## Known Uncertainty & Deferred Scope
- Crossing time modeled as `270 min` (`time_estimated = TRUE`) with `4,5–5 jam` disclosure; weather/wave adjustments and seasonal Nataru/Lebaran daily expansions are not modeled as permanent.
- **Deferred Babel corridors:** ASDP Tanjung Api-Api (Sumsel) ↔ Tanjung Kalian (Muntok, Bangka), DAMRI Pangkalpinang KSPN/AKDP, and airport shuttles remain deferred per Phase 15.10A.
