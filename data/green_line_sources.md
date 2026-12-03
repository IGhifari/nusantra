# Sumber Data KRL Commuter Line Rangkasbitung (Green Line)

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Sumber Data

### A. Sumber Primer (Daftar Stasiun, Penomoran, Pola Operasi, Gapeka)
1. **KAI Commuter & PT KAI (Gapeka 2026 & Peresmian Stasiun Jatake)**
   - URL: `https://commuterline.id`, `https://www.kai.id`
   - Tanggal akses: `2026-12-03`
   - Isi: Penomoran stasiun Lin Rangkasbitung (`R01`–`R22`), peresmian operasional **Stasiun Jatake (`R11`)** pada **28 Januari 2026**, dan penyesuaian **Gapeka 2026** (berlaku 1 Desember 2026: 206 perjalanan/hari, headway rata-rata ~10 menit).
2. **Wikipedia Bahasa Indonesia — Commuter Line Rangkasbitung**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Rangkasbitung`
   - Tanggal akses: `2026-12-03`
   - Isi: Daftar 20 stasiun aktif (`R01` Tanah Abang s.d. `R22` Rangkasbitung), 2 stasiun rencana belum beroperasi (`R13` Lumpang Parayasa, `R17` Tigaraksa Podomoro), dan titik perpendekan relasi (`Serpong`, `Parung Panjang`, `Tigaraksa`).
3. **Wikipedia Bahasa Inggris — KAI Commuter Rangkasbitung Line**
   - URL: `https://en.wikipedia.org/wiki/KAI_Commuter_Rangkasbitung_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: Verifikasi silang urutan stasiun, panjang lintasan 72,8 km, pola operasi 4 relasi (Tanah Abang–Serpong/Parung Panjang/Tigaraksa/Rangkasbitung), serta tabel jarak lama (2015, sebelum Stasiun Jatake & Citeras–Rangkasbitung kosong).

### B. Sumber Koordinat Geografis
4. **OpenStreetMap Nominatim (`railway=station` / `train_station`)**
   - URL: `https://nominatim.openstreetmap.org/search`
   - Tanggal akses: `2026-12-03`
   - Isi: Koordinat 6 desimal dan ID objek OSM (`node`/`way`/`relation`) untuk seluruh 20 stasiun aktif termasuk **Stasiun Jatake (`way/631439998`)**. `Tanah Abang` (`node/4836555990`: `-6.185713, 106.810894`) cocok `0 m` dengan stop existing `krl:C10` (`stop_id = 580`).
5. **Wikidata (Property P625 — coordinate location)**
   - URL: `https://www.wikidata.org/w/api.php`
   - Tanggal akses: `2026-12-03`
   - Isi: Cross-check koordinat untuk 20/20 stasiun (19/20 selisih 0,4 m – 240 m; untuk `Sudimara` dipakai OSM `node/316848964` yang terkonfirmasi 2 node peron `10312804544`/`10312804545` karena koordinat Wikidata lama dibulatkan 540 m).

### C. Sumber Berita Pembanding (Operasional 2026)
6. **Peresmian Stasiun Jatake (28 Januari 2026):**
   - KAI (`kai.id`), Detik, CNN Indonesia, InvestorTrust, Kumparan, Tirto (diakses `2026-12-03`).
7. **Gapeka 2026 (berlaku 1 Desember 2026):**
   - CNBC Indonesia, CNN Indonesia, MerahPutih, Medcom, Katadata (diakses `2026-12-03`): 206 perjalanan/hari, headway ~10 menit, sinkronisasi transfer Commuter Line Merak di Rangkasbitung.

---

## 2. Perbedaan Antar Sumber & Keputusan

