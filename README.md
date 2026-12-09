# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](.nvmrc)

Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.

> **Cakupan saat ini (per 2026-12-09):** **Jaringan pencarian Jawa dan Bali** (**Merak → Jakarta → Bandung → Cirebon/Banjar → Pangandaran → Purwokerto/Kroya/Cilacap → Semarang/Tegal → Yogyakarta → Solo/Palur → Surabaya → Malang/Banyuwangi/Mojokerto**) dalam **satu pencarian** — menyatukan **6 wilayah teknis aktif** (`jabodetabek`, `bandung_raya`, `semarang_raya`, `diy_solo`, `surabaya_raya`, `bali`) **tanpa pemilih wilayah** (**157 rute aktif**, **3.404 perhentian**, **1.775 tautan transfer**, **22 moda aktif**). Koneksi antarpulau, udara, laut, dan kota/provinsi Indonesia lainnya tetap menjadi arah pengembangan (*akan datang*).

| Wilayah Jaringan (`region`) | Rute Aktif | Perhentian | Transfer | Moda Aktif |
| --- | ---: | ---: | ---: | --- |
| **Jabodetabek – Jawa Barat** (`jabodetabek` + `bandung_raya`) | **106** | **1.771** | **1.154** | **11 moda:** KRL (`8`/`85`), TransJakarta (`32`/`528`), MRT (`1`/`13`), LRT (`3`/`27`), Bus Bodetabek (`12`/`317`), KA Lokal & Lintas Jawa (`27` rute, termasuk 11 layanan komersial GAPEKA 2026), Whoosh & Feeder (`3`/`7`), MJT & Feeder (`8`/`396`), TMB (`5`/`223`), BRT Trans Cirebon (`1`/`44`), DAMRI Kertajati & Regional Jabar (`6`/`8`) |
| **Yogyakarta–Solo** (`diy_solo`) | **20** | **696** | **210** | **5 moda** termasuk KA Lokal Prameks, Batara Kresna, dan BIAS |
| **Semarang Raya** (`semarang_raya`) | **10** | **449** | **134** | **4 moda:** KA Lokal termasuk Kedung Sepur dan cabang Cilacap, Trans Semarang, Trans Jateng, dan Trans Banyumas |
| **Surabaya Raya / Jawa Timur** (`surabaya_raya`) | **15** | **194** | **20** | **3 moda:** KA Lokal termasuk Dhoho, Supas, Blorasura, dan Pandanwangi, Suroboyo Bus, serta Trans Jatim |
| **Transfer antarkelompok wilayah** | — | — | **59** | Tautan lintas wilayah selain Jabodetabek–Jawa Barat, yang dihitung bersama pada baris pertama |
| **Bali / Sarbagita** (`bali`) | **6** | **294** | **198** | **2 moda:** Trans Metro Dewata K1–K5 dan Trans Sarbagita TS1 |
| **Total (Jawa + Bali)** | **157** | **3.404** | **1.775** | **22 moda**, **176 jendela layanan**, **85 entri `data_sources`** |

## Tampilan Aplikasi

| Desktop (1280×800) | Mobile (390×844) |
| :---: | :---: |
| ![Peta utama Nusantra desktop tema terang dengan jaringan terhubung lintas Pulau Jawa, 11 filter moda, dan toggle Hindari gangguan/padat](docs/screenshots/desktop-map-light.webp) | ![Tampilan mobile Yogyakarta–Solo yang terhubung ke Jabodetabek dan Jawa Barat](docs/screenshots/mobile-diy-solo.webp) |
| ![Peta utama Nusantra desktop tema gelap dengan koridor Merak hingga Solo](docs/screenshots/desktop-map-dark.webp) | ![Hasil rute Bogor ke Bundaran HI pada mobile tema gelap pukul 07:30 WIB dengan toggle Hindari gangguan/padat](docs/screenshots/mobile-route-dark.webp) |
| ![Rute lintas Pulau Jawa Manggarai ke Yogyakarta via KRL dan KA Fajar Utama Solo pukul 08:00 WIB](docs/screenshots/desktop-cross-java-yogya.webp) | ![Halaman detail Stasiun Manggarai di mobile menampilkan laporan komunitas demo](docs/screenshots/mobile-stop-detail-demo.webp) |
| ![Rute lintas wilayah Manggarai ke Bandung membandingkan Whoosh dan jalur hemat](docs/screenshots/desktop-jakarta-bandung-whoosh.webp) | ![Formulir lapor kondisi ReportSheet maksimal 3 ketukan di mobile](docs/screenshots/mobile-report-sheet.webp) |
| ![Hasil pencarian rute Bogor ke Bundaran HI Bank DKI di desktop pukul 07:30 WIB](docs/screenshots/desktop-route-bogor-hi.webp) | ![Peta dan hasil rute Bandung Raya dengan integrasi gratis 120 menit MJT](docs/screenshots/desktop-bandung-raya.webp) |

<details>
<summary>Lihat tangkapan layar halaman /tentang (atribusi & cakupan live otomatis dari API)</summary>

![Halaman Tentang Nusantra di desktop menampilkan statistik live, cakupan lini, dan sumber data otomatis](docs/screenshots/desktop-about.webp)

</details>

## Fitur

