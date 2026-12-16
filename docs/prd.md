# PRD: Nusantra — Panduan Transportasi Umum Indonesia

Versi 0.4 · 6 Desember 2026 · Proyek portofolio, dikerjakan solo

## Riwayat Perubahan

| Versi | Tanggal | Ringkasan Perubahan |
| --- | --- | --- |
| 0.2 (draft) | 30 November 2026 | Spesifikasi awal MVP untuk KRL Bogor Line (24 stasiun) + TransJakarta GTFS, perencana rute gabungan, laporan komunitas, WebSocket, moderasi admin, dan PWA. |
| 0.3 | 3 Desember 2026 | Perluasan cakupan dari KRL Bogor Line + TransJakarta menjadi seluruh 6 lini KRL Jabodetabek + KA Bandara Basoetta, TransJakarta (31 rute GTFS + TransJabodetabek P11), MRT Jakarta Fase 1, LRT Jabodebek (Cibubur & Bekasi), dan LRT Jakarta (Fase 1A + 1B aktif). Pembaruan Non-Tujuan, tabel sumber data aktual (`data/*_sources.md`), penambahan tabel Status Implementasi FR-1..FR-19 berbasis bukti kode, Keterbatasan yang Diketahui, dan Backlog. |
| 0.3.1 | 5 Desember 2026 | Rebrand identitas publik dari "Transit Companion" menjadi **Nusantra** (visi panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek; pembaruan SEO, manifest PWA, ikon, UI, `/tentang`, dan README). |
| 0.4 | 7 Desember 2026 | Fondasi multi-wilayah (Fase A: tabel `regions`, `region_code`, data **Bandung Raya** via migrasi `014` & `017`, **Yogyakarta–Solo** via migrasi `018`), **Region Switcher UI (Fase B)** pada beranda & `/tentang`, perluasan Jabodetabek dengan mode **Bus Bodetabek** (`bus_bodetabek` via migrasi `019` & `026` termasuk **BisKita Trans Wibawa Mukti `WB-K1`** Rp4.300 Kab. Bekasi) & kereta lokal lanjutan **`ka_lokal` Jabodetabek** (`LM`, `PG`, `LW`, `SL` via migrasi `020`, `021`, `023`), penyambungan rel lintas wilayah **Jabodetabek ↔ Bandung Raya** (`CG` Purwakarta–Padalarang via migrasi `022`), penambahan moda **`whoosh`** (**Kereta Cepat Whoosh `WH`** & **KA Feeder Whoosh `WF`** via migrasi `024`), lanjutan **Commuter Line Garut Sisi Timur (`GR`)** Cicalengka–Cibatu–Garut (migrasi `025`), serta **Feeder MJT `FD1` & `FD2`** + aturan **integrasi gratis MJT 120 menit** (migrasi `026`). |

## 1. Ringkasan

**Nusantra** adalah web app ringan (PWA) dengan visi: *"Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek."*

**Cakupan saat ini:** 5 wilayah aktif angkutan darat yang **kini saling terhubung lintas Pulau Jawa** — **Jabodetabek** (**KRL Commuter Line + KA Bandara**, **TransJakarta**, **MRT Jakarta**, **LRT Jabodebek**, **LRT Jakarta**, **Bus Bodetabek** termasuk **BisKita Trans Wibawa Mukti `WB-K1`**, **KA Lokal lanjutan** `LM`/`PG`/`LW`/`SL`, serta **Kereta Cepat Whoosh `WH`** Halim & Karawang), **Bandung Raya & Jawa Barat** (**Commuter Line Bandung Raya**, **Commuter Line Garut** `CG`/`GR`, **KA Gunungjati/Cakrabuana `GJ`**, **KA Pangandaran `PN`**, **Metro Jabar Trans** K1–K6 + **Feeder `FD1`/`FD2`**, **Trans Metro Bandung `TMB-K1`–`K5`**, **BRT Trans Cirebon `TC-K2`**, **DAMRI Bandara Kertajati & Regional Jabar**, serta **Kereta Cepat Whoosh `WH`** & **KA Feeder Whoosh `WF`**), **Semarang Raya / Jawa Tengah** (**KA Joglosemarkerto `JM`** lingkar Jateng Purwokerto–Tegal–Pekalongan–Semarang–Solo Balapan, **KA Kaligung `KG`** Pantura Cirebon–Brebes–Tegal–Semarang Tawang via migrasi `031`, **Trans Semarang `TS-K1`/`K2`** & **BRT Trans Jateng Kedungsepur `TJG-K1`–`K3`** via migrasi `032`, serta **Trans Banyumas `TBM-K2`/`K3`** Purwokerto via migrasi `033`), dan **Yogyakarta–Solo** (**KRL Yogyakarta–Palur**, **KA Bandara YIA**, **Trans Jogja** 10 koridor utama, serta **Batik Solo Trans `BST-K1`–`K5`** via migrasi `033`), dan **Surabaya Raya / Jawa Timur** (**KA Sancaka `SC`**, **KA Ambarawa Ekspres `AE`**, **Commuter Line Penataran `PN`**, **KA Probowangi `PW`**, & **Commuter Line Jenggala `JG`** via migrasi `034`, serta **Suroboyo Bus** dan **Trans Jatim reguler K1–K3** via migrasi `035`) — dihubungkan melalui koridor rel lintas Pulau Jawa **KA Lodaya (`LD`, Bandung ↔ Solo Balapan)**, **KA Fajar Utama Solo (`FU`, Pasar Senen ↔ Solo Balapan)**, **KA Joglosemarkerto (`JM`)**, dan **KA Kaligung (`KG`)** sehingga pengguna dapat merencanakan perjalanan dari Merak / Jakarta / Bandung hingga Cirebon / Purwokerto / Tegal / Semarang / Yogyakarta / Solo / Surabaya / Malang / Banyuwangi dalam satu pencarian. Perjalanan ke wilayah di luar grup terhubung (mis. kota lain di Indonesia), moda laut, dan moda udara merupakan arah pengembangan (*akan datang*). Aplikasi membantu pengguna merencanakan rute gabungan antarmoda beserta estimasi tarif dan waktu tempuh, serta menampilkan laporan kondisi stasiun/halte dari sesama penumpang (kepadatan dan gangguan).