| Topik | Perbedaan Antar Sumber | Keputusan yang Diambil |
| --- | --- | --- |
| **Jumlah stasiun (19 vs 20 vs 22) & lokasi Jatake** | Artikel lama (sebelum 2026) mencantumkan 19 stasiun (tanpa Jatake); beberapa sumber menyebut 22 stasiun dengan memasukkan rencana `R13` Lumpang Parayasa & `R17` Tigaraksa Podomoro. Satu cuplikan berita CNN salah menyebut Jatake di antara Serpong–Rawa Buntu, padahal KM 37+045 dan koordinat OSM (`way/631439998`) & Wikidata membuktikan Jatake berada di antara **Cicayur (`R10`) dan Parung Panjang (`R12`)**. | Dimasukkan **20 stasiun aktif** (`R01`–`R12`, `R14`–`R16`, `R18`–`R22`) termasuk **Jatake (`R11`)** di antara `Cicayur` dan `Parung Panjang`. Stasiun rencana `R13` dan `R17` tidak dimasukkan karena belum beroperasi. |
| **Pola perpendekan relasi (Serpong, Parung Panjang, Tigaraksa)** | Terdapat 4 relasi akhir (Serpong, Parung Panjang, Tigaraksa, Rangkasbitung) di satu koridor tunggal tanpa percabangan. | Dimodelkan sebagai **1 rute dua arah** (`krl:rangkasbitung-line`, `direction_id` `0` & `1`) mengikuti pola Bogor Line (`Depok`, `Manggarai`) & Cikarang Line (`Bekasi`, `Tambun`); titik perpendekan dicatat di `stops.metadata` agar hasil alternatif routing tidak duplikat. |
| **Ejaan `Rawa Buntu` vs `Rawabuntu`** | Wikipedia ID menulis `Rawabuntu` (1 kata), sedangkan Wikipedia EN, OSM (`node/5459945761`), dan KAI Commuter umumnya menulis `Rawa Buntu` (2 kata). | Digunakan **`Rawa Buntu`** sesuai OSM & Wikipedia EN. |
| **Jarak antar-stasiun & `fare_estimated`** | Tabel jarak 2015 tidak memuat `Jatake` (dibuka Jan 2026) dan segmen `Maja–Citeras–Rangkasbitung`. | Seluruh `distance_from_prev_km` dan `cumulative_distance_km` dihitung langsung lewat **PostGIS `ST_Distance`** dari koordinat OSM terverifikasi. Stasiun baru diberi `metadata.distance_source = "postgis_estimated"` agar `routing.js` menandai `fare_estimated = true` tanpa ubah skema tabel. Tarif tetap sesuai tarif KAI aktual (Tanah Abang–Serpong Rp3.000, Tanah Abang–Rangkasbitung Rp8.000, Serpong–Manggarai Rp4.000). |
| **Headway & waktu tempuh** | Gapeka 2026 (1 Des 2026) menyebut 206 perjalanan/hari dengan headway ~10 menit. Waktu tempuh resmi per segmen tidak tersedia terbuka. | `avg_headway_minutes = 10.00`, `avg_stop_minutes = 3.00` (`est_minutes_from_prev = NULL`) mengikuti pola Bogor & Cikarang Line. |
| **Warna garis hijau UI (`#15803D` vs `#98CA3F`)** | Peta KAI Commuter memakai hijau pupus `#98CA3F` (kontras 2,0:1 dengan teks putih dan mirip warna pill `TERCEPAT` `#c8f53b`). | Dipakai **`#15803D`** (hijau zamrud KRL, kontras WCAG AA 5,02:1 dengan teks putih) agar tegas di peta monokrom dan badge rute. |
| **Stasiun bersama Tanah Abang** | `Tanah Abang` (`krl:C10`, `stop_id = 580`) sudah ada dari migrasi Cikarang Line dengan koordinat identik (`-6.185713, 106.810894`, `0 m` dari OSM `node/4836555990`). | Dipakai ulang `stop_id = 580` (`krl:C10`) tanpa duplikat, sehingga transfer Rangkasbitung Line <-> Cikarang Line (dan lanjut ke Bogor Line) otomatis terhubung dengan tarif KRL terintegrasi. |
