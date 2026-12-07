# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](.nvmrc)

Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.

> **Cakupan saat ini (per 2026-12-07):** **2 jaringan UI aktif** — **Jabodetabek – Jawa Barat** (gabungan Banten/Jabodetabek/Jawa Barat) dan **Yogyakarta–Solo** (**93 rute aktif**, **1.823 perhentian**, **1.077 tautan transfer**). Koneksi antarpulau, udara, laut, dan kota/provinsi Indonesia lainnya tetap menjadi arah pengembangan (*akan datang*).

| Wilayah (`region`) | Rute Aktif | Perhentian | Transfer | Moda Aktif |
| --- | ---: | ---: | ---: | --- |
| **Jabodetabek – Jawa Barat** (`jabodetabek` + `bandung_raya`) | **81** | **1.509** | **944** | 10 moda: KRL, TransJakarta, MRT, LRT, Bus Bodetabek, KA Lokal, Whoosh, MJT, BRT Trans Cirebon, DAMRI |
| **Yogyakarta–Solo** (`diy_solo`) | **12** | **314** | **133** | KRL Yogyakarta–Palur (`1`/`13`), KA Bandara YIA (`1`/`3`), Trans Jogja 10 koridor utama (`10`/`298`) |
| **Total (2 jaringan UI aktif)** | **93** | **1.823** | **1.077** | **10 moda**, **35 aturan tarif aktif**, **37 entri `data_sources`** |

## Tampilan Aplikasi

| Desktop (1280×800) | Mobile (390×844) |
| :---: | :---: |
| ![Peta utama Nusantra desktop tema terang dengan dua jaringan UI dan 10 filter moda](docs/screenshots/desktop-map-light.webp) | ![Tampilan mobile Yogyakarta–Solo dengan filter moda dinamis](docs/screenshots/mobile-diy-solo.webp) |
| ![Peta utama Nusantra desktop tema gelap dengan jaringan terpadu Banten–Jawa Barat](docs/screenshots/desktop-map-dark.webp) | ![Hasil rute Bogor ke Bundaran HI pada mobile tema gelap pukul 07:30 WIB](docs/screenshots/mobile-route-dark.webp) |
| ![Hasil pencarian rute Bogor ke Bundaran HI Bank DKI di desktop pukul 07:30 WIB](docs/screenshots/desktop-route-bogor-hi.webp) | ![Halaman detail Stasiun Manggarai di mobile menampilkan laporan komunitas demo](docs/screenshots/mobile-stop-detail-demo.webp) |
| ![Rute lintas wilayah Manggarai ke Bandung membandingkan Whoosh dan jalur hemat](docs/screenshots/desktop-jakarta-bandung-whoosh.webp) | ![Peta dan hasil rute Bandung Raya dengan Region Switcher aktif](docs/screenshots/desktop-bandung-raya.webp) |
| ![Formulir lapor kondisi ReportSheet maksimal 3 ketukan di mobile](docs/screenshots/mobile-report-sheet.webp) | ![Halaman Tentang dengan cakupan dua jaringan UI](docs/screenshots/desktop-about.webp) |

<details>
<summary>Lihat tangkapan layar halaman /tentang (atribusi & cakupan dua jaringan UI otomatis dari API)</summary>

![Halaman Tentang Nusantra di desktop menampilkan dua jaringan UI, cakupan, dan sumber data otomatis](docs/screenshots/desktop-about.webp)

</details>

## Fitur

