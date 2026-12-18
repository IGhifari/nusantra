# Lampung Airport Shuttle Sources (Phase 15.7C)

Verified: `2026-12-18`

## Activated Service (`ESTIMATED`)
- **Route:** `TLP-TKG` — **Bus Bandara Trans Lampung (Bandara Radin Inten II ↔ Tanjung Karang)** (`mode = 'bus_antarkota'`, `region_code = 'sumbagsel'`, WIB `Asia/Jakarta`).
  - **Sources (observed `2026-12-18`):** Traveloka (`https://www.traveloka.com/`), Travelerien (`travelerien.com`), Scribd.
  - **Operator Distinction:** Public airport bus (**Bus Bandara Trans Lampung**), distinct from DAMRI AKAP/Bakauheni services (`DM-BKH`).
  - **Operating Window & Duration (`is_assumed = FALSE`):** Daily **`04:30–21:00` WIB** (`start_minute = 270`, `end_minute = 1260`), estimated `60 min` headway (`30m` avg wait, flight-aligned), **`55 min`** estimated ride duration (corroborated `45–60 min`). Strict boarding boundary blocks requests after `20:30 WIB` (`20:31 + 30m = 21:01 > 21:00`) with `next_service_at: "04:30"`.
  - **Fare Policy:** `SUMBAGSEL-BUS-BANDARA-TKG` flat **`Rp25.000`** (`fare_estimated: true`) mapped strictly to `TLP-TKG`; unmapped `sumbagsel` `bus_antarkota` routes return `fare_unavailable: true`.
  - **Terminals & Connectivity (OSM ODbL 1.0):**
    - Adds `sumbagsel:bus:radin-inten-2` (`Bandara Radin Inten II`, OSM `relation/18488456`, `-5.2467371, 105.1820628`).
    - Reuses existing `sumbagsel:damri:154318847` (`Pool DAMRI Tanjung Karang (Jl. Kota Raja)`, `-5.4089533, 105.2582714`), directly connecting Bandara Radin Inten II to `DM-BKH` (Bakauheni–Merak–Java) and via existing `<= 205m` walking transfer to `Stasiun Tanjungkarang` (`RAJ` / `KSB`).
