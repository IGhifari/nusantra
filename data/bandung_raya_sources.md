# Sumber Data & Verifikasi Wilayah Bandung Raya (`bandung_raya`)

Dokumen ini mencatat sumber resmi, atribusi lisensi OpenStreetMap (ODbL), tanggal verifikasi, serta status kelengkapan untuk jaringan transportasi publik wilayah **Bandung Raya** (`region_code = 'bandung_raya'`).

- **Tanggal verifikasi:** 6 Desember 2026
- **Cakupan moda:**
  - **Commuter Line Bandung Raya** (`mode = 'ka_lokal'`, 1 rute dua arah, 14 stasiun — 13 aktif penumpang + 1 *pass-through* Stasiun Andir)
  - **Metro Jabar Trans / MJT** (`mode = 'mjt'`, 6 koridor utama `K1`–`K6` dua arah, 202 halte unik)
- **Status metadata (`data_sources`):** `partial` (koordinat seluruh stasiun & halte bersumber dari OpenStreetMap tanpa titik rekaan, dan tarif bersumber dari informasi resmi operator, sedangkan waktu tempuh antar-perhentian, headway rata-rata, dan kelengkapan sebagian halte K6 arah pulang bersifat estimasi/parsial).

---

## 1. Sumber & Lisensi

| Layanan | Sumber Resmi / Fakta Operasional | Sumber Geografis & Lisensi | Tanggal Verifikasi |
|---|---|---|---|
| **Commuter Line Bandung Raya** (`ka_lokal`) | PT Kereta Commuter Indonesia (KAI Commuter Wilayah 2 Bandung) — daftar stasiun Padalarang–Cicalengka, tarif flat Rp5.000, status operasional Stasiun Andir ([commuterline.id](https://commuterline.id)) | OpenStreetMap API v0.6 / Overpass (`overpass.openstreetmap.fr`), lisensi **ODbL 1.0** | 2026-12-06 |
| **Metro Jabar Trans (MJT)** (`mjt`, K1–K6) | Dinas Perhubungan Provinsi Jawa Barat / PT Jasa Sarana / Metro Jabar Trans — daftar 6 koridor utama, tarif umum Rp4.900 (non-tunai KUE/QRIS; tarif khusus Rp2.000 pelajar/lansia/disabilitas belum dimodelkan terpisah), dan jam operasional per koridor WIB | OpenStreetMap API v0.6 / Overpass (`overpass.openstreetmap.fr`), 12 relasi rute `network="Metro Jabar Trans"`, lisensi **ODbL 1.0** | 2026-12-06 |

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

## 3. Metro Jabar Trans (`mjt`, Koridor K1–K6)

- **Tarif terverifikasi:** Flat umum **Rp4.900** per perjalanan (`BDG-MJT`, pembayaran non-tunai KUE/QRIS). Tarif integrasi antar-koridor / kartu khusus Rp2.000 belum dimodelkan khusus; tiap leg MJT dihitung tarif reguler umum Rp4.900.
- **Total halte unik di OSM:** **202 halte** (dideduplikasi berdasarkan OSM ID agar titik bersama seperti `Terminal Leuwipanjang`, `Alun-alun Bandung`, dan `Taman Tegallega` menjadi simpul transit langsung).

| Koridor | Relasi | Relasi OSM (Pergi / Pulang) | Halte (Pergi / Pulang) | Jam Operasional (WIB) | Status | Catatan |
|---|---|---|---|---|---|---|
| **K1** | Terminal Leuwipanjang – Soreang | `rel/14365267` / `rel/18765871` | 11 / 10 | `04:40–20:30` | `partial` | Rute penuh via Tol Soroja; waktu tempuh & headway estimasi (`15` mnt) |
| **K2** | Alun-alun Bandung – Kota Baru Parahyangan | `rel/18766205` / `rel/18766206` | 28 / 31 | `04:30–20:00` | `partial` | Terhubung ke Stasiun Padalarang (`Stasiun Kereta Cepat Padalarang`, 74 m) & Ciroyom; waktu tempuh & headway estimasi (`12` mnt) |
| **K3** | BEC – Baleendah | `rel/18766207` / `rel/18766208` | 29 / 31 | `04:30–20:00` | `partial` | Terhubung ke Stasiun Bandung (`Stasiun Bandung` 198 m, `Stasiun Timur` 287 m); waktu tempuh & headway estimasi (`12` mnt) |
| **K4** | Terminal Leuwipanjang – UNPAD Dipatiukur (Dago) | `rel/14298213` / `rel/18770906` | 15 / 15 | `04:30–20:30` | `partial` | Terhubung ke Stasiun Bandung (`Stasiun Hall` 201 m, `Pasar Baru` 360 m); waktu tempuh & headway estimasi (`12` mnt) |
| **K5** | UNPAD Dipatiukur – Jatinangor | `rel/15660998` / `rel/14364569` | 18 / 19 | `04:30–19:30` | `partial` | Rute penuh via Tol Cileunyi; waktu tempuh & headway estimasi (`15` mnt) |
| **K6** | Terminal Leuwipanjang – Terminal Majalaya | `rel/18771078` / `rel/18771079` | 12 / 8 | `06:00–14:00` | `partial` | Jam operasi terbatas pagi–siang; arah pulang OSM baru memetakan 8 halte antara (tidak ada titik yang dikarang); headway estimasi (`20` mnt) |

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
- **Stasiun Kiaracondong:** belum dilintasi koridor utama MJT K1–K6 dalam radius `<= 1.500 m` (koridor K5 terdekat berada di `Bandung Creative Hub`, 572 m dari Stasiun Cikudapateuh). Tidak dibuat transfer rekaan.

### C. Antar-Koridor MJT (`mjt` ↔ `mjt`), radius `<= 300 m`
- **48 pasangan transfer dua arah** antar-koridor berbeda dalam radius `<= 300 m` (mis. `UNPAD Dipatiukur` ↔ `Dipatiukur` K4/K5, `Alun-alun Bandung` ↔ sekitarnya K2/K3, `Taman Tegallega` / `Muhammad Toha` / `PT INTI` K3/K4/K5/K6, `Baleendah` / `Bojongsoang` K3/K6, serta simpul bersama langsung di `Terminal Leuwipanjang` K1/K4/K6).

---

## 5. Keterbatasan & Catatan Pemodelan

1. **Estimasi waktu tempuh & headway:** jarak segmen memakai garis lurus (Haversine) antar-koordinat OSM, sehingga waktu tempuh per segmen dan headway merupakan estimasi operasional yang ditandai `is_assumed = TRUE` pada `route_service_windows`.
2. **Koridor K6 arah pulang:** relasi OSM `rel/18771079` (Majalaya → Leuwipanjang) saat ini memuat 8 halte dibanding 12 halte pada arah pergi (`rel/18771078`); titik halte yang belum terpetakan di OSM tidak dikarang.
3. **Tarif integrasi / khusus:** Bandung Raya tidak memakai skema Tarif Integrasi JakLingko (`jaklingko.applied` selalu `false`). Tarif khusus pelajar/lansia/disabilitas MJT (Rp2.000) dan potensi promo/transfer gratis internal MJT belum dimodelkan.
4. **Layanan di luar cakupan tahap ini:** Trans Metro Bandung (TMB), Feeder MJT (FD1/FD2), Angkot, dan Whoosh (KCIC) belum dimasukkan pada migrasi ini.