- **Region Switcher dua jaringan UI:** satu tombol **Jabodetabek – Jawa Barat** tanpa tembok switch (Banten/Jabodetabek/Jawa Barat tetap satu graf), satu tombol **Yogyakarta–Solo**, 10 filter moda `flex-wrap`, sinkronisasi URL, persistensi lokal, dan peta terpadu.
- **Perencana rute multimoda lintas wilayah:** hingga 3 alternatif dengan filter 10 moda, termasuk Whoosh + KA Feeder dari Manggarai ke Bandung, baseline non-Whoosh pada **Termurah**, Walahar, Purwakarta–Padalarang, Garut–Banjar, Pantura Cirebon, BRT Trans Cirebon, Trans Wibawa Mukti, MJT, dan DAMRI BIJB Kertajati.
- **Estimasi tarif per operator, Rp0 gratis, & Tarif Integrasi JakLingko:** menghitung tarif akurat per operator di tiap wilayah — termasuk 5 operator terpisah di dalam mode `bus_bodetabek` (**Bus Tayo** Rp2.000, **BisKita Trans Depok** Rp0 gratis valid per Des 2026, **BisKita Trans Bekasi Patriot** Rp6.000, **Trans Beken** Rp4.500, **BisKita Trans Pakuan** Rp4.000 — semuanya non-JakLingko), penanganan aman tarif `null` (`"Tarif belum tersedia"`), serta **Tarif Integrasi JakLingko** (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir untuk kombinasi `>= 2` moda TJ BRT/MRT/LRT Jakarta).
- **Jam operasional & pilih jam berangkat (WIB):** mengevaluasi `113` jendela untuk `93/93` rute; `42` rute memakai jam/headway asumsi, dengan toleransi 30 menit khusus KRL dan estimasi jam buka pertama saat layanan tutup.
- **Laporan komunitas real-time:** kirim status kepadatan/gangguan tanpa login (`<= 3` ketukan), siaran langsung via WebSocket `/ws`, kedaluwarsa otomatis (60 mnt / 180 mnt), upvote, konfirmasi `"Sudah normal"`, batal 30 detik, auto-hide flag, dan panel moderasi `/admin` dengan audit log.
- **PWA offline-aware & mode gelap:** banner status offline tanpa menyajikan status kepadatan basi, Service Worker terikat ID build dengan toast pembaruan ramah (`"Versi baru tersedia"`), serta tema terang/gelap/sistem tanpa FOUC.
- **Aksesibilitas & pengujian otomatis:** `170` tes API Vitest/Supertest, `77` tes E2E Playwright + Axe WCAG 2A/2AA, dan pipeline GitHub Actions CI.

## Arsitektur Singkat

```mermaid
flowchart LR
  Web["@transit/web (Next.js 15 PWA + Leaflet + RegionSwitcher)"] -->|"REST /api/* (?region=)"| API["@transit/api (Express 4)"]
  Web <-->|"WebSocket /ws"| WS["Live Report Hub"]
  API --> NetCache["Cache Graf per Wilayah"]
  NetCache --> DB[("PostgreSQL 16 + PostGIS 3.4")]
  API --> DB
  API --> WS
```

Penjelasan rinci mengenai graf gabungan Jabodetabek–Jawa Barat, Yogyakarta–Solo, mesin routing Dijkstra, mesin tarif, alur `useRegion`/`RegionSwitcher`, WebSocket laporan komunitas, dan Service Worker tersedia di [docs/architecture.md](docs/architecture.md).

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

Saat volume masih kosong, container `transit-db` otomatis menjalankan `db/scripts/load-all.sh` (skema, seed dasar, dan seluruh migrasi `001`–`028`). Buka **http://localhost:3000** (API di **http://localhost:4000**, health check: `GET /api/health`).

---

## Cakupan Jaringan Saat Ini

Angka jaringan aktif dari database `transit_companion` melalui `GET /api/regions` dan `GET /api/meta/sources`, diverifikasi **per 2026-12-07**, dengan `db/schema.sql`, seed dasar, dan migrasi **`001`–`028`**: **2 jaringan UI aktif**, **93 rute**, **1.823 perhentian**, **1.077 transfer**, **35 aturan tarif aktif**, **113 jendela layanan** (`93/93` rute; **42** rute memakai jam/headway asumsi), dan **37 entri `data_sources`**. API tetap menyimpan tiga kode region teknis; UI menyatukan `jabodetabek` + `bandung_raya` sebagai Jabodetabek–Jawa Barat.

