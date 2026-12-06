# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)

Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.

> **Cakupan saat ini:** Jabodetabek, angkutan darat (**KRL Commuter Line**, **KA Bandara**, **TransJakarta**, **MRT Jakarta**, **LRT Jabodebek**, dan **LRT Jakarta**). Moda laut, moda udara, serta kota lain di Indonesia merupakan arah pengembangan (*akan datang*).

## Cakupan Jaringan Saat Ini

Total data aktif yang dimuat oleh skema, seed, dan migrasi `001`–`009`: **44 rute** dan **653 titik perhentian** (terhubung melalui **660 tautan transfer jalan kaki**).

- **KRL Commuter Line & KA Bandara (`mode: krl`) — 8 rute, 85 stasiun:**
  - KRL Bogor Line (`B`, Jakarta Kota – Bogor) + Cabang Nambo (`B`, Jakarta Kota – Nambo)
  - KRL Cikarang Line (`C`, Cikarang – Kampung Bandan via Manggarai & via Pasar Senen)
  - KRL Rangkasbitung Line (`R`, Tanah Abang – Rangkasbitung, termasuk Stasiun Jatake)
  - KRL Tangerang Line (`T`, Duri – Tangerang)
  - KRL Tanjung Priok / Pink Line (`TP`, Jakarta Kota – Tanjung Priok, termasuk Stasiun JIS satu arah barat)
  - KA Bandara Soekarno-Hatta / Basoetta (`A`, Manggarai – Bandara Soekarno-Hatta, pola reguler 6 stasiun)
- **TransJakarta (`mode: transjakarta`) — 32 rute, 528 halte:**
  - **31 rute & 519 halte** dari seed GTFS (`db/seeds/tj_gtfs_seed.sql`, cakupan sebagian)
  - **1 rute & 9 halte baru** TransJabodetabek `P11` (Bogor – Blok M) dari migrasi `003`
- **MRT Jakarta (`mode: mrt`) — 1 rute, 13 stasiun:**
  - Jalur Utara–Selatan Fase 1 (`M`, Lebak Bulus Grab – Bundaran HI Bank DKI)
- **LRT (`mode: lrt`) — 3 rute, 27 stasiun:**
  - LRT Jabodebek Cibubur Line (`CB`, Dukuh Atas – Harjamukti, 12 stasiun) & Bekasi Line (`BK`, Dukuh Atas – Jatimulya, 14 stasiun; berbagi 8 stasiun trunk Dukuh Atas – Cawang, total 18 stasiun unik)
  - LRT Jakarta (`LJ`, Pegangsaan Dua – Manggarai, 9 stasiun aktif Fase 1A + 1B per 3 Desember 2026; Matraman & Proklamasi sementara melintas langsung)

## Prasyarat

- **Node.js** `>= 20` (disarankan **Node 22**, lihat [.nvmrc](.nvmrc))
- **npm** `>= 10` (terpasang bersama Node.js)
- **Docker Desktop** (aktifkan backend **WSL2** di Windows) untuk menjalankan PostgreSQL + PostGIS secara lokal

## Setup Lokal dari Nol

### 1. Clone & install dependensi

```powershell
git clone https://github.com/IGhifari/nusantra.git
cd nusantra
npm install
```

### 2. Salin file environment

**Windows PowerShell:**

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

**macOS / Linux / Git Bash:**

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Nilai default `DATABASE_URL` di `apps/api/.env.example` cocok dengan konfigurasi default `docker-compose.yml`. Jika port host atau kredensial diubah lewat `.env` di root, sesuaikan `DATABASE_URL` di `apps/api/.env`.

### 3. Jalankan database (PostgreSQL + PostGIS)

```powershell
npm run db:up
```

Saat volume masih kosong, container `transit-db` otomatis menjalankan `db/scripts/load-all.sh` (mounted di `/docker-entrypoint-initdb.d/01_load-all.sh`) untuk memuat `db/schema.sql`, seluruh seed dasar, dan seluruh `db/migrations/*.sql` secara berurutan.

