# Pengembangan Nusantra

Panduan lengkap struktur proyek, skrip, variabel lingkungan, pengujian, penambahan rute, PWA, troubleshooting, dan deploy.

## Struktur Proyek

```text
nusantra/
├── .github/
│   ├── dependabot.yml                        # Pembaruan mingguan terkelompok (npm & github-actions)
│   └── workflows/ci.yml                      # Pipeline CI: validate (lint/test/build) & e2e (Playwright + Axe)
├── apps/
│   ├── api/                                  # @transit/api — Express 4 REST API + WebSocket + mesin routing/tarif
│   └── web/                                  # @transit/web — Next.js 16 App Router + React 19 + Tailwind + Leaflet (PWA)
├── packages/
│   └── shared/                               # @transit/shared — Konstanta bersama (31 moda, urutan & kategori moda, kontrak)
├── db/
│   ├── schema.sql                            # Skema PostgreSQL + PostGIS (11 tabel + view active_reports)
│   ├── migrations/                           # 93 migrasi SQL idempoten (001–093, ~2,97 MiB total SQL)
│   ├── scripts/                              # load-all.sh, migrate.mjs, setup-test-db.mjs, seed-demo-reports.mjs, importer
│   └── seeds/                                # Seed KRL Bogor, GTFS TransJakarta (parsial), & transfer awal
├── data/                                     # 66 dokumen verifikasi sumber (*_sources.md) + Excel KRL Bogor
├── docs/
│   ├── architecture.md                       # Arsitektur teknis backend, routing, congestion-aware, tarif, multi-wilayah, WS, & PWA
│   ├── prd.md                                # Spesifikasi produk (v0.4)
│   ├── screenshots/                          # 9 tangkapan layar aplikasi UI V2 (WebP teroptimasi)
│   └── social-preview.png                    # Gambar social preview GitHub (1280x640)
├── scripts/
│   ├── capture-screenshots.mjs               # Skrip Playwright untuk mengambil ulang screenshot & social preview
│   └── social-preview.html                   # Template HTML untuk docs/social-preview.png
├── design-system/transit-companion/          # MASTER.md, tokens.css, tokens.json (token desain)
├── LICENSE                                   # Lisensi MIT
├── docker-compose.yml                        # Service PostgreSQL + PostGIS 16-3.4
└── package.json                              # Konfigurasi npm workspaces & script root
```

## TypeScript dan build produksi

Semua source aplikasi di `packages/shared/src`, `apps/api/src`, dan `apps/web/src` memakai TypeScript/TSX strict, dengan `allowJs: false` (termasuk agar Next tidak mengaktifkannya kembali). File konfigurasi, skrip operasional, serta tes Vitest/Playwright JS/MJS tetap didukung. API/shared memakai NodeNext dan mempertahankan ekstensi `.js` pada import ESM; web memakai resolusi bundler.

`npm run typecheck` juga bekerja pada checkout baru tanpa `next-env.d.ts`: tipe Next dan image global dimuat eksplisit melalui `apps/web/tsconfig.json`; deklarasi shared dibangun oleh `pretypecheck`. `next-env.d.ts` tetap dihasilkan Next dan diabaikan ESLint.

API dev memakai `tsx watch src/server.ts`; produksi memakai `npm start --workspace=@transit/api` yang langsung menjalankan `node dist/server.js` (pastikan `npm run build` atau `npm run build --workspace=@transit/api` sudah dijalankan sebelumnya). Build root dan CI membangun shared -> API -> web. Docker Compose hanya menjalankan PostgreSQL/PostGIS; tidak ada image/deploy aplikasi yang perlu dimigrasi.

Batas JSON API/WebSocket dan localStorage diperiksa di `apps/web/src/lib/contracts.ts`. Payload valid dikembalikan utuh, termasuk field tambahan dan format storage v1. Payload rusak mengikuti jalur error/fallback; pesan WebSocket tak dikenal diabaikan dan entri storage yang tidak valid disaring. ESLint melarang assertion selain `as const` serta seluruh suppression TypeScript; tes JS/MJS tetap ditemukan oleh runner masing-masing.