- **Jaringan Terpadu Pulau Jawa (`034`):** satu graf konektivitas 5 wilayah (`jabodetabek` + `bandung_raya` + `semarang_raya` + `diy_solo` + `surabaya_raya`) menghubungkan **Merak → Jakarta → Bandung → Cirebon/Banjar → Pangandaran → Purwokerto/Kroya/Cilacap → Semarang/Tegal → Yogyakarta → Solo/Palur → Surabaya → Malang/Banyuwangi/Mojokerto** melalui KA lokal, PSO, dan komersial lintas Jawa. Pemilih wilayah dihapus total: peta, pencarian, autocomplete, dan routing memakai satu jaringan 3.110 perhentian dengan `fitBounds` seluruh Pulau Jawa saat awal.
- **KA Ekonomi PSO lintas Jawa (`037`).** Airlangga, Sri Tanjung, Kahuripan, Bengawan, Serayu, Kutojaya Selatan, dan Tawang Alun memakai jadwal per KA dan tarif berjenjang jarak. [Sumber PSO GAPEKA 2026](data/java_pso_rail_2026_sources.md)
- **KA komersial utama lintas Jawa (`038`).** Parahyangan, Purwojaya, Taksaka, Argo Lawu, Argo Bromo Anggrek, Argo Semeru, Argo Wilis, Harina, Gajayana, Malabar, dan Blambangan Ekspres memakai 40 perjalanan reguler GAPEKA 2026. Tarif dinamis belum tersedia sebagai angka tetap; cek Access by KAI. [Sumber KA komersial](data/java_executive_rail_2026_sources.md)
- **Geometri jalur nyata (`039`–`041`).** Peta mengikuti rel/jalan OpenStreetMap pada 66 rute dan 121 arah terverifikasi; planner memotong shape pada titik naik–turun, sementara arah yang belum memiliki shape tetap memakai urutan halte. Migrasi `040` mengoreksi urutan halte Trans Jogja 1A; `041` menyambung `way` OSM asli yang belum urut. [Sumber geometri dan batasan](data/route_shapes_sources.md)
- ***Congestion-Aware Routing* (`avoid_disruptions`):** toggle aksesibel **"Hindari gangguan/padat"** di `RoutePlanner` (tersinkronisasi `?avoid_disruptions=1` dan `&avoid_disruptions=true`) memuat penalti prioritas virtual segar dari `active_reports` di luar cache graf 5 menit, memprioritaskan jalur alternatif menghindari stasiun transit yang terdampak gangguan/kepadatan **tanpa mengubah estimasi waktu tempuh nyata (`total_est_minutes`)**, lengkap dengan banner info stasiun yang berhasil dihindari.
- **Pencarian *Server-Side* 3-Tier (`GET /api/stops?q=`):** `StopAutocomplete` memakai pencarian *server-side* ter-debounce (200 ms) dengan peringkat 3-tier (*exact* → *prefix* → *contains*, termasuk kode stasiun), pengaman *race-condition* (`AbortController` + sequence ID), pencarian lintas 6 wilayah Jawa dan Bali, serta fallback mulus ke cache lokal saat offline.
- **Perencana rute multimoda lintas wilayah:** hingga 3 alternatif dengan 22 moda aktif, termasuk Whoosh + KA Feeder, baseline non-Whoosh pada **Termurah**, **Trans Metro Bandung (`TMB-K1`–`K5`, Rp3.000 QRIS)**, **DAMRI Regional Jabar (`DM-PND` Banjar–Pangandaran Rp80.000 & `DM-SMD` Bandung–Sumedang Rp40.000)**, **DAMRI BIJB Kertajati**, **BRT Trans Cirebon**, **MJT K1–K6 + Feeder `FD1`/`FD2`**, **Bus Bodetabek** (termasuk **BisKita Trans Wibawa Mukti `WB-K1`** Rp4.300), serta **KA Lokal & Lintas Jawa** termasuk koridor Jawa Timur.
- **Estimasi tarif per operator, Rp0 gratis, & Tarif Integrasi JakLingko:** menghitung tarif akurat per operator di tiap wilayah — termasuk 6 operator terpisah di dalam mode `bus_bodetabek` (**Bus Tayo** Rp2.000, **BisKita Trans Depok** Rp0 gratis valid per Des 2026, **BisKita Trans Bekasi Patriot** Rp6.000, **Trans Beken** Rp4.500, **BisKita Trans Wibawa Mukti** Rp4.300, **BisKita Trans Pakuan** Rp4.000 — semuanya non-JakLingko), isolasi **TMB** & **DAMRI** dari integrasi gratis 120 menit MJT, isolasi tarif estimasi **KA Lodaya** (`JAVA-KA-LODAYA`), **KA Fajar Utama Solo** (`JAVA-KA-FAJAR-UTAMA`), **KA Sancaka** (`JTG-KA-SANCAKA`), **Ambarawa Ekspres** (`JTG-KA-AMBARAWA`), dan **Probowangi** (`JTG-KA-PROBOWANGI`), penanganan aman tarif `null` (`"Tarif belum tersedia"`), serta **Tarif Integrasi JakLingko** (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir untuk kombinasi `>= 2` moda TJ BRT/MRT/LRT Jakarta).
- **Jam operasional & pilih jam berangkat (WIB/WITA):** 176 jendela untuk 157 rute. Dua puluh enam layanan GAPEKA 2026 memakai pemberhentian per nomor KA dan waktu tunggu dari jadwal. [Data GAPEKA 2026](data/java_local_rail_2026_sources.md)
- **Laporan komunitas real-time:** kirim status kepadatan/gangguan tanpa login (`<= 3` ketukan), siaran langsung via WebSocket `/ws`, kedaluwarsa otomatis (60 mnt / 180 mnt), upvote, konfirmasi `"Sudah normal"`, batal 30 detik, auto-hide flag, dan panel moderasi `/admin` dengan audit log.
- **PWA offline-aware & mode gelap:** banner status offline tanpa menyajikan status kepadatan basi, Service Worker terikat ID build dengan toast pembaruan ramah (`"Versi baru tersedia"`), serta tema terang/gelap/sistem tanpa FOUC.
- **Aksesibilitas & pengujian otomatis:** **275 tes API** (39 file Vitest/Supertest, termasuk integrasi PostgreSQL/PostGIS), **77 tes E2E Playwright + Axe WCAG 2A/2AA** (desktop dan mobile `390px`), dan pipeline GitHub Actions CI.

## Arsitektur Singkat

```mermaid
flowchart LR
  Web["@transit/web (Next.js 15 PWA + Leaflet + StopAutocomplete)"] -->|"REST /api/* (?regions=, ?q=, avoid_disruptions)"| API["@transit/api (Express 4)"]
  Web <-->|"WebSocket /ws"| WS["Live Report Hub"]
  API --> NetCache["Cache Graf 5 Wilayah Jawa (TTL 5 mnt)"]
  API -->|"Segar saat avoid_disruptions=true"| LiveReports["active_reports (Penalti Virtual)"]
  NetCache --> DB[("PostgreSQL 16 + PostGIS 3.4")]
  LiveReports --> DB
  API --> DB
  API --> WS
```

Penjelasan rinci mengenai grup konektivitas 5 wilayah Pulau Jawa (`bandung_raya+diy_solo+jabodetabek+semarang_raya+surabaya_raya`), *Congestion-Aware Routing* (`disruptionPenalties.js`), pencarian *server-side* (`GET /api/stops?q=`), mesin routing Dijkstra, mesin tarif, WebSocket laporan komunitas, dan Service Worker tersedia di [docs/architecture.md](docs/architecture.md).

## Mulai Cepat

**Prasyarat:** Node.js `>= 20` (disarankan Node 22, lihat [.nvmrc](.nvmrc)), npm `>= 10`, dan Docker Desktop (backend WSL2 di Windows) untuk PostgreSQL + PostGIS lokal.

### 1. Clone, install, dan salin environment

**Windows PowerShell:**

```powershell
git clone https://github.com/IGhifari/nusantra.git
cd nusantra
npm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

**macOS / Linux / Git Bash:**

```bash
git clone https://github.com/IGhifari/nusantra.git
cd nusantra
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

### 2. Nyalakan database & jalankan aplikasi

```powershell
npm run db:up
npm run dev
```

Saat volume masih kosong, container `transit-db` otomatis menjalankan `db/scripts/load-all.sh` (skema, seed dasar, dan seluruh migrasi `001`–`042`). Buka **http://localhost:3000** (API di **http://localhost:4000**, health check: `GET /api/health`).

---

## Cakupan Jaringan Saat Ini

Angka jaringan aktif dari database `transit_companion` per 2026-12-09 setelah migrasi `001`-`042`: **6 wilayah aktif** (lima terhubung di Jawa, Bali terpisah), **157 rute**, **3.404 perhentian**, **1.775 transfer**, **22 moda aktif**, **176 jendela layanan**, dan **85 entri `data_sources`**.

