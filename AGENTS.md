# AGENTS.md — Nusantra

Panduan ringkas untuk agen coding (Codex CLI / Antigravity) di monorepo **Nusantra** (`apps/web`, `apps/api`, `packages/shared`; workspace npm `@transit/*`).

## Aturan Keras
- **Shell**: Windows PowerShell. Database lokal di Docker container `transit-db` (PostgreSQL + PostGIS, port `5434`).
- **Stack**: TypeScript strict / TSX ESM (NodeNext di API/shared, bundler di web). Source aplikasi hanya `.ts`/`.tsx`; konfigurasi dan skrip di luar `src/` boleh JS/MJS. Dilarang memakai `any`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error`, atau assertion selain `as const`; gunakan narrowing/guard pada batas data. Jangan tambah dependensi npm baru tanpa izin. Jangan ubah scope `@transit/*`.
- **File terlarang**: Jangan baca/ubah/timpa `.env*` dan jangan sentuh/stage folder `.omo/`. Semua nilai env yang dibutuhkan sudah ada di perintah verifikasi di bawah, jadi tidak perlu membuka `.env`.
- **Git**: Jangan pernah jalankan `git commit`, `git push`, `git reset`, `git rebase`, atau `git stash`. Di akhir tugas, tampilkan `git status --short`, `git diff --stat`, dan usulan pesan commit satu baris saja.
- **Data transit**: Dilarang mengarang koordinat, halte, atau jadwal. Gunakan data nyata OpenStreetMap (ODbL 1.0, fallback OSM API v0.6 jika Overpass timeout) dan sumber resmi operator/KAI/Dishub. Transfer PostGIS ketat `<= 450 m` (rel↔bus/rel) dan `<= 300 m` (bus↔bus).
- **Dokumentasi PR fitur**: Perbarui hanya tabel angka ringkas di `README.md`. Rincian koridor/sumber masuk ke `docs/coverage-and-sources.md`; skrip dan variabel environment masuk ke `docs/development.md`.

## Hal Non-Obvious (Selebihnya Cari Sendiri dengan `rg`/`ls`)
- **DB**: Migrasi di `db/migrations/` harus idempoten (`DO $$` / `ON CONFLICT DO NOTHING`). Sinkronkan CHECK constraint `mode` di `db/schema.sql`. Daftar mode bersama ada di `packages/shared/src/index.ts`.
- **API**: Routing modular di `apps/api/src/services/routing/`. Grup region terhubung ada di `CONNECTED_REGION_GROUPS` (`services/region.service.ts`). `limit` di `routes/stops.ts` maksimal `5000`.
- **Web**: Jaringan terpadu Jawa, Bali, Sumatra, dan Kalimantan **tanpa `RegionSwitcher`** (15 wilayah aktif: `jabodetabek`, `bandung_raya`, `semarang_raya`, `diy_solo`, `surabaya_raya`, `bali`, `sumbagsel`, `sumbar`, `riau`, `sumut`, `aceh`, `kalbar`, `kalteng`, `kaltim`, `kalsel`; 28 moda; mendukung WIB & WITA). State utama di `hooks/useUnifiedNetwork.ts`.
- **Tema**: `app/globals.css`, `tailwind.config.js`, `design-system/transit-companion/tokens.css`. Wajib kontras WCAG AA `>= 4.5:1` (terang/gelap) dan 0 horizontal overflow di mobile `390px`.
- **Isolasi tes**: `semarang_fixture` (dummy region) harus tetap mengembalikan HTTP `400` untuk rute lintas region.

## Verifikasi (Exact, Jangan Menebak Env Var)
Jalankan dari root repo di PowerShell.

- **Perubahan kecil**: cukup `npm run lint` + tes yang relevan.
- **Sebelum selesai** (atau jika menyentuh `apps/web`): jalankan set penuh di bawah.

```powershell
npm run db:migrate
npm run db:test:setup
npm run typecheck
npm run test:unit --workspace=@transit/web
$env:NEXT_PUBLIC_API_URL='http://localhost:4100'; npm run build
npm run lint
$env:TZ='UTC'; $env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'; npm run test --workspace=@transit/api
$env:E2E_USE_PROD_BUILD='1'; npm run test:e2e
```

## Hemat Konteks
- Saat menjalankan tes/build/migrasi, tampilkan hanya ringkasan dan error, mis. tambahkan `2>&1 | Select-Object -Last 40`.
- Baca hanya file yang relevan dengan tugas; hindari memindai seluruh repo.
- Untuk tugas besar, ajukan rencana singkat dulu sebelum mengedit.
- Hapus skrip sementara/scratch sebelum verifikasi akhir.