## Daftar npm Scripts (dari root)

| Script | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan `@transit/web` (`:3000`) dan `@transit/api` (`:4000`) bersamaan |
| `npm run dev:web` | Menjalankan Next.js dev server saja (`@transit/web`) |
| `npm run dev:api` | Menjalankan Express API dev server (`tsx watch`, `@transit/api`) saja |
| `npm run build` | Build produksi berurutan: `@transit/shared` ? `@transit/api` (`dist/`) ? `@transit/web` (`.next/`) |
| `npm run typecheck` | Audit source, build deklarasi shared, lalu periksa semua workspace dengan TypeScript strict tanpa emit aplikasi |
| `npm run audit:types` | Pastikan source hanya TS/TSX, tanpa `any`, suppression, atau assertion selain `as const` |
| `npm run audit:fares` | Audit read-only batas masa berlaku tarif (`valid_from`/`valid_to`), transisi, dan celah pengganti (lihat [`docs/fare-validity-monitoring.md`](fare-validity-monitoring.md)) |
| `npm run test:unit --workspace=@transit/web` | Tes kontrak JSON/storage/WebSocket dan helper peta (`tsx` di `@transit/web`) |
| `npm run lint` | Menjalankan ESLint di seluruh workspace (`@transit/api`, `@transit/web`, `@transit/shared`) |
| `npm run test` | Menjalankan test seluruh workspace yang memiliki script `test` (Vitest di `@transit/api`) |
| `npm run test:e2e` | Menjalankan suite E2E Playwright + uji aksesibilitas Axe (WCAG 2A/2AA) terhadap `transit_companion_test` |
| `npm run screenshots` | Menyisipkan laporan `[Demo]` di DB development lokal dan mengambil ulang seluruh screenshot di `docs/screenshots/` + `docs/social-preview.png` (butuh Docker DB berjalan; menolak `NODE_ENV=production`) |
| `npm run db:up` | Menyalakan container PostgreSQL + PostGIS di background (`docker compose up -d db`) |
| `npm run db:down` | Menghentikan container database (`docker compose down`) |
| `npm run db:logs` | Melihat log container database secara live |
| `npm run db:reset` | **Peringatan: menghapus volume database** (`down -v` + `up -d`) lalu membuat ulang database dari nol via `load-all.sh` |
| `npm run db:migrate` | Menjalankan seluruh file `db/migrations/*.sql` secara berurutan ke container `transit-db` yang sedang berjalan |
| `npm run db:test:setup` | Membuat/memperbarui database `transit_companion_test` memakai `load-all.sh` |
| `npm run seed:demo-reports` | Menyisipkan laporan contoh `[Demo]` di DB non-produksi (aman dijalankan ulang) |
| `npm run db:psql` | Membuka sesi `psql` interaktif langsung ke container `transit-db` |

## Variabel Environment

### Backend (`apps/api/.env`)

Seluruh variabel yang dibaca oleh `apps/api/src/config/env.ts` dan suite tes API:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `development` | Mode runtime (`development`, `test`, `production`) |
| `PORT` | `4000` | Port HTTP & WebSocket server API |
| `DATABASE_URL` | *(wajib)* | Connection string PostgreSQL + PostGIS (lokal Docker port `5434`: `postgresql://postgres:postgres@127.0.0.1:5434/transit_companion`; GitHub Actions CI memakai port standar `5432`) |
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

## Pengujian

Snapshot suite otomatis (Desember 2026 / UI-V2.9A) mencakup **93 tes unit frontend**, **5 tes keamanan migrasi DB**, **707 tes API** (111 file Vitest + Supertest, termasuk integrasi PostgreSQL/PostGIS), dan **261 tes E2E Playwright + Axe WCAG 2.0/2.1 A/AA** (**1.066 tes regresi utama**, desktop dan mobile `390px`), ditambah **243 kasus golden routing** dan pemeriksaan kerentanan dependensi via `npm audit --omit=dev`. Tes E2E yang mem-mock respons API memakai `test.use({ serviceWorkers: 'block' })` secara terisolasi per file agar tidak berbenturan dengan Service Worker, sementara cakupan Service Worker nyata tetap diuji penuh pada `sw-update.spec.mjs` dan `theme-offline-about.spec.mjs`.

