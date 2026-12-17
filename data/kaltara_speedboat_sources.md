# Kalimantan Utara Speedboat Sources (Phase 15.6F)

Verified: `2026-12-17`

## Activated Region & Service (`ESTIMATED`)
- **Region:** `kaltara` (`Kalimantan Utara`, `Asia/Makassar` WITA, 23rd active region, isolated from other regional routing groups).
- **Route:** `SB-TRK-TJS` — **Speedboat Reguler Tarakan (Pelabuhan Tengkayu I / SDF) ↔ Tanjung Selor (Pelabuhan Kayan II)** (`mode = 'kapal_feri'`, passenger speedboat).
  - **Sources (observed `2026-12-17`):** Dishub Kalimantan Utara / Tribunnews Kaltara (`https://kaltara.tribunnews.com/`).
  - **Operating Window & Duration (`is_assumed = TRUE`):** Daily daytime service **`07:00–16:10` WITA** (`start_minute = 420`, `end_minute = 970`), estimated `30 min` departure interval (`15 min` avg wait), **`80 min` (~1h 20m)** estimated crossing duration. No overnight service; requests after `16:10` WITA return `routes: []` with provisional `next_service_at: "07:00"`.
  - **Fare Policy:** `KALTARA-SPEEDBOAT-TRK-TJS` flat **`Rp145.000`** (`fare_estimated: true`) mapped strictly to `SB-TRK-TJS` in `fare.service.ts`; unmapped `kaltara` `kapal_feri` routes return `fare_unavailable: true`.
  - **Terminals (OSM ODbL 1.0):**
    - `kaltara:speedboat:tengkayu-1`: Pelabuhan Tengkayu I / SDF Tarakan (`node/6845898924`, `3.2896947, 117.5846032`).
    - `kaltara:speedboat:kayan-2`: Pelabuhan Kayan II Tanjung Selor (`way/1312946630`, `2.8414462, 117.3611811`).
  - **Connectivity & Deferred Candidates:** Standalone 2-terminal component; zero artificial transfers. Tarakan–Nunukan, Tarakan–Sebatik, Tanjung Selor–Berau, and Tawau international routes remain deferred.
