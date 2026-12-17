# Kalimantan Selatan Airport DAMRI Sources (Phase 15.6D)

Verified: `2026-12-17`

## Activated Service (`ESTIMATED`)
1. **DAMRI Bandara Internasional Syamsudin Noor ↔ Terminal Gambut Barakat Km 17 ↔ Siring Km 0 Banjarmasin** (`DM-BDJ`, `damri`, `kalsel`, WITA `Asia/Makassar`)
   - **Sources (observed 2026-12-17):** Perum DAMRI (`https://damri.co.id/`), BCA Sekuritas (`bcasekuritas.co.id`), BanuaTV (`banuatv.com`), KalimantanSmart (`kalimantansmart.info`).
   - **Historical `DM-BJM` Separation:** Inactive `DM-BJM` (`kalsel:damri:banjarmasin`, `DAMRI Batu Ampar–Banjarmasin`, `KTI-DAMRI-BJM` Rp310.000) is a distinct interprovincial Kaltim–Kalsel service and remains `is_active = FALSE`.
   - **Direction & Boundary Departures (`service_days = 127`, `time_estimated = TRUE`, ~`60 min` total: `20m` Airport↔Gambut + `40m` Gambut↔Siring):**
     - **Airport → Gambut → Siring (`dir 0`):** verified operating bounds `09:30` and `19:00` WITA (`DM-BDJ-0930`, `DM-BDJ-1900`).
     - **Siring → Gambut → Airport (`dir 1`):** verified operating bounds `07:00` and `17:00` WITA (`DM-BDJ-R0700`, `DM-BDJ-R1700`).
   - **Fare Policy:** `KSL-DAMRI-BDJ` flat `Rp75.000` (`fare_estimated: true`, cashless QRIS/e-Money/card/DAMRI Apps). Strictly scoped to `DM-BDJ`; `kalsel` unmapped DAMRI routes remain isolated from `KTI-DAMRI-BJM` (`Rp310.000`).
   - **Stops & Transfers (OSM ODbL 1.0):**
     - Adds `kalsel:damri:syamsudin-noor` (`-3.4412117, 114.7572252`) and `kalsel:damri:siring` (`-3.3150739, 114.5925353`).
     - Legitimately recovers `kalsel:damri:gambut` (`-3.430642, 114.6805429`, clears `routing_unavailable_reason`).
     - Preserves deferred notices on `kalsel:bbk:syamsudin-noor`, `kalsel:bbk:simpang-empat`, and `kaltim:bacitra:melawai`.
     - Adds 4 directed same-hub 0m transfers (`kalsel:damri:gambut ↔ kalsel:bbk:gambut-barakat`, `kalsel:damri:siring ↔ kalsel:bbk:taman-siring`).
