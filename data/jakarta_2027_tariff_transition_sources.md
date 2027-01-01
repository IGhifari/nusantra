# Jakarta 2027 Tariff Transition & Pergub DKI Jakarta No. 31/2026 Sources (Phase 16.3D / 16.7A–C)

Registered in migrations `091_update_jakarta_2027_fare_validity.sql` and `095_add_jakarta_2027_pergub31_fares.sql` (`data_sources.code = 'fare-jakarta-2027-transition'`, `status = 'partial'`, re-verified `2027-01-01`).

## Official & Corroborated Sources
1. **Pemprov DKI Jakarta — Pergub DKI Jakarta No. 31 Tahun 2026 tentang Tarif Layanan Transjakarta (verified `2027-01-01`, HTTP 200):**
   - Official Dishub DKI Jakarta publication: https://dishub.jakarta.go.id/dekat-bersahabat-jauh-lebih-hemat-tarif-integrasi-transum-jakarta-rp250-per-kilometer-maksimal-rp10-000/
   - Official Pemprov DKI Berita Jakarta (effective date `2027-01-02` & integrated tariff policy): https://www.beritajakarta.id/read/157712/pemprov-dki-terapkan-tarif-integrasi-transportasi-mulai-2-januari-2027
   - Official Pemprov DKI Berita Jakarta (Transjakarta max Rp5.000 from 2 January): https://www.beritajakarta.id/potret-jakarta/album/20510/transjakarta-terapkan-tarif-maksimal-rp-5000-mulai-2-januari
   - Official Pemprov DKI Berita Jakarta (Non-BRT border routes Ciputat & UI Rp5.000): https://www.beritajakarta.id/read/157827/tarif-transjakarta-rute-ciputat-dan-ui-ditetapkan-rp5000
   - **JDIH DKI Jakarta verbatim PDF status**: No direct `jdih.jakarta.go.id` PDF URL for Pergub 31/2026 was directly retrievable as of `2027-01-01`; therefore verbatim article-level clauses for operational edge cases (inclusive vs exclusive 180-minute boundary, walk/wait time accounting vs actual tap-in/tap-out timestamps, re-entry semantics, reset after unrelated transport modes, and midnight crossing) remain **modeling assumptions** and multi-leg Transjakarta journeys on `>= 2027-01-02` are marked `fare_estimated: true` with contextual disclosure.
   - Verified tariff provisions:
     - Effective date: **2 January 2027** (following the 1 January 2027 New Year Rp1 special tariff).
     - **Transjakarta Intramoda (BRT & Non-BRT)**: **Rp5.000** for up to **3 hours (180 minutes)**, including free transfers across BRT, Non-BRT, and Mikrotrans using the same card with mandatory tap-in and tap-out.
     - **Mikrotrans**: **Rp2.000** for up to **3 hours** standalone; when transferring to Transjakarta BRT/Non-BRT within 3 hours, total fare is capped at **Rp5.000** (+Rp3.000 top-up).
     - **Transjabodetabek** (excluding Transbandara; modeled route `P11` Bogor–Blok M): maximum **Rp10.000** for up to **3 hours**, including integrated transfers.
     - **Cross-Operator JakLingko Integration** (Transjakarta BRT + MRT Jakarta + LRT Jakarta): continues at **Rp2.500 + Rp250/km**, maximum **Rp10.000** within **3 hours**.
2. **PT Transportasi Jakarta (Official Press Release, published `2026-12-23`, accessed `2026-12-24`):**
   - URL: https://transjakarta.co.id/berita/pemprov-dki-jakarta-dan-transjakarta-hadirkan-tarif-khusus-rp1-selama-libur-natal-dan-tahun-baru
   - Special **Rp1** tariff on **24–25 Dec 2026 & 31 Dec 2026–1 Jan 2027** (`00:00–23:59 WIB`) for paid Pemprov DKI BUMD transit services (Transjakarta, MRT Jakarta, LRT Jakarta; Mikrotrans remains Rp0; excludes KRL & LRT Jabodebek). Planner totals exclude the Rp1 promo.

## Per-Rule Decision Matrix

| Fare Rule / Mode | Validity | Modeled Behavior | Confidence & Limitations |
|---|---|---|---|
| `TJ-REG` | `2026-01-01..2026-12-31` | Rp3.500 regular hours (`07:00–24:00 WIB`). On `2027-01-01` (transitional Nataru Rp1 holiday), returns `fare_unavailable` (`null`) with Policy A2 notice. | Verified historical & Jan 1 transition. |
| `TJ-REG-2027` | `2027-01-02..NULL` | **Rp5.000** standalone (`fare_estimated: false`) BRT/Non-BRT regular hours (`07:00–24:00 WIB`); multi-leg 180-minute intramodal journeys marked `fare_estimated: true` with disclosure. | Verified via Dishub DKI & Berita Jakarta; JDIH PDF edge clauses unretrieved (modeled as estimated on multi-leg). |
| `TJ-MIKRO` / `TJ-MIKRO-2027` | `..2027-01-01` (Rp0) / `2027-01-02..` (Rp2.000) | Rp0 through `2027-01-01`; **Rp2.000** standalone (`fare_estimated: false`) from `2027-01-02`; multi-leg TJ combinations marked `fare_estimated: true` and capped at **Rp5.000** within 180 min. (0 Mikrotrans routes currently in `routes`.) | Verified via Dishub DKI & Berita Jakarta. |
| `TJ-TRANSJABODETABEK-2027` | `2027-01-02..NULL` | **Rp10.000** (`estimated: true`) for modeled `P11` (Bogor–Blok M) with 180-min intramodal cap. | Verified max Rp10.000 / 3h; marked `estimated: true` pending per-stop/short-hop tariff detail. |
| `TJ-PAGI` | `2026-01-01..NULL` | Rp2.000 (`05:00–06:59 WIB`). Policy A3: `estimated: true` + uncertainty warning from `2027-01-01` onward. | Official confirmation of morning-tier survival under Pergub 31/2026 remains unverified. |
| JakLingko Cross-Operator (`TJ BRT + MRT + LRT Jakarta`) | Active | `Rp2.500 + Rp250/km`, max `Rp10.000` within `180 min`. Disabled on `2027-01-01` when TJ leg is `fare_unavailable`; resumes on `>= 2027-01-02` with `TJ-REG-2027` Rp5.000. | Verified via Dishub DKI Jakarta. |