### 1. Jabodetabek – Jawa Barat (`jabodetabek` + `bandung_raya`) — 81 rute, 1.509 perhentian, 944 transfer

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
- **Bus Bodetabek (`mode: bus_bodetabek`) — 12 rute, 317 perhentian (tarif terpisah per operator, non-JakLingko):**
  - **Bus Tayo / Trans Tangerang Ayo (`TY-K1`–`TY-K4`):** 4 koridor, 100 halte, Rp2.000 (`05:00–19:00 WIB`), terhubung ke KRL Batu Ceper, Tanah Tinggi, Tangerang, & TJ CBD Ciledug
  - **BisKita Trans Depok (`TD-K1`):** Terminal Depok – LRT Harjamukti, 45 halte, Rp0 per Des 2026 *(rencana Rp6.000 mulai Jan 2027)*, terhubung ke KRL Depok Baru, LRT Harjamukti, & TJ Buperta Cibubur
  - **BisKita Trans Bekasi Patriot (`BK-K1`):** Summarecon Bekasi – Pasar Alam Vida, 50 halte, Rp6.000, terhubung ke LRT Bekasi Barat
  - **Trans Beken / Trans Bekasi Keren (`TB-K1`):** Terminal Bekasi – Harapan Indah, 22 perhentian (20 halte unik baru + 2 berbagi titik dengan `BK-K1`), Rp4.500, terhubung ke KRL Kranji, Bekasi, Bekasi Timur, LRT Jatimulya, & LRT Bekasi Barat
  - **BisKita Trans Pakuan Bogor (`TP-K1`, `TP-K2`, `TP-K5`, `TP-K6`):** 4 koridor (Bubulak–Cidangiang, Bubulak–Ciawi via SSA Kebun Raya, Ciparigi–Stasiun Bogor, Parung Banteng–Stasiun Bogor), 51 halte unik, Rp4.000 *(rencana Rp5.000 Jan 2027)*, terhubung ke KRL Stasiun Bogor & TJ P11 Botani Square

#### Jawa Barat dan Banten yang menyatu di graf

- **KA Lokal Jabodetabek — 4 rute, 40 perhentian:** Merak (`11` stasiun, Rp3.000), Pangrango Sukabumi (`10`, mulai Rp45.000), Siliwangi Sukabumi–Cianjur–Cipatat (`9`, tarif 3 zona Rp2.000/Rp3.000/Rp5.000), dan Walahar Cikarang–Purwakarta (`10`, Rp4.000).
- **Whoosh + KA Feeder — 2 rute teknis lintas region, 5 perhentian:** Halim–Karawang–Padalarang–Tegalluar, dengan Feeder Padalarang–Bandung; operasional `06:00–21:00 WIB`, tarif dinamis Premium Economy mulai Rp125.000–Rp250.000.
- **Jalur Priangan Timur:** Commuter Line Bandung Raya, Garut–Banjar, serta simpul Purwakarta–Padalarang terhubung ke graf Bandung Raya.
- **Metro Jabar Trans (`mode: mjt`) — 8 rute, 396 halte:** mencakup K1–K6 serta feeder; tarif umum Rp4.900 dan integrasi feeder MJT berlaku 120 menit dengan tarif Rp0 sesuai aturan data.
- **Pantura Cirebon + BRT Trans Cirebon — 1 rute, 44 halte**, serta **DAMRI BIJB Kertajati — 4 rute, 5 perhentian**.
- **Bus Bodetabek — 12 rute, 317 perhentian:** 12 koridor dari Bus Tayo, BisKita Depok/Bekasi/Pakuan, Trans Beken, dan Trans Wibawa Mukti; Trans Wibawa Mukti (`WB-K1`) beroperasi `05:00–21:00 WIB` dengan tarif Rp4.300.

### 2. Yogyakarta–Solo (`diy_solo`) — 12 rute, 314 perhentian, 133 transfer

