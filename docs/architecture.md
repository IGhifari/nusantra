# Arsitektur Nusantra

Dokumen ini merangkum arsitektur aktual monorepo Nusantra (`apps/web`, `apps/api`, `packages/shared`, `db/`) per **2026-12-09**.

## 1. Gambaran Sistem

```mermaid
flowchart LR
  User["Pengguna (Desktop / Mobile PWA)"] --> Web["@transit/web (Next.js 16 + React 19 + Leaflet + SW)"]
  Web -->|"REST (/api/stops?q=, /api/routes/plan?avoid_disruptions=)"| API["@transit/api (Express 4)"]
  Web <-->|"Real-time (/ws)"| WS["WebSocket Hub (ws)"]
  API --> Cache["Cache Graf 24 Wilayah Aktif (TTL 5 mnt)"]
  API -->|"Segar saat avoid_disruptions=true"| Live["active_reports (Penalti Virtual)"]
  Cache --> DB[("PostgreSQL 16 + PostGIS 3.4")]
  Live --> DB
  API --> DB
  API --> WS
  Shared["@transit/shared (28 moda/status/TTL)"] -.-> Web
  Shared -.-> API
```

Seluruh graf transportasi dan aturan tarif disimpan lokal di PostgreSQL + PostGIS sehingga perencanaan rute tidak bergantung pada API transit pihak ketiga.

## 2. Model Jaringan & Skema Database

Skema inti berada di `db/schema.sql` dan diperluas melalui **78 migrasi idempoten** (`db/migrations/001`–`078`, ~2,89 MiB total SQL), dimuat terpadu oleh `db/scripts/load-all.sh` dan `db/scripts/migrate.mjs`:

- **Wilayah (`regions`):** menyimpan metadata wilayah (`code`, `name`, `island`, `timezone`, `center_lat`, `center_lng`, `default_zoom`, `status`). Lima wilayah Jawa aktif (**Jabodetabek**, **Bandung Raya & Jawa Barat**, **Semarang Raya**, **Yogyakarta–Solo**, dan **Surabaya Raya / Jawa Timur**) tergabung bersama **Bali** dan **Sumatera Bagian Selatan** dalam satu grup konektivitas (`CONNECTED_REGION_GROUPS = [['bandung_raya', 'diy_solo', 'jabodetabek', 'semarang_raya', 'surabaya_raya', 'bali', 'sumbagsel']]`, total **165 rute** & **3.466 perhentian**):
  - `jabodetabek`: **70 rute**, **1.013 perhentian**
  - `bandung_raya`: **36 rute**, **758 perhentian** (termasuk koridor lintas Jawa `LD` KA Lodaya & `FU` KA Fajar Utama Solo)
  - `semarang_raya`: **10 rute**, **449 perhentian** (termasuk tiga stasiun baru cabang Cilacap; `trans_semarang`: **Trans Semarang `TS-K1` & `TS-K2`** 175 halte unik OSM; `trans_jateng`: **BRT Trans Jateng Kedungsepur `TJG-K1`–`K3`** 211 halte unik OSM; `trans_banyumas`: **Trans Banyumas `TBM-K2` & `TBM-K3`** Purwokerto 22 halte OSM nyata)
  - `diy_solo`: **20 rute**, **696 perhentian** (`ka_lokal` Prameks, Batara Kresna, dan BIAS, `krl_diy`, `ka_yia`, `trans_jogja`, serta `batik_solo_trans`: **Batik Solo Trans `BST-K1`–`K5`** 357 halte unik OSM).
  - `surabaya_raya`: **16 rute**, **195 perhentian**. Sebelas layanan `ka_lokal` memiliki 93 titik stasiun. Suroboyo Bus memiliki 46 halte pada dua arah Purabaya–Rajawali, dan Trans Jatim memiliki 55 halte pada arah terpetakan K1–K3. Feri Ketapang–Gilimanuk berangkat dari wilayah ini dan tiba di Bali.
  - `sumbagsel`: **6 rute**, **56 perhentian** (3 KA PSO Divre III/IV, feri Merak–Bakauheni, DAMRI Bakauheni–Tanjung Karang, dan LRT Sumatera Selatan; 40 stasiun KA, 13 stasiun LRT, Tanjungrambang dikecualikan).
  Pemilih wilayah telah dihapus: pencarian terpadu mencakup **24 wilayah aktif, 31 moda, 218 rute aktif, dan 3.661 perhentian** (lihat `docs/coverage-and-sources.md` sebagai acuan tunggal). `GET /api/stops` mendukung filter spasial PostGIS `?bbox=`, paginasi keyset `?cursor=`, dan metadata kelengkapan eksplisit (`total_count`, `has_more`, `truncated`, `next_cursor`) tanpa pemotongan senyap; peta beralih ke pemuatan `bbox` terbatas (`limit=1500`, cache LRU 16 entri) pada `zoom >= 9`, sementara pencarian global (`?q=`) dan resolusi halte terpilih (`/api/stops/:id`) tetap independen dari viewport. Parameter `?region=` legacy dibersihkan via `history.replaceState` tanpa menghapus parameter rute. Wilayah di luar grup terhubung (mis. `semarang_fixture` pada tes) tetap ditolak HTTP `400`.
  - **Arsitektur tarif deklaratif (`fare.service.ts`):** pemetaan DAMRI (`DAMRI_FARE_CODE_BY_ROUTE`), isolasi DAMRI tak terpetakan (`ISOLATED_DAMRI_REGIONS`), `ka_lokal` regional (`REGIONAL_KA_LOKAL_FARE_SPECS`), dan aturan moda standar (`REGIONAL_MODE_PREFERRED_CODES`) memakai tabel deklaratif dengan `lookup()` aman *own-property* dari `@transit/shared`.