### 1. Jabodetabek – Jawa Barat (`jabodetabek` + `bandung_raya`) — 106 rute, 1.771 perhentian, 1.154 transfer

- **KRL Commuter Line & KA Bandara (`mode: krl`) — 8 rute, 85 stasiun:**
  - KRL Bogor Line (`B`, Jakarta Kota – Bogor) + Cabang Nambo (`B`, Jakarta Kota – Nambo)
  - KRL Cikarang Line (`C`, Cikarang – Kampung Bandan via Manggarai & via Pasar Senen)
  - KRL Rangkasbitung Line (`R`, Tanah Abang – Rangkasbitung, termasuk Stasiun Jatake)
  - KRL Tangerang Line (`T`, Duri – Tangerang)
  - KRL Tanjung Priok / Pink Line (`TP`, Jakarta Kota – Tanjung Priok, termasuk Stasiun JIS satu arah barat)
  - KA Bandara Soekarno-Hatta / Basoetta (`A`, Manggarai – Bandara Soekarno-Hatta, pola reguler 6 stasiun)
- **TransJakarta (`mode: transjakarta`) — 32 rute, 528 halte:**
  - **31 rute & 519 halte** dari seed GTFS (`db/seeds/tj_gtfs_seed.sql`, cakupan sebagian BRT/lintas BRT)
  - **1 rute & 9 halte baru** TransJabodetabek `P11` (Bogor – Blok M) dari migrasi `003`
- **MRT Jakarta (`mode: mrt`) — 1 rute, 13 stasiun:**
  - Jalur Utara–Selatan Fase 1 (`M`, Lebak Bulus Grab – Bundaran HI Bank DKI)
- **LRT (`mode: lrt`) — 3 rute, 27 stasiun:**
  - LRT Jabodebek Cibubur Line (`CB`, Dukuh Atas – Harjamukti, 12 stasiun) & Bekasi Line (`BK`, Dukuh Atas – Jatimulya, 14 stasiun; berbagi 8 stasiun trunk Dukuh Atas – Cawang, total 18 stasiun unik)
  - LRT Jakarta (`LJ`, Pegangsaan Dua – Manggarai, 9 stasiun aktif Fase 1A + 1B; Matraman & Proklamasi sementara melintas langsung)
- **Bus Bodetabek (`mode: bus_bodetabek`) — 12 rute, 317 perhentian (6 operator terpisah, non-JakLingko):**
  - **Bus Tayo / Trans Tangerang Ayo (`TY-K1`–`TY-K4`):** 4 koridor, 100 halte, Rp2.000 (`05:00–19:00 WIB`), terhubung ke KRL Batu Ceper, Tanah Tinggi, Tangerang, & TJ CBD Ciledug
  - **BisKita Trans Depok (`TD-K1`):** Terminal Depok – LRT Harjamukti, 45 halte, Rp0 per Des 2026 *(rencana Rp6.000 mulai Jan 2027)*, terhubung ke KRL Depok Baru, LRT Harjamukti, & TJ Buperta Cibubur
  - **BisKita Trans Bekasi Patriot (`BK-K1`):** Summarecon Bekasi – Pasar Alam Vida, 50 halte, Rp6.000, terhubung ke LRT Bekasi Barat
  - **Trans Beken / Trans Bekasi Keren (`TB-K1`):** Terminal Bekasi – Harapan Indah, 22 perhentian (20 halte unik baru + 2 berbagi titik dengan `BK-K1`), Rp4.500, terhubung ke KRL Kranji, Bekasi, Bekasi Timur, LRT Jatimulya, & LRT Bekasi Barat
  - **BisKita Trans Wibawa Mukti (`WB-K1`, Kab. Bekasi):** Stasiun Cikarang – LRT Jatimulya, 51 halte unik, Rp4.300 (`05:00–21:00 WIB`)
  - **BisKita Trans Pakuan Bogor (`TP-K1`, `TP-K2`, `TP-K5`, `TP-K6`):** 4 koridor (Bubulak–Cidangiang, Bubulak–Ciawi via SSA Kebun Raya, Ciparigi–Stasiun Bogor, Parung Banteng–Stasiun Bogor), 51 halte unik, Rp4.000 *(rencana Rp5.000 Jan 2027)*, terhubung ke KRL Stasiun Bogor & TJ P11 Botani Square

#### Jawa Barat, Banten, dan Koridor Penghubung Lintas Pulau Jawa

- **KA Lokal Jabodetabek (`jabodetabek`) — 4 rute, 40 stasiun:** Merak `LM` (`11` stasiun, Rp3.000), Pangrango `PG` Bogor–Sukabumi (`10`, mulai Rp45.000), Siliwangi `SL` Sukabumi–Cianjur–Cipatat (`9`, tarif 3 zona Rp2.000/Rp3.000/Rp5.000), dan Walahar `LW` Cikarang–Purwakarta (`10`, Rp4.000).
- **KA Lokal Bandung Raya, Jawa Barat & Lintas Jawa (`bandung_raya`) — 7 rute, 77 stasiun:**
  - **Commuter Line Bandung Raya (`B`)** Padalarang–Cicalengka (`13` stasiun aktif + Andir *pass-through*, Rp5.000), **Garut (`CG`/`GR`)** Purwakarta–Padalarang (`10`, Rp8.000) & Cicalengka–Cibatu–Garut (`9`, Rp6.000), **KA Gunungjati / Cakrabuana (`GJ`)** Gambir–Cirebon (`7`, mulai Rp150.000), serta **KA Pangandaran (`PN`)** Bandung–Tasikmalaya–Banjar (`8`, mulai Rp100.000).
  - **KA Lodaya (`LD`, Bandung ↔ Solo Balapan via Banjar–Kroya–Kutoarjo–Yogyakarta):** `16` stasiun, ~475 mnt (~7j 55m), tarif acuan `JAVA-KA-LODAYA` mulai **Rp270.000** (`fare_estimated: true`, Access by KAI).
  - **KA Fajar Utama Solo (`FU`, Pasar Senen ↔ Solo Balapan via Cirebon–Purwokerto–Kroya–Yogyakarta):** `14` stasiun, ~465 mnt (~7j 45m), tarif acuan Ekonomi `JAVA-KA-FAJAR-UTAMA` mulai **Rp370.000** (`fare_estimated: true`, Access by KAI).
