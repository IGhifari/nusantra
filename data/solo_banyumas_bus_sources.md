# Sumber Data — Bus Perkotaan Solo & Purwokerto/Banyumas (Batik Solo Trans & Trans Banyumas)

Dokumentasi sumber data, verifikasi jarak PostGIS, dan transparansi cakupan OpenStreetMap untuk migrasi `db/migrations/033_add_solo_banyumas_bus.sql` (verifikasi 7 Desember 2026).

## 1. Batik Solo Trans (`mode = 'batik_solo_trans'`, `region_code = 'diy_solo'`)

- **Operator / Sumber:** Dinas Perhubungan Kota Surakarta / Batik Solo Trans (Teman Bus) & OpenStreetMap API v0.6 (ODbL 1.0)
- **Warna moda (WCAG AAA):** `#9A3412` (Batik Sogan / Burnt Sienna 800 — kontras **7,31:1** terhadap teks putih `#FFFFFF` di tema terang & gelap)
- **Tarif resmi (`DIY-BST`, `fare_estimated: false`):**
  - **Rp3.700** flat umum non-tunai (e-money / QRIS) — digunakan sebagai tarif aktif di database.
  - **Catatan tarif lain:** Rp2.000 tarif khusus (pelajar, mahasiswa, lansia >= 60 tahun); **gratis** bagi penyandang disabilitas terdaftar; rencana penyesuaian tarif umum ke **Rp4.000** per Januari 2027 (Sumber: Pemkot Surakarta / Dishub Kota Surakarta).
  - **Isolasi tarif:** Non-JakLingko & non-integrasi MJT 120 menit.
- **Jam operasional:** **05:00–21:00 WIB** (`start_minute = 300`, `end_minute = 1260`, headway rata-rata `10–12 mnt`).
- **5 Koridor Utama yang terpetakan nyata di OpenStreetMap:**
  1. **`BST-K1` (Terminal Palur ↔ Bandara Adi Soemarmo):** `relation/18650198` — 108 platform bernama (59 halte/arah, ~23,8 km Haversine)
  2. **`BST-K2` (Terminal Palur ↔ Stasiun Purwosari via Solo Balapan):** `relation/18712480` — 73 platform bernama (41 halte/arah, ~12,5 km Haversine)
  3. **`BST-K3` (Terminal Kartasura ↔ Taman Lansia / Balai Kota):** `relation/18712913` — 104 platform bernama (65 halte/arah, ~37,2 km Haversine)
  4. **`BST-K4` (Terminal Kartasura ↔ Terminal Palur via Tirtonadi):** `relation/18775952` — 95 platform bernama (51 halte/arah, ~21,0 km Haversine)
  5. **`BST-K5` (Terminal Kartasura ↔ Simpang Sidan):** `relation/18827434` — 113 platform bernama (62 halte/arah, ~30,7 km Haversine)
- **Deduplikasi antar-koridor BST:** **97 halte bersama (0 m)** dideduplikasi → total **357 halte unik OSM** (`BST001`–`BST357`), 5 rute dua arah.
- **Transparansi koridor yang BELUM tersedia di OpenStreetMap (per 7 Desember 2026):**
  - **BST Koridor 6 (`K6`, Terminal Tirtonadi – Solo Baru)** belum memiliki relasi `route=bus` di OpenStreetMap sehingga **tidak dimasukkan**.
  - Relasi feeder BST (`F7`, `F8`, `F9`, `F10`, `F12`) serta Trans Jateng Subosukawonosraten (`S1`, `S2`) tersedia di OSM tetapi berada di luar ruang lingkup koridor utama BST K1–K6 pada migrasi ini.

## 2. Trans Banyumas (`mode = 'trans_banyumas'`, `region_code = 'semarang_raya'`)

- **Operator / Sumber:** Dishub Kab. Banyumas / PT Banyumas Raya Transportasi (Trans Banyumas) & OpenStreetMap API v0.6 (ODbL 1.0)
- **Warna moda (WCAG AA+):** `#7E22CE` (Purple 700 — kontras **6,98:1** terhadap teks putih `#FFFFFF` di tema terang & gelap)
- **Tarif resmi (`JTG-TRANS-BANYUMAS`, `fare_estimated: false`):**
  - **Rp3.900** reguler umum non-tunai (e-money / QRIS) — digunakan sebagai tarif aktif di database.
  - **Catatan tarif lain:** Rp2.000 tarif khusus (pelajar, mahasiswa, lansia, penyandang disabilitas); **promo HUT ke-5 Rp0 (gratis) berlaku 6–31 Desember 2026** di seluruh koridor (penumpang tetap wajib melakukan *tap-in* kartu uang elektronik untuk pendataan keterisian armada).
  - **Isolasi tarif:** Non-JakLingko & non-integrasi MJT 120 menit.