### 4. Jalankan aplikasi (web + api)

```powershell
npm run dev
```

- **Frontend (Next.js PWA):** `http://localhost:3000`
- **Backend (Express API + WebSocket):** `http://localhost:4000`

### 5. Verifikasi health check

**Windows PowerShell:**

```powershell
Invoke-RestMethod http://localhost:4000/api/health
```

**macOS / Linux / Git Bash:**

```bash
curl http://localhost:4000/api/health
```

Respons yang diharapkan:

```json
{"status":"ok","database":"connected"}
```

## Struktur Proyek

```text
nusantra/
├── .github/
│   ├── dependabot.yml                      # Pembaruan mingguan terkelompok (npm & github-actions)
│   └── workflows/
│       └── ci.yml                          # Pipeline CI: job validate (lint/test/build) & job e2e (Playwright + Axe)
├── apps/
│   ├── api/                                # @transit/api — Express 4 REST API + WebSocket (pg, ws)
│   └── web/                                # @transit/web — Next.js 15 App Router + Tailwind + Leaflet (PWA)
├── packages/
│   └── shared/                             # @transit/shared — Konstanta bersama (mode, kategori/severity, TTL)
├── db/
│   ├── schema.sql                          # Skema PostgreSQL + PostGIS (8 tabel inti + view active_reports)
│   ├── migrations/
│   │   ├── 001_extend_tj_fares.sql         # Perpanjangan masa berlaku tarif TransJakarta
│   │   ├── 002_moderation_log.sql          # Kolom & tabel audit moderasi laporan
│   │   ├── 003_add_tj_p11_route.sql        # Rute TransJabodetabek P11 (Bogor - Blok M) + transfer
│   │   ├── 004_add_krl_cikarang_line.sql   # KRL Cikarang Line (Blue Line) + transfer
│   │   ├── 005_add_krl_rangkasbitung_line.sql # KRL Rangkasbitung Line (Green Line) + transfer
│   │   ├── 006_add_krl_tangerang_line.sql  # KRL Tangerang Line (Brown Line) + transfer
│   │   ├── 007_add_krl_bogor_nambo_branch.sql # KRL Bogor Cabang Nambo (Red Line)
│   │   ├── 008_add_pink_line_and_basoetta.sql # KRL Tanjung Priok (Pink Line) & KA Bandara Basoetta
│   │   ├── 009_add_mrt_and_lrt.sql         # Ekspansi mode mrt/lrt, tarif, MRT Jakarta, LRT Jabodebek & Jakarta
│   │   ├── 010_community_resolve_and_cancel.sql # Konfirmasi "Sudah normal", batal 30 dtk, & aksi reopen admin
│   │   ├── 011_note_review_flag.sql        # Penanda tinjauan otomatis catatan (needs_review) & aksi auto_flag/clear_review
│   │   ├── 012_route_service_hours.sql     # Jam operasional & headway per periode WIB (route_service_windows)
│   │   ├── 013_data_sources.sql            # Metadata sumber data & atribusi otomatis (data_sources)
│   │   ├── 014_add_regions.sql             # Fondasi multi-wilayah: tabel regions & region_code pada tabel inti
│   │   ├── 015_add_jaklingko_data_source.sql # Metadata verifikasi aturan tarif integrasi JakLingko (data_sources)
│   │   └── 016_add_tj_transit_fare_source.sql # Metadata verifikasi parsial aturan tarif transit TransJakarta (data_sources)
│   ├── scripts/
│   │   ├── load-all.sh                     # Skrip POSIX terpadu: schema -> seeds -> semua migrasi (Docker/CI/test)
│   │   ├── migrate.mjs                     # Runner seluruh db/migrations/*.sql ke container transit-db
│   │   ├── setup-test-db.mjs               # Menyiapkan database transit_companion_test memakai load-all.sh
│   │   ├── import_krl_excel.py             # Impor idempotent Excel KRL -> SQL seed
│   │   └── import_gtfs_tj.py               # Impor idempotent GTFS TransJakarta -> SQL seed
│   └── seeds/
│       ├── krl_bogor_seed.sql              # Seed 24 stasiun & rute KRL Bogor Line + aturan tarif awal
│       ├── tj_gtfs_seed.sql                # Seed parsial 31 rute & 519 halte TransJakarta dari GTFS
│       ├── tj_starter_seed.sql             # Seed minimal TransJakarta (fallback, tidak dipakai default init)
│       └── transfers_krl_tj.sql            # Seed transfer jalan kaki KRL <-> TJ & antar-koridor TJ
├── data/
│   ├── stasiun_bogor_line.xlsx             # Sumber data awal KRL Bogor Line & aturan tarif
│   ├── p11_sources.md                      # Sumber & catatan TransJabodetabek P11
│   ├── blue_line_sources.md                # Sumber & catatan KRL Cikarang Line
│   ├── green_line_sources.md               # Sumber & catatan KRL Rangkasbitung Line
│   ├── brown_line_sources.md               # Sumber & catatan KRL Tangerang Line
│   ├── nambo_branch_sources.md             # Sumber & catatan KRL Bogor Cabang Nambo
│   ├── pink_basoetta_sources.md            # Sumber & catatan KRL Pink Line & KA Bandara Basoetta
│   ├── mrt_lrt_sources.md                  # Sumber & catatan MRT Jakarta, LRT Jabodebek, & LRT Jakarta
│   ├── service_hours_sources.md            # Sumber jam operasional & headway per lini (WIB)
│   ├── jaklingko_fare_sources.md           # Verifikasi aturan tarif integrasi JakLingko (PT JakLingko Indonesia)
│   └── tj_transit_fare_sources.md          # Verifikasi parsial aturan tarif transit TransJakarta (PT Transjakarta)
├── design-system/
│   └── transit-companion/                  # MASTER.md, tokens.css, tokens.json (panduan & token desain)
├── docs/
│   └── prd.md                              # Dokumen spesifikasi produk (v0.3)
├── .gitattributes                          # Aturan line ending (LF wajib untuk *.sh)
├── .nvmrc                                  # Versi Node.js yang disarankan (22)
├── docker-compose.yml                      # Service PostgreSQL + PostGIS 16-3.4
└── package.json                            # Konfigurasi npm workspaces & script root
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
| `npm run db:up` | Menyalakan container PostgreSQL + PostGIS di background (`docker compose up -d db`) |
| `npm run db:down` | Menghentikan container database (`docker compose down`) |
| `npm run db:logs` | Melihat log container database secara live |
| `npm run db:reset` | Menghapus volume data lalu membuat ulang database dari nol via `load-all.sh` (`down -v` + `up -d`) |
| `npm run db:migrate` | Menjalankan seluruh file `db/migrations/*.sql` secara berurutan ke container `transit-db` yang sedang berjalan |
| `npm run db:test:setup` | Membuat database `transit_companion_test` di container `transit-db` lalu memuat schema, seed, dan migrasi via `load-all.sh` |
| `npm run seed:demo-reports` | Menyisipkan laporan contoh `[Demo]` di beberapa halte/moda untuk pengembangan lokal (otomatis menolak jalan jika `NODE_ENV=production`; aman dijalankan ulang) |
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
| `RESOLVE_IP_DEDUP_MIN` | `10` | Jendela deduplikasi IP in-memory (menit) untuk konfirmasi `"Sudah normal"` non-pelapor pada laporan yang sama. **Keterbatasan:** pengguna sah di balik jaringan CGNAT/WiFi publik yang berbagi IP sama bisa tertolak dalam jendela ini, dan state dedup hilang saat server restart |
| `REPORT_CANCEL_WINDOW_SEC` | `30` | Jendela waktu (detik) bagi pembuat laporan untuk membatalkan laporannya sendiri (`DELETE /api/reports/:id/own`) |
| `KRL_SERVICE_TOLERANCE_MIN` | `30` | Toleransi jam operasional khusus moda KRL (menit) sebelum/sesudah window lini; di dalam toleransi rute tetap lolos dengan peringatan `"jam perkiraan"`, baru diblokir jika lewat `> 30` menit (moda lain tidak memakai toleransi) |
| `CHEAPEST_MAX_TIME_RATIO` | `2.5` | Opsional: batas rasio waktu tempuh maksimum terhadap rute tercepat untuk kandidat `sort=cheapest` (angka `> 0`, default `2.5`; set `0` untuk menonaktifkan). Kandidat yang melampaui rasio dibuang kecuali tidak ada kandidat lain |
| `PROFANITY_WORDS` | *(opsional)* | Daftar kata tambahan (dipisah koma) untuk penandaan otomatis `needs_review` pada catatan laporan bebas di luar daftar bawaan |
| `DATABASE_URL_TEST` | *(opsional)* | URL PostgreSQL khusus integration test & E2E (nama DB **wajib mengandung `test`**, mis. `transit_companion_test`). Jika kosong, integration test dilewati otomatis |

Membuat `ADMIN_KEY` yang kuat (64 karakter hex):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Frontend (`apps/web/.env.local`)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | URL dasar API backend (juga dipakai membangun URL WebSocket `/ws`) |
| `NEXT_PUBLIC_BUILD_ID` | *(otomatis `<git-sha>-<timestamp>`)* | Override opsional untuk ID build Next.js dan versi cache Service Worker (`tc-static-*` / `tc-stops-*`) |

### Docker Compose & Skrip DB (opsional, override lewat shell atau `.env` di root)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `POSTGRES_USER` | `postgres` | Username database container `transit-db` (juga dibaca `migrate.mjs`, `setup-test-db.mjs`, `load-all.sh`) |
| `POSTGRES_PASSWORD` | `postgres` | Password database container `transit-db` |
| `POSTGRES_DB` | `transit_companion` | Nama database utama container `transit-db` (juga dibaca `migrate.mjs`, `load-all.sh`) |
| `POSTGRES_PORT` | `5432` | Port host yang dipetakan ke port `5432` container |
| `POSTGRES_TEST_DB` | `transit_companion_test` | Nama database test yang dibuat oleh `npm run db:test:setup` (wajib mengandung `test`) |
| `DB_DIR` | *(otomatis)* | Override direktori `db/` untuk `db/scripts/load-all.sh` (opsional; otomatis mendeteksi `/db` atau `./db`) |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | *(opsional)* | Variabel standar `psql` yang didukung `db/scripts/load-all.sh` saat dijalankan tanpa `DATABASE_URL` |

## Data dan Sumber

Seluruh data jaringan, koordinat, dan aturan tarif dicatat dengan URL dan tanggal verifikasi pada masing-masing dokumen sumber:

| Lini / Layanan | Ringkasan Sumber | Tanggal Verifikasi | Dokumen Sumber |
| --- | --- | --- | --- |
| **TransJakarta (seed dasar)** | GTFS TransJakarta via TUMI Data Hub (`gtfs-jakarta`); memuat sebagian jaringan (**31 rute**, **519 halte**) | April 2024 | `db/seeds/tj_gtfs_seed.sql` |
| **TransJabodetabek P11 (Bogor – Blok M)** | GTFS resmi PT Transportasi Jakarta (`gtfs.transjakarta.co.id`, arsip `2026-11-20`) | 3 Desember 2026 | [data/p11_sources.md](data/p11_sources.md) |
| **KRL Bogor Line (utama)** | Wikipedia (`KAI Commuter Bogor Line`) + koordinat OpenStreetMap Nominatim (`stasiun_bogor_line.xlsx`) | 2026 (seed awal) | `data/stasiun_bogor_line.xlsx` |
| **KRL Bogor Cabang Nambo** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/nambo_branch_sources.md](data/nambo_branch_sources.md) |
| **KRL Cikarang Line (Blue Line)** | KAI Commuter, Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/blue_line_sources.md](data/blue_line_sources.md) |
| **KRL Rangkasbitung Line (Green Line)** | KAI Commuter (Gapeka 2026 & Stasiun Jatake), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/green_line_sources.md](data/green_line_sources.md) |
| **KRL Tangerang Line (Brown Line)** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/brown_line_sources.md](data/brown_line_sources.md) |
| **KRL Tanjung Priok (Pink) & KA Bandara Basoetta** | KAI Commuter (Gapeka 2026, operasional JIS satu arah), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/pink_basoetta_sources.md](data/pink_basoetta_sources.md) |
| **MRT Jakarta, LRT Jabodebek, & LRT Jakarta** | PT MRT Jakarta (Pergub DKI 34/2019), PT KAI LRT Jabodebek, PT LRT Jakarta (Fase 1A + 1B aktif), OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/mrt_lrt_sources.md](data/mrt_lrt_sources.md) |
| **Jam Operasional & Headway per Periode (WIB)** | GTFS Resmi PT Transportasi Jakarta (20 Nov 2026, CC BY 4.0, per rute), PT MRT Jakarta, PT KAI / KAI Commuter (Gapeka 2026), PT LRT Jakarta | 5 Desember 2026 | [data/service_hours_sources.md](data/service_hours_sources.md) |
| **Tarif Integrasi JakLingko (Jabodetabek)** | PT JakLingko Indonesia — FAQ Tarif Integrasi (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir; TJ BRT + MRT + LRT Jakarta) | 5 Desember 2026 | [data/jaklingko_fare_sources.md](data/jaklingko_fare_sources.md) |
| **Aturan Tarif Transit TransJakarta** | PT Transjakarta (akun resmi X, balasan layanan pelanggan; BRT–BRT area berbayar gratis, keluar halte / non-BRT bayar ulang; status `partial`) | 6 Desember 2026 | [data/tj_transit_fare_sources.md](data/tj_transit_fare_sources.md) |

**Catatan & keterbatasan data:**
- **Cakupan TransJakarta bersifat sebagian:** seed `db/seeds/tj_gtfs_seed.sql` hanya memuat **31 rute** dan **519 halte** (bukan seluruh koridor, pengumpan non-BRT, maupun Mikrotrans), ditambah 1 rute `P11` dan 9 halte baru pada migrasi `003` (total 32 rute & 528 halte).
- **Jam operasional (`route_service_windows`) vs jam tarif (`fares.active_hours`):** tabel `route_service_windows` adalah satu-satunya sumber kebenaran jam operasional layanan untuk routing (`GET /api/routes/plan?depart_at=HH:MM|ISO`, WIB/UTC+7); baris dengan `is_assumed = TRUE` tidak memblokir rute tetapi menampilkan peringatan `"jam perkiraan"`. Sementara itu `fares.active_hours` di `fare.service.js` hanya mengatur periode berlakunya aturan tarif (mis. tarif pagi TransJakarta `05:00–07:00` atau tarif peak LRT Jabodebek).
- **Metadata otomatis (`/api/meta/sources` & `/tentang`):** halaman `/tentang` memuat jumlah rute/halte/transfer dan daftar atribusi sumber data langsung dari `GET /api/meta/sources` (tabel `data_sources`), dijaga konsistensinya terhadap `data/*_sources.md` oleh integration test CI.
- **Verifikasi berkala:** tarif, daftar stasiun aktif, jam operasional, dan headway diverifikasi per tanggal yang tertulis di dokumen sumber masing-masing dan perlu dicek ulang secara berkala mengikuti perubahan Gapeka, pembukaan stasiun baru (mis. MRT Fase 2A, LRT Jakarta Matraman & Proklamasi), atau penyesuaian tarif operator.
- **Disclaimer tarif & waktu tempuh:** seluruh tarif, jam operasional, dan durasi di aplikasi bersifat **estimasi** berdasarkan aturan tarif statis, jarak PostGIS/koordinat (pada lintas tanpa tabel jarak resmi), headway per periode, dan durasi antar perhentian; bukan jadwal atau penagihan resmi operator. Hari libur nasional mengikuti pola akhir pekan.
- **Atribusi:** data GTFS TransJakarta bersumber dari **PT Transportasi Jakarta** dengan lisensi **Creative Commons Attribution 4.0 International (CC BY 4.0)** (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`) dan arsip dasar TUMI Data Hub (proyek portofolio non-komersial); peta dan koordinat memanfaatkan OpenStreetMap (`© OpenStreetMap contributors`, ODbL) serta Wikidata (`P625`, CC0).

## Fondasi Multi-Wilayah

Mulai migrasi `014_add_regions.sql`, skema dan API mendukung banyak wilayah metropolitan secara backward-compatible dengan wilayah bawaan `jabodetabek`:

- **Model data:** tabel `regions` (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`) menjadi induk bagi kolom `region_code` (default `'jabodetabek'`) di tabel `stops`, `routes`, `fares`, dan `data_sources`. Tabel relasional (`transfers`, `route_stops`, `route_service_windows`, `reports`) tidak menyimpan `region_code` terpisah — wilayahnya diturunkan lewat relasi ke `stops`/`routes`.
- **Konvensi kode tarif (`fares.code`):** kolom `fares.code` bersifat `UNIQUE` secara global. Saat menambah wilayah baru, setiap kode aturan tarif **wajib diawali prefiks wilayah** (mis. `BDG-BRT`, `BDG-KRL`, `SBY-BUS`) agar tidak bentrok dengan wilayah lain.
- **Endpoint & aturan region:**
  - `GET /api/regions`: mengembalikan daftar wilayah beserta jumlah rute aktif, jumlah perhentian aktif, dan moda tersedia.
  - `GET /api/stops`, `GET /api/stops/nearby`, `GET /api/meta/sources`: menerima query opsional `?region=<code>` (default `jabodetabek`; format slug `^[a-z0-9_]+$` dan wajib terdaftar di `regions`, selain itu `400`).
  - `GET /api/routes/plan`: **tidak** menerima `?region=`; wilayah diturunkan otomatis dari stasiun asal. Perjalanan lintas wilayah mengembalikan `400`; wilayah berstatus `coming_soon` atau zona waktu di luar `Asia/Jakarta` mengembalikan `422`.
  - **Isolasi cache & tarif:** cache graf jaringan dipisah per wilayah (`Map<regionCode, ...>`) dan `invalidateNetworkCache(regionCode?)` dapat menghapus satu wilayah atau seluruhnya. Aturan tarif khusus Jabodetabek/DKI (integrasi JakLingko, KA Bandara Basoetta, matriks MRT Jakarta, tarif pagi/BRT internal TransJakarta, LRT Jakarta/Jabodebek) hanya aktif untuk `jabodetabek`. Di wilayah lain, jika suatu moda berbayar belum memiliki aturan di `fares`, leg diberi `est_fare_idr: null`, total tarif rute menjadi `null`, dan rute menandai `fare_unavailable: true` (tidak pernah diam-diam Rp0); urutan `cheapest` menempatkan rute bertarif `null` paling belakang secara deterministik.
- **Syarat Fase B (frontend):** sebelum mengaktifkan pemilih wilayah di UI, komponen hasil rute harus menangani `total_est_fare_idr === null` / `fare_unavailable: true` dengan menampilkan label seperti `"Tarif belum tersedia"` (bukan `Rp0`).
- **Utang teknis yang sengaja ditunda:**
  1. Generalisasi `apps/api/src/utils/wibTime.js` per zona waktu region (`Asia/Makassar` / WITA, `Asia/Jayapura` / WIT) agar wilayah non-WIB tidak lagi ditolak `422`.
  2. Filter wilayah untuk langganan WebSocket `subscribe_all` ketika kota kedua mulai aktif melayani laporan langsung.
  3. Guard & aturan tarif khusus per wilayah saat kota kedua (mis. integrasi lokal atau tarif berbasis jarak operator daerah) ditambahkan.
  4. Rute antarkota dan antarpulau (berbasis jadwal keberangkatan tetap, bukan headway perkotaan) ditunda ke fase terpisah.

## Menambah Lini atau Rute Baru

1. **Verifikasi & catat sumber:** kumpulkan daftar stasiun/halte, urutan per arah, koordinat terverifikasi (OSM/Wikidata/GTFS resmi), serta tarif/headway, lalu dokumentasikan URL, tanggal akses, dan keputusan pada file baru `data/<nama_lini>_sources.md`.
2. **Buat migrasi SQL idempoten:** tambahkan file baru di `db/migrations/` dengan nomor urut berikutnya (mis. `010_add_<nama>.sql`). Jangan mengubah file di `db/seeds/` atau migrasi lama. Gunakan `ON CONFLICT ... DO UPDATE` untuk `routes`/`stops`/`fares`/`transfers`, serta `DELETE` + `INSERT` per `route_id` untuk `route_stops` agar aman dijalankan ulang.
3. **Jalankan & uji migrasi:**
   - Karena `db/scripts/load-all.sh` (dipakai Docker init, CI, dan `db:test:setup`) serta `db/scripts/migrate.mjs` memuat `db/migrations/*.sql` secara otomatis, Anda tidak perlu menambah entri mount baru di `docker-compose.yml` atau `.github/workflows/ci.yml`.
   - Jalankan `npm run db:migrate` **dua kali** berturut-turut untuk memastikan idempotensi tanpa error.
4. **Perbarui kode & tes bila perlu:** tambahkan warna/koridor di UI jika diperlukan, tambahkan kasus uji di `apps/api/tests/integration.db.test.js`, lalu jalankan `npm run db:test:setup` dan `npm run test --workspace=@transit/api` (dengan `DATABASE_URL_TEST`).

## Service Worker & Pembaruan Cache PWA

- **Versi cache terikat build:** `apps/web/next.config.mjs` menghitung satu ID build lewat `generateBuildId` (memakai `NEXT_PUBLIC_BUILD_ID` jika disetel dari luar, atau otomatis `<git-sha>-<timestamp>` / `build-<timestamp>`) dan meneruskannya ke `env.NEXT_PUBLIC_BUILD_ID`. Route handler `apps/web/src/app/sw.js/route.js` menyematkan ID tersebut sebagai `CACHE_VERSION` (`tc-static-<buildId>` & `tc-stops-<buildId>`), serta melayani `/sw.js` dan `/manifest.json` dengan `Cache-Control: no-cache, no-store, must-revalidate` (plus `Service-Worker-Allowed: /` untuk `/sw.js`).
- **Alur pembaruan ramah pengguna:** worker baru **tidak** memanggil `skipWaiting()` secara paksa saat `install`. Ketika worker baru selesai terpasang di atas controller yang sudah aktif, `PwaRegister` menampilkan toast **"Versi baru tersedia"** dengan tombol **"Muat ulang"** (tidak memaksa reload saat pengguna sedang mengisi formulir laporan). Saat tombol diklik, klien mengirim pesan `SKIP_WAITING`, worker baru menghapus semua cache versi lama pada event `activate`, lalu halaman memuat ulang tepat satu kali pada `controllerchange`. Pemeriksaan pembaruan (`registration.update()`) juga dijalankan otomatis saat tab kembali terlihat (`visibilitychange`) dan setiap 1 jam.
- **Membersihkan Service Worker saat pengembangan lokal:** jika perlu mengosongkan cache/worker lokal secara cepat, buka DevTools browser -> tab **Application** -> **Service Workers** -> klik **Unregister**, lalu **Storage** -> **Clear site data** (atau aktifkan opsi **Bypass for network** selama sesi pengembangan).

## Menjalankan Tes E2E & Aksesibilitas (Playwright + Axe)

Suite E2E (`apps/web/e2e/`) menggunakan database terpisah **`transit_companion_test`** dan port terisolasi (`4100` API, `3100` Web) agar tidak mengganggu server dev (`:3000` / `:4000`) maupun data dev `transit_companion`.

1. **Siapkan database test** (pastikan container `transit-db` sudah berjalan lewat `npm run db:up`):
   ```powershell
   npm run db:test:setup
   ```
2. **Pasang browser Chromium Playwright** (sekali saja):
   ```powershell
   npx --workspace=@transit/web playwright install chromium
   ```
3. **Jalankan suite E2E & Axe (desktop + mobile):**
   ```powershell
   npm run test:e2e
   ```
   *(Opsional: atur `$env:DATABASE_URL_TEST` jika port/kredensial DB test berbeda dari `apps/api/.env`.)*
4. **Buka laporan HTML atau trace saat ada kegagalan:**
   ```powershell
   npx --workspace=@transit/web playwright show-report
   ```

## Troubleshooting

- **Port `5432` sudah dipakai PostgreSQL lokal lain:**
  Setel `POSTGRES_PORT=5434` (atau port kosong lain) di `.env` root atau shell, lalu sesuaikan port pada `DATABASE_URL` di `apps/api/.env`.
- **Perubahan SQL tidak termuat otomatis di container lama:**
  Skrip di `/docker-entrypoint-initdb.d/` hanya berjalan saat volume PostgreSQL baru dibuat. Jalankan `npm run db:migrate` untuk menerapkan migrasi baru ke volume yang sudah ada, atau `npm run db:reset` untuk membangun ulang dari nol.
- **Skrip `.sh` gagal di Docker karena CRLF di Windows:**
  Pastikan `db/scripts/load-all.sh` berformat line ending `LF` (sudah dijaga lewat `.gitattributes`).
- **Koneksi WebSocket gagal / ditolak (`403`):**
  Pastikan `CORS_ORIGIN` di `apps/api/.env` sama persis dengan origin browser (termasuk protokol & port, tanpa trailing slash). Di mode `production`, koneksi WebSocket tanpa header `Origin` selalu ditolak.
- **Server API gagal start di production karena `ADMIN_KEY` atau `CORS_ORIGIN`:**
  Saat `NODE_ENV=production`, server menolak start jika `CORS_ORIGIN` kosong, atau `ADMIN_KEY` kosong / kurang dari 24 karakter / masih bernilai `change-me-admin-secret`.

## Deploy (Production)

Variabel yang **wajib** disetel di lingkungan production:

- **API (`@transit/api`):**
  - `NODE_ENV=production`
  - `DATABASE_URL` (PostgreSQL + PostGIS production)
  - `CORS_ORIGIN` (domain frontend HTTPS, mis. `https://transit.example.com`)
  - `ADMIN_KEY` (acak minimal 24 karakter, jangan gunakan nilai contoh)
  - `TRUST_PROXY` — **penting:** jika API berada di belakang reverse proxy / load balancer (Nginx, Cloudflare, Railway, Render, Fly.io), atur `TRUST_PROXY=1` (atau jumlah hop proxy yang dipercaya) agar Express membaca IP klien asli dari `X-Forwarded-For` untuk rate limiting dan batas koneksi WebSocket per IP.
- **Web (`@transit/web`):**
  - `NEXT_PUBLIC_API_URL` (URL publik HTTPS API, mis. `https://api.transit.example.com`)