- **Whoosh + KA Feeder (`mode: whoosh`) — 3 rute teknis lintas region (`1` Jabodetabek + `2` Bandung Raya), 7 perhentian:** Halim–Karawang–Padalarang–Tegalluar + KA Feeder Padalarang–Cimahi–Bandung (`Rp0` gratis pemegang tiket Whoosh); operasional `06:00–21:00 WIB`, tarif dinamis Premium Economy Rp125.000–Rp250.000.
- **Metro Jabar Trans (`mode: mjt`) — 8 rute, 396 halte:** K1–K6 + Feeder `FD1` & `FD2`; tarif umum Rp4.900 dengan integrasi gratis 120 menit (`Rp0`) antar-MJT.
- **Trans Metro Bandung (`mode: tmb`) — 5 rute (`TMB-K1`–`TMB-K5`), 223 halte unik OSM:** tarif resmi Rp3.000 non-tunai QRIS / Rp4.000 tunai (`05:30–17:30 WIB`, non-JakLingko & tidak termasuk integrasi gratis 120 menit MJT).
- **BRT Trans Cirebon (`mode: trans_cirebon`) — 1 rute (`TC-K2`), 44 halte** (tarif flat Rp5.000).
- **DAMRI Bandara Kertajati & Regional Jawa Barat (`mode: damri`) — 6 rute, 8 terminal/perhentian:** 4 rute BIJB Kertajati (`DM-BDG`, `DM-CRB`, `DM-KNG`, `DM-IDM`) + 2 rute regional Jawa Barat (`DM-PND` Stasiun Banjar–Terminal Pangandaran Rp80.000 & `DM-SMD` Leuwipanjang Bandung–Ciakar Sumedang via Tol Cisumdawu Rp40.000).

### 2. Yogyakarta–Solo (`diy_solo`) — 20 rute, 696 perhentian, 210 transfer dalam wilayah

- **KRL Commuter Line Yogyakarta–Palur (`mode: krl_diy`) — 1 rute, 13 stasiun**, tarif flat Rp8.000 (`04:55–22:55 WIB`).
- **KA Bandara YIA (`mode: ka_yia`) — 1 rute, 3 stasiun** *(Yogyakarta – Wates – Bandara YIA)*, tarif reguler Rp20.000 (`04:20–21:30 WIB`).
- **Trans Jogja (`mode: trans_jogja`) — 10 koridor utama (`1A`, `1B`, `2A`, `2B`, `3A`, `3B`, `4A`, `4B`, `8`, `10`), 298 halte unik**, tarif flat non-tunai Rp2.700 (`05:30–20:30 WIB`).
- **Batik Solo Trans (`mode: batik_solo_trans`) — 5 koridor (`BST-K1`–`K5`), 357 halte unik OSM**, tarif umum Rp3.700 cashless (`05:00–21:00 WIB`), terhubung ke Solo Balapan, Purwosari, Solo Jebres, & Palur.

Migrasi `036` menambahkan Prameks hingga Kebumen, Batara Kresna hingga Wonogiri, BIAS hingga Caruban, serta Kedung Sepur Weleri–Ngrombo di Semarang Raya. [Sumber jadwal, koordinat, dan tarif](data/java_local_rail_2026_sources.md)

### 3. Surabaya Raya / Jawa Timur (`surabaya_raya`) — 15 rute, 194 perhentian, 20 transfer dalam wilayah

- **KA Sancaka (`SC`, `mode: ka_lokal`) — 8 stasiun**, Yogyakarta – Klaten – Solo Balapan – Madiun – Nganjuk – Jombang – Mojokerto – Surabaya Gubeng, ~279,7 km / ~240 mnt, tarif acuan Ekonomi mulai Rp220.000 (`fare_estimated: true`).
- **KA Ambarawa Ekspres (`AE`, `mode: ka_lokal`) — 10 stasiun**, Semarang Poncol – Semarang Tawang – Ngrombo – Kradenan – Randublatung – Cepu – Bojonegoro – Babat – Lamongan – Surabaya Pasarturi, ~264,3 km / ~265 mnt, tarif acuan Ekonomi mulai Rp100.000; jendela layanan ditandai asumsi.
- **Commuter Line Penataran (`PN`, `mode: ka_lokal`) — 10 stasiun**, Surabaya Kota – Surabaya Gubeng – Wonokromo – Waru – Sidoarjo – Porong – Bangil – Lawang – Singosari – Malang, ~89,5 km / ~185 mnt, tarif PSO jarak Rp10.000 sampai 47 km + Rp2.000/48 km (maks Rp30.000).
- **KA Probowangi (`PW`, `mode: ka_lokal`) — 15 stasiun**, Surabaya Gubeng – Sidoarjo – Bangil – Pasuruan – Probolinggo – Lumajang (eks-Klakah) – Tanggul – Rambipuji – Jember – Kalisat – Kalibaru – Kalisetail – Rogojampi – Banyuwangi Kota – Ketapang, ~270,8 km / ~398 mnt, tarif acuan penuh Rp56.000.
- **Commuter Line Jenggala (`JG`, `mode: ka_lokal`) — 4 perhentian**, Surabaya Pasarturi – Surabaya Gubeng – Wonokromo – Mojokerto, ~46 km / ~84 mnt, tarif flat Rp5.000. Surabaya Kota hanya dilintasi (`Pos Surabaya Kota ls`), bukan perhentian.
- **Suroboyo Bus (`SB-R1`)** melayani segmen Purabaya ↔ Rajawali dengan 46 halte OSM. Tarif umum Rp5.000.
- **Trans Jatim reguler (`TJ-K1`–`TJ-K3`)** memiliki 55 halte OSM dengan satu arah terpetakan per koridor. Tarif umum Rp5.000. Rincian arah dan cakupan tersedia di [sumber data bus Surabaya Raya](data/surabaya_bus_sources.md).
- **GAPEKA 2026:** Dhoho beroperasi satu arah di koridor Surabaya → Kertosono → Kediri → Tulungagung → Blitar → Malang. Supas, Blorasura, dan Pandanwangi dimuat dengan pemberhentian per nomor KA. [Cakupan dan batasan](data/java_local_rail_2026_sources.md)
- **Konektivitas:** migrasi `035` menambah 5 tautan rel–bus (maks. 450 m) dan 3 tautan bus–bus (maks. 300 m). Jaringan rel memiliki 11 transfer internal `0 m` di Surabaya Gubeng, Surabaya Pasarturi, Wonokromo, Mojokerto, Sidoarjo, & Bangil; 11 transfer lintas region ke Yogyakarta, Solo Balapan, Semarang Poncol, & Semarang Tawang.

## Struktur Proyek