- **Entitas inti ber-`region_code`:**
  - `stops`: stasiun/halte dengan kolom `geom` (`GEOGRAPHY(Point, 4326)`) + indeks GIST untuk pencarian terdekat (`ST_DWithin` / `ST_Distance`) serta indeks teks untuk pencarian *server-side* `GET /api/stops?q=` (3-tier ranking: *exact* → *prefix* → *contains*, mendukung multi-wilayah `?regions=`).
  - `routes`: lini/koridor beserta `mode` (**28 moda aktif** di `CHECK` constraint dengan guard superset idempoten `DO $$` hingga migrasi `051`), warna, `avg_headway_minutes`, dan `avg_stop_minutes`.
  - `fares`: **90 aturan tarif aktif** berversi (`valid_from`, `valid_to`, `scheme`: `distance` / `flat`); `pricing_details` menyimpan tarif pasangan terverifikasi atau ambang bertarif dengan jarak lintas per stasiun untuk layanan GAPEKA 2026. `fares.code` unik global sehingga setiap wilayah/operator memakai prefiks unik (`BDG-*`, `DIY-*`, `BODETABEK-*`, `JBR-*`, `JAVA-*`, `JTG-*`, `SMG-*`, `SMB-*`).
  - `data_sources`: **111 entri** atribusi, tanggal verifikasi, dan status (`verified` / `partial` / `assumed`) untuk `GET /api/meta/sources` dan `/tentang`.
- **Relasi tanpa duplikasi `region_code` (wilayah diturunkan lewat join):**
  - `route_stops`: urutan perhentian per `(route_id, direction_id, stop_sequence)`, jarak, dan estimasi menit antar segmen. Migrasi `035` memakai urutan tiap relasi OSM serta jarak segmen Haversine.
  - `route_trip_stops`: jadwal keberangkatan dan kedatangan per nomor KA, arah, dan tanggal mulai berlaku, terhubung ke `route_stops`. Migrasi `036` memuat 624 panggilan stasiun dalam 55 perjalanan dan menandai jam perkiraan Dhoho saat DJKA hanya mencantumkan `Berh Sb`.
  - `route_trip_calls`: 848 panggilan dalam 56 perjalanan lintas Jawa (`037`: 16 PSO; `038`: 40 komersial). Urutan per perjalanan mendukung kunjungan ulang pada ID stasiun yang sama. Waktu WIB setelah tengah malam disimpan dengan offset hari, dan jarak lintas untuk tarif PSO disimpan terpisah dari geometri. KA komersial menyimpan placeholder tarif nol yang tidak pernah ditampilkan sebagai harga tiket; API mengembalikan tarif belum tersedia dengan `fare_estimated: true`.
  - `route_shapes`: **164 geometri** `LineString` PostGIS dari way relasi OSM, disederhanakan Douglas–Peucker 8 m. `GET /api/routes/shapes` melayani koridor latar dengan cache proses-lokal berbatas (`64` entri, TTL 5 menit, deduplikasi `inFlight`, guard invalidasi in-flight) dan header `Cache-Control: public, max-age=300`; layer peta menggambar satu arah per rute, menghapus ruas shape yang berimpit, dan tidak menggambar garis lurus untuk rute tanpa shape. `GET /api/routes/:id` memberi shape rute, dan GET/POST `/api/routes/plan` menyertakan potongan `ST_LineSubstring` per leg bila titik naik/turun cocok. [Sumber dan batasan](../data/route_shapes_sources.md).
  - `transfers`: 1.784 tautan jalan kaki. Migrasi `036` menambah 56 tautan rel–rel dan rel–bus berdasarkan radius PostGIS 450 m; migrasi `045` menambah tiga tautan feri–KA–DAMRI di Merak, Bakauheni, dan Tanjung Karang; migrasi `049` menambah dua tautan bus antarkota (Binjai 141 m rel↔bus, Medan bus↔bus 38 m) di Sumatra Utara.
  - `route_service_windows`: **186** jendela operasional & headway per periode WIB untuk **166/180** rute (rute yang belum terjadwal memakai jam/headway asumsi; `all` / `weekday` / `weekend`, mendukung segmen lintas tengah malam hingga `end_minute = 2880`). Migrasi `049` menambah dua jendela bus antarkota (09:00–22:00 dan 09:00–20:30).
  - `devices`, `reports`, `report_votes`, `moderation_log`, serta view `active_reports` untuk laporan komunitas.

