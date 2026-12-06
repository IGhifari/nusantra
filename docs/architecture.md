# Arsitektur Nusantra

Dokumen ini merangkum arsitektur aktual monorepo Nusantra (`apps/web`, `apps/api`, `packages/shared`, `db/`) berdasarkan kode pada branch utama per **2026-12-06**.

## 1. Gambaran Sistem

```mermaid
flowchart LR
  User["Pengguna (Desktop / Mobile PWA)"] --> Web["@transit/web (Next.js 15 + Leaflet + SW)"]
  Web -->|"REST HTTP (/api/*)"| API["@transit/api (Express 4)"]
  Web <-->|"Real-time (/ws)"| WS["WebSocket Hub (ws)"]
  API --> Cache["Cache Graf per Wilayah (TTL 5 mnt)"]
  Cache --> DB[("PostgreSQL 16 + PostGIS 3.4")]
  API --> DB
  API --> WS
  Shared["@transit/shared (konstanta moda/status/TTL)"] -.-> Web
  Shared -.-> API
```

Seluruh graf transportasi dan aturan tarif disimpan lokal di PostgreSQL + PostGIS sehingga perencanaan rute tidak bergantung pada API transit pihak ketiga.

## 2. Model Jaringan & Skema Database

Skema inti berada di `db/schema.sql` dan diperluas melalui 16 migrasi idempoten (`db/migrations/001`–`016`), dimuat terpadu oleh `db/scripts/load-all.sh`:

