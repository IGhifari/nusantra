# Jakarta 2027 Tariff Transition & Pergub DKI Jakarta No. 31/2026 Sources (Phase 16.3D / 16.7A–D / 25A)

Registered in migrations `091_update_jakarta_2027_fare_validity.sql`, `095_add_jakarta_2027_pergub31_fares.sql`, and `098_expire_tj_pagi_pergub31_2026.sql` (`data_sources.code = 'fare-jakarta-2027-transition'`, `status = 'verified'`, verified `2027-01-02`).

## Primary Legal & Official Sources
1. **JDIH Provinsi DKI Jakarta — Peraturan Gubernur Provinsi DKI Jakarta Nomor 31 Tahun 2026 tentang Tarif Layanan Angkutan Penumpang Umum Transjakarta (Berita Daerah Tahun 2026 Nomor 62012; ditetapkan `2026-12-23`, diundangkan `2026-12-28`, ditandatangani Gubernur Pramono Anung; retrieved `2027-01-02`, HTTP `200`):**
   - Official JDIH detail page: https://jdih.jakarta.go.id/dokumen/detail/15203/peraturan-gubernur-nomor-31-tahun-2026tentang-tarif-layanan-angkutan-penumpang-umum-transjakarta
   - Official JDIH full-text PDF (12 pages, `515,407` bytes): https://jdih.jakarta.go.id/dokumenPeraturanDirectory/0031/2026PERGUB003131.pdf
   - **Pasal 12 & Pasal 13**: Revokes Pergub No. 97 Tahun 2018 (abolishing legacy `TJ-PAGI` Rp2.000 morning discount tier) effective `2027-01-01`; operational regular tariff collection starts `2027-01-02` following the `2027-01-01` Nataru Rp1 holiday special tariff.
   - **Pasal 5 & Lampiran 1.a (Tarif Sekali Perjalanan — flat 24 hours, including morning `05:00–07:00` and AMARI `00:00–05:00`)**:
     - **BRT**: **Rp5.000** (`TJ-REG-2027`)
     - **Non-BRT**: **Rp5.000** (`TJ-REG-2027`)
     - **Mikrotrans**: **Rp2.000** (`TJ-MIKRO-2027`)
     - **Transjabodetabek**: **Rp10.000** (`TJ-TRANSJABODETABEK-2027`)
   - **Pasal 6, Pasal 7 ayat (2) & Lampiran 1.b (Tarif Terintegrasi)**:
     - Integration window: **"paling lama 3 (tiga) jam yang dihitung sejak transaksi pertama sampai dengan transaksi terakhir dalam 1 (satu) rangkaian perjalanan"** (measured by card tap transactions, NOT planner-estimated wait+ride+walk minutes; midnight rollover and intervening non-TJ mode reset are not explicitly codified in Pergub text → multi-leg 2027 TJ journeys remain marked `fare_estimated: true` with disclosure).
     - Top-up matrix verbatim in Lampiran 1.b: `BRT→BRT` Rp5.000 (+Rp0), `BRT/Non-BRT→Transjabodetabek` Rp10.000 (+Rp5.000), `Mikrotrans→BRT/Non-BRT` Rp5.000 (+Rp3.000), `Mikrotrans→BRT/Non-BRT→Transjabodetabek` Rp10.000 (+Rp3.000 +Rp5.000), `Mikrotrans→Transjabodetabek` Rp10.000 (+Rp8.000), `Transjabodetabek` Rp10.000.
   - **Pasal 8 ayat (2) (Transjabodetabek BRT-to-BRT exception)**: Passengers boarding and alighting a Transjabodetabek bus strictly between BRT shelters pay the BRT fare (**Rp5.000**). Because Nusantra models `P11` at corridor level without per-shelter BRT-zone tariff branching, `TJ-TRANSJABODETABEK-2027` remains marked `estimated: true`.
   - **Lampiran 1.c, 2 & 3 (Informational, not yet modeled as separate routes)**: Monthly subscription Intramoda Rp200.000 / Antarmoda Rp400.000; Transbandara Blok M–SHIA Rp15.000 & Kalideres–SHIA Rp5.000; Bus Wisata / Transcares / Penugasan Rp0.
