# Kalimantan Timur Ferry Sources (Phase 15.6E)

Verified: `2026-12-17`

## Activated Service (`ESTIMATED`)
1. **ASDP Feri Kariangau (Balikpapan) ↔ Penajam (Penajam Paser Utara)** (`FERI-KPN`, `kapal_feri`, `kaltim`, WITA `Asia/Makassar`)
   - **Sources (observed 2026-12-17):** PT ASDP Indonesia Ferry / Ferizy (`https://www.ferizy.com/`), AstraOtoshop (`astraotoshop.com`), PetakPeta (`petakpeta.com`), FaktaSamarinda (`faktasamarinda.com`).
   - **Passenger Eligibility:** Public foot passengers (pejalan kaki dewasa, kelas ekonomi) with Ferizy check-in.
   - **Operating Model & Check-In Distinction:** Operates **24 hours daily** (`00:00–24:00` WITA) with continuous vessel dispatch (~`60 min` estimated headway, ~`60 min` estimated crossing time). Modeled via `route_service_windows` (`assumed = TRUE`) rather than fabricating exact departure times from hourly Ferizy check-in slots.
   - **Fare Policy:** `KALTIM-ASDP-KARIANGAU-PENAJAM` flat **`Rp19.600`** (`fare_estimated: true`) for adult foot passengers, isolated to `kaltim` `kapal_feri` so unrelated ferry tariffs never leak.
   - **Terminals (OSM ODbL 1.0):**
     - `kaltim:feri:kariangau` (`Pelabuhan Ferry Kariangau (ASDP)`, OSM `node/3255306668`, `-1.2008863, 116.8175169`).
     - `kaltim:feri:penajam` (`Pelabuhan Ferry Penajam (ASDP)`, OSM `node/5828393010`, `-1.2416444, 116.7768133`).
   - **Connectivity:** Standalone 2-terminal local ferry component in `kaltim` (nearest existing Balikpapan Bacitra stop `kaltim:bacitra:setia-budi` is `3,942.9 m` away — zero artificial transfers; `kaltim` remains isolated from `kalbar`/`kalteng`/`kalsel`).
