# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](.nvmrc)

Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.

> **Cakupan saat ini (per 2026-12-06):** Jabodetabek, angkutan darat (**KRL Commuter Line**, **KA Bandara**, **TransJakarta**, **MRT Jakarta**, **LRT Jabodebek**, dan **LRT Jakarta** — **44 rute**, **653 perhentian**, **660 tautan transfer**). Moda laut, moda udara, serta kota lain di Indonesia merupakan arah pengembangan (*akan datang*).

## Tampilan Aplikasi

| Desktop (Terang & Gelap) | Mobile (390×844) |
| :---: | :---: |
| ![Peta utama Nusantra desktop tema terang dengan klaster perhentian dan status live](docs/screenshots/desktop-map-light.webp) | ![Hasil rute Bogor ke Bundaran HI pada mobile tema gelap pukul 07:30 WIB](docs/screenshots/mobile-route-dark.webp) |
| ![Peta utama Nusantra desktop tema gelap dengan jaringan lintas Jabodetabek](docs/screenshots/desktop-map-dark.webp) | ![Halaman detail Stasiun Manggarai di mobile menampilkan laporan komunitas demo](docs/screenshots/mobile-stop-detail-demo.webp) |
| ![Hasil pencarian rute Bogor ke Bundaran HI Bank DKI di desktop pukul 07:30 WIB](docs/screenshots/desktop-route-bogor-hi.webp) | ![Formulir lapor kondisi ReportSheet maksimal 3 ketukan di mobile](docs/screenshots/mobile-report-sheet.webp) |

<details>
<summary>Lihat tangkapan layar halaman /tentang (atribusi & cakupan otomatis dari API)</summary>

![Halaman Tentang Nusantra di desktop menampilkan cakupan jaringan dan sumber data otomatis](docs/screenshots/desktop-about.webp)

</details>

## Fitur

- **Perencana rute multimoda:** menghubungkan KRL Commuter Line, KA Bandara Soekarno-Hatta, TransJakarta, MRT Jakarta, LRT Jabodebek, dan LRT Jakarta hingga 3 alternatif langkah-per-langkah dengan filter moda, 3 mode urut (**Tercepat**, **Termurah** dengan rasio waktu wajar, **Minim transit**), deep-link URL, favorit, dan riwayat lokal.
- **Estimasi tarif & integrasi JakLingko:** menghitung tarif per operator (jarak KRL/LRT Jabodebek, matriks resmi 13×13 MRT Jakarta, tarif terpisah KA Bandara, flat TransJakarta/LRT Jakarta) serta **Tarif Integrasi JakLingko** (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir untuk kombinasi `>= 2` moda TJ BRT/MRT/LRT Jakarta), lengkap dengan label `perkiraan` bila tarif atau transit belum pasti.
- **Jam operasional & pilih jam berangkat (WIB):** mengevaluasi jadwal layanan per rute dari `route_service_windows`, toleransi 30 menit khusus KRL, peringatan layanan terakhir, serta estimasi jam buka pertama saat layanan tutup.
- **Laporan komunitas real-time:** kirim status kepadatan/gangguan tanpa login (`<= 3` ketukan), siaran langsung via WebSocket `/ws`, kedaluwarsa otomatis (60 mnt / 180 mnt), upvote, konfirmasi `"Sudah normal"`, batal 30 detik, auto-hide flag, dan panel moderasi `/admin` dengan audit log.
- **PWA offline-aware & mode gelap:** banner status offline tanpa menyajikan status kepadatan basi, Service Worker terikat ID build dengan toast pembaruan ramah (`"Versi baru tersedia"`), serta tema terang/gelap/sistem tanpa FOUC.
- **Aksesibilitas & pengujian otomatis:** uji otomatis unit + integrasi PostgreSQL/PostGIS (`16` file, `116` tes Vitest/Supertest), Playwright E2E + Axe WCAG 2A/2AA (`37` tes desktop & mobile), dan pipeline GitHub Actions CI.
- **Fondasi multi-wilayah:** tabel `regions`, endpoint `GET /api/regions`, filter `?region=` pada `/api/stops`, `/api/stops/nearby`, dan `/api/meta/sources`, serta isolasi cache graf dan aturan tarif per wilayah.

## Arsitektur Singkat