Produk ini dirancang agar tidak bergantung pada data real-time resmi dari operator. Kesan "real-time" datang dari laporan komunitas, sedangkan perencanaan rute memakai data jaringan statis di database sendiri.

Migrasi `036` menambah layanan Prameks, Batara Kresna, BIAS, Kedung Sepur, Dhoho, Supas, Blorasura, dan Pandanwangi ke moda kereta lokal. Perencana menggunakan jadwal dan pemberhentian per nomor KA, termasuk perpanjangan Prameks ke Kebumen dan Dhoho satu arah di koridor barat–selatan. Pada tahap migrasi tersebut jaringan mencakup 151 rute dan 3.110 titik aktif. [Sumber GAPEKA 2026](../data/java_local_rail_2026_sources.md)

Migrasi `037` menambah tujuh KA Ekonomi PSO lintas Jawa dengan jadwal lintas tengah malam, sambungan nomor KA tembus, dan tarif resmi berdasarkan jarak lintas. [Sumber KA Ekonomi PSO](../data/java_pso_rail_2026_sources.md)

Migrasi `038` menambah 11 layanan KA komersial utama lintas Jawa, termasuk cabang Cilacap, dengan 40 perjalanan reguler per nomor KA. Delapan perjalanan fakultatif dicatat tanpa ditampilkan sebagai keberangkatan harian. Tarif komersial tidak memiliki angka tetap lintas tanggal dan kelas, sehingga ditandai estimasi/belum tersedia. [Sumber KA komersial GAPEKA 2026](../data/java_executive_rail_2026_sources.md)

Migrasi `039` menambah 25 shape OSM untuk 14 rute/arah, dipakai oleh garis koridor latar dan potongan leg aktif pada peta. Arah lain tetap memakai koordinat halte. Planner memisahkan pergantian arah pada rute yang sama sebagai naik kendaraan baru. [Sumber shape dan rencana Batch 2](../data/route_shapes_sources.md)

Migrasi `040` menambah 41 shape OSM pada 24 rute, menjadi 66 arah pada 38 rute keseluruhan. Urutan halte Trans Jogja 1A yang tersisip di akhir relasi OSM dikoreksi memakai node OSM yang sama; shape 1A masih ditunda karena way relasinya bercabang/tidak berurutan. [Audit dan rencana Batch 3](../data/route_shapes_sources.md).

Migrasi `041` menambah 55 shape OSM pada 29 rute memakai penyambungan ujung `way` nyata, sehingga cakupan menjadi 121 arah pada 66 rute. Importer tetap menolak garis yang terputus, halte lebih dari 250 m, atau proyeksi halte yang mundur; rute loop dan cabang kompleks menunggu shape per varian/perjalanan. [Sumber dan batasan](../data/route_shapes_sources.md).

Migrasi `043` menambah 5 arah rel tervalidasi pada 3 rute dan migrasi `044` menambah dua arah feri, sehingga setelah Batch 6 migrasi `046` terdapat 148 arah pada 81 rute dengan shape OSM (enam arah baru KA Rajabasa, Kuala Stabas, Bukit Serelo, dan dua arah LRT Sumatera Selatan). Peta latar hanya menggambar geometri shape yang tersedia, satu arah per rute dan tanpa ruas identik yang berulang; rute tanpa shape tidak menampilkan garis lurus latar. Saat rute dipilih, latar meredup dan segmen perjalanan diberi stroke tegas dengan casing kontras. [Audit dan sumber](../data/route_shapes_sources.md).

Migrasi `035` menyediakan 20 moda di jaringan terpadu, termasuk Suroboyo Bus dua arah pada segmen Purabaya–Rajawali dan Trans Jatim K1–K3 pada arah yang terpetakan. Tarif umum kedua operator Rp5.000. Transfer rel–bus memakai ambang PostGIS 450 m dan transfer bus–bus 300 m. [Cakupan, tarif, dan keterbatasan data OSM](../data/surabaya_bus_sources.md)

## 2. Latar Belakang dan Masalah

- Informasi kepadatan gerbong atau halte dan gangguan jalur biasanya tersebar di media sosial dan grup chat, tidak terstruktur, dan cepat basi.
- Perencanaan rute gabungan antarmoda (misalnya KRL lanjut MRT, LRT, atau TransJakarta) memerlukan membuka beberapa aplikasi.
- Data real-time resmi tidak tersedia sebagai API publik yang stabil, sehingga solusi harus bekerja tanpa itu.

## 3. Tujuan dan Non-Tujuan

### Tujuan

1. Pengguna bisa mendapat saran rute gabungan lintas moda (KRL, TransJakarta, MRT, LRT) dari titik A ke B dalam waktu kurang dari 3 detik.
2. Pengguna bisa melapor kondisi stasiun/halte dalam kurang dari 15 detik (maksimal 3 ketukan).
3. Laporan yang tampil relevan dan tidak menyesatkan lewat sistem upvote, flag penyalahgunaan, dan masa kedaluwarsa otomatis.
4. Proyek selesai dan bisa didemokan secara end-to-end dengan dokumentasi dan pengujian otomatis.

### Non-Tujuan (di luar scope saat ini)