```text
nusantra/
├── .github/
│   ├── dependabot.yml                        # Pembaruan mingguan terkelompok (npm & github-actions)
│   └── workflows/ci.yml                      # Pipeline CI: validate (lint/test/build) & e2e (Playwright + Axe)
├── apps/
│   ├── api/                                  # @transit/api — Express 4 REST API + WebSocket + mesin routing/tarif
│   └── web/                                  # @transit/web — Next.js 15 App Router + Tailwind + Leaflet (PWA)
├── packages/
│   └── shared/                               # @transit/shared — Konstanta bersama (22 moda, kategori/severity, TTL)
├── db/
│   ├── schema.sql                            # Skema PostgreSQL + PostGIS (11 tabel + view active_reports)
│   ├── migrations/                           # 42 migrasi SQL idempoten (001–041, termasuk geometri jalur OSM)
│   ├── scripts/                              # load-all.sh, migrate.mjs, setup-test-db.mjs, seed-demo-reports.mjs, importer
│   └── seeds/                                # Seed KRL Bogor, GTFS TransJakarta (parsial), & transfer awal
├── data/                                     # 20 dokumen verifikasi sumber (*_sources.md) + Excel KRL Bogor
├── docs/
│   ├── architecture.md                       # Arsitektur teknis backend, routing, congestion-aware, tarif, multi-wilayah, WS, & PWA
│   ├── prd.md                                # Spesifikasi produk (v0.4)
│   ├── screenshots/                          # 11 tangkapan layar aplikasi otomatis (WebP teroptimasi)
│   └── social-preview.png                    # Gambar social preview GitHub (1280x640)
├── scripts/
│   ├── capture-screenshots.mjs               # Skrip Playwright untuk mengambil ulang screenshot & social preview
│   └── social-preview.html                   # Template HTML untuk docs/social-preview.png
├── design-system/transit-companion/          # MASTER.md, tokens.css, tokens.json (token desain)
├── LICENSE                                   # Lisensi MIT
├── docker-compose.yml                        # Service PostgreSQL + PostGIS 16-3.4
└── package.json                              # Konfigurasi npm workspaces & script root
```

## Daftar npm Scripts (dari root)

| Script | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan `@transit/web` (`:3000`) dan `@transit/api` (`:4000`) bersamaan |
| `npm run dev:web` | Menjalankan Next.js dev server saja (`@transit/web`) |
| `npm run dev:api` | Menjalankan Express API dev server (`node --watch`, `@transit/api`) saja |
| `npm run build` | Build seluruh workspace yang memiliki script `build` (`@transit/web`) |
| `npm run lint` | Menjalankan ESLint di seluruh workspace (`@transit/api`, `@transit/web`, `@transit/shared`) |
| `npm run test` | Menjalankan test seluruh workspace yang memiliki script `test` (Vitest di `@transit/api`) |
| `npm run test:e2e` | Menjalankan suite E2E Playwright + uji aksesibilitas Axe (WCAG 2A/2AA) terhadap `transit_companion_test` |
| `npm run screenshots` | Menyisipkan laporan `[Demo]` di DB development lokal dan mengambil ulang seluruh screenshot di `docs/screenshots/` + `docs/social-preview.png` (butuh Docker DB berjalan; menolak `NODE_ENV=production`) |
| `npm run db:up` | Menyalakan container PostgreSQL + PostGIS di background (`docker compose up -d db`) |
| `npm run db:down` | Menghentikan container database (`docker compose down`) |
| `npm run db:logs` | Melihat log container database secara live |
| `npm run db:reset` | Menghapus volume data lalu membuat ulang database dari nol via `load-all.sh` (`down -v` + `up -d`) |
| `npm run db:migrate` | Menjalankan seluruh file `db/migrations/*.sql` secara berurutan ke container `transit-db` yang sedang berjalan |
| `npm run db:test:setup` | Membuat/memperbarui database `transit_companion_test` memakai `load-all.sh` |
| `npm run seed:demo-reports` | Menyisipkan laporan contoh `[Demo]` di DB non-produksi (aman dijalankan ulang) |
| `npm run db:psql` | Membuka sesi `psql` interaktif langsung ke container `transit-db` |

## Variabel Environment

### Backend (`apps/api/.env`)

Seluruh variabel yang dibaca oleh `apps/api/src/config/env.js` dan suite tes API:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `development` | Mode runtime (`development`, `test`, `production`) |
| `PORT` | `4000` | Port HTTP & WebSocket server API |
| `DATABASE_URL` | *(wajib)* | Connection string PostgreSQL + PostGIS (`postgres://postgres:postgres@localhost:5432/transit_companion`) |
| `CORS_ORIGIN` | `http://localhost:3000` | Origin yang diizinkan untuk CORS & WebSocket (pisah koma jika lebih dari satu; **wajib diisi di production**) |
| `ADMIN_KEY` | *(kosong)* | Kunci header `x-admin-key` untuk moderasi (`/admin`). Di production **wajib >= 24 karakter** dan bukan `change-me-admin-secret` |
| `TRUST_PROXY` | `false` | Set `1`, `true`, atau subnet (`loopback`) jika API berjalan di belakang reverse proxy agar IP rate limit akurat |
| `RATE_LIMIT_GLOBAL_PER_MIN` | `300` | Batas permintaan global per IP per menit |
| `RATE_LIMIT_REPORTS_PER_IP_HOUR` | `30` | Batas pembuatan laporan baru (`POST /api/reports`) per IP per jam (tambahan di atas batas 5/jam per device) |
| `RATE_LIMIT_VOTES_PER_IP_HOUR` | `120` | Batas upvote, flag, resolve, & batalkan laporan per IP per jam |
| `RATE_LIMIT_RESOLVE_PER_IP_HOUR` | `20` | Batas konfirmasi `"Sudah normal"` (`POST /api/reports/:id/resolve`) per IP per jam |
| `RATE_LIMIT_PLAN_PER_MIN` | `60` | Batas pencarian rute (`GET /api/routes/plan`) per IP per menit |
| `RATE_LIMIT_ADMIN_FAILED_PER_15MIN` | `20` | Batas percobaan admin gagal (`401`) per IP per 15 menit (permintaan sukses tidak dihitung) |
| `RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR` | `60` | Batas pembuatan identitas device tamu baru per IP per jam |
| `CLEANUP_INTERVAL_MIN` | `10` | Interval job pembersihan data kedaluwarsa (menit) |
| `REPORT_RETENTION_DAYS` | `7` | Jumlah hari penyimpanan laporan setelah kedaluwarsa sebelum dihapus otomatis |
| `DEVICE_RETENTION_DAYS` | `90` | Jumlah hari tidak aktif sebelum device tamu tanpa laporan dihapus otomatis |
| `AUTO_HIDE_FLAG_THRESHOLD` | `3` | Jumlah flag dari device unik agar laporan otomatis disembunyikan (`auto_flags`) |
| `RESOLVE_THRESHOLD` | `2` | Jumlah konfirmasi `"Sudah normal"` dari device unik (non-pelapor) agar laporan ditandai selesai |
| `RESOLVE_IP_DEDUP_MIN` | `10` | Jendela deduplikasi IP in-memory (menit) untuk konfirmasi `"Sudah normal"` non-pelapor (terbatas pada proses tunggal & pengguna di balik CGNAT) |
| `REPORT_CANCEL_WINDOW_SEC` | `30` | Jendela waktu (detik) bagi pembuat laporan untuk membatalkan laporannya sendiri (`DELETE /api/reports/:id/own`) |
| `KRL_SERVICE_TOLERANCE_MIN` | `30` | Toleransi jam operasional khusus moda KRL (menit) sebelum/sesudah window lini; di dalam toleransi lolos dengan peringatan `"jam perkiraan"`, diblokir jika `> 30` menit |
| `CHEAPEST_MAX_TIME_RATIO` | `2.5` | Batas rasio waktu tempuh maksimum terhadap rute tercepat untuk kandidat `sort=cheapest` (angka `> 0`, default `2.5`; set `0` untuk menonaktifkan) |
| `PROFANITY_WORDS` | *(opsional)* | Daftar kata tambahan (dipisah koma) untuk penandaan otomatis `needs_review` pada catatan laporan bebas |
| `DATABASE_URL_TEST` | *(opsional)* | URL PostgreSQL khusus integration test & E2E (nama DB **wajib mengandung `test`**, mis. `transit_companion_test`) |

