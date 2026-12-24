# Jakarta 2027 Tariff Transition & Nataru Rp1 Promo Sources (Phase 16.3D / 16.3D.1)

Registered in migration `091_update_jakarta_2027_fare_validity.sql` (`data_sources.code = 'fare-jakarta-2027-transition'`, `status = 'partial'`, accessed `2026-12-24`).

## Official & Corroborated Sources (Accessed `2026-12-24`)
1. **PT Transportasi Jakarta (Official Press Release, published `2026-12-23`):**
   - URL: https://transjakarta.co.id/berita/pemprov-dki-jakarta-dan-transjakarta-hadirkan-tarif-khusus-rp1-selama-libur-natal-dan-tahun-baru
   - Claims: Pemprov DKI Jakarta and Transjakarta apply a special **Rp1** tariff on **24 Dec 2026, 25 Dec 2026, 31 Dec 2026, and 1 Jan 2027** (`00:00–23:59 WIB`) for paid Pemprov DKI BUMD transit services (**Transjakarta** BRT, Non-BRT, Transjabodetabek; **MRT Jakarta**; **LRT Jakarta**). Tap-in/tap-out with KUE or app remains mandatory; existing free services (Mikrotrans Rp0) remain free. Does **not** apply Dec 26–30, nor to KRL Commuter Line or LRT Jabodebek.
2. **Pemprov DKI Jakarta / Governor Pramono Anung Tariff Adjustment Announcements (corroborated via ANTARA, Detik, Kompas, DPRD DKI; accessed `2026-12-24`):**
   - Official portal reference: https://www.beritajakarta.id/ & https://dprd-dkijakartaprov.go.id/
   - Claims: Pemprov DKI Jakarta scheduled the regular **Transjakarta & Transjabodetabek** tariff adjustment effective **1 January 2027** (replacing the 20-year-old Rp3.500 regular tariff from SK Gubernur No. 1912/2005) alongside expanding free-ride categories from 15 to 21 groups. **No final replacement nominal has been officially enacted via Pergub** (DTKJ's Rp5.000 proposal remains a recommendation). Official statements do **not** explicitly confirm expiry or abolition of the Rp2.000 morning tier (`05:00–07:00 WIB`).

## Per-Rule Decision Matrix

| Fare Rule / Mode | Policy | Modeled Behavior | Evidence Basis |
|---|---|---|---|
| `TJ-REG` (Transjakarta BRT, Non-BRT, & modeled Transjabodetabek `P11` regular hours) | **A2** (Confirmed adjustment date, unknown replacement) | `valid_to = 2026-12-31`. Returns Rp3.500 through `2026-12-31`; returns `fare_unavailable` (`null`, never Rp0 or stale Rp3.500) from `2027-01-01` onward with explicit transition notice. | Confirmed Jan 1, 2027 regular tariff adjustment; final Pergub nominal unannounced. `P11` is the sole modeled Transjabodetabek route and uses `TJ-REG`/`TJ-PAGI`. |
| `TJ-PAGI` (Transjakarta `05:00–07:00 WIB`) | **A3** (Adjustment announced without confirmed morning-tier expiry) | `valid_to = NULL` preserved strictly for `05:00–06:59 WIB` (never leaked into regular hours). From `2027-01-01` onward, returns Rp2.000 with `estimated: true` and pending-adjustment uncertainty notice until official confirmation. | No official statement explicitly confirms expiry of the Rp2.000 morning tier; morning expiry is not inferred from regular-tariff adjustment. |
| `TJ-MIKRO` (Mikrotrans) | **A4** (Unaffected free service) | `valid_to = NULL`, Rp0. Excluded from Nataru Rp1 promo notice so free services are never implied to cost Rp1. | Free Rp0 service unaffected; 0 Mikrotrans routes modeled in `routes` today, rule preserved. |
| `MRT-REG` (MRT Jakarta) | **A4** (Unaffected) | `valid_to = NULL`, Pergub DKI No. 34/2019 matrix (`Rp3.000–Rp14.000`). Eligible for 4-day Nataru Rp1 informational notice. | No enacted expiry or tariff change for Jan 1, 2027. |
| `LRT-JKT` (LRT Jakarta `LJ`) | **A4** (Unaffected) | `valid_to = NULL`, Rp5.000 flat. Eligible for 4-day Nataru Rp1 informational notice. | No enacted expiry or tariff change for Jan 1, 2027. |
| `LRT-JB-PEAK` / `LRT-JB-OFFPEAK` (LRT Jabodebek `CB`/`BK`) & `KRL-REG` | **A4** (Unaffected) | Unchanged. Excluded from Pemprov DKI Nataru Rp1 notice. | Central government (PT KAI / Kemenhub), outside Pemprov DKI BUMD scope. |
| JakLingko Integrated Tariff (`Rp10.000` cap) | **A2-safe** | Disabled whenever any eligible leg has `est_fare_idr === null` (e.g., TJ BRT + MRT/LRT on/after `2027-01-01`). Preserved for historical journeys (`<= 2026-12-31`) and unaffected MRT + LRT Jakarta journeys. | Prevents applying the old Rp10.000 cap over an unverified 2027 component tariff. |

## Nataru Rp1 Promotion Disclosure Rules
- **Eligible WIB boarding dates:** `2026-12-24`, `2026-12-25`, `2026-12-31`, `2027-01-01` (hidden on `2026-12-23`, `2026-12-26..30`, and `2027-01-02+`).
- **Eligible modeled services:** Paid `jabodetabek` `transjakarta` (BRT, Non-BRT, `P11`), `mrt`, and `lrt` (`LJ` only). Excludes Mikrotrans (`JAK*`/free services), `krl`, LRT Jabodebek (`CB`/`BK`), `bus_bodetabek`, `ka_lokal`, `whoosh`, and all regional routes.
- **Disclosure requirement:** Notice explicitly states that planner fare totals exclude the Rp1 promotion.