- Data posisi kendaraan live atau jadwal real-time resmi operator.
- Pembelian tiket atau pembayaran terintegrasi.
- Angkot / Mikrotrans non-koridor dan ojek online.
- Aplikasi native iOS/Android (cukup PWA).

*(Catatan historis v0.2: Pada draft awal MVP, MRT, LRT, dan lintas KRL di luar Bogor Line sempat diletakkan di luar scope agar MVP selesai cepat. Setelah MVP berjalan stabil, cakupan diperluas bertahap lewat migrasi `003`–`009` hingga mencakup seluruh lini KRL, KA Bandara, P11, MRT Jakarta, LRT Jabodebek, dan LRT Jakarta.)*

## 4. Target Pengguna

**Persona utama: komuter harian.** Mahasiswa atau pekerja yang naik KRL, MRT, LRT, dan/atau TransJakarta hampir tiap hari, membuka aplikasi lewat HP, ingin tahu kondisi sebelum berangkat atau saat di perjalanan.

**Persona sekunder: pengguna sesekali.** Orang yang jarang naik transportasi umum dan butuh panduan rute, titik transit, serta estimasi tarif.

## 5. User Stories

| ID | Sebagai | Saya ingin | Supaya |
| --- | --- | --- | --- |
| US-1 | Pengguna | memilih asal dan tujuan lalu melihat rute gabungan | tahu harus naik apa dan transit di mana |
| US-2 | Pengguna | melihat estimasi tarif dan waktu tempuh | bisa menyiapkan biaya dan waktu |
| US-3 | Pengguna | mencari stasiun/halte terdekat dari lokasi saya | cepat menemukan titik naik |
| US-4 | Pengguna | melapor kepadatan atau gangguan di stasiun/halte | membantu penumpang lain |
| US-5 | Pengguna | melihat laporan terbaru di stasiun/halte tertentu | memutuskan rute atau waktu berangkat |
| US-6 | Pengguna | memberi upvote pada laporan yang akurat | laporan yang benar naik ke atas |
| US-7 | Admin | menyembunyikan laporan spam atau tidak pantas | menjaga kualitas data |
| US-8 | Pengguna | membuka aplikasi dengan cepat dari layar utama HP | nyaman dipakai saat bergerak |

## 6. Kebutuhan Fungsional & Status Implementasi

### 6.1 Peta dan Pencarian Stasiun/Halte (Must)

- **FR-1:** Menampilkan peta dengan marker dan koridor stasiun KRL, MRT, LRT, dan halte TransJakarta.
- **FR-2:** Pencarian stasiun/halte berdasarkan nama (dan filter moda).
- **FR-3:** Tombol "terdekat dari saya" memakai geolocation browser (dengan izin pengguna).

### 6.2 Perencana Rute Gabungan (Must)

- **FR-4:** Pengguna memilih asal dan tujuan (stasiun/halte).
- **FR-5:** Sistem mencari rute berdasarkan graf jaringan: node = stasiun/halte, edge = perjalanan antar perhentian berurutan, ditambah edge transit antarmoda (jarak PostGIS & skybridge integrasi resmi).
- **FR-6:** Menampilkan hingga 3 alternatif rute, diurutkan menurut waktu tempuh, lengkap dengan langkah per langkah (naik di mana, turun di mana, pindah ke mana), termasuk opsi **Congestion-Aware Routing** (`avoid_disruptions`) untuk menghindari stasiun/halte transit yang sedang dilaporkan terganggu atau padat dari laporan komunitas live tanpa mengubah estimasi waktu tempuh nyata.
- **FR-7:** Estimasi waktu tempuh dihitung dari durasi antar perhentian (atau rata-rata per perhentian), ditambah waktu jalan kaki transit dan estimasi tunggu berbasis headway rata-rata. Label hasil sebagai "estimasi".
- **FR-8:** Estimasi tarif per operator: KRL progresif berbasis jarak (`KRL-REG`, terintegrasi antar lini KRL; KA Bandara tarif parsial terpisah), TransJakarta tarif flat (`TJ-REG` / `TJ-PAGI`), MRT Jakarta matriks antar-stasiun Pergub DKI 34/2019 (`MRT-REG`), LRT Jabodebek progresif dengan batas peak/off-peak (`LRT-JB-PEAK` / `LRT-JB-OFFPEAK`, terintegrasi di Cawang), dan LRT Jakarta tarif flat (`LRT-JKT`).

### 6.3 Laporan Komunitas (Must)

- **FR-9:** Formulir laporan cepat: pilih stasiun/halte, jenis laporan (kepadatan: lengang / ramai / penuh sesak; gangguan: keterlambatan / jalur terganggu / lainnya), catatan opsional maksimal 140 karakter.
- **FR-10:** Setiap laporan menyimpan timestamp dan ditampilkan sebagai "x menit lalu".
- **FR-11:** Laporan otomatis kedaluwarsa (disembunyikan dari tampilan utama) setelah jendela waktu tertentu, default 60 menit untuk kepadatan dan 3 jam untuk gangguan.
- **FR-12:** Upvote pada laporan (satu suara per pengguna per laporan). Laporan diurutkan berdasarkan kombinasi kebaruan dan jumlah upvote.
- **FR-13:** Ringkasan status per stasiun/halte, misalnya "Ramai · 3 laporan (30 mnt)".
- **FR-14:** Pembatasan laju (rate limit): maksimal 5 laporan per perangkat per jam (ditambah pembatasan per IP).

### 6.4 Pembaruan Langsung (Should)

- **FR-15:** Laporan baru muncul di halaman stasiun/halte yang sedang dibuka tanpa refresh, memakai WebSocket (fallback polling jika gagal).

### 6.5 Akun dan Moderasi (Should)

