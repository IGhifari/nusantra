# Kalimantan Interregional Connectivity Sources (Phase 15.6G)

Verified: `2026-12-17`

## Activated Interregional Bridge (`ESTIMATED`)
- **Route:** `DM-BJM-BPN` — **DAMRI Banjarmasin (Terminal Gambut Barakat) ↔ Balikpapan (Terminal Tipe A Batu Ampar)** (`mode = 'damri'`, `region_code = 'kalsel'`, WITA `Asia/Makassar`).
- **Sources (observed `2026-12-17`):** Perum DAMRI (`https://damri.co.id/`), Traveloka (`https://www.traveloka.com/`), redBus (`https://www.redbus.id/`), Easybook (`https://www.easybook.com/`), Tribunnews, Scribd.
- **Historical `DM-BJM` Preservation:** Inactive `DM-BJM` (`kalsel:damri:banjarmasin`) remains `is_active = FALSE` to preserve historical guardrails; `DM-BJM-BPN` (`kalsel:damri:bjm-balikpapan`) provides the verified bidirectional interprovincial bridge.
- **Reused Verified Terminals (Zero New Stops, Zero Artificial Transfers):**
  - `kalsel:damri:gambut` (`DAMRI Gambut Barakat`, `-3.430642, 114.6805429`, recovered in Phase 15.6D with 0m hub transfer to Trans Banjarbakula `1B`).
  - `kaltim:bacitra:batu-ampar` (`Terminal Batu Ampar`, `-1.2202593, 116.8568074`, shared with `DM-IKN`, `DM-SMQ`, and Bacitra Balikpapan).
- **Independently Verified Bidirectional Schedules (`service_days = 127`, `time_estimated = TRUE`, `780 min` / 13h est.; corroborated 11–14h normal):**
  - **Outbound `dir 0` (`DM-BJM-BPN-10`):** `10:00` → `23:00` WITA (`600` → `1380`).
  - **Inbound `dir 1` (`DM-BJM-BPN-R13`):** `13:00` → `02:00+1` WITA (`780` → `1560`, overnight).
- **Fare Policy:** Reuses existing `KTI-DAMRI-BJM` flat **`Rp310.000`** (`fare_estimated: true`) via narrow route mapping `DM-BJM-BPN` in `fare.service.ts`.
- **Regional Group:** Extended `CONNECTED_REGION_GROUPS` from `['kalbar', 'kalteng', 'kalsel']` → `['kalbar', 'kalteng', 'kalsel', 'kaltim']`; `kaltara` remains strictly isolated (Priority B Tanjung Selor–Berau/Samarinda deferred pending verified direct terminal boarding evidence).
