# Teluk Cenderawasih (`cenderawasih`) — PT ASDP Indonesia Ferry KMP Masirei Sources

Activated in migration `085_add_cenderawasih_asdp_masirei_service.sql` (Phase 15.9F, verified `2026-12-21`).

## Scope & Classification
- **Region:** `cenderawasih` (`Teluk Cenderawasih`, Papua, timezone `Asia/Jayapura` / WIT UTC+9, coverage `limited_corridor`, isolated from `sorong`, `maluku`, `malut`, and other regions).
- **Operator:** PT ASDP Indonesia Ferry (Persero) — KMP Masirei.
- **Route:** `ASDP-MASIREI` (`cenderawasih:feri:asdp-masirei-sru-wrn-nbx`), mode `kapal_feri`, classification `ESTIMATED`.
- **Direction activated (1 — direction-specific partial service):**
  - Direction `0`: `Pelabuhan Serui` (`13:00 WIT`) → `Pelabuhan Waren` (`16:00 WIT` arr / `19:00 WIT` dep, 3-hour port call) → `Pelabuhan Penyeberangan Nabire` (`06:00+1 WIT`, Wednesday morning), trip `MASIREI-TUE-1300`.
- **Calendar:** Weekly Tuesday recurring (`service_days = 4`, `1 << 2` in `getUTCDay` bitmask), `valid_from = 2026-11-01`, no fabricated `valid_until`, `time_estimated = TRUE`, `headway_estimated = FALSE`.
- **Fare:** Unavailable (`fare_code = NULL`, `fare_unavailable = true`). No authoritative 2026 ASDP tariff table is published for KMP Masirei; unrelated regional ASDP/Belibis fares are not borrowed.
- **Deferred segments:**
  - `Pelabuhan Biak → Pelabuhan Serui` (Monday): RRI Nabire (25 Nov 2026) confirms arrival Tuesday `07:00 WIT` but does not publish the Monday departure time from Biak.
  - Reverse legs (`Pelabuhan Penyeberangan Nabire → Waren → Serui → Biak`) and Saturday special `Biak ↔ Nabire` round-trip: exact departure/arrival times are not published in the Nov 25, 2026 primary source.

## Operational Sources
1. **Primary Weekly Schedule (published `2026-11-25`, November 2026 baseline):**
   - URL: https://rri.co.id/nabire/berita-lain/2915218/jadwal-pelayaran-kmp-masirei-pada-november-2026
   - Author/Outlet: RRI Nabire (Harry Gunawan / Ed. Jodevri Panjaitan, `2026-11-25`).
   - Claims: Confirms PT ASDP Indonesia Ferry (Persero) operates KMP Masirei for general public passengers across Pelabuhan Biak, Serui, Waren (Waropen), and Nabire; vessel rests Sunday at Biak; Monday Biak→Serui arrives Tuesday `07:00 WIT`; Tuesday `13:00 WIT` Serui→Waren arrives `16:00 WIT` (3h); Tuesday `19:00 WIT` Waren→Nabire arrives Wednesday `06:00 WIT` (11h); schedule subject to weather/operational changes (`sewaktu-waktu dapat berubah`).
2. **Secondary December 2026 Corroboration (published `2026-12-13`, covering `2026-12-14` – `2027-01-01`):**
   - URL: https://terupdate.net/jadwal-kapal/sanus/kmp-masirei.html
   - Provenance: Secondary Indonesian maritime schedule portal (no explicit ASDP circular link cited on page; treated strictly as corroborating secondary evidence, not sole authority).
   - Claims: Publishes three consecutive December Tuesday sailings (**Dec 15, 22, and 29, 2026**) matching RRI Nabire to the minute (`Serui 13:00 → Waren 16:00`, `Waren 19:00 → Nabire Wed 06:00 WIT`), confirming continuing weekly Tuesday recurrence through end-December 2026. Additional reverse legs and Monday `Biak → Serui` listed only on this secondary portal remain `DEFERRED` pending primary operator confirmation.
3. **Corroborating Operator Context (ASDP Biak network):**
   - URL: https://www.asdp.id/siaran-pers/jadi-backbone-konektivitas-biak-asdp-lancarkan-logistik-tuna-dan-dongkrak-ekonomi-nelayan-melalui-19-rute-penyeberangan
   - Date: `2025-08-19` (PT ASDP Indonesia Ferry press release confirming 19 active inter-island ferry crossings centered on Biak & Teluk Cenderawasih).

## Geographic Evidence & Attribution
Geography © OpenStreetMap contributors (ODbL 1.0), verified via OSM API v0.6 on `2026-12-21`:
- **Pelabuhan Serui (`cenderawasih:feri:serui`):** `node/3306728380` (`-1.8873979, 136.2459915`, `amenity=ferry_terminal`, `ferry=yes`, `public_transport=stop_position`, Kepulauan Yapen).
- **Pelabuhan Waren (`cenderawasih:feri:waren`):** `node/12617978798` (`-2.2007225, 136.4219296`, `amenity=ferry_terminal`, `ferry=yes`, `public_transport=stop_position`, Waropen).
- **Pelabuhan Penyeberangan Nabire (`cenderawasih:feri:nabire-asdp`):** `node/5261841157` (`-3.2367398, 135.5815518`, `amenity=ferry_terminal`, `ferry=yes`, `public_transport=stop_position`, Samabusa, Nabire — explicitly distinguished from Pelindo/PELNI `Pelabuhan Nabire` `node/9488014482`).
- **Distances:** PostGIS geodesic straight-line estimates: Serui–Waren `~39.79 km`, Waren–Nabire `~147.84 km` (total `~187.63 km`), disclosed as straight-line estimates (not verified sailing tracks). No `route_shapes` and no artificial transfers.

## Known Uncertainty
- Open-ended weekly Tuesday recurrence (`valid_from = 2026-11-01`, `valid_until = NULL`) is classified `ESTIMATED` based on matching Nov 2026 (RRI Nabire) and Dec 15/22/29, 2026 (Terupdate.net) sailings; passengers must confirm active departures with PT ASDP port counters before travel.
- Arrival/departure times carry `time_estimated = TRUE` and explicit `service_warning` because ASDP pioneer maritime schedules in Teluk Cenderawasih are subject to weather, wave height, and operational adjustments.
- Fare is intentionally unavailable (`fare_code = NULL`); passengers must confirm current economy/vehicle tariffs at ASDP port counters.
- Reverse direction (`Nabire → Waren → Serui`) and Monday `Biak → Serui` leg are not routable until official departure times are published.
