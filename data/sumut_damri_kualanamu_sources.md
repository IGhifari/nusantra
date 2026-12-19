# Sumut DAMRI Kualanamu Sources (Phase 15.7F)

Verified: `2026-12-19`

## Activated Service (`ESTIMATED`)
- **Route:** `DM-KNO-PMF` — **DAMRI Bandara Kualanamu (KNO) – Plaza Medan Fair** (`mode = 'damri'`, `region_code = 'sumut'`, WIB `Asia/Jakarta`).
  - **Sources (observed `2026-12-19`):**
    - Perum DAMRI (`https://damri.co.id/`): *"Dari Plaza Medan Fair: mulai pukul 04.00 s/d 19.00 WIB; Dari Bandara Kualanamu: mulai pukul 08.00 s/d 00.00 WIB."*
    - Bandara Internasional Kualanamu (`https://kualanamuairport.id/`): confirms official ground transport route `Bandara KNO – Tol Kualanamu – Amplas – Sisingamangaraja – Gatot Subroto – Plaza Medan Fair`.
    - Kompas (`https://www.kompas.com/`) & Kumparan (`https://kumparan.com/`): estimated fare **`Rp40.000`**, hourly interval **60 minutes**.
  - **Bidirectional Schedules (`service_days = 127`, `time_estimated = TRUE`, `75 min` est. toll duration):**
    - Outbound `dir 0` (`DM-KNO-PMF-08`..`DM-KNO-PMF-23`): `KNO → Plaza Medan Fair`, hourly `08:00..23:00 WIB` (`23:00` arrives `00:15+1` WIB).
    - Inbound `dir 1` (`DM-KNO-PMF-R04`..`DM-KNO-PMF-R19`): `Plaza Medan Fair → KNO`, hourly `04:00..19:00 WIB`.
  - **Fare Policy:** `SUMUT-DAMRI-KNO-PMF` flat **`Rp40.000`** (`fare_estimated: true`), mapped strictly to `DM-KNO-PMF`; unmapped `sumut` DAMRI routes return `fare_unavailable: true`.
  - **Terminals & Transfers (OSM ODbL 1.0):**
    - `sumut:damri:kno` (`3.633837, 98.877472`, Bandara Internasional Kualanamu arrival/ground-transport bay, same terminal hub as `sumut:ka:KNM`) + 2 directed `0m` (`1.0 min`) same-hub transfers connecting `DM-KNO-PMF` to `SU-BA` (KA Bandara Kualanamu ↔ Stasiun Medan).
    - `sumut:damri:plaza_medan_fair` (`way/267279521`, `3.5928674, 98.6637444`, Plaza Medan Fair, Jl. Gatot Subroto, Medan Petisah).