Membuat `ADMIN_KEY` yang kuat (64 karakter hex):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Frontend (`apps/web/.env.local`) & Skrip DB

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | URL dasar API backend (juga dipakai membangun URL WebSocket `/ws`) |
| `NEXT_PUBLIC_BUILD_ID` | *(otomatis `<git-sha>-<timestamp>`)* | Override opsional untuk ID build Next.js dan versi cache Service Worker |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_PORT` | `postgres` / `postgres` / `transit_companion` / `5432` | Override container `transit-db` dan skrip DB (`migrate.mjs`, `setup-test-db.mjs`, `load-all.sh`) |
| `POSTGRES_TEST_DB` | `transit_companion_test` | Nama database test untuk `npm run db:test:setup` (wajib mengandung `test`) |

## Data dan Atribusi

Seluruh data jaringan, koordinat, jam operasional, dan aturan tarif dicatat dengan URL dan tanggal verifikasi pada 20 dokumen sumber berikut (status verifikasi mayoritas **`partial`** karena jadwal/jarak/transit sebagian bersifat estimasi):

| Lini / Layanan | Ringkasan Sumber | Tanggal Verifikasi | Dokumen Sumber |
| --- | --- | --- | --- |
| **TransJakarta (seed dasar)** | GTFS TransJakarta via TUMI Data Hub (`gtfs-jakarta`); memuat sebagian jaringan (**31 rute**, **519 halte**) | April 2024 | [db/seeds/tj_gtfs_seed.sql](db/seeds/tj_gtfs_seed.sql) |
| **TransJabodetabek P11 (Bogor – Blok M)** | GTFS resmi PT Transportasi Jakarta (`gtfs.transjakarta.co.id`, arsip `2026-11-20`) | 3 Desember 2026 | [data/p11_sources.md](data/p11_sources.md) |
| **KRL Bogor Line (utama)** | Wikipedia (`KAI Commuter Bogor Line`) + koordinat OpenStreetMap Nominatim (`stasiun_bogor_line.xlsx`) | 2026 (seed awal) | [data/stasiun_bogor_line.xlsx](data/stasiun_bogor_line.xlsx) |
| **KRL Bogor Cabang Nambo** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/nambo_branch_sources.md](data/nambo_branch_sources.md) |
| **KRL Cikarang Line (Blue Line)** | KAI Commuter, Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/blue_line_sources.md](data/blue_line_sources.md) |
| **KRL Rangkasbitung Line (Green Line)** | KAI Commuter (Gapeka 2026 & Stasiun Jatake), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/green_line_sources.md](data/green_line_sources.md) |
| **KRL Tangerang Line (Brown Line)** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/brown_line_sources.md](data/brown_line_sources.md) |
| **KRL Tanjung Priok (Pink) & KA Bandara Basoetta** | KAI Commuter (Gapeka 2026, operasional JIS satu arah), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/pink_basoetta_sources.md](data/pink_basoetta_sources.md) |
| **MRT Jakarta, LRT Jabodebek, & LRT Jakarta** | PT MRT Jakarta (Pergub DKI 34/2019), PT KAI LRT Jabodebek, PT LRT Jakarta (Fase 1A + 1B aktif), OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/mrt_lrt_sources.md](data/mrt_lrt_sources.md) |
| **Jam Operasional & Headway per Periode (WIB)** | GTFS Resmi PT Transportasi Jakarta (20 Nov 2026, CC BY 4.0, per rute), PT MRT Jakarta, PT KAI / KAI Commuter (Gapeka 2026), PT LRT Jakarta | 5 Desember 2026 | [data/service_hours_sources.md](data/service_hours_sources.md) |
| **Tarif Integrasi JakLingko (Jabodetabek)** | PT JakLingko Indonesia — FAQ Tarif Integrasi (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir; TJ BRT + MRT + LRT Jakarta) | 5 Desember 2026 | [data/jaklingko_fare_sources.md](data/jaklingko_fare_sources.md) |
| **Aturan Tarif Transit TransJakarta** | PT Transjakarta (akun resmi X, balasan layanan pelanggan; BRT–BRT area berbayar gratis, keluar halte / non-BRT bayar ulang; status `partial`) | 6 Desember 2026 | [data/tj_transit_fare_sources.md](data/tj_transit_fare_sources.md) |
| **Bandung Raya (KA Lokal & Metro Jabar Trans)** | KAI Commuter Wilayah 2 Bandung, Dishub Jabar / Metro Jabar Trans (`K1`–`K6`), & OpenStreetMap Overpass (ODbL 1.0) | 6 Desember 2026 | [data/bandung_raya_sources.md](data/bandung_raya_sources.md) |
| **Yogyakarta–Solo (KRL DIY, KA YIA, & Trans Jogja)** | KAI Commuter (Gapeka Des 2026), KAI Bandara YIA, Dishub DIY (`dishub.jogjaprov.go.id/trans-jogja`), & OpenStreetMap (ODbL 1.0) | 6 Desember 2026 | [data/diy_solo_sources.md](data/diy_solo_sources.md) |
| **Bus Bodetabek (Tangerang, Depok, Bekasi, Bogor)** | Pemkot/Dishub Tangerang (Bus Tayo K1–K4), Depok (BisKita K1), Bekasi (BisKita Patriot K1 & Trans Beken K1), Bogor (BisKita Trans Pakuan K1/K2/K5/K6), & OpenStreetMap Overpass/Nominatim (ODbL 1.0) | 6 Desember 2026 | [data/bodetabek_bus_sources.md](data/bodetabek_bus_sources.md) |
| **KA Lokal Jabodetabek, Merak, Sukabumi, Siliwangi, Walahar** | KAI Commuter / PT KAI (Gapeka 2026) & OpenStreetMap | 7 Desember 2026 | [data/ka_lokal_jabodetabek_sources.md](data/ka_lokal_jabodetabek_sources.md) |
| **Whoosh & KA Feeder** | PT KCIC & OpenStreetMap | 6 Desember 2026 | [data/whoosh_sources.md](data/whoosh_sources.md) |
| **Pantura Cirebon, Priangan Timur, BRT Trans Cirebon** | Dishub Jawa Barat/Cirebon, operator layanan, & OpenStreetMap | 7 Desember 2026 | [data/jabar_pantura_priangan_sources.md](data/jabar_pantura_priangan_sources.md) |
| **DAMRI BIJB Kertajati** | DAMRI, BIJB Kertajati, Dishub Jawa Barat, & OpenStreetMap | 7 Desember 2026 | [data/damri_kertajati_sources.md](data/damri_kertajati_sources.md) |
| **DAMRI Regional Jabar (Pangandaran & Sumedang) & Trans Metro Bandung (`TMB-K1`–`K5`)** | Perum DAMRI (DAMRI Apps), Dishub Kota Bandung (UPT Angkutan / TMB, Rp3.000 QRIS non-MJT 120 mnt), & OpenStreetMap Overpass/Nominatim (ODbL 1.0) | 7 Desember 2026 | [data/jabar_expansion_sources.md](data/jabar_expansion_sources.md) |
| **Penghubung Lintas Pulau Jawa (KA Lodaya `LD` & KA Fajar Utama Solo `FU`)** | PT KAI (Gapeka 2025 / Access by KAI; tarif acuan `LD` Rp270.000 & `FU` Rp370.000, `fare_estimated: true`) & OpenStreetMap Nominatim/Overpass (ODbL 1.0) | 7 Desember 2026 | [data/java_intercity_sources.md](data/java_intercity_sources.md) |
| **Surabaya Raya / Jawa Timur (KA Sancaka `SC`, Ambarawa Ekspres `AE`, Penataran `PN`, Probowangi `PW`, Jenggala `JG`)** | PT KAI / KAI Commuter (GAPEKA 2026, jadwal & tarif PSO), Wikipedia ID/EN, & OpenStreetMap Nominatim/Overpass (ODbL 1.0) | 8 Desember 2026 | [data/jatim_rail_sources.md](data/jatim_rail_sources.md) |
| **Suroboyo Bus dan Trans Jatim reguler (K1–K3)** | OpenStreetMap API v0.6 dan Overpass (ODbL 1.0), Pemkot Surabaya, Pemprov Jawa Timur | 8 Desember 2026 | [data/surabaya_bus_sources.md](data/surabaya_bus_sources.md) |
| **Sebelas KA komersial lintas Jawa GAPEKA 2026** | KP-DJKA 116/2026, PT KAI, OpenStreetMap API v0.6 (ODbL 1.0) | 9 Desember 2026 | [data/java_executive_rail_2026_sources.md](data/java_executive_rail_2026_sources.md) |

**Catatan & disclaimer:**
- **Cakupan TransJakarta & Bus Bodetabek bersifat sebagian:** TransJakarta mencakup **31 rute BRT** + **1 rute `P11`**, sedangkan Bus Bodetabek hanya memuat halte/koridor yang memiliki koordinat nyata di OSM (beberapa halte mikro & koridor yang belum di OSM dicatat jujur di [data/bodetabek_bus_sources.md](data/bodetabek_bus_sources.md)).
- **Jam operasional vs jam tarif:** `route_service_windows` adalah satu-satunya sumber jam operasional routing (baris `is_assumed = TRUE` tidak memblokir rute, hanya menampilkan `"jam perkiraan"`), sedangkan `fares.active_hours` di `fare.service.js` hanya mengatur periode berlakunya aturan tarif.
- **Disclaimer estimasi:** seluruh tarif, jam operasional, dan durasi di aplikasi bersifat **estimasi** berdasarkan aturan tarif statis, jarak PostGIS/Haversine koordinat OSM, headway per periode, dan durasi rata-rata segmen; bukan jadwal atau penagihan resmi operator. Hari libur nasional mengikuti pola akhir pekan.
- **Atribusi:** data GTFS TransJakarta bersumber dari **PT Transportasi Jakarta** dengan lisensi **CC BY 4.0** (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`) dan arsip dasar TUMI Data Hub (proyek portofolio non-komersial); peta & koordinat memanfaatkan **OpenStreetMap** (`© OpenStreetMap contributors`, ODbL 1.0) serta **Wikidata** (`P625`, CC0).