## 3. Mesin Routing (`apps/api/src/services/routing/`)

Graf gabungan 7-wilayah `bandung_raya+diy_solo+jabodetabek+semarang_raya+surabaya_raya+bali+sumbagsel` (dimuat otomatis lewat `getCombinedNetwork(getConnectedRegionCodes(fromRow.region_code))` saat asal dan tujuan berbeda wilayah dalam grup terhubung) menghubungkan seluruh Pulau Jawa dari Merak / Jakarta / Bandung hingga Cirebon / Purwokerto / Tegal / Semarang / Yogyakarta / Solo / Surabaya / Malang / Banyuwangi melalui **KA Lodaya (`LD`, Bandung ↔ Solo Balapan, Rp270.000 `JAVA-KA-LODAYA`, ~475 mnt)**, **KA Fajar Utama Solo (`FU`, Pasar Senen ↔ Solo Balapan, Rp370.000 `JAVA-KA-FAJAR-UTAMA`, ~465 mnt)**, **KA Joglosemarkerto (`JM`, Purwokerto ↔ Tegal ↔ Semarang ↔ Solo Balapan, Rp130.000 `JTG-KA-JOGLOSEMARKERTO`, ~405 mnt)**, **KA Kaligung (`KG`, Cirebon ↔ Brebes ↔ Tegal ↔ Semarang Tawang, Rp110.000 `JTG-KA-KALIGUNG`, ~210 mnt)**, **KA Sancaka (`SC`, Yogyakarta ↔ Surabaya Gubeng, Rp220.000 `JTG-KA-SANCAKA`, ~240 mnt)**, **KA Ambarawa Ekspres (`AE`, Semarang ↔ Surabaya Pasarturi, Rp100.000 `JTG-KA-AMBARAWA`, ~265 mnt)**, **Commuter Line Penataran (`PN`, Surabaya ↔ Malang, Rp10.000–Rp30.000 `JTG-CL-PENATARAN`, ~185 mnt)**, **KA Probowangi (`PW`, Surabaya ↔ Ketapang, Rp56.000 `JTG-KA-PROBOWANGI`, ~398 mnt)**, dan **Commuter Line Jenggala (`JG`, Surabaya Pasarturi ↔ Mojokerto, Rp5.000 `JTG-CL-JENGGALA`, ~84 mnt)**, selain koridor Jakarta–Bandung (Whoosh, Walahar + Garut, KA Gunungjati). Pencarian intra-wilayah memakai cache wilayah tunggal. Jika salah satu titik berpartisipasi dalam jadwal KA PSO lintas wilayah, perencana memuat graf Jawa untuk mempertahankan rute dan titik yang dipakai bersama.

Migrasi `038` menambahkan 11 KA komersial dengan 40 perjalanan reguler di `route_trip_calls`, termasuk lintas tengah malam dan pergantian nomor KA pada Purwojaya, Harina, dan Blambangan Ekspres. Titik layanan ini memicu graf Jawa terpadu juga saat asal dan tujuan berada di satu wilayah teknis. [Audit sumber](../data/java_executive_rail_2026_sources.md) mencatat delapan perjalanan fakultatif yang tidak dimasukkan sebagai keberangkatan harian.

Fasad publik `apps/api/src/services/routing.ts` meng-re-export `planRoutes`, `invalidateNetworkCache`, dan `VALID_ROUTE_SORTS` dari modul terpecah:

- **`networkLoader.ts`:** satu jalur pemuatan internal untuk graf wilayah tunggal (`getNetwork`) dan gabungan lintas wilayah (`getCombinedNetwork`) dengan cache proses-lokal `Map<cacheKey, { data, expiresAt, inFlight }>` (TTL 5 menit, deduplikasi request in-flight, `Object.freeze` di `NODE_ENV=test` untuk mencegah mutasi). `buildRideEdges` menggabung (*collapse*) stop sementara tidak aktif (`is_active = FALSE`, mis. Stasiun Karet di Jabodetabek atau Stasiun Andir di Bandung Raya) agar kereta/bus tetap melintas dengan akumulasi waktu & jarak tanpa mengizinkan naik/turun/transit di stop tersebut.
- **`disruptionPenalties.js` (Congestion-Aware Routing):** ketika `GET /api/routes/plan` dipanggil dengan `avoid_disruptions=true` (atau `1`; default `false` demi kompatibilitas penuh), modul ini melakukan query ringan langsung ke view `active_reports` — **di luar** cache graf 5 menit `networkLoader.js` agar selalu segar mengikuti laporan WebSocket terbaru — untuk membangun `Map<stopId, { penaltyMinutes, severity, category, stopName, reportCount }>`. Bobot penalti prioritas virtual (menit): `jalur_terganggu` (+35), `keterlambatan` (+20), `penuh_sesak` (+18), `lainnya` (+15), `ramai` (+6), `lengang` (0 / diabaikan).
- **`pathfinder.js`:** Dijkstra sadar waktu memakai `MinHeap`. State perhentian menyimpan rute aktif dan nomor KA bila jadwal per perjalanan tersedia. Pemberhentian dan waktu tunggu layanan GAPEKA 2026 berasal dari `route_trip_stops` dan `route_trip_calls`. Planner membedakan hari asal KA dan posisi perhentian, termasuk saat penumpang naik sesudah tengah malam. Untuk layanan berbasis jendela, saat naik rute baru waktu tunggu `headway / 2` dihitung tepat sekali berdasarkan `route_service_windows` pada menit keberangkatan WIB (`apps/api/src/utils/wibTime.js`, UTC+7 eksplisit). Bila `stopPenalties` disediakan, penalti virtual ditambahkan hanya pada skor prioritas `cost` saat memasuki stasiun perantara/transit (bukan `fromStopId`/`toStopId`) tanpa mengubah `elapsedMin` maupun `total_est_minutes`. Pembatasan KA Feeder Whoosh memakai otomata 3-state `whooshState` (`none` → `whoosh` → `feeder`); transisi feeder hanya valid setelah leg Whoosh. Layanan resmi di luar jam (`is_assumed = FALSE`) diblokir, kecuali moda `krl` yang mendapat toleransi `KRL_SERVICE_TOLERANCE_MIN` (default `30` menit) dengan peringatan `"jam perkiraan"`. Window bertanda `is_assumed = TRUE` tidak memblokir rute.
- **`index.js`, `sorting.js`, `serviceInfo.js`, `summarize/index.js`:**
  - `resolveRegionForStops` menurunkan wilayah dari stop asal (mengembalikan `404` jika stop hilang, `400` jika lintas wilayah tanpa koneksi, `422` jika wilayah `coming_soon` atau zona waktu di luar `Asia/Jakarta` dan `Asia/Makassar`).
  - Kandidat alternatif dihasilkan dengan penalti edge kumulatif (`1.8^hitCount`), lalu dideduplikasi berdasarkan signature edge dan dibatasi 3 hasil teratas (`fastest`, `fewest_transfers`, `cheapest` dengan batas rasio `CHEAPEST_MAX_TIME_RATIO`, default `2.5`). Saat `avoidDisruptions=true`, `compareRoutes` mengurutkan menggunakan waktu efektif (`total_est_minutes + virtual_penalty_minutes`) dan respons menyertakan metadata `disruption_avoidance` (`enabled`, `active_disrupted_stops_count`, `avoided_stops`, `affected_stops_on_route`, serta rincian per-rute) yang ditampilkan di UI toggle *"Hindari gangguan/padat"* (`RoutePlanner.jsx`, `useRoutePlan.js`, `RouteResults.jsx`, `RouteTimeline.jsx`). Untuk `sort=cheapest`, baseline non-Whoosh dipertahankan agar pembanding murah (Walahar/Garut/KA Lokal) tidak hilang karena skor waktu Whoosh.
  - Jika 0 rute beroperasi pada `depart_at`, `findNextServiceInfo` menjalankan Dijkstra tanpa batas jam layanan untuk melaporkan jam buka terdekat (`next_service_at`).

## 4. Mesin Tarif & Pemodelan Multi-Operator (`fare.service.js`, `summarize/legFares.js`)