- **FR-16:** Pelaporan dan upvote bisa dilakukan sebagai tamu (identitas perangkat anonim) agar hambatan rendah. Login ditunda sampai setelah MVP.
- **FR-17:** Panel admin sederhana untuk menyembunyikan atau menghapus laporan, tombol "laporkan penyalahgunaan" pada setiap laporan, auto-hide saat mencapai ambang flag, dan log moderasi.

### 6.6 PWA (Should)

- **FR-18:** Dapat dipasang ke layar utama HP, memiliki manifest, ikon, dan cache untuk aset statis serta data jaringan statis.
- **FR-19:** Tampilan responsif mobile-first dengan dukungan dark mode.

### 6.7 Status Implementasi (FR-1 s.d. FR-19)

Hasil pemeriksaan kode per **3 Desember 2026**:

| ID | Ringkasan | Status | Bukti File & Catatan |
| --- | --- | --- | --- |
| FR-1 | Peta marker & koridor seluruh moda | **Selesai** | `apps/web/src/components/TransitMap.jsx`, `apps/api/src/routes/stops.js`, `apps/api/src/services/stop.service.js` |
| FR-2 | Pencarian stasiun/halte & filter moda | **Selesai** | `apps/api/src/services/stop.service.js` (`LOWER(s.name) LIKE`, filter `mode`), `apps/web/src/app/page.jsx`, `apps/web/src/components/StopAutocomplete.jsx` |
| FR-3 | Tombol "terdekat dari saya" (PostGIS + geolocation) | **Selesai** *(perlu uji manual izin GPS di perangkat nyata)* | `apps/api/src/routes/stops.js` (`/nearby`), `apps/api/src/services/stop.service.js` (`ST_DWithin`/`ST_Distance`), `apps/web/src/app/page.jsx` (`handleNearby`) |
| FR-4 | Pemilihan asal & tujuan | **Selesai** | `apps/web/src/components/StopAutocomplete.jsx`, `apps/web/src/app/page.jsx` |
| FR-5 | Routing berbasis graf & transfer antarmoda | **Selesai** | `apps/api/src/services/routing.js` (`fetchNetworkDataFromDb`, `runDijkstra`), `db/seeds/transfers_krl_tj.sql`, `db/migrations/003`–`009` |
| FR-6 | Hingga 3 alternatif rute langkah per langkah | **Selesai** | `apps/api/src/services/routing.js` (`planRoutes`), `apps/web/src/components/RouteTimeline.jsx` |
| FR-7 | Estimasi waktu tempuh + label "estimasi" | **Selesai** | `apps/api/src/services/routing.js` (`avg_headway_minutes / 2`, `est_minutes_from_prev`, `label: 'estimasi'`), `apps/web/src/components/RouteTimeline.jsx` |
| FR-8 | Estimasi tarif per moda/operator | **Selesai** | `apps/api/src/services/fare.service.js`, `apps/api/src/services/routing.js`, tabel `fares` (`db/seeds/krl_bogor_seed.sql`, `db/migrations/001`, `009`), `apps/api/tests/fare.test.js` |
| FR-9 | Formulir laporan cepat (<= 140 karakter) | **Selesai** | `apps/api/src/routes/reports.js`, `apps/api/src/services/report.service.js`, `packages/shared/src/index.js`, `apps/web/src/app/stops/[id]/page.jsx` |
| FR-10 | Timestamp & format "x menit lalu" | **Selesai** | `db/schema.sql` (`reports.created_at`), `apps/web/src/app/stops/[id]/page.jsx` (`formatTimeAgo`) |
| FR-11 | Kedaluwarsa otomatis (60 mnt / 3 jam) & cleanup | **Selesai** | `packages/shared/src/index.js` (`EXPIRY_MINUTES`), `db/schema.sql` (view `active_reports`), `apps/api/src/jobs/cleanup.job.js` |
| FR-12 | Upvote 1x/device + pengurutan gabungan | **Selesai** | `db/schema.sql` (`report_votes`), `apps/api/src/routes/reports.js` (`POST /:id/upvote`), `apps/api/src/services/stop.service.js` |
| FR-13 | Ringkasan status 30 menit terakhir per stasiun/halte | **Selesai** | `apps/api/src/services/stop.service.js` (`summary`, `live_status`), `apps/web/src/app/stops/[id]/page.jsx`, `apps/web/src/components/TransitMap.jsx` |
| FR-14 | Rate limit 5 laporan/device/jam (+ batas IP) | **Selesai** | `apps/api/src/services/report.service.js` (cek DB 1 jam), `apps/api/src/middleware/rateLimiters.js`, `apps/api/tests/rateLimit.test.js` |
| FR-15 | Pembaruan langsung WebSocket + fallback polling | **Selesai** | `apps/api/src/ws/index.js`, `apps/web/src/app/stops/[id]/page.jsx` (WS + polling 15 detik), `apps/web/src/app/page.jsx`, `apps/api/tests/wsHardening.test.js` |
| FR-16 | Pelaporan & upvote tamu (identitas perangkat anonim) | **Selesai** | `db/schema.sql` (`devices`), `apps/api/src/services/report.service.js`, `apps/api/src/utils/deviceCreationLimiter.js`, `apps/web/src/app/stops/[id]/page.jsx` (`localStorage` UUID) |
| FR-17 | Panel admin moderasi, tombol flag, auto-hide & log | **Selesai** | `apps/api/src/routes/reports.js`, `apps/api/src/middleware/requireAdmin.js`, `db/migrations/002_moderation_log.sql`, `apps/web/src/app/admin/page.jsx`, `apps/web/src/app/stops/[id]/page.jsx` |
| FR-18 | PWA manifest, ikon, & cache offline | **Sebagian** *(perlu uji manual instalasi di HP HTTPS)* | `apps/web/public/manifest.json`, `apps/web/public/icon.svg`, `apps/web/public/sw.js`, `apps/web/src/components/PwaRegister.jsx`, `apps/web/src/components/OfflineBanner.jsx`. Catatan: `manifest.json` masih memuat nama/deskripsi lama `(KRL & TransJakarta)`. |
| FR-19 | Responsif mobile-first & dukungan dark mode | **Sebagian** | Responsif mobile-first dan target ketuk >= 44 px sudah diimplementasikan (`apps/web/src/app/page.jsx`, `stops/[id]/page.jsx`). Namun **dark mode belum menyeluruh**: `apps/web/tailwind.config.js` memakai `darkMode: 'media'`, tetapi kelas `dark:` hanya terdapat di `apps/web/src/components/OfflineBanner.jsx`; halaman utama, peta, detail stasiun, dan panel admin masih memakai tema terang tetap tanpa toggle dark mode. |