## Arsitektur Multi-Wilayah & Konektivitas Lintas Pulau Jawa

Mulai migrasi `014_add_regions.sql` hingga `042_add_bali_transit_network.sql`, kelima wilayah aktif Nusantra (`jabodetabek`, `bandung_raya`, `semarang_raya`, `diy_solo`, dan `surabaya_raya`) kini terhubung dalam satu grup konektivitas Pulau Jawa (`CONNECTED_REGION_GROUPS = [['bandung_raya', 'diy_solo', 'jabodetabek', 'semarang_raya', 'surabaya_raya']]`) tanpa pemilih wilayah di UI, sementara wilayah di luar grup terhubung tetap ditolak HTTP `400`.

- **Model data:** tabel `regions` (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`) menjadi induk bagi kolom `region_code` (default `'jabodetabek'`) di tabel `stops`, `routes`, `fares`, dan `data_sources`. Tabel relasional (`transfers`, `route_stops`, `route_service_windows`, `reports`) menurunkan wilayahnya lewat relasi ke `stops`/`routes`.
- **Konvensi kode tarif (`fares.code`):** unik secara global sehingga setiap wilayah/operator wajib memakai prefiks unik (mis. `BDG-KA-LOKAL`, `BDG-MJT`, `BDG-TMB`, `DIY-KRL-PALUR`, `BODETABEK-BOGOR`, `BODETABEK-DEPOK`, `BODETABEK-BEKASI`, `BODETABEK-BEKASI-TB`, `BODETABEK-BEKASI-WB`, `BODETABEK-TANGERANG`, `JBR-DAMRI-*`, `JAVA-KA-LODAYA`, `JAVA-KA-FAJAR-UTAMA`, `JTG-KA-SANCAKA`, `JTG-KA-AMBARAWA`, `JTG-CL-PENATARAN`, `JTG-KA-PROBOWANGI`, `JTG-CL-JENGGALA`).
- **Jaringan Terpadu & Autocomplete Lintas Jawa:** `useUnifiedNetwork` selalu menggabungkan 6 wilayah (`jabodetabek,bandung_raya,semarang_raya,diy_solo,surabaya_raya,bali`), menghapus `RegionSwitcher` & `?region=` (parameter lama dibersihkan dengan `history.replaceState`), dan memuat seluruh 3.404 perhentian sekaligus; `StopAutocomplete` tetap membuka pencarian *server-side* (`?q=&regions=…`) serta routing lintas seluruh Pulau Jawa.
- **Utang teknis yang sengaja ditunda:** generalisasi `wibTime.js` per zona waktu region (`Asia/Makassar`, `Asia/Jayapura`), filter wilayah WebSocket `subscribe_all`, dan mesin rute antarpulau berbasis jadwal keberangkatan tetap.

## Pengujian

Suite otomatis mencakup **275 tes API** (39 file Vitest + Supertest, termasuk integrasi PostgreSQL/PostGIS) dan **77 tes E2E Playwright + Axe WCAG 2A/2AA** (desktop dan mobile `390px`).

```powershell
# 1. Lint seluruh workspace
npm run lint

# 2. Siapkan database test (pastikan container transit-db berjalan via npm run db:up)
npm run db:test:setup

# 3. Jalankan tes unit & integrasi DB nyata API (Vitest + Supertest)
$env:DATABASE_URL_TEST='postgresql://postgres:postgres@localhost:5432/transit_companion_test'
npm run test --workspace=@transit/api

# 4. Jalankan suite E2E + uji aksesibilitas Axe (Playwright desktop & mobile)
npx --workspace=@transit/web playwright install chromium   # sekali saja
npm run test:e2e
```

*(Jika port PostgreSQL lokal berbeda dari `5432`, sesuaikan port pada `DATABASE_URL_TEST` sesuai `.env`.)*

Untuk memperbarui gambar dokumentasi di `docs/screenshots/` dan `docs/social-preview.png` (butuh Docker DB development lokal berjalan; skrip otomatis menolak `NODE_ENV=production` atau DB produksi):

```powershell
npm run screenshots
```

## Menambah Lini atau Rute Baru

1. **Verifikasi & catat sumber:** kumpulkan daftar stasiun/halte, urutan per arah, koordinat terverifikasi (OSM/Wikidata/GTFS resmi), serta tarif/headway, lalu dokumentasikan pada file baru `data/<nama_lini>_sources.md` dan entri terkait di `data_sources` (dijaga oleh tes anti-drift).
2. **Buat migrasi SQL idempoten:** tambahkan file baru di `db/migrations/` dengan nomor urut berikutnya (mis. `031_add_<nama>.sql`) dengan guard superset `DO $$` bila menambah nilai `mode`. Jangan mengubah file di `db/seeds/` atau migrasi lama.
3. **Jalankan & uji migrasi:** `db/scripts/load-all.sh` dan `db/scripts/migrate.mjs` memuat seluruh `db/migrations/*.sql` secara otomatis. Jalankan `npm run db:migrate` **dua kali** berturut-turut untuk memastikan idempotensi, lalu jalankan `npm run db:test:setup` dan tes API.

## Service Worker & Pembaruan Cache PWA

- `apps/web/next.config.mjs` menghitung satu ID build lewat `generateBuildId` dan meneruskannya ke `NEXT_PUBLIC_BUILD_ID` untuk `CACHE_VERSION` di `apps/web/src/app/sw.js/route.js`.
- Worker baru tidak memaksa `skipWaiting()` saat install; `PwaRegister` menampilkan toast **"Versi baru tersedia"** dengan tombol **"Muat ulang"** agar pengguna tidak terganggu saat mengisi laporan, lalu menghapus cache lama pada event `activate`.
- Untuk membersihkan Service Worker saat pengembangan lokal: DevTools → **Application** → **Service Workers** → **Unregister**, lalu **Storage** → **Clear site data**.

## Roadmap

Arah pengembangan berdasarkan [docs/prd.md](docs/prd.md):

- ~~**Ekspansi penuh Jabodetabek–Jawa Barat + Yogyakarta–Solo & konektivitas lintas Pulau Jawa:**~~ **Selesai** (`020`–`030`: Merak, Sukabumi/Cianjur/Cipatat, Whoosh + Feeder, Walahar, Purwakarta–Padalarang, Garut–Banjar, Pantura Cirebon, Trans Wibawa Mukti, feeder MJT 120 menit, BRT Trans Cirebon, DAMRI Kertajati/Pangandaran/Sumedang, Trans Metro Bandung K1–K5, serta koridor penghubung Pulau Jawa KA Lodaya `LD` & KA Fajar Utama Solo `FU`).
- ~~**Pencarian *server-side* & *Congestion-Aware Routing*:**~~ **Selesai** (`GET /api/stops?q=` 3-tier + offline fallback dan `avoid_disruptions` dari `active_reports` di luar cache graf 5 menit).
- ~~**Ekspansi Jawa Timur:**~~ **Selesai** via migrasi `034` (Surabaya Raya: **KA Sancaka `SC`**, **Ambarawa Ekspres `AE`**, **Penataran `PN`**, **Probowangi `PW`**, **Jenggala `JG`**, 47 perhentian, 22 transfer). Migrasi `035` menambahkan Suroboyo Bus dan Trans Jatim reguler dari relasi OSM.
- **Ekspansi antarpulau:** jadwal tetap antarpulau (kapal/ferry & pesawat), serta kota/provinsi Indonesia lain.
- **Perluasan koridor & cakupan lokal:** tambahan rute TransJakarta dari GTFS resmi (dengan paginasi/bbox server-side untuk `GET /api/stops`), Koridor 2 Trans Depok saat beroperasi, serta aktivasi LRT Jakarta Matraman/Proklamasi dan MRT Jakarta Fase 2A.
- **Multi-zona waktu & WebSocket per wilayah:** generalisasi `wibTime.js` untuk WITA/WIT (persiapan Makassar, Bali, Balikpapan) serta filter wilayah pada WebSocket `subscribe_all`.
- **Deploy production publik:** hosting API + PostgreSQL/PostGIS + frontend PWA dengan TLS, monitoring, dan rate limiter terpusat.

## Troubleshooting

- **Port `5432` sudah dipakai PostgreSQL lokal lain:** atur `POSTGRES_PORT=5434` (atau port kosong lain) dan sesuaikan port di `DATABASE_URL` pada `apps/api/.env`.
- **Perubahan SQL tidak termuat otomatis di container lama:** `/docker-entrypoint-initdb.d/` hanya berjalan saat volume baru dibuat. Jalankan `npm run db:migrate` untuk menerapkan migrasi baru, atau `npm run db:reset` untuk membangun ulang dari nol.
- **Skrip `.sh` gagal di Docker karena CRLF di Windows:** pastikan `db/scripts/load-all.sh` memakai line ending `LF` (dijaga oleh `.gitattributes`).
- **Server API menolak start di production:** di mode `production`, `CORS_ORIGIN` wajib diisi dan `ADMIN_KEY` wajib `>= 24` karakter (bukan `change-me-admin-secret`).

## Deploy (Production)

Variabel yang **wajib** disetel di lingkungan production:
- **API (`@transit/api`):** `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGIN` (HTTPS origin frontend), `ADMIN_KEY` (`>= 24` karakter acak), dan `TRUST_PROXY` (`1` / jumlah hop proxy jika di balik reverse proxy).
- **Web (`@transit/web`):** `NEXT_PUBLIC_API_URL` (URL HTTPS publik backend API).

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](LICENSE). Data transit dan peta mengikuti lisensi masing-masing pemilik sumber sebagaimana tercantum pada bagian [Data dan Atribusi](#data-dan-atribusi).

### Bali / Sarbagita (migrasi 042)

Trans Metro Dewata K1–K5 dan Trans Sarbagita TS1 menggunakan 294 baris halte dari 271 node fisik OSM, dengan tiga shape jalan yang tervalidasi. TMD bertarif umum Rp4.400 dan integrasi gratis 180 menit; TS1 saat ini Rp0 selama program resmi Dishub Bali dengan wajib tap kartu (tarif dasar Rp4.400). Jadwal memakai WITA (`Asia/Makassar`). Pencarian dan peta mencakup Bali, tetapi routing Jawa–Bali tetap HTTP 400 sampai feri tersedia. [Sumber dan batasan](data/bali_transit_sources.md).