```mermaid
flowchart LR
  Web["@transit/web (Next.js 15 PWA + Leaflet)"] -->|"REST /api/*"| API["@transit/api (Express 4)"]
  Web <-->|"WebSocket /ws"| WS["Live Report Hub"]
  API --> NetCache["Cache Graf per Wilayah"]
  NetCache --> DB[("PostgreSQL 16 + PostGIS 3.4")]
  API --> DB
  API --> WS
```

Penjelasan rinci mengenai model jaringan, mesin routing Dijkstra, mesin tarif, WebSocket laporan komunitas, Service Worker, dan fondasi multi-wilayah tersedia di [docs/architecture.md](docs/architecture.md).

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

Saat volume masih kosong, container `transit-db` otomatis menjalankan `db/scripts/load-all.sh` (skema, seed dasar, dan seluruh migrasi `001`–`016`). Buka **http://localhost:3000** (API di **http://localhost:4000**, health check: `GET /api/health`).

---

## Cakupan Jaringan Saat Ini

Angka jaringan aktif dari database `transit_companion` (`GET /api/meta/sources` & `GET /api/regions`, diverifikasi **per 2026-12-06**, memuat `db/schema.sql`, seed dasar, dan **16 migrasi** `001`–`016`): **1 wilayah aktif (`jabodetabek`)**, **44 rute aktif**, **653 perhentian aktif**, **660 tautan transfer**, **8 aturan tarif aktif**, **64 jendela jam layanan** (44/44 rute; 4 rute memakai jam asumsi), dan **13 entri sumber data**.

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
│   └── shared/                               # @transit/shared — Konstanta bersama (mode, kategori/severity, TTL)
├── db/
│   ├── schema.sql                            # Skema PostgreSQL + PostGIS (11 tabel + view active_reports)
│   ├── migrations/                           # 16 migrasi SQL idempoten (001–016, termasuk moderation_log & regions)
│   ├── scripts/                              # load-all.sh, migrate.mjs, setup-test-db.mjs, seed-demo-reports.mjs, importer
│   └── seeds/                                # Seed KRL Bogor, GTFS TransJakarta (parsial), & transfer awal
├── data/                                     # 10 dokumen verifikasi sumber (*_sources.md) + Excel KRL Bogor
├── docs/
│   ├── architecture.md                       # Arsitektur teknis backend, routing, tarif, WebSocket, & PWA
│   ├── prd.md                                # Spesifikasi produk (v0.3)
│   ├── screenshots/                          # Tangkapan layar aplikasi otomatis (WebP teroptimasi)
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

Seluruh data jaringan, koordinat, jam operasional, dan aturan tarif dicatat dengan URL dan tanggal verifikasi pada dokumen sumber berikut (status verifikasi mayoritas **`partial`** karena jadwal/jarak/transit sebagian bersifat estimasi):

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

