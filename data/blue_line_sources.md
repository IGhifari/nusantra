# Sumber Data KRL Commuter Line Cikarang (Blue Line)

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Sumber Data

### A. Sumber Primer (Daftar Stasiun, Penomoran, Pola Operasi, Gapeka)
1. **KAI Commuter (situs resmi & peta jaringan)**
   - URL: `https://commuterline.id` / `https://commuterline.id/perjalanan-krl/peta-rute`
   - Catatan akses: Akses otomasi langsung ke HTML mengembalikan HTTP `403 Forbidden`; data resmi diverifikasi silang melalui tabel stasiun & penomoran baku KAI Commuter (`C01`–`C26`) serta pengumuman Gapeka 2026 & integrasi Karet–BNI City.
2. **Wikipedia Bahasa Indonesia — Commuter Line Cikarang**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Cikarang`
   - Tanggal akses: `2026-12-03`
   - Isi: Daftar lengkap 26 stasiun aktif (`C01` Pondok Jati s.d. `C26` Cikarang), pola operasi *Full Racket* & *Half Racket*, aturan satu arah Stasiun Pasar Senen (hanya berhenti arah berlawanan jarum jam ke Kampung Bandan), serta penanda kilometer *Buku Jarak PT KAI* pada masing-masing artikel stasiun.
3. **Wikipedia Bahasa Inggris — KAI Commuter Cikarang Loop Line**
   - URL: `https://en.wikipedia.org/wiki/KAI_Commuter_Cikarang_Loop_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: Verifikasi silang urutan stasiun, status nonaktif sementara Stasiun Karet, cabang malam Jakarta Kota (tidak resmi pada peta), dan tabel jarak lintasan.

### B. Sumber Koordinat Geografis
4. **OpenStreetMap Nominatim (`railway=station` / `railway=halt`)**
   - URL: `https://nominatim.openstreetmap.org/search`
   - Tanggal akses: `2026-12-03`
   - Isi: Koordinat 6 desimal dan ID objek OSM (`node`/`way`) untuk seluruh 26 stasiun. Stasiun Manggarai (`node/4815286700`: `-6.210170, 106.849935`) cocok `0 m` dengan data existing `krl:B09` di tabel `stops`.
5. **Wikidata (Property P625 — coordinate location)**
   - URL: `https://www.wikidata.org/w/api.php`
   - Tanggal akses: `2026-12-03`
   - Isi: Cross-check koordinat untuk 25/26 stasiun (semua selisih 2 m – 80 m terhadap node OSM; `Gang Sentiong` belum memiliki P625 di Wikidata, terverifikasi langsung via OSM `node/4921653106` dan `way/501320672`).

### C. Sumber Berita Pembanding (Operasional 2026)
6. **Penutupan sementara Stasiun Karet (1 Sep – 31 Des 2026, integrasi ke BNI City):**
   - Detik, CNN Indonesia, Kompas TV, Associe (diakses `2026-12-03`).
7. **Gapeka 2026 (berlaku 1 Desember 2026):**
   - Detik, iNews, Medcom, RCTI+, Warta Ekonomi, KAI (`kai.id`) (diakses `2026-12-03`): headway lintas Bekasi–Cikarang disesuaikan dari ~15 menit menjadi ~17 menit (122 perjalanan/hari, formasi SF10/SF12) dengan tambahan 8 perjalanan feeder pagi (06.00–09.00) dan 8 sore (16.00–19.00) via Pasar Senen.
8. **Pola *Full Racket* vs *Half Racket*:**
   - Kompas, Detik, Kumparan, RM.id (diakses `2026-12-03`).

---

## 2. Perbedaan Antar Sumber & Keputusan

