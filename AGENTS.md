# Nusantra
## Kerja
- PowerShell dari root, Node sesuai `.nvmrc`. Rencanakan tugas besar dahulu.
- Cari jalur/simbol relevan dahulu via `rg -n`. Hindari scan luas.
- Jangan buka penuh migrasi, seed, file hasil generate, atau dataset besar secara default; pakai `rg -n`, rentang baris terbatas, atau `Get-Content <file> -TotalCount 40`. Baca penuh hanya dengan alasan tugas yang jelas.
- Pakai ulang pola dan bukti. Hindari baca ulang file tak berubah dan pengulangan perintah sukses tanpa alasan.
- Gunakan `ponytail` (minimal), `caveman` (ringkas), dan skill khusus bila relevan dan tersedia; jika tidak tersedia, terapkan prinsipnya secara diam-diam tanpa berulang kali melaporkan absennya. Tanpa instalasi otomatis skill/dependensi.
- Gaya ringkas tidak boleh menghilangkan bukti verifikasi wajib; format laporan akhir lebih diutamakan daripada kompresi gaya.

## Batas
- Jangan akses `.env*`, `.omo/`, rahasia atau produksi. Dilarang git commit/push/reset/rebase/stash.
- Alat terpasang saja, batasi timeout. Tanpa unduhan npx interaktif, reset DB atau penghentian proses lain.
- Pertahankan `@transit/*`. Dependensi baru wajib izin. Validasi input eksternal dengan guard.
- TypeScript strict ESM (API/shared NodeNext, web bundler). Hanya TS/TSX di src.
- Tanpa `any`, supresi TypeScript atau assertion selain `as const`.
- Jangan karang halte, koordinat, jadwal, tarif, atau transfer. Sumber data: operator, KAI, atau Dishub.
- Geografi OSM (ODbL 1.0, API v0.6 bila Overpass timeout). PostGIS rel–bus/rel ≤450 m, bus–bus ≤300 m.
- Migrasi baru idempoten di `db/migrations/`. Sinkronkan CHECK moda `db/schema.sql` dan `packages/shared/src/index.ts`.
- PR fitur — di `README.md` hanya tabel angka. Cakupan/sumber di `docs/coverage-and-sources.md`, skrip/env di `docs/development.md`.

## Sesuai lingkup
- API `apps/api/src/services/routing/` — uji arah, kalender tanggal asal, zona lokal, lintas tengah malam dan isolasi tarif.
- Cek ride edge tiap rute aktif dan alasan isolasi halte. `CONNECTED_REGION_GROUPS` di `apps/api/src/services/region.service.ts` bukan bukti koneksi.
- Pertahankan HTTP 400 lintas wilayah `semarang_fixture` dan batas `apps/api/src/routes/stops.ts`.
- Web Next.js/React — ikuti pola UI, kontrak API dan `apps/web/src/hooks/useUnifiedNetwork.ts` tanpa RegionSwitcher.
- WCAG AA ≥4.5:1 terang/gelap, tanpa overflow horizontal 390px. Uji Playwright terkait. Jaga offline, jangan matikan service worker global.

## Verifikasi
- Iterasi tes terfokus; perluas bila berdampak lintas modul. Jangan lemahkan tes atau mengklaim gate yang tidak dijalankan sebagai lulus.
- Dokumen/instruksi saja: cek referensi, konsistensi, anti-drift bila relevan, dan `git diff --check`.
- Produksi risiko rendah: `typecheck`, `lint`, tes terkait, dan gate CI wajib sebelum merge.
- Produksi risiko tinggi (routing, tarif, migrasi, kontrak bersama, autentikasi, batas keamanan, offline/service worker): bersihkan scratch, verifikasi penuh setelah koreksi terakhir, plus bukti API/browser aktual bila relevan.
- Audit dependensi (`npm audit --omit=dev`, `npm audit`): wajib saat `package.json`/lockfile berubah, investigasi advisory relevan, atau audit keamanan/stabilisasi final. Jangan blokir tugas tak terkait karena advisory lama; laporkan severity, relevansi, dan risiko.
- Output perintah sukses (tes/build/E2E/audit) maksimal 40 baris terakhir secara default (mis. simpan output lalu tampilkan `Select-Object -Last 40` sambil menjaga `$LASTEXITCODE` asli). Pertahankan diagnostik kegagalan; jangan sembunyikan tes gagal, peringatan penting, atau gate yang dilewati.
- Dev web 3000, API 4000. Jangan set PORT global sebelum `npm run dev`. PostGIS Docker transit-db 5434.
- Override hanya di proses anak. Kedua URL tes wajib seperti berikut. Jaga env induk, tutup server/pool sementara.
- Sebelum menulis DB tes, cocokkan host/port dan `current_database()` dengan target, set `POSTGRES_DB` (migrasi) dan `POSTGRES_TEST_DB` (setup) ke `transit_companion_test` di proses anak yang sama dengan kedua URL. Hentikan jika berbeda.
- Wajib exit 0 tiap perintah. `npm run typecheck` mencakup `npm run audit:types`.

```powershell
npm run typecheck
npm run lint
npm run test:unit --workspace=@transit/web
powershell.exe -NoProfile -Command {
  $env:TZ='UTC'
  $env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'
  $env:DATABASE_URL=$env:DATABASE_URL_TEST
  $env:POSTGRES_DB=$env:POSTGRES_TEST_DB='transit_companion_test'
  npm run db:test:setup
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run db:migrate
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  npm run test --workspace=@transit/api
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  $env:NEXT_PUBLIC_API_URL='http://localhost:4100'
  npm run build
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
  $env:E2E_USE_PROD_BUILD='1'
  npm run test:e2e
  exit $LASTEXITCODE
}
npm audit --omit=dev
npm audit
git diff --check
```

Ringkas perubahan, hasil nyata, error, cek terlewat dan alasannya, kendala, putusan. Sertakan `git status --short`, `git diff --stat` dan satu baris usulan commit.