- **Aturan dasar:** `computeFare` memilih aturan aktif yang berlaku pada tanggal WIB; jika seluruh aturan kedaluwarsa, dipakai aturan terbaru dengan `estimated: true` (tidak pernah diam-diam mengembalikan `Rp0` untuk moda berbayar).
- **Aturan khusus `jabodetabek`:**
  - **KRL-REG & LRT Jabodebek (`CB`/`BK`):** jarak diakumulasi lintas lini tanpa membayar tarif dasar dua kali; stasiun dengan `metadata.distance_source = 'postgis_estimated'` menandai `fare_estimated: true`.
  - **KA Bandara Basoetta (`A`):** tarif parsial terpisah (`Rp10.000` / `Rp35.000` / `Rp70.000`, `fare_estimated: true`), tidak digabung dengan `KRL-REG`.
  - **MRT Jakarta (`M`):** matriks resmi 13×13 Pergub DKI 34/2019 (fallback rumus jarak jika kode di luar matriks).
  - **TransJakarta:** tarif pagi `05:00–07:00` WIB (`TJ-PAGI` Rp2.000) & reguler (`TJ-REG` Rp3.500). Leg TransJakarta berurutan (same-stop atau transfer jalan kaki `<= 150 m` berlabel `TransJakarta`) bernilai `Rp0`; bila melibatkan non-BRT (`!isTransJakartaBrtRoute`, mis. `P11`) atau segmen jalan kaki, rute ditandai `fare_estimated: true` + peringatan perkiraan.
  - **Multi-operator dalam 1 mode (`bus_bodetabek`):** 6 operator bus perkotaan Bodetabek berbagi 1 mode UI (`Bus Bodetabek`, warna `#A21CAF`) namun dipetakan ke aturan tarif terpisah melalui prefiks `route_code` di `resolveBusBodetabekFareCode`:
    - `TP-` (BisKita Trans Pakuan Bogor K1/K2/K5/K6) → `BODETABEK-BOGOR` (`Rp4.000`)
    - `TD-` (BisKita Trans Depok K1) → `BODETABEK-DEPOK` (`Rp0` — diizinkan sebagai tarif gratis valid via `base_fare_idr >= 0`, berbeda dari `null`/`fare_unavailable`, dan ditampilkan `"Rp0 (gratis)"` di `RouteTimeline.jsx`)
    - `BK-` (BisKita Trans Bekasi Patriot K1) → `BODETABEK-BEKASI` (`Rp6.000`)
    - `TB-` (Trans Beken Bekasi K1) → `BODETABEK-BEKASI-TB` (`Rp4.500`)
    - `WB-` (BisKita Trans Wibawa Mukti Kab. Bekasi WB-K1) → `BODETABEK-BEKASI-WB` (`Rp4.300`)
    - `TY-` (Bus Tayo Tangerang K1–K4) → `BODETABEK-TANGERANG` (`Rp2.000`)
    - Setiap leg `bus_bodetabek` me-reset grup rel & status transit gratis TransJakarta di `legFares.js`, serta mengembalikan `null` di `getJakLingkoEligibleMode` sehingga **tidak pernah** memicu Tarif Integrasi JakLingko maupun transit gratis TJ.
  - **Tarif Integrasi JakLingko:** `min(10.000, 2.500 + round(jarak_km * 250))` untuk rantai berurutan `>= 2` moda berbeda dari `{TransJakarta BRT, MRT Jakarta, LRT Jakarta (LJ)}` dengan jendela `<= 180` menit dihitung dari **tap-out pertama hingga tap-out terakhir**. Hanya berlaku bila lebih murah dari tarif normal.
- **Bus Surabaya Raya** memakai tarif umum flat Rp5.000 melalui `SBY-SUROBOYO-BUS` dan `JTM-TRANS-JATIM`. Transfer rel–bus dan bus–bus memakai `ST_DWithin` pada `geography` dengan ambang 450 m dan 300 m. [Sumber bus Surabaya Raya](../data/surabaya_bus_sources.md)
- **Wilayah non-Jabodetabek (`bandung_raya`, `semarang_raya`, `diy_solo`, `surabaya_raya`):** memakai jalur tarif generik `flat`/`distance` dari `fares` wilayah tersebut tanpa aturan DKI/JakLingko/Basoetta. Bila suatu moda berbayar belum memiliki baris `fares`, leg mendapat `est_fare_idr: null`, total tarif rute menjadi `null`, dan rute menandai `fare_unavailable: true`; `compareRoutes` menempatkan `null` paling mahal secara deterministik.
- **Integrasi MJT:** `legFares.js` mempertahankan jendela integrasi feeder MJT selama `120 menit`; perpindahan yang memenuhi aturan diberi tarif `Rp0`, sedangkan perjalanan di luar jendela kembali ke aturan tarif leg biasa.