2. **Corroborating Official Pemprov DKI / Dishub DKI Publications (verified HTTP `200`, `2027-01-01`):**
   - Dishub DKI Jakarta (Cross-Operator JakLingko Rp2.500 + Rp250/km, max Rp10.000 / 3h): https://dishub.jakarta.go.id/dekat-bersahabat-jauh-lebih-hemat-tarif-integrasi-transum-jakarta-rp250-per-kilometer-maksimal-rp10-000/
   - Berita Jakarta (effective date `2027-01-02`): https://www.beritajakarta.id/read/157712/pemprov-dki-terapkan-tarif-integrasi-transportasi-mulai-2-januari-2027
   - Berita Jakarta (Transjakarta max Rp5.000): https://www.beritajakarta.id/potret-jakarta/album/20510/transjakarta-terapkan-tarif-maksimal-rp-5000-mulai-2-januari
   - Berita Jakarta (Non-BRT Ciputat & UI Rp5.000): https://www.beritajakarta.id/read/157827/tarif-transjakarta-rute-ciputat-dan-ui-ditetapkan-rp5000
3. **PT Transportasi Jakarta (Official Press Release, published `2026-12-23`, accessed `2026-12-24`):**
   - URL: https://transjakarta.co.id/berita/pemprov-dki-jakarta-dan-transjakarta-hadirkan-tarif-khusus-rp1-selama-libur-natal-dan-tahun-baru
   - Special **Rp1** tariff on **24–25 Dec 2026 & 31 Dec 2026–1 Jan 2027** (`00:00–23:59 WIB`) for paid Pemprov DKI BUMD transit services (Transjakarta, MRT Jakarta, LRT Jakarta; Mikrotrans remains Rp0; excludes KRL & LRT Jabodebek). Planner totals exclude the Rp1 promo.

## Per-Rule Decision Matrix

| Fare Rule / Mode | Validity | Modeled Behavior | Source Confidence |
|---|---|---|---|
| `TJ-REG` | `2026-01-01..2026-12-31` | Rp3.500 (`07:00–24:00` & `00:00–05:00` WIB). On `2027-01-01` (Nataru Rp1 transitional day), returns `fare_unavailable` (`null`) with Policy A2 notice. | `VERIFIED_OFFICIAL` |
| `TJ-PAGI` | `2026-01-01..2026-12-31` | Historical Rp2.000 (`05:00–06:59 WIB`) preserved through `2026-12-31`. **Superseded** by `TJ-REG-2027` via Pergub 31/2026 Pasal 12 & Lampiran 1.a (`pricing_details.superseded_by = 'TJ-REG-2027'`). | `SUPERSEDED` (verified via JDIH PDF) |
| `TJ-REG-2027` | `2027-01-02..NULL` | **Rp5.000** flat 24 hours (`00:00–24:00 WIB`, incl. morning & AMARI) standalone (`fare_estimated: false`); multi-leg 180-minute intramodal journeys marked `fare_estimated: true` with disclosure because Pasal 7(2) measures card tap transactions rather than estimated planner minutes. | `VERIFIED_OFFICIAL` (base) / `ESTIMATED` (multi-leg timing) |
| `TJ-MIKRO` / `TJ-MIKRO-2027` | `..2027-01-01` (Rp0) / `2027-01-02..` (Rp2.000) | Rp0 through `2027-01-01`; **Rp2.000** standalone (`fare_estimated: false`) from `2027-01-02`; multi-leg TJ combinations capped per Lampiran 1.b (`fare_estimated: true`). *(0 active Mikrotrans routes currently in DB; verified via synthetic fixtures.)* | `VERIFIED_OFFICIAL` |
| `TJ-TRANSJABODETABEK-2027` | `2027-01-02..NULL` | **Rp10.000** (`estimated: true`) for modeled `P11` (Bogor–Blok M) with 180-min cap; `estimated: true` reflects Pasal 8 ayat (2) BRT-to-BRT Rp5.000 exception. | `VERIFIED_OFFICIAL` (base) / `ESTIMATED` (BRT-to-BRT exception) |
| JakLingko Cross-Operator (`TJ BRT + MRT + LRT Jakarta`) | Active | `Rp2.500 + Rp250/km`, max `Rp10.000` within `180 min` (Pasal 6(5), Pasal 7(2), Dishub DKI). Disabled on `2027-01-01` when TJ leg is `fare_unavailable`; resumes `>= 2027-01-02`. | `VERIFIED_OFFICIAL` |
