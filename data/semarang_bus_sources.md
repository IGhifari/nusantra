# Sumber Data — Jaringan Bus Perkotaan & Aglomerasi Semarang Raya (Trans Semarang & BRT Trans Jateng)

Dokumentasi sumber data, verifikasi jarak PostGIS, dan transparansi cakupan OpenStreetMap untuk migrasi `db/migrations/032_add_trans_semarang_jateng.sql` (verifikasi 7 Desember 2026).

## 1. Trans Semarang (`mode = 'trans_semarang'`, BLU UPTD Trans Semarang / Dishub Kota Semarang)

- **Wilayah DB:** `semarang_raya`
- **Warna moda (WCAG AA):** `#BE123C` (Crimson / Rose 700 — kontras **6,29:1** terhadap teks putih `#FFFFFF` di tema terang & gelap)
- **Tarif resmi (`SMG-TRANS-SEMARANG`, `fare_estimated: false`):**
  - **Rp3.500** flat non-tunai (QRIS, e-money, Kartu Trans Semarang) — digunakan sebagai tarif aktif di database.
  - **Catatan tarif lain:** Rp4.000 tunai; tarif khusus/gratis bagi pelajar, mahasiswa, pemegang KIA, lansia, veteran, dan penyandang disabilitas sesuai kebijakan BLU UPTD Trans Semarang.
  - **Isolasi tarif:** Non-JakLingko dan **tidak** mengikuti integrasi gratis 120 menit Metro Jabar Trans (MJT).
- **Jam operasional:** layanan utama **05:30–17:45 WIB**, diperpanjang hingga **~20:00 WIB** pada koridor utama K1 & K2 (`start_minute = 330`, `end_minute = 1200`, headway rata-rata `12 mnt`).
- **Koridor yang terpetakan nyata di OpenStreetMap (OSM API v0.6, ODbL 1.0):**
  1. **`TS-K1` — Koridor 1 (Terminal Mangkang ↔ Terminal Penggaron):**
     - `relation/17859436` (*Koridor 1: Mangkang => Penggaron*, 49 halte bernama, 25,29 km Haversine)
     - `relation/17859437` (*Koridor 1: Penggaron => Mangkang*, 49 halte bernama, 26,34 km Haversine)
     - `route_master/17859438` — total **92 halte unik OSM** (melintasi Pasar Bulu / Imam Bonjol / Tugu Muda, Balaikota, Simpang Lima, Majapahit).
  2. **`TS-K2` — Koridor 2 (Terminal Sisemut Ungaran ↔ Terminal Terboyo via Kaligawe & Stasiun Tawang):**
     - `relation/15671277` (*Koridor 2: Sisemut => Terboyo via Kaligawe*, 42 halte bernama, 24,04 km Haversine; 1 node `stop_position` tanpa tag `name`, `node/13649038829`, dilewati agar tidak mengarang nama halte)
     - `relation/17879137` (*Koridor 2: Terboyo => Sisemut via Kaligawe*, 48 halte bernama, 28,67 km Haversine)
     - `route_master/17879160` — total **86 halte unik OSM**.
- **Deduplikasi antar-koridor Trans Semarang:** 3 halte identik (`Imam Bonjol`, `Pierre Tendean`, `Balaikota`, 0 m) dideduplikasi → total **175 halte unik Trans Semarang** (`TS001`–`TS175`).
- **Transparansi koridor yang BELUM tersedia di OpenStreetMap (per 7 Desember 2026):**
  - **Koridor 3 (3A/3B Pelabuhan Tanjung Emas – RS Elisabeth / Kagok)**, **Koridor 4 (Terminal Cangkiran – Stasiun Tawang)**, **Koridor 5 (Meteseh – PRPP / Bandara Ahmad Yani)**, **Koridor 6 (UNDIP – UNNES)**, **Koridor 7 (Terminal Terboyo – Pengapon)**, dan **Koridor 8 (Terminal Cangkiran – Simpang Lima)** belum memiliki relasi `route=bus` di OpenStreetMap setelah audit di 40 hub & ruas arteri Semarang Raya, sehingga **tidak dimasukkan** (tidak ada halte atau koordinat yang dikarang).
  - Relasi feeder `F4A` (*Gunungpati – UNNES*, `relation/18571522`) tersedia di OSM tetapi berada di luar ruang lingkup koridor utama K1–K8.

## 2. BRT Trans Jateng Koridor Semarang / Kedungsepur (`mode = 'trans_jateng'`, Balai Transjateng / Dishub Prov. Jawa Tengah)

- **Wilayah DB:** `semarang_raya`
- **Warna moda (WCAG AAA):** `#115E59` (Deep Teal 800 — kontras **7,58:1** terhadap teks putih `#FFFFFF` di tema terang & gelap)
- **Tarif resmi (`JTG-TRANS-JATENG`, `fare_estimated: false`):**
  - **Rp4.000** flat umum — digunakan sebagai tarif aktif di database.
  - **Catatan tarif lain:** Rp2.000 tarif khusus untuk pelajar, buruh, veteran, lansia, dan penyandang disabilitas sesuai kebijakan Balai Transjateng Dishub Prov. Jawa Tengah.
  - **Isolasi tarif:** Non-JakLingko dan **tidak** mengikuti integrasi gratis 120 menit Metro Jabar Trans (MJT).