**Catatan & disclaimer:**
- **Cakupan TransJakarta bersifat sebagian:** hanya mencakup **31 rute BRT** + **1 rute `P11`** (total 32 rute & 528 halte), belum mencakup seluruh koridor non-BRT, pengumpan, maupun Mikrotrans.
- **Jam operasional vs jam tarif:** `route_service_windows` adalah satu-satunya sumber jam operasional routing (baris `is_assumed = TRUE` tidak memblokir rute, hanya menampilkan `"jam perkiraan"`), sedangkan `fares.active_hours` di `fare.service.js` hanya mengatur periode berlakunya aturan tarif.
- **Disclaimer estimasi:** seluruh tarif, jam operasional, dan durasi di aplikasi bersifat **estimasi** berdasarkan aturan tarif statis, jarak PostGIS/koordinat, headway per periode, dan durasi rata-rata segmen; bukan jadwal atau penagihan resmi operator. Hari libur nasional mengikuti pola akhir pekan.
- **Atribusi:** data GTFS TransJakarta bersumber dari **PT Transportasi Jakarta** dengan lisensi **CC BY 4.0** (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`) dan arsip dasar TUMI Data Hub (proyek portofolio non-komersial); peta & koordinat memanfaatkan **OpenStreetMap** (`© OpenStreetMap contributors`, ODbL) serta **Wikidata** (`P625`, CC0).

## Fondasi Multi-Wilayah

Mulai migrasi `014_add_regions.sql`, skema dan API mendukung banyak wilayah metropolitan secara backward-compatible dengan wilayah bawaan `jabodetabek`:

- **Model data:** tabel `regions` (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`) menjadi induk bagi kolom `region_code` (default `'jabodetabek'`) di tabel `stops`, `routes`, `fares`, dan `data_sources`. Tabel relasional (`transfers`, `route_stops`, `route_service_windows`, `reports`) tidak menyimpan `region_code` terpisah — wilayahnya diturunkan lewat relasi ke `stops`/`routes`.
- **Konvensi kode tarif (`fares.code`):** kolom `fares.code` bersifat `UNIQUE` secara global. Saat menambah wilayah baru, setiap kode aturan tarif **wajib diawali prefiks wilayah** (mis. `BDG-BRT`, `BDG-KRL`, `SBY-BUS`) agar tidak bentrok dengan wilayah lain.
- **Endpoint & aturan region:** `GET /api/regions` memuat daftar wilayah; `?region=<code>` opsional pada `/api/stops`, `/api/stops/nearby`, dan `/api/meta/sources` (default `jabodetabek`; format slug `^[a-z0-9_]+$` dan wajib terdaftar, selain itu `400`). `GET /api/routes/plan` menurunkan wilayah dari stasiun asal (`400` lintas wilayah, `422` `coming_soon` atau non-`Asia/Jakarta`).
- **Syarat Fase B (frontend):** sebelum mengaktifkan pemilih wilayah di UI, komponen hasil rute harus menangani `total_est_fare_idr === null` / `fare_unavailable: true` dengan menampilkan label seperti `"Tarif belum tersedia"` (bukan `Rp0`).
- **Utang teknis yang sengaja ditunda:** generalisasi `wibTime.js` per zona waktu region (`Asia/Makassar`, `Asia/Jayapura`), filter wilayah WebSocket `subscribe_all`, guard/aturan tarif khusus kota kedua, dan rute antarkota/antarpulau berbasis jadwal.

## Pengujian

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
2. **Buat migrasi SQL idempoten:** tambahkan file baru di `db/migrations/` dengan nomor urut berikutnya (mis. `017_add_<nama>.sql`). Jangan mengubah file di `db/seeds/` atau migrasi lama.
3. **Jalankan & uji migrasi:** `db/scripts/load-all.sh` dan `db/scripts/migrate.mjs` memuat seluruh `db/migrations/*.sql` secara otomatis. Jalankan `npm run db:migrate` **dua kali** berturut-turut untuk memastikan idempotensi, lalu jalankan `npm run db:test:setup` dan tes API.

## Service Worker & Pembaruan Cache PWA

- `apps/web/next.config.mjs` menghitung satu ID build lewat `generateBuildId` dan meneruskannya ke `NEXT_PUBLIC_BUILD_ID` untuk `CACHE_VERSION` di `apps/web/src/app/sw.js/route.js`.
- Worker baru tidak memaksa `skipWaiting()` saat install; `PwaRegister` menampilkan toast **"Versi baru tersedia"** dengan tombol **"Muat ulang"** agar pengguna tidak terganggu saat mengisi laporan, lalu menghapus cache lama pada event `activate`.
- Untuk membersihkan Service Worker saat pengembangan lokal: DevTools → **Application** → **Service Workers** → **Unregister**, lalu **Storage** → **Clear site data**.

## Roadmap

Arah pengembangan terencana berdasarkan [docs/prd.md](docs/prd.md) dan fondasi multi-wilayah:

- **Fase B — UI Multi-Wilayah:** pemilih wilayah di peta/aplikasi, tampilan label `"Tarif belum tersedia"` untuk `fare_unavailable: true` / `fare === null`, serta filter wilayah pada WebSocket `subscribe_all`.
- **Perluasan TransJakarta (Gelombang lanjutan):** impor tambahan rute BRT & TransJabodetabek dari GTFS resmi beserta paginasi/bbox/search server-side untuk `GET /api/stops` dan flag eksplisit area berbayar pada `transfers`.
- **Kota kedua & multi-zona waktu:** penambahan wilayah metropolitan kedua (mis. Bandung Raya / Surabaya) beserta generalisasi `wibTime.js` untuk WIB/WITA/WIT.
- **Pembaruan jaringan Jabodetabek:** aktivasi LRT Jakarta Matraman & Proklamasi serta MRT Jakarta Fase 2A saat resmi beroperasi.
- **Moda antarkota & antarpulau:** perencanaan rute berbasis jadwal keberangkatan tetap (kereta antarkota, kapal/ferry, penerbangan) di fase terpisah.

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
