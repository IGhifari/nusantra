# Jambi DAMRI Connectivity Sources (Phase 15.7B)

Verified: `2026-12-18`

## Activated Region & Service (`ESTIMATED`, Outbound Only)
- **Region:** `jambi` (`Jambi`, `island = 'Sumatra'`, `Asia/Jakarta` WIB, 24th active region, connected to `sumbagsel`).
- **Route:** `DM-PLM-JMB` — **DAMRI Palembang (Pool KM 9 / Alang-Alang Lebar) → Jambi (Terminal Alam Barajo)** (`mode = 'damri'`, WIB).
  - **Sources (observed `2026-12-18`):** Perum DAMRI (`https://damri.co.id/`), Tirto.id (`https://tirto.id/`), redBus (`https://www.redbus.id/`), PetakPeta (`petakpeta.com`).
  - **Outbound (`dir 0`, `DM-PLM-JMB-20`, `service_days = 127`, `time_estimated = TRUE`):** `20:00` → `05:00+1` WIB (`540 min` / 9h estimated overnight; corroborated 8–11h Trans-Sumatra East travel time).
  - **Deferred Reverse (`dir 1`, `Jambi → Palembang`):** Deferred because sources report a broad `14:00–20:00 WIB` departure range without a single verified fixed departure time.
  - **Fare Policy:** `JAMBI-DAMRI-PLM-JMB` flat **`Rp150.000`** (`fare_estimated: true`; corroborated Rp150.000–Rp160.000 Bisnis class), mapped strictly to `DM-PLM-JMB`; unmapped `jambi` DAMRI routes return `fare_unavailable: true`.
  - **Terminals (OSM ODbL 1.0):**
    - `sumbagsel:damri:alang-alang-lebar`: Pool DAMRI KM 9 / Alang-Alang Lebar Palembang (`relation/10713149`, `-2.9394118, 104.7000131`, representative passenger facility; nearest LRT Asrama Haji is `2,546.4 m` away — zero artificial transfers).
    - `jambi:damri:alam-barajo`: Terminal Alam Barajo Jambi (`node/5026015934`, `-1.6293536, 103.5537462`, verified `amenity=bus_station`).