- **Jam operasional:** **05:30–17:45 WIB** (`start_minute = 330`, `end_minute = 1065`, headway rata-rata `15 mnt` untuk K1 dan `20 mnt` untuk K2 & K3).
- **Koridor yang terpetakan nyata di OpenStreetMap (OSM API v0.6, ODbL 1.0):**
  1. **`TJG-K1` — Kedungsepur K1 (Stasiun Tawang / TIC Semarang ↔ Terminal Bawen):**
     - `relation/15622274` (*Kedungsepur K1: Bawen => TIC via Tawang*, 56 halte, 41,72 km Haversine; melintasi Stasiun Poncol & Stasiun Tawang)
     - `relation/17849067` (*Kedungsepur K1: TIC => Bawen*, 41 halte, 31,82 km Haversine)
     - `route_master/17855020` — total **94 halte unik OSM**.
  2. **`TJG-K2` — Kedungsepur K2 (Terminal Mangkang ↔ Terminal Bahurekso Kendal / Weleri):**
     - `relation/15622331` (*Kedungsepur K2: Terminal Bahurekso → Terminal Mangkang*, relasi gabungan 2 arah berisi halte sisi `1` & `2` serta terminal bersama) — total **50 halte unik OSM** (dipecah rapi menjadi arah 0 Mangkang→Bahurekso/Weleri 34 halte 39,92 km & arah 1 Weleri/Bahurekso→Mangkang 34 halte 39,94 km).
  3. **`TJG-K3` — Kedungsepur K3 (Terminal Penggaron ↔ Terminal Gubug / Terminal Godong Grobogan):**
     - `relation/20159194` (*Kedungsepur K3: Terminal Penggaron → Terminal Gubug*, relasi gabungan 2 arah berisi halte sisi `1` & `2` serta terminal bersama) — total **67 halte unik OSM** (dipecah rapi menjadi arah 0 Penggaron→Gubug→Godong 35 halte 33,72 km & arah 1 Godong→Gubug→Penggaron 35 halte 33,70 km).
- **Total unik BRT Trans Jateng:** **211 halte unik** (`TJG001`–`TJG211`), 3 rute dua arah.

## 3. Verifikasi Jarak Transfer PostGIS

Seluruh **123 tautan transfer dua arah** diverifikasi menggunakan `ST_Distance(geography, geography)` PostGIS (0 pelanggaran batas):

### A. Rel ↔ Bus (ketat `<= 450 m`, 14 pasang bidireksional; maks aktual `227 m`)
- **Stasiun Semarang Tawang (`smg:ka:JM10`, `smg:ka:KG08`):**
  - ↔ `Halte Stasiun Tawang` (`node/12062872903`, `TS-K2` & `TJG-K1`): **144 m** (`2,0 mnt`)
  - ↔ `Halte KAI Terrace` (`node/12062872901`, `TS-K2` & `TJG-K1`): **227 m** (`3,0 mnt`)
  - *(Ditolak `> 450 m`: `Halte Damri` berjarak 456 m tidak dibuat transfer.)*
- **Stasiun Semarang Poncol (`smg:ka:JM09`, `smg:ka:KG07`):**
  - ↔ `Halte Stasiun Poncol` (`node/12062872908`, `TJG-K1`): **134 m** (`2,0 mnt`)
  - *(Ditolak `> 450 m`: halte Trans Semarang terdekat `Suzuki Pemuda` berjarak 483 m sehingga tidak dibuat transfer palsu ke Trans Semarang.)*
- **Stasiun Weleri (`smg:ka:JM08`, `smg:ka:KG06`):**
  - ↔ `Halte Stasiun Weleri` (`node/13307646279`, `TJG-K2`): **172 m** (`2,5 mnt`)
  - ↔ `Halte Kecamatan Weleri` (`node/13307646281`, `TJG-K2`): **207 m** (`3,0 mnt`)
- **Stasiun Brumbung (`smg:ka:JM11`):**
  - *(Ditolak `> 450 m`: halte Trans Jateng K3 terdekat `SDN 1 Mranggen 1` berjarak 501 m sehingga tidak dibuat transfer.)*

### B. Antar-Koridor & Antar-Moda Bus (ketat `<= 300 m`, 109 pasang bidireksional; maks aktual `299 m`)
- **Trans Semarang ↔ Trans Jateng:** **65 halte node OSM bersama (0 m)** (termasuk `Balaikota`, `Stasiun Tawang`, `KAI Terrace`, `Terminal Mangkang`, `Terminal Penggaron`, serta segmen Setiabudi–Kariadi–Pemuda) + **13 tautan jalan kaki 1-ke-1 terdekat (`<= 299 m`)**.
- **Trans Semarang K1 ↔ K2:** 3 halte bersama yang sudah dideduplikasi (`0 m`) + **3 tautan jalan kaki terdekat (`<= 287 m`)** (`Pierre Tendean ↔ Balaikota` 167 m, `Pandanaran 1 ↔ Domenico Savio/Katedral` 287 m).
- **Penyeberangan antar-arah `TS-K2`:** **29 tautan (`<= 299 m`)** agar pengguna yang naik dari halte segmen satu arah Kota Lama / Tawang dapat berpindah ke arah balik menuju Balaikota & Simpang Lima secara mulus.

## 4. Referensi & Lisensi
- **Koordinat & relasi rute:** [OpenStreetMap](https://www.openstreetmap.org/) API v0.6 — lisensi **ODbL 1.0** (`© OpenStreetMap contributors`).
- **Tarif & jam operasional:** BLU UPTD Trans Semarang ([transsemarang.semarangkota.go.id](https://transsemarang.semarangkota.go.id/)) dan Balai Transjateng Dinas Perhubungan Provinsi Jawa Tengah ([perhubungan.jatengprov.go.id](https://perhubungan.jatengprov.go.id/)).
