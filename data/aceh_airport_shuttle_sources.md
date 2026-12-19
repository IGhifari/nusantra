# Aceh Airport Shuttle Sources (Phase 15.7D)

Verified: `2026-12-19`

## Activated Service (`ESTIMATED`, Subsidized Free `Rp0`)
- **Route:** `TKR-2A` — **Trans Koetaradja Koridor 2A (Pusat Kota / Masjid Raya Baiturrahman ↔ Bandara Internasional Sultan Iskandar Muda)** (`mode = 'bus_antarkota'`, `region_code = 'aceh'`, WIB `Asia/Jakarta`).
  - **Sources (observed `2026-12-19`):** Pemerintah Aceh (`https://acehprov.go.id/`), BisnisNews (`bisnisnews.id`), PetakPeta (`petakpeta.com`), Wikipedia Trans Koetaradja.
  - **Corridor Clarification:** Koridor 2B serves Pelabuhan Ulee Lheue (NOT the airport); **Koridor 2A** (`Pusat Kota – Blang Bintang / Bandara SIM via Lambaro`) is the verified airport corridor.
  - **Operating Window & Duration (`is_assumed = FALSE`):** Daily **`06:00–18:00` WIB** (`360–1080`), est. `30 min` headway (`15m` avg wait), **`35 min`** est. ride (corroborated `30–45 min`). Strict boarding boundary blocks requests after `17:45 WIB` (`17:46 + 15m = 18:01 > 18:00`) with `next_service_at: "06:00"`.
  - **Fare Policy:** `ACEH-TKR-2A` **`Rp0` (Gratis, disubsidi APBD Pemerintah Aceh)** (`fare_unavailable: false`, `est_fare_idr: 0`), mapped strictly to `TKR-2A`; unmapped `aceh` `bus_antarkota` routes return `fare_unavailable: true`.
  - **Terminals (OSM ODbL 1.0):**
    - `aceh:bus:baiturrahman`: Pusat Kota / Masjid Raya Baiturrahman (`way/61164428`, `5.5536310, 95.3171926`).
    - `aceh:bus:bandara-sim`: Bandara Internasional Sultan Iskandar Muda (`way/302810274`, `5.5294657, 95.4190832`).
    - Standalone 2-stop local airport corridor (Terminal Bus Batoh `BA-M` is `2.95 km` away — zero artificial transfers).
