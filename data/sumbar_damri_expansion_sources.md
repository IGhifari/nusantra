# Sumbar DAMRI Expansion Sources (Phase 15.7E)

Verified: `2026-12-19`

## Activated Service (`ESTIMATED`)
- **Route:** `DM-BIM-BKT` — **DAMRI KSPN Bandara Internasional Minangkabau (BIM) ↔ Bukittinggi (Jam Gadang / Lapangan Kantin)** (`mode = 'damri'`, `region_code = 'sumbar'`, WIB `Asia/Jakarta`).
  - **Sources (observed `2026-12-19`):** Perum DAMRI (`https://damri.co.id/`), KotaBukittinggi (`kotabukittinggi.com`), RRI (`rri.co.id`), Kompas (`kompas.com`).
  - **Bidirectional Schedules (`service_days = 127`, `time_estimated = TRUE`, `240 min` / 4h est.; corroborated 3–4h):**
    - Outbound `dir 0` (`DM-BIM-BKT-09`): `BIM → Bukittinggi`, `09:00` → `13:00` WIB.
    - Inbound `dir 1` (`DM-BIM-BKT-R14`): `Bukittinggi → BIM`, `14:00` → `18:00` WIB.
  - **Fare Policy:** `SUMBAR-DAMRI-BIM-BKT` flat **`Rp25.000`** (`fare_estimated: true`), mapped strictly to `DM-BIM-BKT`; unmapped `sumbar` DAMRI routes return `fare_unavailable: true`.
  - **Terminals & Transfers (OSM ODbL 1.0):**
    - `sumbar:damri:bim` (`-0.7833205, 100.286582`, same airport hub as `sumbar:ka:BIM`) + 2 directed `0m` (`1.0 min`) same-hub transfers connecting `SB-M` (Minangkabau Ekspres Padang ↔ BIM) to `DM-BIM-BKT` (Bukittinggi).
    - `sumbar:damri:bukittinggi` (`way/1375076612`, `-0.3052036, 100.3695462`, Jam Gadang / Lapangan Kantin Bukittinggi).
