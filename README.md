# Transit Companion (KRL & TransJakarta)

[![CI](https://github.com/IGhifari/transit-companion/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/transit-companion/actions/workflows/ci.yml)

Web app ringan (PWA) untuk perencanaan rute gabungan KRL Bogor Line + TransJakarta beserta estimasi tarif, waktu tempuh, dan laporan komunitas (kepadatan dan gangguan).

## Prasyarat

- **Node.js** `>= 20` (disarankan **Node 22**, lihat [.nvmrc](.nvmrc))
- **npm** `>= 10` (terpasang bersama Node.js)
- **Docker Desktop** (aktifkan backend **WSL2** di Windows) untuk menjalankan PostgreSQL + PostGIS secara lokal

## Setup Lokal dari Nol

### 1. Clone & install dependensi

```powershell
git clone https://github.com/IGhifari/transit-companion.git
cd transit-companion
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

Nilai default `DATABASE_URL` di `apps/api/.env.example` sudah cocok dengan konfigurasi `docker-compose.yml`.

### 3. Jalankan database (PostgreSQL + PostGIS)

```powershell
npm run db:up
```

Container `transit-db` akan otomatis menjalankan `db/schema.sql` serta seluruh seed (KRL, TransJakarta GTFS, dan transfer) pada inisialisasi volume pertama kali.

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
transit-companion/
├── apps/
│   ├── api/                        # @transit/api — Express 4 REST API + WebSocket (pg, ws)
│   └── web/                        # @transit/web — Next.js 15 App Router + Tailwind + Leaflet (PWA)
├── packages/
│   └── shared/                     # @transit/shared — Konstanta bersama (mode, kategori/severity, TTL)
├── db/
│   ├── schema.sql                  # Skema PostgreSQL + PostGIS (8 tabel inti + view active_reports)
│   ├── migrations/                 # Migrasi SQL idempotent berurutan (001_*.sql, dst.)
│   ├── scripts/
│   │   ├── migrate.mjs             # Runner migrasi ke container transit-db
│   │   ├── import_krl_excel.py     # Impor idempotent Excel KRL -> SQL seed
│   │   └── import_gtfs_tj.py       # Impor idempotent GTFS TransJakarta -> SQL seed
│   └── seeds/
│       ├── krl_bogor_seed.sql      # Seed 24 stasiun & rute KRL Bogor Line + aturan tarif (KRL & TJ)
│       ├── tj_gtfs_seed.sql        # Seed penuh rute & halte TransJakarta dari GTFS
│       ├── tj_starter_seed.sql     # Seed minimal TransJakarta (fallback jika GTFS tidak dipakai)
│       └── transfers_krl_tj.sql    # Seed jalur jalan kaki transfer KRL <-> TJ & antar-koridor TJ
├── data/
│   └── stasiun_bogor_line.xlsx     # Sumber data stasiun KRL Bogor Line & aturan tarif
├── docs/
│   └── prd.md                      # Dokumen spesifikasi produk (v0.2)
├── docker-compose.yml              # Service PostgreSQL + PostGIS 16-3.4
├── .nvmrc                          # Versi Node.js yang disarankan (22)
└── package.json                    # Konfigurasi npm workspaces & script root
```

## Daftar npm Scripts (dari root)

| Script | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan `@transit/web` (`:3000`) dan `@transit/api` (`:4000`) bersamaan |
| `npm run dev:web` | Menjalankan Next.js dev server saja |
| `npm run dev:api` | Menjalankan Express API dev server (`node --watch`) saja |
| `npm run build` | Build seluruh workspace yang memiliki script `build` |
| `npm run lint` | Menjalankan lint seluruh workspace yang memiliki script `lint` |
| `npm run test` | Menjalankan test seluruh workspace yang memiliki script `test` (Vitest di `@transit/api`) |
| `npm run db:up` | Menyalakan container PostgreSQL + PostGIS di background (`docker compose up -d db`) |
| `npm run db:down` | Menghentikan container database (`docker compose down`) |
| `npm run db:logs` | Melihat log container database secara live |
| `npm run db:reset` | Menghapus volume data lalu membuat ulang database beserta seluruh seed dan migrasi (`down -v` + `up -d`) |
| `npm run db:migrate` | Menjalankan seluruh file `db/migrations/*.sql` secara berurutan ke container `transit-db` yang sedang berjalan |
| `npm run db:test:setup` | Membuat database `transit_companion_test` di container `transit-db` lalu memuat schema, seed, dan migrasi untuk integration test |
| `npm run db:psql` | Membuka sesi `psql` interaktif langsung ke container `transit-db` |

## Variabel Environment

### Backend (`apps/api/.env`)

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
| `RATE_LIMIT_VOTES_PER_IP_HOUR` | `120` | Batas upvote & flag (`POST /api/reports/:id/upvote\|flag`) per IP per jam |
| `RATE_LIMIT_PLAN_PER_MIN` | `60` | Batas pencarian rute (`GET /api/routes/plan`) per IP per menit |
| `RATE_LIMIT_ADMIN_FAILED_PER_15MIN` | `20` | Batas percobaan admin gagal (`401`) per IP per 15 menit (permintaan sukses tidak dihitung) |
| `RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR` | `60` | Batas pembuatan identitas device tamu baru per IP per jam |
| `CLEANUP_INTERVAL_MIN` | `10` | Interval job pembersihan data kedaluwarsa (menit) |
| `REPORT_RETENTION_DAYS` | `7` | Jumlah hari penyimpanan laporan setelah kedaluwarsa sebelum dihapus otomatis |
| `DEVICE_RETENTION_DAYS` | `90` | Jumlah hari tidak aktif sebelum device tamu tanpa laporan dihapus otomatis |
| `AUTO_HIDE_FLAG_THRESHOLD` | `3` | Jumlah flag dari device unik agar laporan otomatis disembunyikan (`auto_flags`) |
| `DATABASE_URL_TEST` | *(opsional)* | URL PostgreSQL khusus integration test (nama DB **wajib mengandung `test`**, mis. `transit_companion_test`). Jika kosong, integration test dilewati otomatis |

Membuat `ADMIN_KEY` yang kuat (64 karakter hex):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Frontend (`apps/web/.env.local`)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | URL dasar API backend (juga dipakai membangun URL WebSocket `/ws`) |

### Docker Compose (opsional, override lewat shell atau `.env` di root)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `POSTGRES_USER` | `postgres` | Username database container `transit-db` |
| `POSTGRES_PASSWORD` | `postgres` | Password database container `transit-db` |
| `POSTGRES_DB` | `transit_companion` | Nama database container `transit-db` |
| `POSTGRES_PORT` | `5432` | Port host yang dipetakan ke port `5432` container |

## Troubleshooting

- **Port `5432` sudah dipakai PostgreSQL lokal lain:**
  Jalankan Docker dengan port berbeda, misalnya `POSTGRES_PORT=5433`, lalu ubah port pada `DATABASE_URL` di `apps/api/.env` menjadi `postgres://postgres:postgres@localhost:5433/transit_companion`.
- **Seed tidak berjalan ulang setelah file SQL berubah:**
  Skrip di `/docker-entrypoint-initdb.d/` hanya dijalankan saat volume PostgreSQL masih kosong. Jalankan `npm run db:reset` untuk menghapus volume dan memuat ulang schema + seed dari awal.
- **Koneksi WebSocket gagal / ditolak (`403`):**
  Pastikan `CORS_ORIGIN` di `apps/api/.env` sama persis dengan origin browser (termasuk protokol & port, tanpa trailing slash). Di mode `production`, koneksi WebSocket tanpa header `Origin` selalu ditolak.
- **Server API gagal start di production karena `ADMIN_KEY` atau `CORS_ORIGIN`:**
  Saat `NODE_ENV=production`, server menolak start jika `CORS_ORIGIN` kosong, atau `ADMIN_KEY` kosong / kurang dari 24 karakter / masih bernilai `change-me-admin-secret`. Generate key baru dengan perintah `node -e` di atas.

## Deploy (Production)

Variabel yang **wajib** disetel di lingkungan production:

- **API (`@transit/api`):**
  - `NODE_ENV=production`
  - `DATABASE_URL` (PostgreSQL + PostGIS production)
  - `CORS_ORIGIN` (domain frontend HTTPS, mis. `https://transit.example.com`)
  - `ADMIN_KEY` (acak minimal 24 karakter, jangan gunakan nilai contoh)
  - `TRUST_PROXY` — **penting:** jika API berada di belakang reverse proxy / load balancer (Nginx, Cloudflare, Railway, Render, Fly.io), atur `TRUST_PROXY=1` (atau jumlah hop proxy yang dipercaya) agar Express membaca IP klien asli dari `X-Forwarded-For` untuk rate limiting dan batas koneksi WebSocket per IP. Tanpa ini, semua pengguna akan terlihat berasal dari 1 IP proxy yang sama.
- **Web (`@transit/web`):**
  - `NEXT_PUBLIC_API_URL` (URL publik HTTPS API, mis. `https://api.transit.example.com`)

## Sumber Data & Atribusi

- **TransJakarta GTFS:** TUMI Data Hub (`gtfs-jakarta`, diperbarui April 2024). Digunakan untuk proyek portofolio non-komersial; bukan data milik sendiri.
- **Daftar Stasiun KRL Bogor Line:** Wikipedia (`KAI Commuter Bogor Line`), koordinat diambil dari OpenStreetMap Nominatim (`© OpenStreetMap contributors`).
- **Tarif:** Referensi publik media/operator per 2026 (bersifat estimasi; verifikasi ulang sebelum rilis publik).