## 5. Alur State Jaringan Terpadu & Pencarian Server-Side di Frontend (`useUnifiedNetwork`, `StopAutocomplete`, Leaflet)

- **`useUnifiedNetwork.ts`:** memuat `GET /api/regions` saat inisialisasi, menyaring wilayah `status === 'active'`, lalu selalu memakai `SUPPORTED_REGION_CODES = ['jabodetabek', 'bandung_raya', 'semarang_raya', 'diy_solo', 'surabaya_raya', 'bali', 'sumbagsel', 'sumbar', 'riau', 'sumut', 'aceh', 'kalbar', 'kalteng', 'kaltim', 'kalsel']` sebagai satu jaringan pencarian (`indonesia`) tanpa pemilih wilayah. Query `?region=` legacy hanya dibaca demi kompatibilitas tautan lama lalu dihapus dari URL (`history.replaceState`, parameter rute dipertahankan) bersama `localStorage` (`tc_region_v1`); `network` menyediakan pusat/zoom Jawa, Bali, Sumatra, dan Kalimantan serta agregat 191 rute / 3.591 perhentian.
- **`StopAutocomplete.tsx` (Pencarian *Server-Side* `?q=`):** saat pengguna mengetik `>= 2` karakter, komponen memicu `GET /api/stops?q=<term>&regions=...&limit=25` dengan debounce `200 ms`, `AbortController`, dan nomor urut request (*anti race-condition*). Hasil server menggunakan peringkat 3-tier (*exact* → *prefix* → *contains*) di `stop.service.ts`, dan otomatis *fallback* mulus ke pencarian cache lokal saat offline atau server gagal.
- **Sinkronisasi komponen:** karena tidak ada lagi `regionCode` aktif, seluruh komponen memakai satu jaringan gabungan:
  1. `useStops.ts` memuat `GET /api/stops?limit=5000&regions=...` dengan debounce `200 ms` untuk pencarian teks non-kosong (langsung `0 ms` saat muat awal, clear search, ganti filter, atau reconnect online), penghitung moda bertipe (`countStopsByMode` di `stopCounts.ts`), dan pemulihan status cache basi (`setIsStaleCache(fromCache)`). Pencarian halte terdekat (`useNearbyStops.ts` & `useOriginLocator.ts`) memakai **1 request multi-wilayah** `GET /api/stops/nearby?regions=...` (PostGIS `ST_DWithin` + urutan jarak global, tetap kompatibel dengan `?region=` tunggal dan menolak konflik `region`+`regions` dengan HTTP `400`).
  2. Filter moda, urutan (`MODE_ORDER`), dan klasifikasi (`TRANSIT_MODE_CATEGORY`, `isBusMode`, `isRailMode`) bersumber dari `@transit/shared`; ikon marker peta memakai pemetaan exhaustive 28 moda (`STOP_MARKER_VISUAL` di `mapIcons.ts`) dengan sanitasi HTML aman (`mapHtmlSafety.ts`).
  3. `TransitMap.tsx` memakai tile OpenStreetMap (`OSM_TILE_URL` / `OSM_ATTRIBUTION`), hanya melakukan `fitBounds` jaringan saat inisialisasi (dilewati bila ada deep-link rute / `from`+`to`) dan `fitBounds` rute aktif saat deep-link.
  4. Tarif `null` / `fare_unavailable` tetap dirender aman sebagai `"Tarif belum tersedia"` (membedakannya dari `0` yang ditampilkan sebagai `Rp0` / `Rp0 (gratis)`).

## 6. Laporan Komunitas, Keamanan, & Moderasi (`report.service.ts`, `ws/index.ts`, `cleanupJob.ts`)