## 7. Data

| Data | Sumber | Pengelolaan & File Sumber |
| --- | --- | --- |
| Halte, rute, urutan TransJakarta (seed dasar) | Dataset GTFS TransJakarta (TUMI Data Hub, diperbarui April 2024): **31 rute** & **519 halte** (cakupan sebagian) | Impor via `db/scripts/import_gtfs_tj.py` ke `db/seeds/tj_gtfs_seed.sql` |
| Rute TransJabodetabek `P11` (Bogor – Blok M) | GTFS resmi PT Transportasi Jakarta (`gtfs.transjakarta.co.id`, arsip 20 Nov 2026) | Migrasi `db/migrations/003_add_tj_p11_route.sql`; catatan di `data/p11_sources.md` |
| KRL Bogor Line (24 stasiun utama) | Wikipedia (`KAI Commuter Bogor Line`) + koordinat OSM Nominatim | Impor dari `data/stasiun_bogor_line.xlsx` via `db/scripts/import_krl_excel.py` ke `db/seeds/krl_bogor_seed.sql` |
| KRL Cikarang, Rangkasbitung, Tangerang, Cabang Nambo, Pink Line & KA Bandara Basoetta | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, koordinat OSM Nominatim & Wikidata `P625` (diverifikasi 3 Desember 2026) | Migrasi idempoten `004`–`008`; catatan lengkap di `data/blue_line_sources.md`, `data/green_line_sources.md`, `data/brown_line_sources.md`, `data/nambo_branch_sources.md`, `data/pink_basoetta_sources.md` |
| MRT Jakarta Fase 1, LRT Jabodebek (Cibubur & Bekasi), & LRT Jakarta (Fase 1A + 1B aktif) | PT MRT Jakarta (Pergub DKI 34/2019), PT KAI LRT Jabodebek, PT LRT Jakarta, OSM Nominatim & Wikidata `P625` (diverifikasi 3 Desember 2026) | Migrasi idempoten `db/migrations/009_add_mrt_and_lrt.sql`; catatan di `data/mrt_lrt_sources.md` |
| KA Lokal Jabodetabek: Commuter Line Merak (`LM`), KA Pangrango (`PG`), Commuter Line Walahar (`LW`), & KA Siliwangi (`SL`) | KAI Commuter & PT KAI (Gapeka 2026), koordinat OSM Nominatim ODbL 1.0 (diverifikasi 6 Desember 2026) | Migrasi idempoten `db/migrations/020_add_ka_lokal_jabodetabek.sql`, `021_add_ka_lokal_walahar.sql`, & `023_add_ka_siliwangi.sql`; catatan lengkap di `data/ka_lokal_jabodetabek_sources.md` |
| Penghubung Rel Lintas Wilayah Jabodetabek ↔ Bandung Raya (`CG`: Purwakarta–Padalarang) & Sisi Timur Garut (`GR`: Cicalengka–Cibatu–Garut) | KAI Commuter Wilayah 2 Bandung (Gapeka 2026), koordinat OSM Nominatim & Overpass ODbL 1.0 (diverifikasi 6 Desember 2026) | Migrasi idempoten `db/migrations/022_add_purwakarta_padalarang_link.sql` & `025_add_garut_east_line.sql`; catatan lengkap di `data/bandung_raya_sources.md` |
| Kereta Cepat Whoosh (`WH`) & KA Feeder Whoosh (`WF`) | PT KCIC (Whoosh), PT KAI Daop 2 Bandung, koordinat OSM Nominatim ODbL 1.0 (diverifikasi 6 Desember 2026) | Migrasi idempoten `db/migrations/024_add_whoosh_and_feeder.sql`; catatan lengkap di `data/whoosh_sources.md` |
| BisKita Trans Wibawa Mukti (`WB-K1`, Kab. Bekasi) & Feeder Metro Jabar Trans (`FD1`, `FD2`, Bandung Raya) | Dishub Kab. Bekasi, Dishub Prov. Jabar / MJT (integrasi 120 menit Rp0), koordinat & relasi OSM Overpass ODbL 1.0 (diverifikasi 7 Desember 2026) | Migrasi idempoten `db/migrations/026_add_wb1_and_mjt_feeders.sql`; catatan lengkap di `data/bodetabek_bus_sources.md` & `data/bandung_raya_sources.md` |
| Ekspansi Jabar Pantura & Priangan Timur: KA Gunungjati / Cakrabuana (`GJ`), KA Pangandaran (`PN`), & BRT Trans Cirebon (`TC-K2`) | PT KAI (Access by KAI), Dishub Kota Cirebon, koordinat & relasi `rel/19526732` OSM Overpass/Nominatim ODbL 1.0 (diverifikasi 7 Desember 2026) | Migrasi idempoten `db/migrations/027_add_jabar_pantura_priangan.sql`; catatan lengkap di `data/jabar_pantura_priangan_sources.md` |
| DAMRI Bandara Kertajati (BIJB, Majalengka): `DM-BDG`, `DM-CRB`, `DM-KNG`, `DM-IDM` | Perum DAMRI (DAMRI Apps), BIJB Kertajati, koordinat OSM Overpass/Nominatim ODbL 1.0 (diverifikasi 7 Desember 2026) | Migrasi idempoten `db/migrations/028_add_damri_kertajati.sql`; catatan lengkap di `data/damri_kertajati_sources.md` |
| DAMRI Regional Jabar (`DM-PND` Banjar–Pangandaran, `DM-SMD` Bandung–Sumedang) & Trans Metro Bandung (`TMB-K1`–`TMB-K5`) | Perum DAMRI (DAMRI Apps), Dishub Kota Bandung (UPT Angkutan / TMB, tarif Rp3.000 QRIS non-MJT 120 mnt), koordinat & 10 relasi OSM Overpass/Nominatim ODbL 1.0 (diverifikasi 7 Desember 2026) | Migrasi idempoten `db/migrations/029_add_pangandaran_sumedang_tmb.sql`; catatan lengkap di `data/jabar_expansion_sources.md` & `data/bandung_raya_sources.md` |
| Penghubung Lintas Pulau Jawa: **KA Lodaya (`LD`, Bandung–Solo Balapan)** & **KA Fajar Utama Solo (`FU`, Pasar Senen–Solo Balapan)** | PT KAI (Gapeka 2025 / Access by KAI; tarif acuan `LD` Rp270.000 & `FU` Rp370.000, `fare_estimated: true`), koordinat OSM Nominatim/Overpass ODbL 1.0 (diverifikasi 7 Desember 2026) | Migrasi idempoten `db/migrations/030_connect_java_diy_solo.sql`; catatan lengkap di `data/java_intercity_sources.md` |
| Titik transit antarmoda | Perhitungan jarak PostGIS (`ST_DWithin <= 450 m`) + pengecualian khusus JPM Dukuh Atas; transfer LRT Manggarai ditunda | `db/seeds/transfers_krl_tj.sql`, migrasi `003`–`009`, koreksi `060` |
| Tarif & headway rata-rata | Publikasi resmi operator, Pemkot/Dishub Bodetabek/Bandung/DIY, & Pergub DKI Jakarta No. 34/2019 | Tabel `fares` di database (`data/bodetabek_bus_sources.md`, `data/bandung_raya_sources.md`, `data/diy_solo_sources.md`) + matriks resmi MRT, tarif parsial KA Bandara, & tarif per operator `bus_bodetabek` (termasuk Rp0 Trans Depok per Des 2026) di kode (`fare.service.js`, `legFares.js`) |
| Laporan kepadatan, gangguan, & moderasi | Pengguna & admin | Disimpan di tabel `devices`, `reports`, `report_votes`, `moderation_log` |

