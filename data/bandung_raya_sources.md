# Sumber Data & Verifikasi Wilayah Bandung Raya (`bandung_raya`)

Dokumen ini mencatat sumber resmi, atribusi lisensi OpenStreetMap (ODbL), tanggal verifikasi, serta status kelengkapan untuk jaringan transportasi publik wilayah **Bandung Raya** (`region_code = 'bandung_raya'`).

- **Tanggal verifikasi:** 7 Desember 2026
- **Cakupan moda:**
  - **Commuter Line Bandung Raya** (`mode = 'ka_lokal'`, rute `B` dua arah, 14 stasiun — 13 aktif penumpang + 1 *pass-through* Stasiun Andir)
  - **Commuter Line Garut / Ruas Purwakarta–Padalarang** (`mode = 'ka_lokal'`, rute `CG` dua arah, 10 stasiun — penghubung lintas wilayah **Jabodetabek ↔ Bandung Raya** via Stasiun Purwakarta & Stasiun Padalarang, migrasi `022`)
  - **Commuter Line Garut / Sisi Timur Cicalengka–Garut** (`mode = 'ka_lokal'`, rute `GR` dua arah, 9 stasiun — lanjutan Priangan Timur Cicalengka–Cibatu–Garut via Stasiun Cicalengka, migrasi `025`)
  - **Metro Jabar Trans / MJT & Feeder** (`mode = 'mjt'`, 6 koridor utama `K1`–`K6` dua arah + 2 koridor pengumpan `FD1` & `FD2` via migrasi `026`, total **396 halte unik**, tarif Rp4.900 dengan **integrasi gratis Rp0 antar-MJT selama 120 menit**)
  - **Trans Metro Bandung / TMB** (`mode = 'tmb'`, 5 koridor utama Dishub Kota Bandung `TMB-K1`–`TMB-K5` dua arah via migrasi `029`, total **223 halte unik OSM**, tarif resmi **Rp3.000** non-tunai QRIS / Rp4.000 tunai, `05:30–17:30 WIB`, non-JakLingko & **tidak** termasuk integrasi gratis 120 menit MJT)
- **Status metadata (`data_sources`):** `partial` (koordinat seluruh stasiun & halte bersumber dari OpenStreetMap tanpa titik rekaan, dan tarif bersumber dari informasi resmi operator, sedangkan waktu tempuh antar-perhentian, headway rata-rata, dan kelengkapan sebagian halte K6 arah pulang bersifat estimasi/parsial).

---

## 1. Sumber & Lisensi