```powershell
powershell.exe -NoProfile -Command {
  $env:POSTGRES_DB=$env:POSTGRES_TEST_DB='transit_companion_test'
  $env:DATABASE_URL=$env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'
  npm run db:test:setup
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run db:migrate
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run typecheck
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run test:unit --workspace=@transit/web
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  $env:NEXT_PUBLIC_API_URL='http://localhost:4100'
  npm run build
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run lint
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  $env:TZ='UTC'
  npm run test --workspace=@transit/api
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npx --workspace=@transit/web playwright install chromium   # sekali saja
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  $env:E2E_USE_PROD_BUILD='1'
  npm run test:e2e
  exit $LASTEXITCODE
}
```

*(Jika port PostgreSQL lokal berbeda dari `5434`, sesuaikan port pada `DATABASE_URL_TEST` sesuai `.env`.)*

Untuk memperbarui gambar dokumentasi di `docs/screenshots/` dan `docs/social-preview.png` (butuh Docker DB development lokal berjalan; skrip otomatis menolak `NODE_ENV=production` atau DB produksi):

```powershell
npm run screenshots
```

## Menambah Lini atau Rute Baru

1. **Verifikasi & catat sumber:** kumpulkan daftar stasiun/halte, urutan per arah, koordinat terverifikasi (OSM/Wikidata/GTFS resmi), serta tarif/headway, lalu dokumentasikan pada file baru `data/<nama_lini>_sources.md` dan entri terkait di `data_sources` (dijaga oleh tes anti-drift).
2. **Buat migrasi SQL idempoten:** tambahkan file baru di `db/migrations/` dengan nomor urut berikutnya (mis. `031_add_<nama>.sql`) dengan guard superset `DO $$` bila menambah nilai `mode`. Jangan mengubah file di `db/seeds/` atau migrasi lama.
3. **Jalankan & uji migrasi:** `db/scripts/load-all.sh` dan `db/scripts/migrate.mjs` memuat seluruh `db/migrations/*.sql` secara berurutan (replay deterministik, tanpa tabel tracking atau squashing). Jalankan `npm run db:migrate` **dua kali** berturut-turut untuk memastikan idempotensi, lalu jalankan `npm run db:test:setup` dan tes API.

