# Sumber Data KRL Commuter Line Bogor Cabang Nambo (Red Line)

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Sumber Data

### A. Sumber Primer (Daftar Stasiun, Penomoran, Pola Operasi, Gapeka)
1. **KAI Commuter & Gapeka 2026**
   - URL: `https://commuterline.id`
   - Tanggal akses: `2026-12-03`
   - Isi: Pola relasi Jakarta Kota – Citayam – Pondok Rajeg – Cibinong – Nambo PP. Pada **Gapeka 2026** (berlaku 1 Desember 2026), frekuensi lintas Nambo naik dari 32 menjadi **36 perjalanan/hari**, headway dipangkas dari ~70 menit menjadi **60 menit**, keberangkatan terakhir Jakarta Kota–Nambo diperpanjang menjadi 21.15 WIB dan Nambo–Depok/Citayam menjadi 22.50 WIB.
2. **Wikipedia Bahasa Indonesia — Commuter Line Bogor**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Bogor`
   - Tanggal akses: `2026-12-03`
   - Isi: Konfirmasi cabang Nambo dari Citayam (`B22`), panjang lintas Jakarta Kota–Nambo 51,033 km, warna merah `#D62828`.
3. **Wikipedia Bahasa Inggris — KAI Commuter Bogor Line**
   - URL: `https://en.wikipedia.org/wiki/KAI_Commuter_Bogor_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: Penomoran cabang Nambo (`Bb23` Pondok Rajeg, `Bb24` Cibinong, `Bb25` Gunung Putri [rencana rekonstruksi / nonaktif], `Bb26` Nambo) serta jarak lintasan Jakarta Kota–Nambo 51,0 km.

### B. Sumber Koordinat Geografis
4. **OpenStreetMap Nominatim (`railway=station`)**
   - URL: `https://nominatim.openstreetmap.org/search`
   - Tanggal akses: `2026-12-03`
   - Isi: Koordinat 6 desimal dan ID objek OSM untuk 3 stasiun baru cabang Nambo:
     - `Pondok Rajeg`: `node/1228345121` (`-6.460783, 106.824296`)
     - `Cibinong`: `node/1228345128` (`-6.464248, 106.852520`)
     - `Nambo`: `node/1228345071` (`-6.466282, 106.906269`, terkonfirmasi `way/259522115` bangunan Stasiun Nambo)
5. **Wikidata (Property P625 — coordinate location)**
   - URL: `https://www.wikidata.org/w/api.php`
   - Tanggal akses: `2026-12-03`
   - Isi: Cross-check 3/3 stasiun (`Pondok Rajeg` selisih 8,7 m, `Cibinong` selisih 3,1 m, `Nambo` selisih 240 m karena koordinat Wikidata lama dibulatkan ke detik busur).

### C. Sumber Berita Pembanding (Operasional 2024–2026)
6. **Reaktivasi Stasiun Pondok Rajeg (19 Oktober 2024):**
   - SWA, Rumah123, Traveloka (diakses `2026-12-03`): Stasiun Pondok Rajeg resmi beroperasi kembali melayani naik-turun penumpang KRL lintas Nambo sejak 19 Oktober 2024.
7. **Gapeka 2026 Lintas Nambo (1 Desember 2026):**
   - Detik, Medcom, JubiTV, KanalBerita, KeretaApiKita (diakses `2026-12-03`): 36 perjalanan/hari, headway 60 menit, jadwal malam diperpanjang.

---

## 2. Perbedaan Antar Sumber & Keputusan

| Topik | Perbedaan Antar Sumber | Keputusan yang Diambil |
| --- | --- | --- |
| **Jumlah stasiun cabang (2 vs 3 vs 4)** | Artikel lama (sebelum Okt 2024) hanya menyebut 2 stasiun (`Cibinong`, `Nambo`) karena `Pondok Rajeg` nonaktif sejak 2006. Sebagian daftar juga mencantumkan `Gunung Putri` (`Bb25`) yang masih nonaktif/rencana rekonstruksi. | Dimasukkan **3 stasiun aktif cabang Nambo**: `Pondok Rajeg`, `Cibinong`, dan `Nambo` (total 24 stasiun bersama `Jakarta Kota`–`Citayam`). `Gunung Putri` tidak dimasukkan karena belum beroperasi. |
| **Kode stasiun unik di DB (`B23N`/`B24N`/`B26N`)** | Di peta KAI Commuter, cabang Bogor memakai `B23` Bojong Gede / `B24` Cilebut / `B26` Bogor, sedangkan cabang Nambo memakai seri cabang `Bb23` Pondok Rajeg / `Bb24` Cibinong / `Bb26` Nambo (beberapa situs menulis `B23`–`B25`). | Dipakai kode unik **`B23N`**, **`B24N`**, **`B26N`** (`external_id`: `krl:B23N`, `krl:B24N`, `krl:B26N`) agar tidak bentrok dengan `B23`/`B24`/`B26` cabang utama Bogor pada tabel `stops` dan poliline peta. |
| **Pemodelan rute (`krl:bogor-line-nambo`)** | Skema `route_stops` membatasi 1 urutan linier per `(route_id, direction_id)`. | Ditambah rute terpisah **`krl:bogor-line-nambo`** (`code='B'`, `color_hex='#D62828'`, `avg_headway_minutes=60.00`, `avg_stop_minutes=3.00`) yang melayani relasi penuh `Jakarta Kota` – `Citayam` – `Nambo` dua arah. Penumpang Nambo/Cibinong/Pondok Rajeg mendapat rute langsung 1 leg ke Jakarta tanpa transit palsu di Citayam, sementara rute existing Bogor Line (`avg_headway_minutes=10.00`) tidak berubah hasilnya. |
| **Jarak antar-stasiun & `fare_estimated`** | Segmen `Jakarta Kota`–`Citayam` (21 stasiun) sudah memiliki jarak resmi dari seed Bogor Line (`37,10 km`). Tiga segmen cabang (`Citayam`–`Pondok Rajeg`–`Cibinong`–`Nambo`) dihitung dengan PostGIS `ST_Distance` dari koordinat OSM terverifikasi. | `route_stops` segmen `B01`–`B22` menyalin persis `distance_from_prev_km` dari `krl:bogor-line`; 3 segmen cabang Nambo memakai PostGIS `ST_Distance` + `metadata.distance_source = "postgis_estimated"` pada 3 stasiun baru agar rute ke/dari cabang Nambo bertanda `fare_estimated = true` sedangkan rute Bogor Line tetap `false`. |