| Topik | Perbedaan Antar Sumber | Keputusan yang Diambil |
| --- | --- | --- |
| **Status Stasiun Karet (26 vs 27 stasiun)** | Peta & artikel berita lama (2022–2025) mencantumkan 27 stasiun termasuk Stasiun Karet. Pengumuman resmi KAI Commuter 2026 & Wikipedia terbaru menyatakan Stasiun Karet **ditutup sementara 1 September – 31 Desember 2026** untuk proyek integrasi Karet–BNI City, seluruh penumpang dialihkan ke Stasiun BNI City (`C11`) via selasar. | Pada 3 Desember 2026, hanya **26 stasiun aktif (`C01`–`C26`)** yang dimasukkan ke lintasan aktif Cikarang Line (tanpa Karet). Dicatat di metadata BNI City (`C11`). |
| **Pola lintasan (Full Racket, Half Racket, Bekasi short-turn, cabang Jakarta Kota malam)** | Sumber berita sering menyebut 2 pola (*Full Racket* & *Half Racket*), sementara Wikipedia merinci hingga 8 variasi + cabang malam Jakarta Kota. Skema DB `route_stops` memiliki constraint `UNIQUE (route_id, direction_id, stop_id)` sehingga satu `(route_id, direction_id)` tidak dapat melewati Jatinegara dua kali. | Dimodelkan sebagai **2 rute KRL** berwarna biru (`#0084D6`, kode `C`): (1) `krl:cikarang-line` (**via Manggarai**, 20 stasiun dua arah, mencakup Full/Half Racket via Manggarai), dan (2) `krl:cikarang-line-senen` (**via Pasar Senen**, 19 stasiun arah Kampung Bandan dan 18 stasiun arah Cikarang). Perpendekan relasi di Bekasi, Tambun, Angke, dan Kampung Bandan dicatat di `stops.metadata` mengikuti pola Bogor Line (`Depok`, `Manggarai`), tanpa membuat rute duplikat yang mengganggu hasil alternatif routing. Cabang tengah malam Jakarta Kota via Pasar Senen tidak dimodelkan karena tidak tertera di peta resmi. |
| **Stasiun Pasar Senen (satu arah)** | Beberapa berita ringkas mendaftar Pasar Senen seolah dua arah. KAI Commuter & Wikipedia menegaskan Pasar Senen **hanya melayani kereta berlawanan arah jarum jam menuju Kampung Bandan**; kereta searah jarum jam menuju Jatinegara/Bekasi/Cikarang **melintas langsung (pass-through)**. | Pada `krl:cikarang-line-senen`: `direction_id = 0` (Cikarang -> Kampung Bandan) **berhenti** di `Pasar Senen (C04)`, sedangkan `direction_id = 1` (Kampung Bandan -> Cikarang) **melewati** `Pasar Senen` (`Kemayoran -> Gang Sentiong`). |
| **Jarak antar-stasiun & `fare_estimated`** | File tabel jarak tarif resmi KAI Commuter 2026 tidak tersedia terbuka di `commuterline.id`. Penanda kilometer *Buku Jarak PT KAI* di Wikipedia memiliki selisih 0,2–0,6 km pada 3 segmen akibat relokasi Stasiun Buaran (2018) dan pembulatan (`Buaran–Klender Baru`, `Cibitung–Metland Telagamurni`, `Rajawali–Kampung Bandan`). | Jarak `distance_from_prev_km` dan `cumulative_distance_km` untuk Cikarang Line dihitung langsung dengan **PostGIS `ST_Distance`** dari koordinat OSM terverifikasi. Stasiun baru diberi penanda `metadata.distance_source = "postgis_estimated"` agar `routing.js` menandai `fare_estimated = true` tanpa mengubah skema tabel. Hasil tarif tetap sesuai tarif aktual KAI Commuter (Bekasi–Manggarai Rp3.000, Cikarang–Tanah Abang Rp5.000, Bogor–Bekasi Rp7.000). |
| **Headway & waktu antar-stasiun** | Gapeka 2026 (berlaku 1 Des 2026) menyebut headway lintas Bekasi–Cikarang ~17 menit (sebelumnya ~15 menit). Koridor dalam kota via Manggarai mendapat gabungan layanan Cikarang + Bekasi. Waktu per segmen resmi per stasiun tidak dipublikasikan terbuka. | `avg_headway_minutes = 15.0` untuk `krl:cikarang-line` (via Manggarai) dan `17.0` untuk `krl:cikarang-line-senen` (via Pasar Senen, mengacu Gapeka 2026). `avg_stop_minutes = 3.0` dan `est_minutes_from_prev = NULL` mengikuti pola Bogor Line. |
| **Ejaan `Metland Telagamurni`** | Sebagian berita menulis `Metland Telaga Murni` (3 kata), sedangkan KAI Commuter, Wikipedia, dan OSM (`node/5312478122`) menulis `Metland Telagamurni`. | Digunakan nama baku **`Metland Telagamurni`**. |
| **Stasiun bersama Manggarai** | Manggarai (`krl:B09`, `stop_id = 8`) sudah ada di DB dari seed Bogor Line dengan koordinat identik (`-6.210170, 106.849935`, `0 m` dari OSM `node/4815286700`). | Dipakai ulang `stop_id = 8` (`krl:B09`) sebagai stasiun bersama Bogor Line dan Cikarang Line tanpa membuat baris duplikat. |
