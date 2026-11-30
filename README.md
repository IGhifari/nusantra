# Transit Companion (KRL & TransJakarta)

Web app ringan (PWA) untuk perencanaan rute gabungan KRL Bogor Line + TransJakarta beserta estimasi tarif, waktu tempuh, dan laporan komunitas (kepadatan dan gangguan).

## Struktur Proyek

- `PRD Transit Companion (KRL & TransJakarta).md` — Dokumen spesifikasi produk (v0.2).
- `stasiun_bogor_line.xlsx` — Data 24 stasiun aktif KRL Bogor Line (koordinat OSM, jarak segmen) dan aturan tarif.
- `db/`
  - `schema.sql` — Skema PostgreSQL + PostGIS (8 tabel inti + view `active_reports`).
  - `scripts/import_krl_excel.py` — Skrip impor idempotent dari Excel ke SQL seed.
  - `scripts/import_gtfs_tj.py` — Skrip impor idempotent dari GTFS TransJakarta ke SQL seed.
  - `seeds/krl_bogor_seed.sql` — Seed SQL siap pakai untuk KRL Bogor Line dan tarif.
- `backend/` — Express.js REST API + WebSocket (`pg`, `ws`).
- `frontend/` — Next.js App Router + Tailwind CSS + Leaflet (PWA).

## Setup Lokal

### 1. Database (PostgreSQL + PostGIS)

```powershell
createdb transit_companion
psql "postgres://postgres:postgres@localhost:5432/transit_companion" -v ON_ERROR_STOP=1 -f db/schema.sql
psql "postgres://postgres:postgres@localhost:5432/transit_companion" -v ON_ERROR_STOP=1 -f db/seeds/krl_bogor_seed.sql
```

Opsional — impor GTFS TransJakarta setelah mengunduh arsip `.zip` dari TUMI Data Hub:

```powershell
python db/scripts/import_gtfs_tj.py --gtfs db/data/gtfs_tj.zip --output-sql db/seeds/tj_gtfs_seed.sql
psql "postgres://postgres:postgres@localhost:5432/transit_companion" -v ON_ERROR_STOP=1 -f db/seeds/tj_gtfs_seed.sql
```

### 2. Backend

```powershell
cd backend
copy .env.example .env
npm install
npm run dev
```

### 3. Frontend

```powershell
cd frontend
copy .env.example .env.local
npm install
npm run dev
```

## Sumber Data & Atribusi

- **TransJakarta GTFS:** TUMI Data Hub (`gtfs-jakarta`, diperbarui April 2024). Digunakan untuk proyek portofolio non-komersial; bukan data milik sendiri.
- **Daftar Stasiun KRL Bogor Line:** Wikipedia (`KAI Commuter Bogor Line`), koordinat diambil dari OpenStreetMap Nominatim (`© OpenStreetMap contributors`).
- **Tarif:** Referensi publik media/operator per 2026 (bersifat estimasi; verifikasi ulang sebelum rilis publik).