- **KRL Commuter Line Yogyakarta–Palur (`mode: krl_diy`) — 1 rute, 13 stasiun**, tarif flat Rp8.000 (`04:55–22:55 WIB`).
- **KA Bandara YIA (`mode: ka_yia`) — 1 rute, 3 stasiun** *(Yogyakarta – Wates – Bandara YIA)*, tarif reguler Rp20.000 (`04:20–21:30 WIB`).
- **Trans Jogja (`mode: trans_jogja`) — 10 koridor utama (`1A`, `1B`, `2A`, `2B`, `3A`, `3B`, `4A`, `4B`, `8`, `10`), 298 halte unik**, tarif flat non-tunai Rp2.700 (`05:30–20:30 WIB`).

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
│   └── shared/                               # @transit/shared — Konstanta bersama (10 mode, kategori/severity, TTL)
├── db/
│   ├── schema.sql                            # Skema PostgreSQL + PostGIS (11 tabel + view active_reports)
│   ├── migrations/                           # 28 migrasi SQL idempoten (001–028, termasuk ekspansi Jawa Barat)
│   ├── scripts/                              # load-all.sh, migrate.mjs, setup-test-db.mjs, seed-demo-reports.mjs, importer
│   └── seeds/                                # Seed KRL Bogor, GTFS TransJakarta (parsial), & transfer awal
├── data/                                     # 13 dokumen verifikasi sumber (*_sources.md) + Excel KRL Bogor
├── docs/
│   ├── architecture.md                       # Arsitektur teknis backend, routing, tarif, multi-wilayah, WebSocket, & PWA
│   ├── prd.md                                # Spesifikasi produk (v0.4)
│   ├── screenshots/                          # 10 tangkapan layar aplikasi otomatis (WebP teroptimasi)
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

Seluruh data jaringan, koordinat, jam operasional, dan aturan tarif dicatat dengan URL dan tanggal verifikasi pada 13 dokumen sumber berikut (status verifikasi mayoritas **`partial`** karena jadwal/jarak/transit sebagian bersifat estimasi):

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

**Catatan & disclaimer:**
- **Cakupan TransJakarta & Bus Bodetabek bersifat sebagian:** TransJakarta mencakup **31 rute BRT** + **1 rute `P11`**, sedangkan Bus Bodetabek hanya memuat halte/koridor yang memiliki koordinat nyata di OSM (beberapa halte mikro & koridor yang belum di OSM dicatat jujur di [data/bodetabek_bus_sources.md](data/bodetabek_bus_sources.md)).
- **Jam operasional vs jam tarif:** `route_service_windows` adalah satu-satunya sumber jam operasional routing (baris `is_assumed = TRUE` tidak memblokir rute, hanya menampilkan `"jam perkiraan"`), sedangkan `fares.active_hours` di `fare.service.js` hanya mengatur periode berlakunya aturan tarif.
- **Disclaimer estimasi:** seluruh tarif, jam operasional, dan durasi di aplikasi bersifat **estimasi** berdasarkan aturan tarif statis, jarak PostGIS/Haversine koordinat OSM, headway per periode, dan durasi rata-rata segmen; bukan jadwal atau penagihan resmi operator. Hari libur nasional mengikuti pola akhir pekan.
- **Atribusi:** data GTFS TransJakarta bersumber dari **PT Transportasi Jakarta** dengan lisensi **CC BY 4.0** (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`) dan arsip dasar TUMI Data Hub (proyek portofolio non-komersial); peta & koordinat memanfaatkan **OpenStreetMap** (`© OpenStreetMap contributors`, ODbL 1.0) serta **Wikidata** (`P625`, CC0).

## Arsitektur Multi-Wilayah dan Graf Jawa Barat

Mulai migrasi `014_add_regions.sql` hingga `028_add_damri_kertajati.sql`, Nusantra memiliki tiga kode region teknis tetapi dua jaringan UI aktif: `jabodetabek` + `bandung_raya` disatukan sebagai Jabodetabek–Jawa Barat, sementara `diy_solo` tetap terpisah.

- **Model data:** tabel `regions` (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`) menjadi induk bagi kolom `region_code` (default `'jabodetabek'`) di tabel `stops`, `routes`, `fares`, dan `data_sources`. Tabel relasional (`transfers`, `route_stops`, `route_service_windows`, `reports`) menurunkan wilayahnya lewat relasi ke `stops`/`routes`.
- **Konvensi kode tarif (`fares.code`):** unik secara global sehingga setiap wilayah/operator wajib memakai prefiks unik (mis. `BDG-KA-LOKAL`, `BDG-MJT`, `DIY-KRL-PALUR`, `BODETABEK-BOGOR`, `BODETABEK-DEPOK`, `BODETABEK-BEKASI`, `BODETABEK-BEKASI-TB`, `BODETABEK-TANGERANG`).
- **Region Switcher UI (Fase B):** `useRegion` + `RegionSwitcher` menyinkronkan wilayah aktif dengan query `?region=` dan `localStorage`, memuat filter moda dinamis per wilayah, memindahkan peta Leaflet (`flyTo`), serta menangani tarif `null` (`"Tarif belum tersedia"`) terpisah dari tarif gratis valid `Rp0` (`"Rp0 (gratis)"`).
- **Utang teknis yang sengaja ditunda:** generalisasi `wibTime.js` per zona waktu region (`Asia/Makassar`, `Asia/Jayapura`), filter wilayah WebSocket `subscribe_all`, dan mesin rute antarkota/antarpulau berbasis jadwal tetap.