- **Wilayah (`regions`):** menyimpan metadata wilayah (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`). Default aktif saat ini: `jabodetabek`.
- **Entitas inti ber-`region_code`:**
  - `stops`: stasiun/halte dengan kolom `geom` (`GEOGRAPHY(Point, 4326)`) + indeks GIST untuk pencarian terdekat (`ST_DWithin` / `ST_Distance`).
  - `routes`: lini/koridor beserta `mode` (`krl`, `transjakarta`, `mrt`, `lrt`), warna, `avg_headway_minutes`, dan `avg_stop_minutes`.
  - `fares`: aturan tarif berversi (`valid_from`, `valid_to`, `scheme`: `distance` / `flat`); `fares.code` unik global sehingga wilayah baru wajib memakai prefiks wilayah.
  - `data_sources`: metadata atribusi, tanggal verifikasi, dan status (`verified` / `partial` / `assumed`) untuk `GET /api/meta/sources` dan `/tentang`.
- **Relasi tanpa duplikasi `region_code` (wilayah diturunkan lewat join):**
  - `route_stops`: urutan perhentian per `(route_id, direction_id, stop_sequence)`, jarak, dan estimasi menit antar segmen.
  - `transfers`: tautan jalan kaki antarmoda atau antar-koridor (jarak meter, menit, arah).
  - `route_service_windows`: jendela operasional & headway per periode WIB (`all` / `weekday` / `weekend`, mendukung segmen lintas tengah malam hingga `end_minute = 2880`).
  - `devices`, `reports`, `report_votes`, `moderation_log`, serta view `active_reports` untuk laporan komunitas.

## 3. Mesin Routing (`apps/api/src/services/routing/`)

Fasad publik `apps/api/src/services/routing.js` meng-re-export `planRoutes`, `invalidateNetworkCache`, dan `VALID_ROUTE_SORTS` dari modul terpecah:

- **`networkLoader.js`:** satu pintu akses `getNetwork(regionCode = 'jabodetabek')` dengan cache `Map<regionCode, { data, expiresAt, inFlight }>` (TTL 5 menit, deduplikasi request in-flight, `Object.freeze` di `NODE_ENV=test` untuk mencegah mutasi). `buildRideEdges` menggabung (*collapse*) stop sementara tidak aktif (`is_active = FALSE`) agar kereta/bus tetap melintas dengan akumulasi waktu & jarak tanpa mengizinkan naik/turun/transit di stop tersebut. `transfers` hanya dimuat antar-stop dalam satu wilayah.
- **`pathfinder.js`:** Dijkstra sadar waktu atas graf state `(stopId, currentRouteId)` memakai `MinHeap`. Saat naik rute baru (`curr.routeId !== edge.routeId`), waktu tunggu `headway / 2` dihitung tepat sekali berdasarkan `route_service_windows` pada menit keberangkatan WIB (`apps/api/src/utils/wibTime.js`, UTC+7 eksplisit). Layanan resmi di luar jam (`is_assumed = FALSE`) diblokir, kecuali moda `krl` yang mendapat toleransi `KRL_SERVICE_TOLERANCE_MIN` (default `30` menit) dengan peringatan `"jam perkiraan"`. Window bertanda `is_assumed = TRUE` tidak memblokir rute.
- **`index.js`, `sorting.js`, `serviceInfo.js`:**
  - `resolveRegionForStops` menurunkan wilayah dari stop asal (mengembalikan `404` jika stop hilang, `400` jika lintas wilayah, `422` jika wilayah `coming_soon` atau zona waktu bukan `Asia/Jakarta`).
  - Kandidat alternatif dihasilkan dengan penalti edge kumulatif (`1.8^hitCount`), lalu dideduplikasi berdasarkan signature edge dan dibatasi 3 hasil teratas:
    - `fastest`: 3 pass penalti standar.
    - `fewest_transfers`: 1 pass `transferPenalty = 25` + 5 pass penalti.
    - `cheapest`: pass `preferCheapModes`, pass tanpa bias + 4 pass penalti, pass eksklusi 1 moda berbayar (plus fallback `TJ+MRT` dan jaringan tunggal `transjakarta`/`krl` murah). Kandidat yang melampaui `CHEAPEST_MAX_TIME_RATIO` (default `2.5`× waktu rute tercepat; `0` = nonaktif) dibuang selama masih ada rute bertarif dalam batas rasio.
  - Jika 0 rute beroperasi pada `depart_at`, `findNextServiceInfo` menjalankan Dijkstra tanpa batas jam layanan untuk melaporkan jam buka terdekat (`next_service_at`).

## 4. Mesin Tarif (`fare.service.js`, `summarize/legFares.js`, `summarize/index.js`)

- **Aturan dasar:** `computeFare` memilih aturan aktif yang berlaku pada tanggal WIB; jika seluruh aturan kedaluwarsa, dipakai aturan terbaru dengan `estimated: true` (tidak pernah diam-diam mengembalikan `Rp0` untuk moda berbayar).
- **Aturan khusus `jabodetabek`:**
  - **KRL-REG & LRT Jabodebek (`CB`/`BK`):** jarak diakumulasi lintas lini tanpa membayar tarif dasar dua kali; stasiun dengan `metadata.distance_source = 'postgis_estimated'` menandai `fare_estimated: true`.
  - **KA Bandara Basoetta (`A`):** tarif parsial terpisah (`Rp10.000` / `Rp35.000` / `Rp70.000`, `fare_estimated: true`), tidak digabung dengan `KRL-REG`.
  - **MRT Jakarta (`M`):** matriks resmi 13×13 Pergub DKI 34/2019 (fallback rumus jarak jika kode di luar matriks).
  - **TransJakarta:** tarif pagi `05:00–07:00` WIB (`TJ-PAGI` Rp2.000) & reguler (`TJ-REG` Rp3.500). Leg TransJakarta berurutan (same-stop atau transfer jalan kaki `<= 150 m` berlabel `TransJakarta`) bernilai `Rp0`; bila melibatkan non-BRT (`!isTransJakartaBrtRoute`, mis. `P11`) atau segmen jalan kaki, rute ditandai `fare_estimated: true` + peringatan `"Tarif transit TransJakarta perkiraan; cek aturan tap-out di halte"`.
  - **Tarif Integrasi JakLingko:** `min(10.000, 2.500 + round(jarak_km * 250))` untuk rantai berurutan `>= 2` moda berbeda dari `{TransJakarta BRT, MRT Jakarta, LRT Jakarta (LJ)}` dengan jendela `<= 180` menit dihitung dari **tap-out pertama hingga tap-out terakhir** (leg pertama tidak masuk durasi jendela). Moda di luar cakupan memutus rantai. Hanya berlaku bila lebih murah dari tarif normal.
- **Wilayah non-Jabodetabek:** memakai jalur tarif generik `flat`/`distance` dari `fares` wilayah tersebut tanpa aturan DKI/JakLingko/Basoetta. Bila suatu moda berbayar belum memiliki baris `fares`, leg mendapat `est_fare_idr: null`, total tarif rute menjadi `null`, dan rute menandai `fare_unavailable: true`; `compareRoutes` menempatkan `null` paling mahal secara deterministik.

## 5. Laporan Komunitas & Moderasi (`report.service.js`, `ws/hub.js`, `cleanupJob.js`)

- Identitas tamu berupa UUID anonim (`devices`, tanpa login) dengan rate limit berlapis per device dan per IP.
- Pelaporan dari halaman detail stasiun membutuhkan `<= 3` ketukan; laporan otomatis kedaluwarsa (`60` menit untuk kepadatan, `180` menit untuk gangguan) dan dibersihkan berkala oleh `cleanupJob.js` memakai PostgreSQL advisory lock.
- Perubahan laporan disiarkan real-time melalui WebSocket `/ws` (`subscribe_stop`, `subscribe_all`) dengan validasi header `Origin` di mode `production`.
- Mekanisme kualitas komunitas: upvote, konfirmasi `"Sudah normal"` (auto-resolve saat mencapai `RESOLVE_THRESHOLD` dengan dedup IP), pembatalan oleh pembuat dalam `30` detik, auto-hide saat flag mencapai `AUTO_HIDE_FLAG_THRESHOLD`, penandaan otomatis catatan (`needs_review`), serta moderasi `/admin` berbasis `X-Admin-Key` yang tercatat pada `moderation_log`.

## 6. PWA & Service Worker (`apps/web/src/app/sw.js/route.js`, `PwaRegister.jsx`)

- ID build dihitung sekali di `apps/web/next.config.mjs` (`generateBuildId` → `NEXT_PUBLIC_BUILD_ID`) dan disematkan ke nama cache worker (`tc-static-<buildId>`, `tc-stops-<buildId>`).
- `/sw.js` dan `/manifest.json` disajikan dengan `Cache-Control: no-cache, no-store, must-revalidate` (plus `Service-Worker-Allowed: /`).
- Worker **tidak pernah** men-cache `/api/reports*`, `live_status`, `/api/stops/:id`, `/api/stops/nearby`, `/api/routes*`, `/api/health`, respons non-OK, atau request non-GET.
- Worker baru tidak memaksa `skipWaiting()` saat install: `PwaRegister` menampilkan toast **"Versi baru tersedia"** jika sudah ada controller aktif; klik **"Muat ulang"** mengirim `SKIP_WAITING`, membersihkan cache lama di event `activate`, lalu memuat ulang sekali saat `controllerchange`.

## 7. Fondasi Multi-Wilayah & Keterbatasan yang Diketahui

- **Endpoint multi-wilayah:** `GET /api/regions` memuat daftar wilayah beserta jumlah rute/stop aktif dan moda tersedia; `GET /api/stops`, `GET /api/stops/nearby`, dan `GET /api/meta/sources` mendukung `?region=<code>` (default `jabodetabek`).
- **Keterbatasan yang diketahui:**
  1. `wibTime.js` masih tetap UTC+7 (`Asia/Jakarta`), sehingga perencanaan rute untuk wilayah WITA/WIT ditolak `422` hingga digeneralisasi per zona waktu region.
  2. WebSocket `subscribe_all` belum memfilter siaran laporan berdasarkan wilayah (perlu ditambahkan saat kota kedua aktif).
  3. Rate limiter dan deduplikasi IP `"Sudah normal"` masih in-memory proses tunggal (belum berbagi state antar-instance seperti Redis).
  4. Cakupan TransJakarta masih parsial (32 rute: 31 BRT + `P11`); aturan transit non-BRT/jalan kaki masih bertanda perkiraan (`status: partial`).
  5. UI belum memiliki pemilih wilayah dan penampil `fare_unavailable: true` (`"Tarif belum tersedia"`) — menjadi syarat Fase B.
  6. Rute antarkota / antarpulau berbasis jadwal tetap (bukan headway) berada di luar cakupan mesin routing saat ini.
