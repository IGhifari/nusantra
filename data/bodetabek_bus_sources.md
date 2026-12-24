# Sumber Data Bus Bodetabek (Jabodetabek — Mode `bus_bodetabek`)

Dokumen ini mencatat sumber data geografis, tarif, jam operasional, atribusi lisensi, dan keterbatasan cakupan layanan bus perkotaan Bodetabek yang dimasukkan ke wilayah `jabodetabek` melalui migrasi `db/migrations/019_add_bus_bodetabek.sql` dan `db/migrations/026_add_wb1_and_mjt_feeders.sql`.

- **Tanggal verifikasi:** 2026-12-07
- **Mode gabungan:** `bus_bodetabek` (label UI: **Bus Bodetabek**)
- **Wilayah:** `jabodetabek` (WIB / `Asia/Jakarta`)
- **Lisensi koordinat & halte:** OpenStreetMap contributors — **Open Database License (ODbL 1.0)** (diambil dari Overpass API, OSM API v0.6, & Nominatim; **tidak ada koordinat rekaan**).
- **Status integrasi tarif:** Seluruh layanan `bus_bodetabek` memiliki tarif **terpisah per operator**, **tidak** termasuk Tarif Integrasi JakLingko, dan **tidak** ikut aturan transit gratis internal TransJakarta.

---

## Ringkasan Cakupan Per Kota / Operator

| Operator & Kota | Kode Rute | Relasi / Node / POI OSM | Halte Unik | Tarif (Des 2026) | Jam Operasional (WIB) | Hub Transfer `<= 450m` | Status |
|---|---|---|---:|---|---|---|:-:|
| **Bus Tayo / Trans Tangerang Ayo** (Kota Tangerang) | `TY-K1` – `TY-K4` (4 koridor, 2 arah) | `rel/17772209`, `17772230`, `17776265`, `17776488`, `17770414`, `17770465`, `17777595`, `17777726` | **100** | **Rp2.000** (non-tunai) | `05:00–19:00` | KRL Batu Ceper (204m), KRL Tanah Tinggi (47–312m), KRL Tangerang (297m), TJ CBD Ciledug (15–19m) | `partial` |
| **BisKita Trans Depok** (Kota Depok) | `TD-K1` (Terminal Depok – LRT Harjamukti, 2 arah) | `rel/18350459`, `rel/18350573` + platform `network="Trans Depok"` (`node/7241946904`, `node/11684382598`, `node/12644276447`–`12644276490`) | **45** | **Rp0** hingga **31 Des 2026**, lalu **Rp6.000** umum (**Rp4.000** khusus) mulai **1 Jan 2027** | `05:00–21:00` | KRL Depok Baru (65m; ITC/Saladin/Balaikota 343–419m), LRT Harjamukti (107m), TJ Buperta Cibubur (354m) | `partial` |
| **BisKita Trans Bekasi Patriot** (Kota Bekasi) | `BK-K1` (Summarecon Bekasi – Pasar Alam Vida, 2 arah) | Platform `network="Trans Bekasi Patriot"` (`node/7702011865`, `node/12385033079`–`12385033091`, `node/12646523960`–`12646533248`) + `Summarecon Bekasi` (`node/9201422134`) | **50** | **Rp6.000** (non-tunai) | `05:00–21:00` | LRT Bekasi Barat (63m; Revo Mall/Tol Barat/Simpang Pekayon 261–421m), transfer same-stop ke Trans Beken K1 | `partial` |
| **Trans Beken / Trans Bekasi Keren** (Kota Bekasi) | `TB-K1` (Terminal Bekasi – Harapan Indah, 2 arah) | Node/way halte & simpul OSM (`way/1218797417`, `node/5155429394`, `way/339671040`, `node/12594368782`, `node/13081235455`, `way/659857170`, `node/13081261401`, `way/409719045`, `way/120193531`, `way/258733740`, `node/3469731328`, `way/28994077`, `way/626583660`, `node/4148235211`, `node/316743611`, `way/304755891`, `way/1049506899`, `node/11925077201`, `node/11925077203`, `way/518507175`) + 2 halte bersama `BK-K1` (`Revo Mall` & `Stasiun LRT Bekasi Barat`) | **20 baru** *(22 perhentian di koridor)* | **Rp4.500** (non-tunai) | `05:00–21:00` | KRL Bekasi Timur (0m), LRT Jatimulya (30m), LRT Bekasi Barat (63m & 261m), KRL Bekasi (0m), KRL Kranji (0m), & BisKita Patriot `BK-K1` | `partial` |
| **BisKita Trans Pakuan** (Kota Bogor) | `TP-K1`, `TP-K2`, `TP-K5`, `TP-K6` (4 koridor, 2 arah) | `rel/20237323` (`TP-K1`, 16 platform) + 35 node/way/POI OSM terverifikasi untuk `TP-K2` (Bubulak–Ciawi, 18 perhentian), `TP-K5` (Ciparigi–Stasiun Bogor, 15 perhentian), & `TP-K6` (Parung Banteng–Stasiun Bogor, 16 perhentian) | **51** | **Rp4.000** (non-tunai; rencana **Rp5.000** Jan 2027) | `05:00–21:00` | **KRL Stasiun Bogor** (Halte Taman Topi 210m, Jembatan Merah 234m, Katedral 301m, Bappeda 337m, Balaikota 347m), TJ P11 Botani Square (Cidangiang 92m, Baranangsiang 241m) | `partial` |
| **BisKita Trans Wibawa Mukti** (Kab. Bekasi) | `WB-K1` (Stasiun Cikarang – LRT Jatimulya, 2 arah, migrasi `026`) | `rel/18793609` & `rel/18793470` + **51 platform** `network="Trans Wibawa Mukti"` (`node/12594368782` + `node/12644146521`–`12644146570`, 26 perhentian/arah) | **51** | **Rp4.300** (non-tunai per Nov 2026) | `05:00–21:00` | KRL Cikarang (`149–184m`), KA Walahar Cikarang (`149–184m`), KRL Tambun (`216–242m`), LRT Jatimulya (`30m`), & Trans Beken `TB-K1` (`20m`) | `partial` |

