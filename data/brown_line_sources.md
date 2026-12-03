# Sumber Data KRL Commuter Line Tangerang (Brown Line)

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Sumber Data

### A. Sumber Primer (Daftar Stasiun, Penomoran, Pola Operasi, Gapeka)
1. **KAI Commuter (Gapeka 2026 & peta jaringan)**
   - URL: `https://commuterline.id`, `https://kci.id`
   - Tanggal akses: `2026-12-03`
   - Isi: Penomoran stasiun Lin Tangerang (`T01`–`T11`) dan penyesuaian **Gapeka 2026** (berlaku 1 Desember 2026: penambahan 2 perjalanan menjadi 61 perjalanan/arah atau 122 perjalanan/hari, operasional 04.27–22.37 WIB).
2. **Wikipedia Bahasa Indonesia — Commuter Line Tangerang**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Tangerang`
   - Tanggal akses: `2026-12-03`
   - Isi: Daftar lengkap 11 stasiun (`T01` Duri s.d. `T11` Tangerang), 1 pola perjalanan dua arah penuh, warna resmi cokelat `#964B00`, panjang lintasan 19,3 km.
3. **Wikipedia Bahasa Inggris — KAI Commuter Tangerang Line**
   - URL: `https://en.wikipedia.org/wiki/KAI_Commuter_Tangerang_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: Verifikasi silang urutan 11 stasiun, jarak lintasan 19,297 km, dan integrasi KA Bandara Soekarno-Hatta di Duri, Rawa Buaya, dan Batu Ceper.

### B. Sumber Koordinat Geografis
4. **OpenStreetMap Nominatim (`railway=station` / `train_station`)**
   - URL: `https://nominatim.openstreetmap.org/search`
   - Tanggal akses: `2026-12-03`
   - Isi: Koordinat 6 desimal dan ID objek OSM (`node`/`way`) untuk seluruh 11 stasiun. `Duri` (`way/1129992365`: `-6.155281, 106.801325`) cocok `0 m` dengan stop existing `krl:C09` (`stop_id = 579`).
5. **Wikidata (Property P625 — coordinate location)**
   - URL: `https://www.wikidata.org/w/api.php`
   - Tanggal akses: `2026-12-03`
   - Isi: Cross-check koordinat untuk 11/11 stasiun (selisih 7,5 m – 138,4 m terhadap node/way OSM; `Batu Ceper` terverifikasi di `node/9201422096` selisih 29 m dari Wikidata).

### C. Sumber Berita Pembanding (Operasional 2026)
6. **Gapeka 2026 (berlaku 1 Desember 2026):**
   - Tribunnews, Detik, Medcom, BeritaSatu (diakses `2026-12-03`): penambahan KA 2065 (14.50 WIB) & KA 2114 (21.24 WIB) menjadi 61 perjalanan/arah (04.27–22.37 WIB), waktu tempuh 25–30 menit ujung ke ujung.

---

## 2. Perbedaan Antar Sumber & Keputusan

| Topik | Perbedaan Antar Sumber | Keputusan yang Diambil |
| --- | --- | --- |
| **Daftar & jumlah stasiun (11 stasiun)** | Seluruh sumber (KAI Commuter, Wikipedia ID/EN, Detik, OSM) sepakat 11 stasiun aktif (`T01` Duri s.d. `T11` Tangerang) tanpa perubahan stasiun baru pada 2025–2026. | Dimasukkan **11 stasiun aktif** (`T01` pakai ulang `krl:C09` Duri + 10 stasiun baru `T02`–`T11`). |
| **Ejaan `Batu Ceper` vs `Batuceper`** | Wikipedia ID menulis `Batuceper` (1 kata), sedangkan Wikipedia EN, OSM (`node/9201422096`), dan banyak media menulis `Batu Ceper` (2 kata). | Digunakan **`Batu Ceper`** sesuai OSM & Wikipedia EN. |
| **Warna cokelat (`#964B00` vs `#C25F28`)** | Wikipedia ID memakai `#964B00` (kontras WCAG AAA 6,38:1 pada teks putih), sedangkan Wikipedia EN memakai `#C25F28` (oranye-cokelat). | Dipakai **`#964B00`** agar jelas terbaca sebagai cokelat (tidak tertukar dengan merah Bogor `#D62828`) dan memenuhi kontras tinggi pada badge & peta monokrom. |
| **Headway & waktu tempuh (Gapeka 2026)** | Gapeka 2026 menetapkan 61 perjalanan/arah sepanjang 04.27–22.37 WIB (1.090 menit / 61 ≈ 17,9 menit rata-rata harian); waktu tempuh ujung ke ujung 25–30 menit. | `avg_headway_minutes = 18.00`, `avg_stop_minutes = 3.00` (10 segmen × 3 menit = 30 menit, cocok dengan waktu tempuh aktual). |
| **Jarak antar-stasiun & `fare_estimated`** | Tabel jarak resmi 2026 tidak tersedia terbuka di `commuterline.id` (Wikipedia EN mengutip PDF 2015 total 19,297 km). | Konsisten dengan Blue & Green Line, jarak dihitung langsung lewat **PostGIS `ST_Distance`** dari koordinat OSM terverifikasi + `metadata.distance_source = "postgis_estimated"`, sehingga `routing.js` menandai `fare_estimated = true` tanpa ubah skema tabel. Tarif sesuai KAI aktual (Tangerang–Duri Rp3.000, Tangerang–Manggarai Rp4.000, Tangerang–Bogor Rp8.000). |
| **Stasiun bersama Duri** | `Duri` (`krl:C09`, `stop_id = 579`) sudah ada dari migrasi Cikarang Line dengan koordinat identik (`-6.155281, 106.801325`, `0 m` dari OSM `way/1129992365`). | Dipakai ulang `stop_id = 579` (`krl:C09`) tanpa duplikat, sehingga transfer Tangerang Line <-> Cikarang Line (dan lanjut ke Bogor/Rangkasbitung Line) otomatis terhubung dengan tarif KRL terintegrasi. |