| Layanan | Sumber Resmi / Fakta Operasional | Sumber Geografis & Lisensi | Tanggal Verifikasi |
|---|---|---|---|
| **Commuter Line Bandung Raya** (`ka_lokal`, `B`) | PT Kereta Commuter Indonesia (KAI Commuter Wilayah 2 Bandung) — daftar stasiun Padalarang–Cicalengka, tarif flat Rp5.000, status operasional Stasiun Andir ([commuterline.id](https://commuterline.id)) | OpenStreetMap API v0.6 / Overpass (`overpass.openstreetmap.fr`), lisensi **ODbL 1.0** | 2026-12-06 |
| **Commuter Line Garut — Ruas Purwakarta–Padalarang** (`ka_lokal`, `CG`) | PT Kereta Commuter Indonesia (KAI Commuter Wilayah 2 Bandung, Gapeka 2026) — penghubung Purwakarta–Padalarang, frekuensi terbatas 2–3 perjalanan PP/hari (`04:25–22:15 WIB`), tarif acuan Rp7.000–Rp8.000 via Access by KAI ([commuterline.id](https://commuterline.id)) | OpenStreetMap Nominatim (`node/6483392223`..`node/10693460259`), lisensi **ODbL 1.0** | 2026-12-06 |
| **Commuter Line Garut — Sisi Timur Cicalengka–Garut** (`ka_lokal`, `GR`) | PT Kereta Commuter Indonesia (KAI Commuter Wilayah 2 Bandung, Gapeka 2026) — Cicalengka–Cibatu–Garut, frekuensi terbatas 2–3 perjalanan PP/hari (`05:35–22:15 WIB`), tarif acuan Rp6.000 (kisaran resmi Rp6.000–Rp14.000 tergantung relasi) via Access by KAI ([commuterline.id](https://commuterline.id)) | OpenStreetMap Nominatim & Overpass (`node/8022755448`..`node/7069851670`), lisensi **ODbL 1.0** | 2026-12-06 |
| **Metro Jabar Trans (MJT)** (`mjt`, K1–K6) | Dinas Perhubungan Provinsi Jawa Barat / PT Jasa Sarana / Metro Jabar Trans — daftar 6 koridor utama, tarif umum Rp4.900 (non-tunai KUE/QRIS; tarif khusus Rp2.000 pelajar/lansia/disabilitas belum dimodelkan terpisah), dan jam operasional per koridor WIB | OpenStreetMap API v0.6 / Overpass (`overpass.openstreetmap.fr`), 12 relasi rute `network="Metro Jabar Trans"`, lisensi **ODbL 1.0** | 2026-12-06 |
| **Feeder Metro Jabar Trans** (`mjt`, `FD1` & `FD2`) | Dinas Perhubungan Provinsi Jawa Barat / Metro Jabar Trans (operator Kobanter Baru) — 2 koridor pengumpan (`FD1` Simpang Soetta Kiaracondong–Pasar Baru ABC & `FD2` Cicadas–Elang/Plaza Telkom Rajawali), `04:30–20:00 WIB`, tarif Rp4.900 dengan **integrasi gratis Rp0 selama 120 menit** antar-MJT `K1–K6` & `FD1`/`FD2` | OpenStreetMap Overpass (`rel/19664371`, `rel/19664372`, `rel/19757705`, `rel/19757704`), lisensi **ODbL 1.0** | 2026-12-07 |
| **Trans Metro Bandung (TMB)** (`tmb`, `TMB-K1`–`TMB-K5`) | Dinas Perhubungan Kota Bandung (UPT Angkutan) — 5 koridor utama (`K1` Cibiru–Cibeureum, `K2` Cicaheum–Cibeureum, `K3` Cicaheum–Sarijadi, `K4` Antapani–Leuwipanjang, `K5` Antapani–Stasiun Hall), tarif resmi **Rp3.000** QRIS (Rp4.000 tunai), `05:30–17:30 WIB`, non-JakLingko & **tidak** ikut integrasi gratis 120 menit MJT | OpenStreetMap Overpass (`overpass.openstreetmap.fr`), 10 relasi rute 2 arah `network="Trans Metro Bandung"`, lisensi **ODbL 1.0** | 2026-12-07 |

> **Atribusi OSM:** Data geografis perhentian © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright) di bawah lisensi Open Database License (ODbL 1.0).

---

## 2. Commuter Line Bandung Raya (`ka_lokal`)

- **Relasi:** Padalarang – Cicalengka (2 arah, `bdg:ka:bandung-raya`, kode rute `B`).
- **Tarif terverifikasi:** Flat **Rp5.000** (`BDG-KA-LOKAL`, berlaku untuk seluruh relasi Padalarang–Cicalengka).
- **Jam operasional (`route_service_windows`, WIB):** `04:00–23:30 WIB`, headway rata-rata estimasi `30` menit (`is_assumed = TRUE` karena jadwal riil mengikuti Gapeka KAI Commuter dengan selang ~25–45 menit tergantung jam).
- **Status kelengkapan:** `partial` (14/14 stasiun terverifikasi dengan koordinat OSM; jarak antar-stasiun dihitung Haversine antar-koordinat stasiun dan waktu tempuh antar-segmen merupakan estimasi proporsional jarak ~70–80 menit ujung-ke-ujung).

### Daftar 14 Stasiun (OSM Node ID)

| No | Kode | Nama Stasiun | OSM Node | Status Penumpang |
|---:|---|---|---|---|
| 1 | `PDL` | Padalarang | `node/10693460259` | Aktif (`is_active = TRUE`) |
| 2 | `GK` | Gadobangkong | `node/10693460260` | Aktif (`is_active = TRUE`) |
| 3 | `CMI` | Cimahi | `node/3370786793` | Aktif (`is_active = TRUE`) |
| 4 | `CMD` | Cimindi | `node/10693460263` | Aktif (`is_active = TRUE`) |
| 5 | `AND` | Andir | `node/5299765139` | **Pass-through (`is_active = FALSE`)** — aktif persinyalan/operasional, tidak melayani naik-turun penumpang |
| 6 | `CIR` | Ciroyom | `node/10693460292` | Aktif (`is_active = TRUE`) |
| 7 | `BD` | Bandung | `node/10693460294` | Aktif (`is_active = TRUE`) |
| 8 | `CTH` | Cikudapateuh | `node/10693460296` | Aktif (`is_active = TRUE`) |
| 9 | `KAC` | Kiaracondong | `node/5298718924` | Aktif (`is_active = TRUE`) |
| 10 | `GDB` | Gedebage | `node/1228645035` | Aktif (`is_active = TRUE`) |
| 11 | `CMK` | Cimekar | `node/1228644985` | Aktif (`is_active = TRUE`) |
| 12 | `RCK` | Rancaekek | `node/10693478234` | Aktif (`is_active = TRUE`) |
| 13 | `HRP` | Haurpugur | `node/1228700016` | Aktif (`is_active = TRUE`) |
| 14 | `CCL` | Cicalengka | `node/8022755448` | Aktif (`is_active = TRUE`) |

---

## 2B. Commuter Line Garut — Ruas Purwakarta–Padalarang (`ka_lokal`, `CG`)

- **Relasi:** Purwakarta – Padalarang (2 arah, `bdg:ka:purwakarta-padalarang`, kode rute `CG`, migrasi `022`).
- **Peran konektivitas:** Menyambungkan jaringan rel **Jabodetabek ↔ Bandung Raya** secara utuh melalui transfer antar-peron di **Stasiun Purwakarta** (`CG01` ↔ `LW10` Commuter Line Walahar, `50 m` / `3,0 mnt`) dan **Stasiun Padalarang** (`CG10` ↔ `PDL` Commuter Line Bandung Raya, `50 m` / `3,0 mnt`).
- **Tarif acuan:** **Rp8.000** (`BDG-KA-PURWAKARTA`, ditandai `fare_estimated: true` karena kisaran tarif resmi Rp7.000–Rp8.000 tergantung relasi penuh Garut/Cibatu–Purwakarta; non-JakLingko).
- **Jam operasional & frekuensi (WIB):** `04:25–22:15 WIB`, **frekuensi terbatas 2–3 perjalanan PP/hari** — penumpang wajib mengecek jadwal pasti dan memesan tiket melalui aplikasi resmi **Access by KAI**.
- **Estimasi waktu tempuh:** `~115,1 menit` (`38,62 km` Haversine pada lintasan pegunungan Priangan dengan gradien curam).

### Daftar 10 Stasiun Ruas Purwakarta–Padalarang (OSM Node ID)

| No | Kode | Nama Stasiun | OSM Node | Latitude | Longitude | Segmen (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|
| 1 | `CG01` | Purwakarta (Lintas Garut) | `node/6483392223` | `-6.552780` | `107.446532` | `0.00` | `0.0` |
| 2 | `CG02` | Ciganea | `node/7835804491` | `-6.573442` | `107.430761` | `2.88` | `9.2` |
| 3 | `CG03` | Sukatani | `node/1228291442` | `-6.610825` | `107.408464` | `4.83` | `14.1` |
| 4 | `CG04` | Plered | `node/1227377761` | `-6.640929` | `107.391308` | `3.85` | `11.7` |
| 5 | `CG05` | Cikadongdong | `node/1227377934` | `-6.715510` | `107.390829` | `8.29` | `22.8` |
| 6 | `CG06` | Rendeh | `node/1227320043` | `-6.736222` | `107.398553` | `2.46` | `8.2` |
| 7 | `CG07` | Maswati | `node/1227320035` | `-6.760834` | `107.408973` | `2.97` | `9.5` |
| 8 | `CG08` | Sasaksaat | `node/7835804895` | `-6.780158` | `107.431989` | `3.33` | `10.4` |
| 9 | `CG09` | Cilame | `node/7835804291` | `-6.803314` | `107.463446` | `4.32` | `12.9` |
| 10 | `CG10` | Padalarang (Lintas Garut) | `node/10693460259` | `-6.842265` | `107.496909` | `5.69` | `16.3` |

---

## 2C. Commuter Line Garut — Sisi Timur Cicalengka–Cibatu–Garut (`ka_lokal`, `GR`)

- **Relasi:** Cicalengka – Cibatu – Garut (2 arah, `bdg:ka:cicalengka-garut`, kode rute `GR`, migrasi `025`).
- **Peran konektivitas:** Melanjutkan jaringan rel Bandung Raya ke Priangan Timur melalui transfer antar-peron di **Stasiun Cicalengka** (`GR01` ↔ `CCL` Commuter Line Bandung Raya, `50 m` / `3,0 mnt`).
- **Tarif acuan:** **Rp6.000** (`BDG-KA-GARUT`, ditandai `fare_estimated: true` karena tarif resmi Commuter Line Garut bervariasi Rp6.000–Rp14.000 tergantung relasi penuh/sub-relasi; non-JakLingko, terpisah dari `B` Rp5.000 & `CG` Rp8.000).
- **Jam operasional & frekuensi (WIB):** `05:35–22:15 WIB`, **frekuensi terbatas 2–3 perjalanan PP/hari** — penumpang wajib mengecek jadwal pasti & memesan tiket di **Access by KAI**.
- **Estimasi waktu tempuh:** `~98,9 menit` (`41,50 km` Haversine melintasi pegunungan Nagreg–Leles–Cibatu–Garut).

### Daftar 9 Stasiun Ruas Cicalengka–Garut (OSM Node ID)

| No | Kode | Nama Stasiun | OSM Node | Latitude | Longitude | Segmen (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|
| 1 | `GR01` | Cicalengka (Lintas Garut) | `node/8022755448` | `-6.981429` | `107.832589` | `0.00` | `0.0` |
| 2 | `GR02` | Nagreg | `node/535284215` | `-7.018236` | `107.886264` | `7.20` | `16.4` |
| 3 | `GR03` | Leles | `node/10312427697` | `-7.084442` | `107.899761` | `7.51` | `17.0` |
| 4 | `GR04` | Karangsari | `node/5298715925` | `-7.098302` | `107.931097` | `3.79` | `9.6` |
| 5 | `GR05` | Leuwigoong | `node/1229557441` | `-7.103331` | `107.958185` | `3.04` | `8.1` |
| 6 | `GR06` | Cibatu | `node/1229556924` | `-7.100024` | `107.979436` | `2.37` | `6.7` |
| 7 | `GR07` | Pasirjengkol | `node/7069851672` | `-7.128316` | `107.992448` | `3.46` | `8.9` |
| 8 | `GR08` | Wanaraja | `node/7069851671` | `-7.164861` | `107.976706` | `4.42` | `10.8` |
| 9 | `GR09` | Garut | `node/7069851670` | `-7.213370` | `107.903550` | `9.71` | `21.4` |

---

## 3. Metro Jabar Trans (`mjt`, Koridor K1–K6 & Feeder FD1–FD2)

- **Tarif terverifikasi & integrasi 120 menit:** Flat umum **Rp4.900** per perjalanan (`BDG-MJT`, pembayaran non-tunai KUE/QRIS). Perpindahan antar-layanan MJT (`K1`–`K6` ↔ `FD1`/`FD2`) dalam jendela **120 menit** sejak tap pertama dikenakan **Rp0** (dimodelkan di `legFares.js` & ditampilkan sebagai `Rp0 (integrasi MJT 120 mnt)` di UI). Tarif khusus pelajar/lansia/disabilitas (Rp2.000) belum dimodelkan terpisah.
- **Total halte unik di OSM:** **396 halte** (`202` halte `K1`–`K6` + `194` halte unik baru `FD1`/`FD2`; ditambah **14 halte bersama 0 m** seperti `Stasiun Bandung`, `Stasiun Timur`, `Plaza Telkom Rajawali`, dan `Pasar Baru`).

| Koridor | Relasi | Relasi OSM (Pergi / Pulang) | Halte (Pergi / Pulang) | Jam Operasional (WIB) | Status | Catatan |
|---|---|---|---|---|---|---|
| **K1** | Terminal Leuwipanjang – Soreang | `rel/14365267` / `rel/18765871` | 11 / 10 | `04:40–20:30` | `partial` | Rute penuh via Tol Soroja; waktu tempuh & headway estimasi (`15` mnt) |
| **K2** | Alun-alun Bandung – Kota Baru Parahyangan | `rel/18766205` / `rel/18766206` | 28 / 31 | `04:30–20:00` | `partial` | Terhubung ke Stasiun Padalarang (`Stasiun Kereta Cepat Padalarang`, 74 m) & Ciroyom; waktu tempuh & headway estimasi (`12` mnt) |
| **K3** | BEC – Baleendah | `rel/18766207` / `rel/18766208` | 29 / 31 | `04:30–20:00` | `partial` | Terhubung ke Stasiun Bandung (`Stasiun Bandung` 198 m, `Stasiun Timur` 287 m); waktu tempuh & headway estimasi (`12` mnt) |
| **K4** | Terminal Leuwipanjang – UNPAD Dipatiukur (Dago) | `rel/14298213` / `rel/18770906` | 15 / 15 | `04:30–20:30` | `partial` | Terhubung ke Stasiun Bandung (`Stasiun Hall` 201 m, `Pasar Baru` 360 m); waktu tempuh & headway estimasi (`12` mnt) |
| **K5** | UNPAD Dipatiukur – Jatinangor | `rel/15660998` / `rel/14364569` | 18 / 19 | `04:30–19:30` | `partial` | Rute penuh via Tol Cileunyi; waktu tempuh & headway estimasi (`15` mnt) |
| **K6** | Terminal Leuwipanjang – Terminal Majalaya | `rel/18771078` / `rel/18771079` | 12 / 8 | `06:00–14:00` | `partial` | Jam operasi terbatas pagi–siang; arah pulang OSM baru memetakan 8 halte antara (tidak ada titik yang dikarang); headway estimasi (`20` mnt) |
| **FD1** | Simpang Soetta Kiaracondong – Pasar Baru ABC | `rel/19664371` / `rel/19664372` | 51 / 54 | `04:30–20:00` | `partial` | Feeder MJT via Buah Batu, Kosambi, Gedung Sate, Braga; 14 halte berbagi 0 m dengan `K1–K6` + transfer `<= 300 m`; headway estimasi (`15` mnt) |
| **FD2** | Simpang Cicadas Kiaracondong – Elang / Plaza Telkom Rajawali | `rel/19757705` / `rel/19757704` | 56 / 63 | `04:30–20:00` | `partial` | Feeder MJT melewati Stasiun Bandung, Stasiun Timur, & Ciroyom; terintegrasi gratis 120 mnt dengan `K1–K6` & `FD1`; headway estimasi (`15` mnt) |

---

## 3B. Trans Metro Bandung (`tmb`, Koridor K1–K5, Migrasi `029`)

- **Operator & isolasi tarif:** Dikelola Dinas Perhubungan Kota Bandung (UPT Angkutan) dengan mode tersendiri **`tmb`** (warna UI `#075985` Sky 800, rasio kontras 7,56:1 terhadap teks putih — WCAG AAA). Tarif resmi **Rp3.000** non-tunai QRIS (`BDG-TMB`, `fare_estimated: false`; pembayaran tunai Rp4.000). **Non-JakLingko dan tidak ikut integrasi gratis 120 menit MJT** (transit `TMB ↔ MJT` dikenakan tarif terpisah Rp3.000 + Rp4.900 = Rp7.900).
- **Kelengkapan OSM:** Seluruh 5 koridor utama (`K1`–`K5`) terpetakan penuh dua arah di OSM (10 relasi, **223 halte unik**, 0 halte tanpa nama; 48 halte berbagi 0 m lintas koridor TMB).

| Koridor | Relasi | Relasi OSM (Pergi / Pulang) | Halte (Pergi / Pulang) | Halte Unik | Jam Operasional (WIB) | Status |
|---|---|---|---:|---:|---|---|
| **TMB-K1** | Cibiru – Cibeureum (Bundaran Cibiru ↔ Terminal Elang) | `rel/18768805` / `rel/18768804` | 43 / 37 | 78 | `05:30–17:30` | `partial` |
| **TMB-K2** | Cicaheum – Cibeureum (Terminal Cicaheum ↔ Terminal Elang) | `rel/15520324` / `rel/17329177` | 42 / 35 | 75 | `05:30–17:30` | `partial` |
| **TMB-K3** | Cicaheum – Sarijadi (Terminal Cicaheum ↔ Sarijadi) | `rel/17564612` / `rel/17564831` | 14 / 17 | 29 | `05:30–17:30` | `partial` |
| **TMB-K4** | Antapani – Leuwipanjang (Flyover Antapani ↔ Terminal Leuwipanjang) | `rel/15555901` / `rel/17770945` | 20 / 22 | 41 | `05:30–17:30` | `partial` |
| **TMB-K5** | Antapani – Stasiun Hall | `rel/15555900` / `rel/17350725` | 38 / 27 | 63 | `05:30–17:30` | `partial` |

- **Transfer PostGIS terverifikasi (migrasi `029`):**
  - **TMB ↔ Stasiun Rel Bandung (`<= 450 m`, 17 tautan):** Stasiun Bandung `BD` (6 halte, 200–422 m: `Stasiun Hall`, `RS Santosa`, `Stasiun Timur`, `SMA Pasundan`, `Stasiun Timur Baru`, `GKI Kebonjati`), Stasiun Ciroyom `CIR` (2 halte, 315–434 m: `SMA Trinitas`, `Kebon Jati Kelenteng`), Stasiun Cikudapateuh `CTH` (8 halte, 105–446 m: `Segitiga Mas`, `Cikudapateuh`, `Jaya Plaza`, `Kantor Pos Kosambi`, dsb.), dan Stasiun Gedebage `GDB` (`Simpang Gedebage`, 439 m). Stasiun Kiaracondong `KAC` memiliki halte TMB terdekat `Flyover Antapani` pada jarak **1.249 m** (`> 450 m`) sehingga tidak dibuat transfer buatan.
  - **TMB ↔ MJT (`<= 300 m` 1-ke-1):** 138 tautan dua arah (75 di antaranya halte bersama 0 m) untuk memudahkan transit dengan tarif tetap terpisah.
  - **TMB ↔ DAMRI (`<= 250 m`):** 3 tautan di Terminal Leuwipanjang (`DM02`, 108–204 m).
  - **TMB ↔ TMB antar-koridor berbeda (`<= 300 m`):** 7 tautan tambahan selain 48 halte bersama 0 m.

---

## 4. Simpul Transfer Jalan Kaki (`transfers`)

Seluruh tepi transfer dihitung otomatis dari jarak Haversine koordinat OSM nyata (kecepatan jalan kaki ~75 m/menit, minimal 1,0 menit):

### A. Rel (`ka_lokal`) ↔ Metro Jabar Trans (`mjt`), radius `<= 450 m`
1. **Stasiun Padalarang** ↔ `Stasiun Kereta Cepat Padalarang` (K2) — **74 m**
2. **Stasiun Ciroyom** ↔ `SMA Trinitas` (K2) — **316 m**
3. **Stasiun Bandung** ↔ `Stasiun Bandung` (K3) — **198 m**
4. **Stasiun Bandung** ↔ `Stasiun Hall` (K4) — **201 m**
5. **Stasiun Bandung** ↔ `Stasiun Timur` (K3) — **287 m**
6. **Stasiun Bandung** ↔ `SMA Pasundan` (K2) — **351 m**
7. **Stasiun Bandung** ↔ `Pasar Baru` (K4) — **360 m**

### B. Catatan Simpul Cimahi & Kiaracondong (Di Luar Radius 450 m)
- **Stasiun Cimahi:** halte MJT terdekat di OSM adalah `Gedung 4` (K2) pada jarak **899 m** karena koridor K2 melintas Jl. Jend. Amir Machmud / Cibabat di sisi utara stasiun. Tidak dibuat transfer jalan kaki agar tidak melebihi batas realistis `<= 450 m`.
- **Stasiun Kiaracondong:** halte terdekat `FD1` (`Simpang Soetta Kiaracondong`) berjarak **2.432 m** dan `FD2` (`Cicadas`) >800 m, sedangkan koridor `K1–K6` terdekat berjarak >1.500 m. Tidak dibuat transfer jalan kaki rekaan (`> 450 m`).
- **Hub baru `FD1`/`FD2` (`<= 450 m` rel & `<= 300 m` antar-MJT):** terhubung langsung ke Stasiun Bandung (6 halte baru `245–445 m` + same-stop), Stasiun Ciroyom (3 halte `325–428 m`), Stasiun Cikudapateuh (2 halte `260–281 m`), serta 57 tautan transfer `<= 300 m` ke `MJT K1–K6` dan 7 tautan `<= 200 m` `FD1 ↔ FD2` (total +75 tautan transfer di migrasi `026`).

### C. Antar-Koridor MJT (`mjt` ↔ `mjt`), radius `<= 300 m`
- **48 pasangan transfer dua arah** antar-koridor berbeda dalam radius `<= 300 m` (mis. `UNPAD Dipatiukur` ↔ `Dipatiukur` K4/K5, `Alun-alun Bandung` ↔ sekitarnya K2/K3, `Taman Tegallega` / `Muhammad Toha` / `PT INTI` K3/K4/K5/K6, `Baleendah` / `Bojongsoang` K3/K6, serta simpul bersama langsung di `Terminal Leuwipanjang` K1/K4/K6).

---

## 5. Keterbatasan & Catatan Pemodelan

1. **Estimasi waktu tempuh & headway:** jarak segmen memakai garis lurus (Haversine) antar-koordinat OSM, sehingga waktu tempuh per segmen dan headway merupakan estimasi operasional yang ditandai `is_assumed = TRUE` pada `route_service_windows`.
2. **Koridor K6 arah pulang:** relasi OSM `rel/18771079` (Majalaya → Leuwipanjang) saat ini memuat 8 halte dibanding 12 halte pada arah pergi (`rel/18771078`); titik halte yang belum terpetakan di OSM tidak dikarang.
3. **Tarif integrasi / khusus:** Bandung Raya tidak memakai skema Tarif Integrasi JakLingko (`jaklingko.applied` selalu `false`), melainkan menerapkan **integrasi gratis Rp0 selama 120 menit** khusus perpindahan antar-layanan MJT (`K1–K6` & `FD1`/`FD2`). Tarif khusus pelajar/lansia/disabilitas MJT (Rp2.000) belum dimodelkan.
4. **Layanan di luar cakupan tahap ini:** Trans Metro Bandung (TMB) dan Angkot belum dimasukkan pada migrasi ini.