### Strategi Migrasi & Standar Kontribusi Dataset (Phase 15.7H.9)
- **Keputusan strategi:** Pertahankan migrasi SQL aditif idempoten di `db/migrations/`. Lihat [cakupan dan rentang migrasi terkini](coverage-and-sources.md). Jangan menulis ulang atau melakukan *squash* migrasi historis. Tinjau ulang pemisahan seed/tracking hanya bila replay CI melampaui **60 detik** atau total SQL melampaui **10 MiB**.
- **Aturan replay lintas fase:** Query `UPDATE`/`DELETE` dalam migrasi wajib dibatasi ke `external_id` atau `(region_code, mode)` milik migrasi tersebut (pelajaran dari insiden replay `047` setelah `076`).
- **Checklist kontribusi dataset baru:**
  1. Daftarkan `regions` & sinkronkan `CHECK` moda (`db/schema.sql` + `packages/shared/src/index.ts`) hanya bila menambah wilayah/moda baru.
  2. Gunakan `external_id` stabil (`<region>:<mode>:<slug>`), kode rute/operator konsisten, dan urutan halte spesifik per arah (`direction_id`) tanpa membalik arah secara otomatis tanpa bukti.
  3. Terapkan kebijakan **Verified / Estimated / Deferred**: sertakan kalender hari operasi (`service_days`), tanggal berlaku (`valid_from`/`valid_until`), offset lintas tengah malam, zona lokal (`WIB`/`WITA`/`WIT`), serta metadata peringatan berbasis DB (migrasi `080`):
     - `route_service_windows.headway_estimated = TRUE` (per jendela) dan `routes.headway_estimated = TRUE` (default tingkat rute) untuk interval estimasi pada jendela ketat (`is_assumed = FALSE`, menjaga batas jam tutup tetap ketat). **Presedensi `OR`:** `routes.headway_estimated = TRUE` berlaku ke seluruh jendela rute tersebut; gunakan `route_service_windows.headway_estimated` (dengan `routes.headway_estimated = FALSE`) untuk layanan *mixed-confidence* yang memiliki kombinasi jendela berbeda. `FALSE` berarti tidak ada bendera estimasi eksplisit, bukan bukti frekuensi terverifikasi; `is_assumed` tetap konsep terpisah untuk jam operasional perkiraan.
     - `routes.service_warning` (teks polos, nullable) untuk catatan operasional spesifik rute tanpa menambah tabel TypeScript baru.
     - `transfers.transfer_uncertain = TRUE` untuk transfer hub representatif (mis. `0m / 1 menit`) yang jarak maupun waktu jalan kakinya belum terukur — peringatan tetap muncul meski nama halte berubah.
     - Bedakan tiga atribut: **estimated** (`headway_estimated` / `time_estimated` / `transfer_uncertain`), **assumed** (`is_assumed = TRUE`, jam operasi perkiraan yang tidak memblokir rute), dan **verified** (terkonfirmasi dari sumber operator resmi).
  4. Petakan tarif DAMRI/rute regional secara data-driven pada kolom `routes.fare_code` (FK ke `fares(code)`, migrasi `079`) sehingga penambahan rute DAMRI baru tidak memerlukan perubahan TypeScript. Rute DAMRI tanpa `fare_code` (`NULL`) atau di `ISOLATED_DAMRI_REGIONS` otomatis mengembalikan `fare_unavailable: true` (tidak pernah `Rp0`). Logika tarif berbasis kelas/integrasi/jarak (seperti JakLingko, KRL/MRT/LRT, Whoosh, Siliwangi, GAPEKA, `REGIONAL_KA_LOKAL_FARE_SPECS`, dan aturan khusus koridor) tetap berada di `apps/api/src/services/fare.service.ts`.
  5. Dokumentasikan asal koordinat titik naik (OSM ODbL 1.0), batas transfer PostGIS (`≤450m` rel–bus/rel, `≤300m` bus–bus), asal geometri, dan alasan layanan *deferred*.
  6. Patuhi konvensi anti-drift dokumentasi: `data/*_sources.md` wajib terdaftar di `data_sources`; gunakan `*_research.md` untuk riset/layanan tertunda dan `*_connectivity.md` untuk audit konektivitas.
  7. Sertakan tes regresi DB + idempotensi 2-pass migrasi + tes E2E desktop/mobile yang relevan.

## Service Worker & Pembaruan Cache PWA

- `apps/web/next.config.mjs` menghitung satu ID build lewat `generateBuildId` dan meneruskannya ke `NEXT_PUBLIC_BUILD_ID` untuk `CACHE_VERSION` di `apps/web/src/app/sw.js/route.ts`.
- Worker baru tidak memaksa `skipWaiting()` saat install; `PwaRegister` menampilkan toast **"Versi baru tersedia"** dengan tombol **"Muat ulang"** agar pengguna tidak terganggu saat mengisi laporan, lalu menghapus cache lama pada event `activate`.
- Untuk membersihkan Service Worker saat pengembangan lokal: DevTools → **Application** → **Service Workers** → **Unregister**, lalu **Storage** → **Clear site data**.

## Troubleshooting

