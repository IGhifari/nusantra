# Kalimantan Tengah DAMRI Expansion Sources (Phase 15.6C)

Verified: `2026-12-17`

## Activated Service (`ESTIMATED`, `fare_unavailable: true`)
1. **DAMRI Palangka Raya (Terminal W.A. Gara) ↔ Pangkalan Bun (Terminal Natai Suka)** (`DM-PR-PKB`, `damri`, `kalteng`, WIB `Asia/Jakarta`)
   - **Sources (observed 2026-12-17):** Perum DAMRI (`https://damri.co.id/`), redBus (`https://www.redbus.id/`), Traveloka (`https://www.traveloka.com/`), jadwalbis.com, numpakbis.com.
   - **Outbound (`direction_id = 0`, `DM-PKB-08`, `service_days = 127`, `time_estimated = TRUE`):** `08:00` → `18:30` WIB (~`630 min` / 10h 30m estimated; corroborated 10–11h Trans-Kalimantan road travel time).
   - **Inbound (`direction_id = 1`, `DM-PKB-R19`, `service_days = 127`, `time_estimated = TRUE`):** `19:00` → `05:30+1` WIB (~`630 min` / 10h 30m estimated, overnight; corroborated 19:00 WIB evening departure from Terminal Tipe B Natai Suka).
   - **Fare Policy:** `fare_unavailable: true` (`est_fare_idr: null`, `total_est_fare_idr: null`; dynamic DAMRI Executive tariff ~Rp150.000–Rp370.000+ across booking platforms/classes; confirm in DAMRI Apps). Strictly isolated from `KTG-DAMRI-SMP` (Rp130.000) and `KTG-DAMRI-BJM` (Rp195.000).
   - **Stops (OSM ODbL 1.0):**
     - Reuses `kalteng:damri:wagara` (`Terminal Tipe A W.A. Gara`, `-2.2720073, 113.9067938`, existing from migration `051`).
     - Adds `kalteng:damri:pangkalan-bun` (`Terminal Natai Suka Pangkalan Bun (DAMRI)`, OSM `node/4763212489`, `-2.6740379, 111.6526669`, Kelurahan Baru, Arut Selatan, Kotawaringin Barat).
   - **Shared-Terminal Onward Connectivity:** Arriving at Terminal W.A. Gara at `05:30 WIB+1` enables timetable-feasible onward connections via existing `DM-PR-BJM` (`08:00 WIB` → `14:30 WITA` Banjarmasin), `DM-PR-SMP` (`08:00 WIB` → Sampit), and `DM-PNK-PR` (`08:00 WIB` → Pontianak).