Total cakupan `bus_bodetabek` di wilayah `jabodetabek`: **12 rute**, **317 halte unik**, dan **123 pasangan transfer jalan kaki** (intermodal `<= 450m` ke KRL/KA Lokal/LRT/TransJakarta dan antar-koridor/arah Bus Bodetabek).

---

## Fakta Resmi & Aturan Tarif Per Operator

1. **Bus Tayo / Trans Tangerang Ayo (PT Tangerang Nusantara Global / Pemkot Tangerang)**
   - Tarif resmi non-tunai: **Rp2.000** flat per perjalanan (QRIS / kartu uang elektronik).
   - Jam operasional: `05:00–19:00 WIB` setiap hari.
   - Kode aturan tarif DB: `BODETABEK-TANGERANG` (prefiks rute `TY-`).
   - Rujukan resmi: https://tangerangkota.go.id

2. **BisKita Trans Depok (Dishub Kota Depok / Pemkot Depok)**
   - Tarif promo hingga **31 Desember 2026**: **Rp0** (`BODETABEK-DEPOK`, `valid_from = 2024-07-14`, `valid_to = 2026-12-31`, wajib tap kartu uang elektronik non-tunai).
   - **Tarif resmi mulai 1 Januari 2027** (migrasi `089`, diakses `2026-12-24`): **Rp6.000** flat umum (`BODETABEK-DEPOK-2027`, `valid_from = 2027-01-01`, `valid_to = NULL`, pembayaran non-tunai e-Money/Flazz/TapCash/BRIZZI). Tarif khusus **Rp4.000** berlaku bagi pelajar (7–18 tahun), lansia (≥60 tahun), dan penyandang disabilitas (dicatat sebagai referensi, tidak diterapkan otomatis ke penumpang umum).
   - **Status Koridor 2 Depok:** Koridor 2 (Sawangan/Bojongsari) belum memiliki relasi halte OSM terverifikasi sehingga belum dimasukkan.
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-DEPOK` (s.d. 31 Des 2026) dan `BODETABEK-DEPOK-2027` (mulai 1 Jan 2027), prefiks rute `TD-`.
   - Rujukan resmi: https://berita.depok.go.id/mulai-1-januari-2027-biskita-trans-depok-koridor-1-berlaku-tarif-rp6000 dan https://berita.depok.go.id/tahun-2027-tarif-biskita-depok-koridor-1-jadi-rp6000-koridor-2-segera-beroperasi

3. **BisKita Trans Bekasi Patriot (Dishub Kota Bekasi / BPTJ)**
   - Tarif resmi non-tunai: **Rp6.000** flat per perjalanan (kartu uang elektronik).
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-BEKASI` (prefiks rute `BK-`).
   - Rujukan resmi: https://bekasikota.go.id