## Pengujian

Suite otomatis saat ini mencakup **`170` tes API** (Vitest + Supertest terhadap PostgreSQL/PostGIS nyata) dan **`77` tes E2E Playwright + Axe WCAG 2A/2AA** (desktop & mobile):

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
2. **Buat migrasi SQL idempoten:** tambahkan file baru di `db/migrations/` dengan nomor urut berikutnya (mis. `020_add_<nama>.sql`) dengan guard superset `DO $$` bila menambah nilai `mode`. Jangan mengubah file di `db/seeds/` atau migrasi lama.
3. **Jalankan & uji migrasi:** `db/scripts/load-all.sh` dan `db/scripts/migrate.mjs` memuat seluruh `db/migrations/*.sql` secara otomatis. Jalankan `npm run db:migrate` **dua kali** berturut-turut untuk memastikan idempotensi, lalu jalankan `npm run db:test:setup` dan tes API.

## Service Worker & Pembaruan Cache PWA

- `apps/web/next.config.mjs` menghitung satu ID build lewat `generateBuildId` dan meneruskannya ke `NEXT_PUBLIC_BUILD_ID` untuk `CACHE_VERSION` di `apps/web/src/app/sw.js/route.js`.
- Worker baru tidak memaksa `skipWaiting()` saat install; `PwaRegister` menampilkan toast **"Versi baru tersedia"** dengan tombol **"Muat ulang"** agar pengguna tidak terganggu saat mengisi laporan, lalu menghapus cache lama pada event `activate`.
- Untuk membersihkan Service Worker saat pengembangan lokal: DevTools → **Application** → **Service Workers** → **Unregister**, lalu **Storage** → **Clear site data**.

## Roadmap

Arah pengembangan berdasarkan [docs/prd.md](docs/prd.md):

- ~~**Ekspansi penuh Jabodetabek–Jawa Barat + Yogyakarta–Solo:**~~ **Selesai** (`020`–`028`: Merak, Sukabumi/Cianjur/Cipatat, Whoosh + Feeder, Walahar, Purwakarta–Padalarang, Garut–Banjar, Pantura Cirebon, Trans Wibawa Mukti, feeder MJT 120 menit, BRT Trans Cirebon, dan DAMRI Kertajati).
- **Koneksi antarkota/antarpulau:** jadwal tetap untuk kereta jarak jauh, kapal/ferry, pesawat, serta kota/provinsi Indonesia lain menggunakan mesin terpisah dari routing berbasis headway.
- **Perluasan koridor & cakupan lokal:** tambahan rute TransJakarta dari GTFS resmi (dengan paginasi/bbox server-side untuk `GET /api/stops`), Koridor 2 Trans Depok saat beroperasi, serta aktivasi LRT Jakarta Matraman/Proklamasi dan MRT Jakarta Fase 2A.
- **Multi-zona waktu & WebSocket per wilayah:** generalisasi `wibTime.js` untuk WITA/WIT (persiapan Surabaya, Makassar, Bali) serta filter wilayah pada WebSocket `subscribe_all`.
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