**Catatan lisensi & atribusi:**
- Dataset GTFS TransJakarta TUMI tidak mencantumkan lisensi eksplisit; dipakai terbatas untuk proyek portofolio non-komersial dengan atribusi sumber di README dan tanpa mengklaim kepemilikan data.
- Data geografis dan tile peta memakai OpenStreetMap (`© OpenStreetMap contributors`, ODbL) serta koordinat pembanding Wikidata (`CC0`).
- Verifikasi ulang ketersediaan, lisensi, dan akurasi tarif/jadwal sebelum rilis publik skala luas.

## 8. Kebutuhan Non-Fungsional

- **Performa:** hasil rute tampil kurang dari 3 detik; halaman awal ringan dengan data jaringan lokal di database sendiri.
- **Ketahanan:** aplikasi tetap berfungsi tanpa API transit pihak ketiga karena seluruh graf jaringan berada di PostgreSQL + PostGIS sendiri.
- **Keamanan dan privasi:** lokasi pengguna hanya dipakai di sisi klien untuk mencari terdekat dan tidak disimpan; identitas tamu berupa UUID acak; validasi input laporan; rate limit berbasis device & IP; autentikasi admin berbasis header `X-Admin-Key` dengan validasi ketat di production.
- **Aksesibilitas:** kontras warna memadai, ukuran target ketuk minimal 44 px, label ARIA jelas untuk pembaca layar.
- **Kompatibilitas:** browser modern di Android, iOS, dan desktop.
- **Pemeliharaan:** skrip pemuatan DB terpadu (`db/scripts/load-all.sh`), migrasi SQL idempoten, dan pengujian otomatis unit + integrasi DB (Vitest + Supertest).

## 9. Arsitektur dan Tech Stack

- **Frontend:** Next.js 15 (App Router, PWA), Tailwind CSS, Leaflet dengan tile OpenStreetMap.
- **Backend:** Express 4 REST API, WebSocket (`ws`) untuk pembaruan laporan langsung, Vitest + Supertest.
- **Shared Package:** `packages/shared` (`@transit/shared`) untuk konstanta mode, kategori, severity, dan TTL kedaluwarsa.
- **Database:** PostgreSQL 16 + PostGIS 3.4 (container `transit-db`), diinisialisasi oleh `db/scripts/load-all.sh`.
- **Routing:** algoritma Dijkstra di backend (`apps/api/src/services/routing/`) menghitung waktu tunggu dari jadwal per nomor KA untuk lima belas layanan GAPEKA 2026 dan dari headway untuk layanan berbasis jendela, penalti edge untuk menghasilkan hingga 3 rute alternatif, serta opsi *Congestion-Aware Routing* (`avoid_disruptions=true`) yang memuat penalti prioritas virtual segar dari `active_reports` untuk menghindari stasiun transit yang terdampak gangguan/kepadatan.

