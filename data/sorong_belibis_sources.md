# Sorong–Raja Ampat (`sorong`) — PT Belibis Papua Mandiri Passenger Ferry Sources

Activated in migration `084_add_sorong_waisai_belibis_service.sql` (Phase 15.9B, verified `2026-12-21`).

## Scope & Classification
- **Region:** `sorong` (`Sorong–Raja Ampat`, Papua, timezone `Asia/Jayapura` / WIT UTC+9, coverage `limited_corridor`, isolated from Maluku/Malut/other regions).
- **Operator:** PT Belibis Papua Mandiri.
- **Route:** `BELIBIS-WAI-SOQ` (`sorong:feri:belibis-waisai-sorong`), mode `kapal_feri`, classification `ESTIMATED`.
- **Directions activated (2):**
  - Direction `0`: `Pelabuhan Waisai` → `Pelabuhan Rakyat Sorong` (`14:00 WIT` → est. `16:00 WIT`, trip `BELIBIS-WAI-SOQ-1400`).
  - Direction `1`: `Pelabuhan Rakyat Sorong` → `Pelabuhan Waisai` (`09:00 WIT` → est. `11:00 WIT`, trip `BELIBIS-SOQ-WAI-0900`).
- **Calendar:** Daily recurring (`service_days = 127`), `valid_from = 2026-09-01`, no fabricated `valid_until`, `time_estimated = TRUE`, `headway_estimated = FALSE`.
- **Excluded:** Secondary-reported extra sailings (`Sorong 14:00` / `Waisai 09:00`) are omitted because the primary Sept 1, 2026 RRI notice specifies the single daily round-trip pair (`Sorong 09:00`, `Waisai 14:00`). No artificial transfers, no route shapes, no ASDP/Pelindo/airport links.

## Operational & Tariff Sources
1. **Primary Schedule & Tariff (effective `2026-09-01`):**
   - URL: https://rri.co.id/sorong/regional/2682147/mulai-1-september-tarif-kapal-sorong-waisai-jadi-tiga-kategori
   - Date: 2026-08-26 (meeting of Pemprov Papua Barat Daya & PT Belibis Papua Mandiri; effective 2026-09-01).
   - Claims: Supersedes the temporary June 1, 2026 reduction; restores daily normal service (`Sorong 09:00 WIT`, `Waisai 14:00 WIT`) and 3 economy fare tiers: Raja Ampat KTP `Rp125.000`, general domestic `Rp175.000` (default `SORONG-BELIBIS-DOMESTIC`, `estimated=true`), international `Rp200.000`.
2. **Superseded Historical Context (effective `2026-06-01`):**
   - URL: https://rri.co.id/sorong/regional/2450419/kapal-cepat-sorong-waisai-kurangi-jadwal-operasional-mulai-1-juni-2026
   - Date: 2026-05-28 (PT Belibis Papua Mandiri director statement on temporary reduction, superseded by 2026-09-01 restoration).
3. **Secondary Corroboration (Terminals, Duration, Holiday Caveats, VIP Tier):**
   - Raja Ampat Indonesia Ferry Guide (updated 2026-09-01, checked 2026-10-10): https://rai-indonesia.com/guides/id/ferry
   - Raja Ampat Geopark Travel Guide (2026, 2–3 hour sailing duration & Pelabuhan Rakyat): https://rajaampatgeopark.com/id/events-activity/pre-event-geofest-2026/travel-to-raja-ampat/
   - Paparisah Homestay Public Ferry Guide (updated Sept 2026, national public holiday caveat on morning sailing): https://www.paparisahomestay.com/post/how-to-take-the-public-ferry-from-sorong-to-raja-ampat-updated-july-2026
   - Bali Raja Ampat Ferry Timetable (2026-09-16, ~2 hour duration): https://balirajaampat.com/sorong-ferry-after-morning-flight/

## Geographic Evidence & Attribution
Geography © OpenStreetMap contributors (ODbL 1.0), verified via OSM API v0.6 on `2026-12-21`:
- **Pelabuhan Waisai (`sorong:feri:waisai`):** `node/5097306417` (`-0.4325286, 130.8027935`, `amenity=ferry_terminal`, `public_transport=station`).
- **Pelabuhan Rakyat Sorong (`sorong:feri:pelabuhan-rakyat`):** `node/4232412408` (`-0.8895699, 131.2681214`, `ferry=yes`, `public_transport=stop_position`), corroborated by `node/6458502295` (`KM. Express Bahari 88`) and ferry route relations `relation/17497359` & `relation/17497360` (`duration=02:15`).
- **Excluded distinct facilities:** ASDP Klademak Sorong (`node/10575837162`), Pelabuhan Sorong Pelindo (`node/11834893177`), ASDP Waisai (`node/10575837143`).
- **Distance:** PostGIS geodesic straight-line distance (~72.37 km), explicitly disclosed as straight-line estimate (not verified sailing track).

## Known Uncertainty
- Normal sailing time modeled as `120 min` (`time_estimated=TRUE`) with `2–3 jam` disclosure in `service_warning`.
- On Indonesian national public holidays (non-recurring dates), morning `09:00 WIT` departures may be cancelled/restricted; operational and weather changes may affect either direction.
- Default fare `Rp175.000` (`estimated=true`) reflects general domestic passengers; local KTP (`Rp125.000`), foreign (`Rp200.000`), VIP (`Rp300.000`), and separate port fees are not auto-applied.
