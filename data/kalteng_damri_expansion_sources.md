# Kalimantan Tengah DAMRI Expansion Sources (Phase 15.6C)

Verified: `2026-12-17`

## Activated Service (`ESTIMATED`, estimated fare added in `090_add_estimated_regional_fares.sql`)
1. **DAMRI Palangka Raya (Terminal W.A. Gara) ↔ Pangkalan Bun (Terminal Natai Suka)** (`DM-PR-PKB`, `damri`, `kalteng`, WIB `Asia/Jakarta`)
   - **Sources (schedule observed `2026-12-17`; fare accessed `2026-12-24`):** Perum DAMRI (`https://damri.co.id/id/tiket`), redBus (`https://www.redbus.id/agen-bus/damri-palangka-raya-kota`), Traveloka (`https://www.traveloka.com/`), jadwalbis.com, numpakbis.com.
   - **Outbound (`direction_id = 0`, `DM-PKB-08`, `service_days = 127`, `time_estimated = TRUE`):** `08:00` → `18:30` WIB (~`630 min` / 10h 30m estimated; corroborated 10–11h Trans-Kalimantan road travel time).
   - **Inbound (`direction_id = 1`, `DM-PKB-R19`, `service_days = 127`, `time_estimated = TRUE`):** `19:00` → `05:30+1` WIB (~`630 min` / 10h 30m estimated, overnight; corroborated 19:00 WIB evening departure from Terminal Tipe B Natai Suka).
   - **Fare Policy (updated `2026-12-24`):** `KALTENG-DAMRI-PKB` (`Rp220.000` flat, **ESTIMATED** / `fare_estimated: true`, not an officially fixed tariff). Representative general adult **Patas AC / Executive** fare for both directions (`Terminal Tipe A W.A. Gara` ↔ `Terminal Natai Suka Pangkalan Bun`); corroborated OTA range `Rp220.000–Rp270.000` across Patas/Executive classes. **Limitations:** Dynamic/class-dependent tariff (higher classes and seasonal periods vary); confirm actual pricing in DAMRI Apps. `valid_from = 2026-12-01` (`valid_to = NULL`) is an **assumed modeling baseline date** (not an official tariff decree effective date). Strictly isolated from `KTG-DAMRI-SMP` (Rp130.000), `KTG-DAMRI-BJM` (Rp195.000), and unmapped DAMRI routes.
   - **Stops (OSM ODbL 1.0):**
     - Reuses `kalteng:damri:wagara` (`Terminal Tipe A W.A. Gara`, `-2.2720073, 113.9067938`, existing from migration `051`).
     - Adds `kalteng:damri:pangkalan-bun` (`Terminal Natai Suka Pangkalan Bun (DAMRI)`, OSM `node/4763212489`, `-2.6740379, 111.6526669`, Kelurahan Baru, Arut Selatan, Kotawaringin Barat).
   - **Shared-Terminal Onward Connectivity:** Arriving at Terminal W.A. Gara at `05:30 WIB+1` enables timetable-feasible onward connections via existing `DM-PR-BJM` (`08:00 WIB` → `14:30 WITA` Banjarmasin), `DM-PR-SMP` (`08:00 WIB` → Sampit), and `DM-PNK-PR` (`08:00 WIB` → Pontianak).