- Identitas tamu berupa UUID anonim (`devices`, tanpa login) dengan rate limit berlapis per device dan per IP, serta `deviceCreationLimiter` dan `resolveIpDeduper` berkapasitas terikat (*bounded*) di memori proses.
- Pembuatan laporan (`createReport()`) berjalan dalam satu transaksi PostgreSQL dengan penguncian baris perangkat (`SELECT ... FROM devices WHERE id = $1::uuid FOR UPDATE`) untuk menegakkan batas atomik 5 laporan/jam per perangkat di bawah `READ COMMITTED`, dan siaran WebSocket hanya dikirim pasca-`COMMIT`.
- Pelaporan dari halaman detail stasiun membutuhkan `<= 3` ketukan; laporan otomatis kedaluwarsa (`60` menit untuk kepadatan, `180` menit untuk gangguan) dan dibersihkan berkala oleh `cleanupJob.ts` memakai PostgreSQL advisory lock.
- Perubahan laporan disiarkan real-time melalui WebSocket `/ws` (`subscribe_stop`, `subscribe_all`) dengan validasi `Origin` persis (*exact match*), resolusi IP klien mengikuti `TRUST_PROXY`, dan akuntansi slot koneksi per IP. Di frontend, `useStopDetail.ts` memakai pelacak ID laporan terikat (`createBoundedReportIdTracker`, 500 entri) di luar updater state React agar toast laporan masuk murni dan aman terhadap duplikasi/Strict Mode.
- Mekanisme kualitas komunitas: upvote, konfirmasi `"Sudah normal"` (auto-resolve saat mencapai `RESOLVE_THRESHOLD` dengan dedup IP), pembatalan oleh pembuat dalam `30` detik, auto-hide saat flag mencapai `AUTO_HIDE_FLAG_THRESHOLD`, penandaan otomatis catatan (`needs_review`), serta moderasi `/admin` berbasis `X-Admin-Key` yang tercatat pada `moderation_log`.
- **Asumsi deployment & batasan:** Produksi memerlukan terminasi TLS dan reverse proxy tepercaya (`TRUST_PROXY` & `CORS_ORIGIN` wajib disetel ketat). Rate limiter dan deduplikasi IP in-memory bersifat proses-lokal (mitigasi burst abuse, bukan resistensi Sybil penuh pada jaringan CGNAT/Wi-Fi bersama).

## 7. PWA & Service Worker (`apps/web/src/app/sw.js/route.ts`, `PwaRegister.tsx`)

- ID build dihitung sekali di `apps/web/next.config.mjs` (`generateBuildId` → `NEXT_PUBLIC_BUILD_ID`) dan disematkan ke nama cache worker (`tc-static-<buildId>`, `tc-stops-<buildId>`).
- `/sw.js` dan `/manifest.json` disajikan dengan `Cache-Control: no-cache, no-store, must-revalidate` (plus `Service-Worker-Allowed: /`).
- Worker **tidak pernah** men-cache `/api/reports*`, `live_status`, `/api/stops/:id`, `/api/stops/nearby`, `/api/routes*`, `/api/health`, respons non-OK, atau request non-GET.
- Worker baru tidak memaksa `skipWaiting()` saat install: `PwaRegister` menampilkan toast **"Versi baru tersedia"** jika sudah ada controller aktif; klik **"Muat ulang"** mengirim `SKIP_WAITING`, membersihkan cache lama di event `activate`, lalu memuat ulang sekali saat `controllerchange`.

## 8. Keterbatasan yang Diketahui

1. Perencanaan rute mendukung WIB (`Asia/Jakarta`) dan WITA (`Asia/Makassar`); wilayah WIT belum dimodelkan.
2. WebSocket `subscribe_all` belum memfilter siaran laporan berdasarkan wilayah (klien saat ini hanya menerapkan laporan ke stop yang ada pada daftar wilayah aktif).
3. Rate limiter dan deduplikasi IP `"Sudah normal"` masih in-memory proses tunggal (belum berbagi state antar-instance seperti Redis).
4. Cakupan TransJakarta (`32` rute: 31 BRT + `P11`), Bus Bodetabek (`12` koridor OSM), dan Trans Jogja (`10` koridor utama) bersifat sebagian (`status: partial`).
5. Waktu feri dan bus antarkota masih memakai headway serta durasi perkiraan sampai jadwal per perjalanan resmi tersedia; moda udara belum tercakup.

## Bali / Sarbagita (`042`)

Region `bali` memakai `Asia/Makassar` (WITA). Pencarian, peta, dan routing menggabungkan enam region melalui feri Ketapang–Gilimanuk dan bus Gilimanuk–Mengwi–Ubung. Routing menafsirkan `HH:MM` dan tanggal tanpa offset menurut zona wilayah asal, menghitung pergerakan sebagai waktu absolut, dan menampilkan jam tiba pada zona tujuan. Wilayah fixture yang tidak terhubung tetap HTTP 400.

Migrasi 042 mengimpor 6 koridor/11 arah dan 294 baris halte dari 271 node OSM fisik; 3 arah memiliki `route_shapes` valid. Transfer antarbus disaring PostGIS `ST_DWithin <= 300 m`. Tarif TMD Rp4.400; TS1 Rp0 selama program gratis dengan wajib tap. Perpindahan TMD↔TMD/TS1 dalam 180 menit memakai satu jendela tarif terpisah dari JakLingko dan MJT. [Sumber Bali](../data/bali_transit_sources.md).