4. **Trans Beken / Trans Bekasi Keren (Dishub Kota Bekasi)**
   - Tarif resmi non-tunai: **Rp4.500** flat per perjalanan (tap-in & tap-out kartu uang elektronik: Flazz, TapCash, Brizzi, e-Money).
   - **Catatan ekosistem April 2026:** Pemkot/Dishub Kota Bekasi mengonsolidasikan layanan bus perkotaan Kota Bekasi di bawah ekosistem **Trans Beken** (per April 2026) dengan **Koridor 1 (`TB-K1` Terminal Bekasi – Harapan Indah)** beroperasi penuh menghubungkan KRL Kranji, KRL Bekasi, KRL Bekasi Timur, LRT Jatimulya, dan LRT Bekasi Barat. Tarif tetap dimodelkan terpisah (`BODETABEK-BEKASI-TB` Rp4.500) dari BisKita Trans Bekasi Patriot (`BK-K1` Rp6.000) dan non-JakLingko.
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-BEKASI-TB` (prefiks rute `TB-`).
   - Rujukan resmi: https://bekasikota.go.id

5. **BisKita Trans Pakuan (Perumda Trans Pakuan / Dishub Kota Bogor)**
   - Tarif resmi non-tunai per Desember 2026: **Rp4.000** flat per perjalanan (tarif khusus pelajar/lansia/disabilitas Rp2.000 belum dimodelkan terpisah).
   - **Catatan rencana tarif 2027:** Pemkot/Dishub Bogor merencanakan penyesuaian tarif reguler menjadi **Rp5.000** mulai **Januari 2027**. Perbarui baris `BODETABEK-BOGOR` pada tabel `fares` saat tarif baru berlaku efektif.
   - 4 koridor aktif yang dimodelkan: **K1** (Terminal Bubulak–Cidangiang), **K2** (Terminal Bubulak–Ciawi), **K5** (Terminal Ciparigi–Stasiun Bogor), dan **K6** (Parung Banteng–Stasiun Bogor).
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-BOGOR` (prefiks rute `TP-`).
   - Rujukan resmi: https://kotabogor.go.id

6. **BisKita Trans Wibawa Mukti (Dishub Kabupaten Bekasi)**
   - Tarif resmi non-tunai per November 2026: **Rp4.300** flat per perjalanan (kartu uang elektronik / QRIS).
   - Jam operasional: `05:00–21:00 WIB` (estimasi headway ~12 menit).
   - Koridor 1 (`WB-K1`): Stasiun Cikarang – Terminal Cikarang – Cibitung – Tambun – Stasiun LRT Jatimulya (26 perhentian per arah dari 51 platform fisik OSM `network="Trans Wibawa Mukti"`).
   - Kode aturan tarif DB: `BODETABEK-BEKASI-WB` (prefiks rute `WB-`, non-JakLingko & non-TJ transit gratis).
   - Rujukan resmi: https://bekasikab.go.id

---

## Keterbatasan Data (`partial`)

Seluruh 5 entri `data_sources` bertanda `partial` karena alasan berikut:
1. **Kota Bogor (`TP-K1`, `TP-K2`, `TP-K5`, `TP-K6`):**
   - Hanya `TP-K1` yang memiliki relasi lengkap di OSM (`rel/20237323`). Untuk `TP-K2`, `TP-K5`, dan `TP-K6`, halte/simpul diambil dari node `highway=bus_stop`/`public_transport=platform` dan POI resmi OSM/Nominatim (`TP-K2` arah balik `Ciawi → Bubulak` memodelkan lintasan Sistem Satu Arah / SSA Kebun Raya melalui Pajajaran–Air Mancur–Sudirman–Stasiun Bogor).
   - **Halte kecil yang dilewati** (tidak ditemukan node OSM-nya sehingga tidak dikarang): halte mikro Loji & halte kecil sepanjang Tajur (`TP-K2`), Simpang Talang, Puskesmas Merdeka, & BPJS/Dinkes (`TP-K5`), serta Taman Corat-Coret (diwakili simpul nyata `way/162291542` Jl. Achmad Adnawijaya / Pandu Raya) dan Simpang Bogor Baru/Cimahpar (`TP-K6`).
2. **Kota Bekasi (`BK-K1` & `TB-K1`):**
   - `TB-K1` belum memiliki relasi lengkap di OSM sehingga disusun dari 20 node/way halte & simpul nyata OSM + 2 halte fisik bersama `BK-K1` (`Revo Mall` & `Stasiun LRT Bekasi Barat`).
   - **Halte kecil yang dilewati** pada `TB-K1`: Gang Ampera, Depsos, Univ. BSI Cut Mutia, SDN Kalibaru, Martia Bhakti, dan Tanah Apit.
   - **Kabupaten Bekasi (`WB-K1`):** Disusun dari 51 node `public_transport=platform` nyata berlabel `network="Trans Wibawa Mukti"` di OSM (`node/12594368782` & `node/12644146521`–`12644146570`). Stasiun KRL Cibitung (`krl:C24`) berjarak **708 m** dari halte terdekat `WB-K1` (`RSUD Cibitung 1`) dan halte `TB-K1` BTC/Bulak Kapal berada ~1,1 km dari `SPBU Setiamekar 1`, sehingga tidak dibuat transfer jalan kaki buatan (`> 450 m`).
3. **Kota Depok (`TD-K1`):** Koridor 2 (Bojongsari) masih *coming soon* dan belum tersedia di OSM; halte non-K1 (GDC/Cilodong/Mikrotrans D10A) di luar cakupan BisKita K1 tidak dicampur.
4. **Estimasi waktu tempuh & headway:** Jarak antar-halte menggunakan Haversine dari koordinat OSM (kecepatan rata-rata bus perkotaan 20 km/jam), dan headway (12–15 menit) merupakan estimasi (`is_assumed = TRUE`).