- **Port `5432` sudah dipakai PostgreSQL lokal lain:** atur `POSTGRES_PORT=5434` (atau port kosong lain) dan sesuaikan port di `DATABASE_URL` pada `apps/api/.env`.
- **Perubahan SQL tidak termuat otomatis di container lama:** `/docker-entrypoint-initdb.d/` hanya berjalan saat volume baru dibuat. Jalankan `npm run db:migrate` untuk menerapkan migrasi baru, atau `npm run db:reset` untuk membangun ulang dari nol.
- **Skrip `.sh` gagal di Docker karena CRLF di Windows:** pastikan `db/scripts/load-all.sh` memakai line ending `LF` (dijaga oleh `.gitattributes`).
- **Server API menolak start di production:** di mode `production`, `CORS_ORIGIN` wajib diisi dan `ADMIN_KEY` wajib `>= 24` karakter (bukan `change-me-admin-secret`).

## Deploy (Production)

Variabel yang **wajib** disetel di lingkungan production:
- **API (`@transit/api`):** `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGIN` (daftar origin HTTPS frontend dipisah koma, **jangan** memakai `*` di produksi), `ADMIN_KEY` (`>= 24` karakter acak), dan `TRUST_PROXY` (`1` / jumlah hop proxy atau subnet proxy eksplisit — **hindari** `TRUST_PROXY=true`).
- **Web (`@transit/web`):** `NEXT_PUBLIC_API_URL` (URL HTTPS publik backend API; WebSocket otomatis memakai `wss://`).

### Keamanan Infrastruktur & Batasan Operasional
Repositori ini hanya menyertakan Docker Compose untuk PostgreSQL/PostGIS lokal; kontrol infrastruktur berikut **harus** diverifikasi pada reverse proxy / platform deploy produksi:
- **HTTPS, HSTS, & `wss://`:** Terminasi TLS dan header HSTS wajib ditangani reverse proxy/CDN (`helmet()` sudah aktif di API, namun HSTS hanya berlaku efektif di atas HTTPS). Pastikan endpoint `/admin` dan header `X-Admin-Key` hanya pernah dikirim melalui HTTPS.
- **Sanitasi `X-Forwarded-For`:** Reverse proxy harus menimpa/menambahkan IP klien nyata secara konsisten sesuai nilai `TRUST_PROXY` (Express dan WebSocket `/ws` memakai semantik trusted-proxy yang sama).
- **CORS vs Autentikasi:** `CORS_ORIGIN` (dipakai bersama oleh HTTP CORS tanpa `credentials` dan upgrade WebSocket `/ws`) adalah kontrol lintas-origin browser, bukan pengganti autentikasi `X-Admin-Key`.
- **Batas payload & state in-memory:** API membatasi body JSON `64kb` dan payload WebSocket `4kb`. Rate limiter (`express-rate-limit`, `deviceCreationLimiter`), deduplikasi IP moderasi (`resolveIpDeduper`), serta penghitung koneksi `/ws` bersifat *process-local* (terbatas memori `10.000` entri dan *fail-closed* saat penuh, tidak dibagikan lintas replika jika di-scale horizontal).

Migrasi 047 memakai `python db/scripts/import_route_shapes.py --batch 7 --output <path.sql>` setelah rute/stasiunnya tersedia di database lokal. Batch ini memvalidasi sembilan arah termasuk pemotongan varian pendek Pariaman; lihat `data/sumbar_riau_sources.md`.


### Calendar persistence regression (`063`)

`serviceCalendarPersistence.db.test.ts` writes synthetic fixtures on one test-database connection, exercises the real network loader and HTTP planner, then rolls back even on assertion failure. It covers both trip tables, calendars, validity, overnight service dates and WIB/WITA/WIT. Never put synthetic fixtures in migrations or operational source attribution.

Set both database URLs before Node starts; static imports otherwise may construct a pool from the development URL. Keep the database safety guard. Run overrides in a child PowerShell so the development session is preserved:

```powershell
powershell -NoProfile -Command {
  $env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'
  $env:DATABASE_URL=$env:DATABASE_URL_TEST
  $env:TZ='UTC'
  npm run test --workspace=@transit/api -- serviceCalendarPersistence.db.test.ts weekdayCalendar.test.ts
  exit $LASTEXITCODE
}
```
