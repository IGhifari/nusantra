# Kalimantan Barat DAMRI Expansion Sources (Phase 15.6B)

Verified: `2026-12-17`

## Activated Services (`ESTIMATED`, `fare_unavailable: true`)
1. **DAMRI Pontianak (ALBN Sei Ambawang) → Singkawang (Singkawang Grand Mall)** (`DM-PNK-SKW`, `damri`, `kalbar`, WIB `Asia/Jakarta`)
   - **Sources (observed 2026-12-17):** Perum DAMRI (`https://damri.co.id/`), redBus (`https://www.redbus.id/`), jadwalbis.com, Tribunnews.
   - **Direction & Schedule (`direction_id = 0` only, `service_days = 127`, `time_estimated = TRUE`):** `08:00` → `12:00` WIB (~`240 min` / 4h estimated; corroborated 3–5h road travel time).
   - **Fare Policy:** `fare_unavailable: true` (`fare_idr: null`; dynamic DAMRI Executive tariff ~Rp85.000–Rp100.000; confirm in DAMRI Apps). Existing `KBR-DAMRI-PR` (Rp725.000) is strictly scoped to `DM-PNK-PR`.
   - **Stops (OSM ODbL 1.0):** Reuses `kalbar:damri:ambawang` (ALBN Sei Ambawang, `-0.0411411, 109.4033303`); adds `kalbar:damri:singkawang` (Singkawang Grand Mall, `way/573790177`, `0.8985222, 108.9693142`).
   - **Deferred Reverse Direction (`Singkawang → Sei Ambawang`):** Deferred because the verified `06:00` WIB departure from Singkawang Grand Mall is the ALBN Kuching (Malaysia) international service; domestic Singkawang → Pontianak departures operate from local pools/agencies (e.g., Singkawang Cultural Centre) without a verified Grand Mall departure timetable.

2. **DAMRI Pontianak (ALBN Sei Ambawang) ↔ Sintang (Sungai Durian)** (`DM-PNK-STG`, `damri`, `kalbar`, WIB `Asia/Jakarta`)
   - **Sources (observed 2026-12-17):** Perum DAMRI (`https://damri.co.id/`), Traveloka (`https://www.traveloka.com/`), redBus (`https://www.redbus.id/`), jadwalbis.com, Tribunnews.
   - **Direction & Schedule (`direction_id = 0` & `1`, `service_days = 127`, `time_estimated = TRUE`):** `08:00` → `16:00` WIB (~`480 min` / 8h estimated; corroborated 7–9h road travel time) in both directions.
   - **Fare Policy:** `fare_unavailable: true` (`fare_idr: null`; dynamic DAMRI Executive/Royal tariff ~Rp160.000–Rp230.000; confirm in DAMRI Apps).
   - **Stops (OSM ODbL 1.0):** Reuses `kalbar:damri:ambawang`; adds `kalbar:damri:sintang` (Sungai Durian representative passenger facility near Kantor Pemasaran DAMRI Sintang, `way/1161718162`, `0.0823639, 111.4843075`).

## Deferred
- **DAMRI Singkawang → Pontianak (inbound `direction_id = 1`):** Deferred pending verified domestic boarding facility and departure timetable.
- **DAMRI Pontianak–Putussibau** (14:00 WIB Royal Rp340.000): deferred to keep Phase 15.6B bounded to 2 routes.
- **15.6C Recommendation (Kalteng):** DAMRI Palangka Raya–Pangkalan Bun (Terminal Natai Suka, ~08:00 WIB, Rp220.000–Rp270.000) is justified for a focused Phase 15.6C implementation.
