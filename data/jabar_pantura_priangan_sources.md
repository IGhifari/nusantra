# Sumber Data — Paket B Jawa Barat (Pantura & Priangan Timur)

Dokumentasi sumber data dan catatan verifikasi untuk migrasi `db/migrations/027_add_jabar_pantura_priangan.sql` (verifikasi 7 Desember 2026).

## 1. KA Gunungjati / Cakrabuana (`GJ`, Pantura Jawa Barat)
- **Wilayah DB:** `bandung_raya` (tampil menyatu di UI **Jabodetabek – Jawa Barat**)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting)
- **Tarif acuan (`JBR-KA-PANTURA`):** Rp150.000 (`fare_estimated: true`), non-JakLingko. Tarif aktual mengikuti kelas (Ekonomi/Eksekutif) dan tanggal perjalanan di **Access by KAI**.
- **Jam operasional:** `05:40–22:00 WIB` (~4–5 perjalanan harian gabungan KA Gunungjati & KA Cakrabuana).
- **Koordinat Stasiun (OpenStreetMap Nominatim / Overpass, ODbL 1.0):**
  1. `GJ01` Gambir — `node/4891132084` (`-6.176655, 106.830647`)
  2. `GJ02` Bekasi — `node/3469731328` (`-6.236214, 106.998744`)
  3. `GJ03` Cikampek — `node/7835804886` (`-6.406430, 107.458907`)
  4. `GJ04` Pegadenbaru — `node/7849142891` (`-6.453601, 107.817096`)
  5. `GJ05` Haurgeulis — `node/1228535077` (`-6.458515, 107.940964`)
  6. `GJ06` Jatibarang — `node/1228535069` (`-6.472795, 108.306428`)
  7. `GJ07` Cirebon — `node/5529652925` (`-6.705355, 108.555350`)
- **Transfer nyata terverifikasi PostGIS (`<= 450 m`):**
  - `GJ01` Gambir ↔ TransJakarta `tj:G00113` Gambir (228 m) & `tj:G00123` Gambir 2 (256 m)
  - `GJ02` Bekasi ↔ KRL Cikarang `krl:C21` Bekasi (0 m) & Trans Bekasi Keren `bodetabek:tb:node:3469731328` (0 m)
  - `GJ03` Cikampek ↔ KA Walahar `jkt:ka:LW08` Cikampek (0 m)
  - `GJ07` Cirebon ↔ BRT Trans Cirebon `TC-K2`: **tidak ada transfer jalan kaki** karena halte terdekat `TC-K2` (`SDN Kebon Baru`) berjarak 861 m (`> 450 m`).

## 2. KA Pangandaran (`PN`, Priangan Timur)
- **Wilayah DB:** `bandung_raya` (tampil menyatu di UI **Jabodetabek – Jawa Barat**)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting)
- **Tarif acuan (`JBR-KA-PANGANDARAN`):** Rp100.000 (`fare_estimated: true`) untuk ruas Bandung–Banjar, non-JakLingko. Tarif aktual mengikuti kelas (Ekonomi/Eksekutif/Panoramic) dan tanggal di **Access by KAI**.
- **Jam operasional:** `09:00–22:30 WIB` (harian).
- **Koordinat Stasiun (OpenStreetMap Nominatim / Overpass, ODbL 1.0):**
  1. `PN01` Bandung — `node/10693460294` (`-6.914258, 107.602124`)
  2. `PN02` Kiaracondong — `node/5298718924` (`-6.924750, 107.646277`)
  3. `PN03` Leles — `node/10312427697` (`-7.084442, 107.899761`)
  4. `PN04` Cibatu — `node/1229556924` (`-7.100024, 107.979436`)
  5. `PN05` Cipeundeuy — `node/1229557268` (`-7.093549, 108.100653`) — termasuk berhenti operasional ~10 menit untuk pemeriksaan rem.
  6. `PN06` Tasikmalaya — `node/1229612698` (`-7.322232, 108.223938`)
  7. `PN07` Ciamis — `node/1229613016` (`-7.329300, 108.356133`)
  8. `PN08` Banjar — `node/11290494430` (`-7.376233, 108.542335`)
- **Transfer nyata terverifikasi PostGIS (`<= 450 m`):**
  - `PN01` Bandung ↔ `bdg:ka:BD` Bandung (0 m), `bdg:whoosh:WF03` KA Feeder Whoosh (0 m), MJT Stasiun Bandung (197 m), MJT Stasiun Hall (200 m), MJT Stasiun Timur (287 m)
  - `PN02` Kiaracondong ↔ `bdg:ka:KAC` Kiaracondong (0 m)
  - `PN03` Leles ↔ `bdg:ka:GR03` Leles (0 m)
  - `PN04` Cibatu ↔ `bdg:ka:GR06` Cibatu (0 m)

## 3. BRT Trans Cirebon Koridor 2 (`TC-K2`, Kota Cirebon)
- **Wilayah DB:** `bandung_raya` (tampil menyatu di UI **Jabodetabek – Jawa Barat**)
- **Moda baru:** `trans_cirebon` (warna UI `#92400E`, rasio kontras 7,09:1 terhadap teks putih — WCAG AAA)
- **Sumber geospasial:** OpenStreetMap relasi resmi [`rel/19526732`](https://www.openstreetmap.org/relation/19526732) (*BRT Trans Cirebon Koridor 2: Terminal Harjamukti → Terminal Harjamukti*, lisensi ODbL 1.0).
- **Jumlah halte:** **44 halte unik** (setelah deduplikasi pasangan `stop` + `platform` per titik pemberhentian), meliputi Terminal Harjamukti, Pasar Harjamukti, Pertigaan Kopi Luhur, RS Medimas, Monumen Juang, CSB Mall, Grage Mall, PGC, SDN Kebon Baru, RS Pelabuhan, dan Keraton Kacirebonan dalam satu putaran satu arah (~24,2 km lurus).
- **Tarif (`JBR-TRANS-CIREBON`):** Flat umum **Rp5.000** (`fare_estimated: false`; tarif khusus pelajar Rp3.500), non-JakLingko dan tidak termasuk integrasi 120 menit Metro Jabar Trans.
- **Jam operasional:** `06:00–18:00 WIB` (estimasi headway ~20 menit).
- **Catatan transparansi:**
  1. Jalur resmi Koridor 2 pada OSM `rel/19526732` tidak melintasi Jl. Siliwangi / Stasiun Cirebon (Kejaksan); halte terdekat (`SDN Kebon Baru`) berjarak 861 m sehingga tidak dibuat transfer jalan kaki buatan.
  2. Dishub Kota Cirebon sempat menghentikan sementara layanan BRT Trans Cirebon Koridor 2 sejak 1 Januari 2026 dalam rangka penataan kelembagaan BLUD 2026; data tetap dimuat berdasarkan relasi peta resmi OSM `rel/19526732` dengan status `partial`.