Tabel inti: `stops`, `routes`, `route_stops`, `transfers`, `fares`, `devices`, `reports`, `report_votes`, `moderation_log`, serta view `active_reports`.

## 10. Keterbatasan yang Diketahui

1. **Cakupan TransJakarta bersifat sebagian:** seed GTFS (`db/seeds/tj_gtfs_seed.sql`) hanya berisi **31 rute** dan **519 halte** (ditambah `P11` dan 9 halte baru di migrasi `003` -> total 32 rute & 528 halte). Banyak koridor pengumpan, rute non-BRT, dan Mikrotrans belum tercakup.
2. **Estimasi waktu berbasis headway & rata-rata:** durasi tunggu dihitung `avg_headway_minutes / 2` dan durasi perjalanan memakai rata-rata antar perhentian/segmen statis, tidak mencerminkan kemacetan jalan raya atau perubahan jadwal dinamis.
3. **Jarak estimasi PostGIS & verifikasi tarif berkala:** beberapa lintas (KRL non-Bogor utama, LRT Jabodebek) memakai jarak antar stasiun yang dihitung lewat PostGIS dari koordinat stasiun sehingga ditandai `fare_estimated: true`. Seluruh aturan tarif & daftar stasiun aktif perlu dicek ulang secara berkala (tarif integrasi JakLingko maks Rp10.000 untuk kombinasi minimal 2 moda TransJakarta BRT + MRT Jakarta + LRT Jakarta dalam batas 180 menit kini sudah dimodelkan di `fare.service.js` & `routing.js`; moda non-eligible seperti KRL, KA Bandara, LRT Jabodebek, dan TransJabodetabek P11 tetap dihitung terpisah).
4. **Rate limiter in-memory:** `express-rate-limit` (`apps/api/src/middleware/rateLimiters.js`) dan `deviceCreationLimiter.js` memakai penyimpanan memori proses tunggal; jika backend di-scale ke lebih dari satu instance, batas per IP tidak dibagi antar instance tanpa store terpusat (mis. Redis).
5. **Segmen/stasiun belum didukung per 16 Desember 2026:** MRT Jakarta Fase 2A (Bundaran HI – Kota), seluruh LRT Jakarta Fase 1B (operasi komersial belum terverifikasi), serta pola terbatas KA Bandara Bogor–SHIA (3 perjalanan/hari). Migrasi `060` mempertahankan routing LRT Jakarta Fase 1A dan pencarian tiga lokasi infrastruktur Fase 1B, tanpa boarding atau transfer ke segmen yang ditunda.
6. **Dark mode belum penuh (FR-19):** baru diterapkan pada `OfflineBanner.jsx`, belum pada halaman utama, peta, detail stasiun, maupun panel admin.

## 11. Metrik Keberhasilan

Karena ini proyek portofolio, metrik dibagi menjadi dua jenis.

**Metrik produk (jika diuji ke pengguna nyata):**

- Persentase pencarian rute yang menghasilkan minimal 1 hasil: target di atas 90% untuk pasangan perhentian di dalam cakupan.
- Waktu rata-rata membuat laporan: di bawah 15 detik.
- Jumlah laporan per hari dan rasio upvote terhadap laporan sebagai indikator keterlibatan.

**Metrik proyek:**

- MVP live dengan URL publik dan README yang akurat.
- Setidaknya 5-10 orang teman mencoba dan memberi masukan.
- Studi kasus singkat di portofolio (masalah, keputusan desain, hasil).

## 12. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Data jadwal/stasiun berubah (Gapeka, pembukaan stasiun baru) | Rute atau stasiun usang | Setiap perubahan lewat migrasi SQL idempoten + dokumentasi tanggal verifikasi di `data/*_sources.md` |
| Lisensi data GTFS tidak jelas | Masalah penggunaan | Atribusi, hanya non-komersial, cek ulang sebelum rilis publik |
| Data GTFS usang atau parsial | Rute bus tidak lengkap | Catat eksplisit di keterbatasan, tambahkan rute prioritas lewat migrasi baru |
| Laporan spam atau palsu | Kepercayaan turun | Rate limit (device & IP), upvote, kedaluwarsa otomatis, auto-hide flag, moderasi admin + audit log |
| Sedikit pengguna sehingga sedikit laporan | Fitur terlihat kosong | Undang kelompok kecil (komunitas kampus/komuter) untuk uji coba |
| Estimasi waktu/tarif tidak akurat | Pengguna salah paham | Label "estimasi" & "perkiraan", tampilkan asumsi, jangan klaim real-time |

## 13. Keputusan Historis & Pertanyaan Terbuka

1. **Lintas KRL & ekspansi moda (terjawab):** MVP dimulai dari Bogor Line (v0.2), kemudian diperluas bertahap ke seluruh 6 lini KRL + KA Bandara, TransJabodetabek P11, MRT Jakarta Fase 1, LRT Jabodebek, dan LRT Jakarta (v0.3).
2. **Identitas pengguna (terjawab untuk fase saat ini):** tamu saja tanpa login menggunakan UUID perangkat anonim di `localStorage` + tabel `devices`.
3. **Masa kedaluwarsa laporan (masih terbuka untuk validasi pengguna):** default 60 menit (kepadatan) dan 180 menit (gangguan); perlu dievaluasi setelah dipakai komuter nyata.
4. **Lisensi data TransJakarta (masih terbuka sebelum rilis luas):** perlu konfirmasi ulang lisensi/izin penggunaan jika aplikasi melampaui proyek portofolio non-komersial.

## 14. Backlog & Peta Jalan Multi-Wilayah