Migrasi `044` menambah dua moda (`kapal_feri`, `bus_antarkota`), dua rute, lima titik dan empat transfer PostGIS. Kedua arah feri memakai `route_shapes` dari relasi OSM. Tarif acuan ASDP dan Sehati berstatus estimasi. [Sumber feri dan bus](../data/java_bali_ferry_sources.md).

## Sumatra Bagian Selatan (`045`)

Migrasi `045` menambah region `sumbagsel` dengan WIB (`Asia/Jakarta`): tiga KA PSO Divre III/IV (Ekspres Rajabasa `RAJ` Kertapati–Tanjungkarang, Kuala Stabas `KSB` Tanjungkarang–Baturaja, Bukit Serelo `BSR` Kertapati–Lubuk Linggau), feri Merak–Bakauheni (`kapal_feri`), dan DAMRI Bakauheni–Tanjung Karang (`damri`). Region ini masuk `CONNECTED_REGION_GROUPS` sehingga routing lintas Selat Sunda memakai graf terpadu. Tiga transfer PostGIS ≤450 m menghubungkan `jkt:ka:LM11` ↔ Pelabuhan Merak (106 m), Dermaga 2 ↔ Terminal Bakauheni (406 m), dan Pool DAMRI ↔ Stasiun Tanjung Karang (203 m). Enam arah KA memakai `route_shapes` relasi OSM; feri belum memiliki shape. Tarif KA PSO Rp30.000–Rp32.000, sedangkan tarif ASDP Rp22.700 dan DAMRI Rp70.000 masih estimasi. [Sumber dan batasan](../data/sumatra_sunda_strait_sources.md).

Migrasi `046` menambahkan transit perkotaan pertama di region yang sama: LRT Sumatera Selatan (`lrt`, DJKA ↔ Bandara SMB II, 13 stasiun, 18,60 km, 48 menit estimasi) dengan dua arah `route_shapes` OSM. Tarif datar 2 tingkat (`SMB-LRT-REG` Rp5.000, `SMB-LRT-BANDARA` Rp10.000) dipilih di `computeGenericRegionFare` berdasarkan kode stasiun `BDR`, sehingga terisolasi dari skema JakLingko/LRT Jabodebek. Tidak ada transfer baru: Stasiun Kertapati berjarak 3.329 m dari stasiun LRT terdekat. Jam operasional 05:05–20:43 WIB dan headway 15–18 menit ditandai asumsi. [Sumber dan batasan](../data/sumbagsel_urban_sources.md).


Migrasi 047 menambah Sumatera Barat (empat rute/varian KA, 20 stasiun) dan Riau (TMP K1 satu arah, 27 halte), masing-masing terisolasi dari grup Jawa-Sumbagsel-Bali. Cakupan global menjadi 9 region aktif, 170 rute, 3.513 stop aktif, 25 moda, 148 shape pada 81 rute, dan 1.782 transfer. Pencarian terpadu memakai kesembilan region tanpa RegionSwitcher; routing menolak pasangan region yang belum terhubung. Sebanyak 28 perjalanan KA memakai `route_trip_stops`, bukan headway rekaan. Tarif Sumbar hanya berlaku pada pasangan terverifikasi; lihat [sumber Sumbar/Riau](../data/sumbar_riau_sources.md).


## Persisted service calendars (`063`)

Both `route_trip_stops` and `route_trip_calls` store `service_days` (smallint, Sunday bit 0 through Saturday bit 6) and nullable `valid_until`. The default mask is 127 (daily); 0 disables service. Bounds are inclusive against the originating local service date: `valid_from <= service_date <= valid_until`, with NULL meaning no end date. Existing records retain their stop times and daily operation. Calls of a trip must share calendar metadata; the loader rejects inconsistent calendars rather than guessing.

The existing loader UNION reads both timetable representations in one query and carries the calendar onto scheduled edges. The existing pathfinder evaluates it, including boarding after midnight on the previous service date. Loaded stop/route timezone metadata drives WIB/WITA/WIT conversion; no operational WIT region is activated. Minute offsets remain limited to 0?2879. No date exceptions, holiday overrides or real-time cancellations are modelled.

Next-service information searches the next seven local calendar dates without jumping to a future validity start outside that horizon. Expired/inactive services return NULL next-service time. Notices retain train wording for rail and use bus/ferry wording for those modes. A calendar is not operational evidence: departures, weekdays and expiry must still come from verified sources. Deferred inventory and connectivity groups remain unchanged.