- **Jam operasional:** **05:15–19:00 WIB** (`start_minute = 315`, `end_minute = 1140`, headway rata-rata `12–15 mnt`).
- **Transparansi cakupan OSM (Opsi A — 100% node OSM nyata, nol koordinat karangan):**
  - Di OpenStreetMap, relasi `network=Trans Banyumas` baru memiliki 1 relasi stub (`relation/14067697`, *K3BM Terminal Bulupitu – Terminal Kebondalem*) yang berisi 1 node (`node/9687131724`, *Terminal Bulupitu*).
  - Oleh karena itu, 2 koridor inti Purwokerto–Baturraden dirakit secara transparan dari **22 node `highway=bus_stop` / `amenity=bus_station` nyata yang sudah ada di OSM** (mengikuti trayek resmi Dishub Kab. Banyumas):
    1. **`TBM-K3` (Terminal Bulupitu ↔ Stasiun Purwokerto ↔ Kebondalem):** 18 halte OSM nyata (15 halte arah Bulupitu→Stasiun Purwokerto via RSUD Margono, Karangbawang, Andhang Pangrenan, Rajawali, Situmpur, Pasar Wage, Kebon Dalem, Bank Mandiri, RRI, Stasiun Timur, Pratistha Harsa/Alun-Alun, Museum BRI, Pasar Pon, Halte Stasiun Purwokerto `node/2018015283`; 12 halte arah balik via Pasar Manis, Bruderan, SMA Negeri 1, Kebon Dalem, Pasar Wage, Bulupitu).
    2. **`TBM-K2` (Purwokerto ↔ Kampus UNSOED ↔ Terminal Baturraden):** 8 halte OSM nyata (berbagi 4 halte 0 m dengan `TBM-K3` di Andhang Pangrenan, Rajawali, Situmpur, & Terminal Kebon Dalem, dilanjutkan Overste Isdiman, RS Wijayakusuma, Kampus UNSOED, hingga Terminal Baturraden `node/10184843167`).
  - **Koridor yang BELUM terpetakan penuh di OSM (tidak dimasukkan):** **Koridor 1 (`K1`, Pasar Pon – Ajibarang)** dan **Koridor 4 (`K4`, Terminal Bulupitu – Terminal Kejawar / Banyumas)** belum memiliki kelengkapan halte & relasi di OpenStreetMap per 7 Desember 2026.

## 3. Verifikasi Jarak Transfer PostGIS

Seluruh **44 tautan transfer dua arah** diverifikasi menggunakan `ST_Distance(geography, geography)` PostGIS (0 pelanggaran batas):

### A. Rel ↔ Bus (ketat `<= 450 m`, maks aktual `422 m`)
- **Stasiun Solo Balapan (`diy:krl:SLO`, `smg:ka:JM14`, `bdg:ka:LD16`, `bdg:ka:FU14`):**
  - ↔ `Halte Balapan Utara` (`node/9835422249`, BST-K2): **91 m** (`1,5 mnt`)
  - ↔ `Halte Balapan Selatan B` (`node/9835426535`, BST-K2): **118 m** (`1,5 mnt`)
  - ↔ `Terminal Tirtonadi` (`node/12632852433`, BST-K4): **422 m** (`6,0 mnt`)
  - *(Ditolak `> 450 m`: `Halte Dewa Dewi Selatan` 451 m & `Halte Dewa Dewi` 484 m tidak dibuat transfer.)*
- **Stasiun Purwosari (`diy:krl:PWS`):**
  - ↔ `Halte Stasiun Purwosari` (`node/3634009277`, BST-K2): **99 m** (`1,5 mnt`)
  - ↔ `Halte Center Point` (`node/12556325224`, BST-K1): **328 m** (`4,5 mnt`)
- **Stasiun Solo Jebres (`diy:krl:SK`):**
  - ↔ `Halte Panggung Selatan` (`node/12582138859`, BST-K1/K2/K3/K4): **264 m** (`4,0 mnt`)
  - ↔ `Halte Helmina Selatan` (`node/12582138861`, BST-K1/K2/K3/K4): **280 m** (`4,0 mnt`)
  - *(Ditolak `> 450 m`: `Halte Mesen` 478 m tidak dibuat transfer.)*
- **Stasiun Palur (`diy:krl:PL`):**
  - ↔ `Halte Palur Plaza` (`node/12589517032`, BST-K1/K2/K4): **183 m** (`2,5 mnt`)
  - ↔ `Terminal Palur` (`node/3634009292`, BST-K1/K2/K4): **397 m** (`5,5 mnt`)
- **Stasiun Purwokerto (`smg:ka:JM01`, `bdg:ka:FU07`):**
  - ↔ `Halte Stasiun Purwokerto` (`node/2018015283`, TBM-K3): **51 m** (`1,0 mnt`)
  - *(Ditolak `> 450 m`: `Pasar Pon Purwokerto` 474 m tidak dibuat transfer langsung ke stasiun.)*

### B. Antar-Koridor Bus (ketat `<= 300 m`, maks aktual `293 m`)
- **Batik Solo Trans:** 97 halte bersama (0 m, sudah dideduplikasi pada tabel `stops`) + **24 tautan jalan kaki terdekat 1-ke-1 (`<= 293 m`)** antar-koridor distinct.
- **Trans Banyumas:** 4 halte bersama (0 m) antara `TBM-K3` dan `TBM-K2` (`Andhang Pangrenan`, `Rajawali`, `Situmpur`, `Terminal Kebon Dalem`).

## 4. Referensi & Lisensi
- **Koordinat & relasi rute:** [OpenStreetMap](https://www.openstreetmap.org/) API v0.6 — lisensi **ODbL 1.0** (`© OpenStreetMap contributors`).
- **Tarif & jam operasional:** Dinas Perhubungan Kota Surakarta ([dishub.surakarta.go.id](https://dishub.surakarta.go.id/)) dan PT Banyumas Raya Transportasi / Trans Banyumas ([transbanyumas.com](https://transbanyumas.com/)).
