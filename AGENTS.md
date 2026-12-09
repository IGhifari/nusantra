# AGENTS.md — Nusantra

Panduan ringkas untuk agen coding (Codex CLI / Antigravity) di monorepo **Nusantra** (`apps/web`, `apps/api`, `packages/shared`; workspace npm `@transit/*`).

## Lingkungan & Aturan Keras
- **Shell**: Windows PowerShell. Database lokal berjalan di Docker container `transit-db` (PostgreSQL + PostGIS, port `5434`).
- **Stack**: JavaScript/JSX ESM. Jangan tambah dependensi npm baru tanpa izin. Jangan ubah scope `@transit/*`.
- **File terlarang**: Jangan baca/ubah/timpa `.env*` dan jangan sentuh/stage folder `.omo/`.
- **Git**: Jangan pernah jalankan `git commit`, `git push`, `git reset`, `git rebase`, atau `git stash`. Di akhir tugas, tampilkan `git status --short`, `git diff --stat`, dan usulan pesan commit saja.
- **Data transit**: Dilarang mengarang koordinat, halte, atau jadwal. Gunakan data nyata OpenStreetMap (ODbL 1.0, fallback OSM API v0.6 jika Overpass timeout) dan sumber resmi operator/KAI/Dishub. Transfer PostGIS ketat `<= 450 m` (rel↔bus/rel) dan `<= 300 m` (bus↔bus).
- **Dokumentasi PR fitur**: Perbarui hanya tabel angka ringkas di `README.md`; rincian koridor/sumber masuk ke `docs/coverage-and-sources.md`, sedangkan skrip dan variabel environment masuk ke `docs/development.md`.

## Peta Cepat Arsitektur
- **DB & Migrasi**: `db/migrations/` (idempoten, pakai `DO $$` / `ON CONFLICT DO NOTHING`) & `db/schema.sql` (sinkronkan CHECK constraint `mode`).
- **Shared**: `packages/shared/src/index.js` (daftar mode & konstanta bersama).
- **API (`apps/api/src/`)**:
  - Routing modular: `services/routing/` (`networkLoader.js`, `pathfinder.js`, `sorting.js`, `disruptionPenalties.js`, `summarize/`).
  - Layanan inti: `services/region.service.js` (`CONNECTED_REGION_GROUPS`), `fare.service.js`, `meta.service.js`, `stop.service.js`.
  - Routes: `routes/stops.js` (`limit` maks `5000`), `routes/routes.js`, `routes/meta.js`.
- **Web (`apps/web/src/`)**:
  - Jaringan Pulau Jawa terpadu **tanpa `RegionSwitcher`** (5 region terhubung: `jabodetabek`, `bandung_raya`, `semarang_raya`, `diy_solo`, `surabaya_raya`).
  - State & UI: `hooks/useUnifiedNetwork.js`, `hooks/useStops.js`, `hooks/useRoutePlan.js`, `lib/transitMeta.js`, `components/RoutePlanner.jsx`, `components/ExplorePanel.jsx`, `components/TransitMap.jsx`, `app/tentang/page.jsx`.
  - Tema & token: `app/globals.css`, `tailwind.config.js`, `design-system/transit-companion/tokens.css` (wajib kontras WCAG AA `>= 4.5:1` terang/gelap & 0 horizontal overflow di mobile `390px`).
- **Isolasi tes**: `semarang_fixture` (dummy region) harus tetap mengembalikan HTTP `400` untuk rute lintas region.

## Perintah Verifikasi Exact (Jangan Menebak Env Var)
Jalankan dari root repo di PowerShell:
```powershell
npm run db:migrate
npm run db:test:setup
npm run lint
$env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'; npm run test --workspace=@transit/api
$env:NEXT_PUBLIC_API_URL='http://localhost:4100'; npm run build --workspace=@transit/web$env:E2E_USE_PROD_BUILD='1'; npm run test:e2e