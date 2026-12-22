# Kepulauan Riau (`kepri`) — PT ASDP Indonesia Ferry Batam–Bintan RoRo Sources

Activated in migration `087_add_kepri_batam_bintan_connectivity.sql` (Phase 15.10C, verified `2026-12-22`).

## Scope & Classification
- **Region:** `kepri` (`Kepulauan Riau`, Sumatera, timezone `Asia/Jakarta` / WIB UTC+7, coverage `limited_corridor`, isolated island region — no artificial link to mainland Riau/Sumatra).
- **Operator:** PT ASDP Indonesia Ferry (Persero) Cabang Batam (`KMP Barau`, `KMP Niaga Ferry II`, `KMP Trisakti Adinda`, `KMP Tanjung Burang`).
- **Route:** `FERI-BATAM-BINTAN` (`kepri:feri:asdp-batam-bintan`), `ASDP RoRo Telaga Punggur – Tanjung Uban`, mode `kapal_feri`, classification `ESTIMATED`.
- **Directions activated (2 — bidirectional):**
  - Direction `0`: `Pelabuhan Telaga Punggur` (`kepri:feri:telaga-punggur`) → `Pelabuhan Penyeberangan Tanjung Uban` (`kepri:feri:tanjung-uban`), PostGIS geodesic `~10.38 km`, est. `45 min`.
  - Direction `1`: `Pelabuhan Penyeberangan Tanjung Uban` → `Pelabuhan Telaga Punggur`, PostGIS geodesic `~10.38 km`, est. `45 min`.
- **Service window:** Daily `07:30–18:00 WIB` (`day_type = 'all'`, `start_minute = 450`, `end_minute = 1080`, `is_assumed = FALSE`), estimated headway `60 min` (`headway_estimated = TRUE`, reflecting ~10–13 daily trips; strict closing cutoff `17:30 WIB` with 30 min half-headway buffer).
- **Fare:** `KEPRI-ASDP-BATAM-BINTAN` flat `Rp27.000` (`estimated = true`, adult foot-passenger normal tariff via Ferizy `trip.ferizy.com`); infant `Rp2.000`, vehicle tariffs, and temporary Nataru promo (`Rp19.000`) are not auto-applied.

## Operational Sources
1. **Primary Tariff & Schedule Reporting (published `2026-04-13`):**
   - URL: https://www.matakepri.com/detail-news/2026/04/13/35282/Info-tarif-dan-Jadwal-Roro-Pelabuhan-Telaga-Punggur-Batam-13-April-2026
   - Claims: Confirms active daily high-frequency ASDP RoRo crossing Telaga Punggur (Batam) ↔ Tanjung Uban (Bintan), adult foot-passenger tariff `Rp27.000` (infant `Rp2.000`), Ferizy online booking.
2. **Late-2026 Ongoing Operation & Tariff Corroboration (December 2026):**
   - URL: https://ulasan.co/tiket-roro-batam-tanjunguban-diskon-nataru-penjualan-telah-dibuka/
   - Claims: Confirms ongoing December 2026 Ferizy ticketing for ASDP RoRo Batam–Tanjung Uban and corroborates normal adult foot-passenger tariff `Rp27.000` (separate from temporary Nataru discount `Rp19.000`).

## Geographic Evidence & Attribution
Geography © OpenStreetMap contributors (ODbL 1.0), verified via OSM API v0.6 on `2026-12-22`:
- **Pelabuhan Telaga Punggur (`kepri:feri:telaga-punggur`):** `node/14457477329` (`1.0328627, 104.1315223`, `amenity=ferry_terminal`, `ferry=yes`, `public_transport=stop_position`, Batam).
- **Pelabuhan Penyeberangan Tanjung Uban (`kepri:feri:tanjung-uban`):** `node/12854874168` (`1.0619288, 104.2201644`, `operator=ASDP`, `website=https://trip.ferizy.com`, inside RoRo port `way/1144586030`, `port=roro`, Bintan — explicitly distinguished from speedboat piers).
- **Distance:** PostGIS straight-line geodesic distance `~10.38 km` (disclosed as straight-line estimate; published sailing channel ~14 km). No `route_shapes` and no artificial walking transfers.

## Known Uncertainty & Deferred Scope
- Daily operating window (`07:30–18:00 WIB`), estimated headway (`60 min`), and crossing duration (`45 min`, range `30–60 min`) are modeled as `ESTIMATED` and subject to weather, wave height, and ASDP fleet rotation; holiday extensions and temporary Nataru discounts are not modeled as permanent.
- **Deferred Kepri corridors:** Trans Batam urban corridors (K1–K9, Hang Nadim Airport), Telaga Punggur–Tanjung Pinang speedboats, and international ferries remain deferred per Phase 15.10A.