Status ekspansi multi-wilayah:
- **Fase A — Fondasi Multi-Wilayah & Data Regional:** **Selesai** (`db/migrations/014_add_regions.sql`, `017_add_bandung_raya.sql`, `018_add_diy_solo.sql`, `GET /api/regions`, isolasi graf/cache/tarif per wilayah, `data/bandung_raya_sources.md`, dan `data/diy_solo_sources.md`).
- **Fase B — Region Switcher UI → Jaringan Terpadu:** **Selesai, lalu digantikan** — `RegionSwitcher`/`useRegion` dihapus dan seluruh UI kini memakai `useUnifiedNetwork` (5 wilayah Pulau Jawa, 2.913 perhentian, `fitBounds` seluruh Pulau Jawa, tanpa `?region=`), dengan filter moda dinamis gabungan, penanganan tarif `null`/"Tarif belum tersedia", dan statistik agregat `/tentang` tetap dipertahankan.
- **Fase C — Kota Tambahan & Perjalanan Antarkota:** *Berjalan bertahap* (**Jawa Tengah & Solo–Banyumas** telah aktif via migrasi `031` (`JM` & `KG`), `032` (**Trans Semarang K1–K2** & **BRT Trans Jateng Kedungsepur K1–K3**), `033` (**Batik Solo Trans BST K1–K5** & **Trans Banyumas Purwokerto K2–K3**), dan `034` (**Surabaya Raya**: KA Sancaka `SC`, Ambarawa Ekspres `AE`, Penataran `PN`, Probowangi `PW`, & Jenggala `JG`), dan `035` (**Suroboyo Bus** serta **Trans Jatim reguler K1–K3**); berikutnya ekspansi koridor yang belum tersedia di OSM, Makassar, serta moda laut dan udara).

Item backlog lanjutan lainnya:

- Penerapan penuh **dark mode** di seluruh halaman & peta (menyelesaikan FR-19) serta pembaruan teks `apps/web/public/manifest.json`.
- Perluasan cakupan koridor & rute pengumpan TransJakarta dari arsip GTFS terbaru.
- Aktivasi stasiun/segmen mendatang saat resmi melayani penumpang: LRT Jakarta **Matraman** & **Proklamasi**, serta **MRT Jakarta Fase 2A** (Thamrin – Monas – Kota).
- ~~Opsional: dukungan perhitungan tarif integrasi JakLingko (cap Rp10.000 untuk kombinasi TJ + MRT + LRT Jakarta).~~ **(Selesai diimplementasikan pada `fare.service.js`, `routing.js`, `RouteTimeline.jsx`, dan `SummaryCard.jsx`.)**
- Store terpusat (mis. Redis) untuk rate limiter jika backend dijalankan multi-instance.
- Rute favorit tersimpan & notifikasi push untuk gangguan di lintas favorit.
- Impor otomatis berkala dari sumber data terbuka.

## 15. Lampiran: Definisi Selesai (Definition of Done)

- Semua fitur Must (6.1, 6.2, 6.3) berfungsi di HP dan desktop.
- Seluruh suite tes otomatis (unit + integrasi PostgreSQL/PostGIS) dan build frontend lulus di CI.
- README & PRD mencerminkan cakupan data, sumber, atribusi, dan keterbatasan yang sebenarnya.
- Tidak ada kunci rahasia di repositori; input pengguna divalidasi.

## Cakupan Bali (042) dan Sumatra Selatan (045)

Nusantra mencari dan memetakan 170 rute serta 3.513 titik aktif di tujuh region Jawa, Bali, dan Sumatra dengan 24 moda. Bali/Sarbagita menyumbang 7 rute dan 298 titik; Trans Metro Dewata K1–K5, Trans Sarbagita TS1, serta bus Gilimanuk–Mengwi–Ubung mengikuti titik OSM yang tersedia. Tarif TMD Rp4.400, TS1 Rp0 selama program gratis wajib tap kartu, dan transfer terintegrasi 180 menit. Feri Ketapang–Gilimanuk menghubungkan Jawa dan Bali dengan dua arah shape OSM; tarif feri dan bus antarkota merupakan estimasi. Sumatera Bagian Selatan menyumbang 6 rute dan 56 titik: KA Ekspres Rajabasa, Kuala Stabas, dan Bukit Serelo (tarif PSO Rp30.000–Rp32.000), feri Merak–Bakauheni, DAMRI Bakauheni–Tanjung Karang, serta LRT Sumatera Selatan DJKA–Bandara SMB II (Rp5.000/Rp10.000); tarif feri/DAMRI serta sebagian jadwal masih estimasi. Waktu keberangkatan dan kedatangan mengikuti WIB (`Asia/Jakarta`) atau WITA (`Asia/Makassar`) sesuai lokasi. [Sumber Bali](../data/bali_transit_sources.md), [feri/bus](../data/java_bali_ferry_sources.md), [Sumatra Selatan](../data/sumatra_sunda_strait_sources.md), dan [LRT Sumsel](../data/sumbagsel_urban_sources.md).


Migrasi 047 menambah Sumatera Barat (empat rute/varian KA, 20 stasiun) dan Riau (TMP K1 satu arah, 27 halte), masing-masing terisolasi dari grup Jawa-Sumbagsel-Bali. Cakupan global menjadi 9 region aktif, 170 rute, 3.513 stop aktif, 25 moda, 148 shape pada 81 rute, dan 1.782 transfer. Pencarian terpadu memakai kesembilan region tanpa RegionSwitcher; routing menolak pasangan region yang belum terhubung. Sebanyak 28 perjalanan KA memakai `route_trip_stops`, bukan headway rekaan. Tarif Sumbar hanya berlaku pada pasangan terverifikasi; lihat [sumber Sumbar/Riau](../data/sumbar_riau_sources.md).
