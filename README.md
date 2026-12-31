# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js 22](https://img.shields.io/badge/Node.js-22-339933.svg)](.nvmrc)

Nusantra membantu mencari rute transportasi umum, membandingkan waktu dan tarif, serta melihat kondisi perjalanan dalam satu aplikasi.

## Ringkasan Cakupan

| Wilayah | Rute | Perhentian | Transfer internal |
| --- | ---: | ---: | ---: |
| Jabodetabek | 70 | 1.014 | 787 |
| Bandung Raya | 36 | 758 | 345 |
| Yogyakarta–Solo | 20 | 696 | 210 |
| Semarang Raya | 10 | 449 | 134 |
| Surabaya Raya / Jawa Timur | 16 | 195 | 21 |
| Bali / Sarbagita | 8 | 299 | 201 |
| Sumatera Bagian Selatan | 7 | 58 | 2 |
| Jambi | 1 | 1 | 0 |
| Sumatera Barat | 5 | 22 | 2 |
| Riau / Pekanbaru | 1 | 28 | 0 |
| Sumatera Utara | 9 | 37 | 4 |
| Aceh | 3 | 10 | 0 |
| Kalimantan Barat | 3 | 3 | 0 |
| Kalimantan Tengah | 3 | 3 | 0 |
| Kalimantan Timur | 6 | 25 | 0 |
| Kalimantan Selatan | 4 | 10 | 5 |
| Kalimantan Utara | 1 | 2 | 0 |
| Sulawesi Selatan | 8 | 26 | 6 |
| Sulawesi Utara | 2 | 9 | 0 |
| Sulawesi Tengah | 2 | 4 | 0 |
| Sulawesi Tenggara | 0 | 4 | 0 |
| Lombok | 2 | 5 | 0 |
| Sumbawa | 0 | 1 | 0 |
| Timor & Kupang (incl. Rote) | 1 | 2 | 0 |
| Maluku Utara | 2 | 3 | 0 |
| Maluku | 1 | 2 | 0 |
| Sorong–Raja Ampat | 1 | 2 | 0 |
| Teluk Cenderawasih | 1 | 3 | 0 |
| Madura | 1 | 1 | 0 |
| Kepulauan Riau | 1 | 2 | 0 |
| Bangka Belitung | 1 | 2 | 0 |
| Lintas wilayah | — | — | 72 |
| **Total** | **226** | **3.676** | **1.789** |

Cakupan mencakup **31 wilayah terdaftar** (**30 wilayah** memiliki layanan rute termodelkan dan **1 wilayah** belum memiliki layanan routing aktif) pada **31 moda transportasi**. Lihat [rincian cakupan, koridor, dan sumber data](docs/coverage-and-sources.md).

## Tampilan Aplikasi

| Perencana rute desktop | Hasil rute desktop |
| :---: | :---: |
| ![Perencana rute desktop Nusantra tema terang](docs/screenshots/desktop-planner-light.webp) | ![Hasil rute dan linimasa multimoda desktop Nusantra](docs/screenshots/desktop-results-light.webp) |

<details>
<summary>Tangkapan layar lainnya (tema gelap &amp; tampilan mobile)</summary>

| Desktop &amp; Mobile | Mobile |
| :---: | :---: |
| ![Perencana rute desktop Nusantra tema gelap](docs/screenshots/desktop-planner-dark.webp) | ![Perencana rute mobile Nusantra](docs/screenshots/mobile-planner-light.webp) |
| ![Hasil rute multimoda di mobile](docs/screenshots/mobile-results-light.webp) | ![Panel jelajah halte di mobile](docs/screenshots/mobile-explore-light.webp) |
| ![Detail stasiun dan jadwal di mobile](docs/screenshots/mobile-stop-detail-light.webp) | ![Formulir laporan kondisi komunitas di mobile](docs/screenshots/mobile-report-sheet-light.webp) |
| ![Perjalanan tersimpan dan riwayat di mobile](docs/screenshots/mobile-saved-journeys-light.webp) | |

</details>

## Fitur Utama

- Pencarian halte terpadu di seluruh wilayah aktif dengan cache lokal saat offline. Lihat [cakupan layanan dan konektivitas antarwilayah](docs/coverage-and-sources.md).
- Perencana rute multimoda pada koridor terhubung (Jawa–Sumatra–Bali–Lombok, Aceh–Sumut–Riau, serta Kalbar–Kalteng–Kalsel–Kaltim) melalui kereta, feri, dan bus penghubung; wilayah tanpa koneksi langsung tetap terisolasi.
- Pilihan rute tercepat dan termurah, beserta tarif operator dan integrasi tarif yang berlaku.
- Peta Leaflet mengikuti geometri rel dan jalan yang sudah tervalidasi dari OpenStreetMap; koridor lain memakai urutan halte.
- Informasi waktu layanan lokal WIB, WITA, dan WIT, termasuk jadwal per perjalanan untuk layanan kereta yang tersedia.
- Laporan kepadatan dan gangguan secara langsung, dengan opsi mencari jalur alternatif.
- PWA dengan dukungan offline, tema terang/gelap, dan tampilan aksesibel desktop serta mobile.

## Status Data

- Cakupan koridor mengikuti data terbuka yang sudah diverifikasi; beberapa layanan dan arah belum tersedia.
- Tarif komersial dapat berubah menurut tanggal dan kelas; aplikasi menandai angka yang masih berupa estimasi.
- Jam layanan yang belum terverifikasi ditandai sebagai perkiraan di hasil rute.

Rincian batasan tiap layanan ada di [dokumentasi sumber](docs/coverage-and-sources.md).

## Arsitektur Singkat

```mermaid
flowchart LR
  Web["Web: Next.js PWA + Leaflet"] -->|REST| API["API: Express + routing + tarif"]
  Web <-->|WebSocket laporan| API
  API --> DB[(PostgreSQL + PostGIS)]
  DB --> Java["Jawa–Bali–Sumbagsel–Jambi–Lombok; WIB/WITA"]
  DB --> Sumatra["Aceh–Sumut–Riau; Sumbar terisolasi; WIB"]
  DB --> Kalimantan["Kalbar–Kalteng–Kalsel–Kaltim; Kaltara terisolasi; WIB/WITA"]
  DB --> East["Sulawesi, Nusa Tenggara, Maluku & Papua (cakupan parsial/terbatas); WITA/WIT"]
```

Stack: **TypeScript strict / TSX**, Next.js PWA + Leaflet, Express, dan PostgreSQL/PostGIS. Web, API, dan konstanta bersama berada dalam workspace `@transit/*`. Detail ada di [arsitektur](docs/architecture.md) dan [spesifikasi produk](docs/prd.md).

## Mulai Cepat

Prasyarat: Node.js 22 (lihat `.nvmrc`), npm >= 10, dan Docker Desktop. Di Windows PowerShell:

```powershell
git clone https://github.com/IGhifari/nusantra.git
cd nusantra
npm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
npm run db:up
npm run dev
```

Buka `http://localhost:3000` (API di `http://localhost:4000`). Pengguna macOS/Linux dapat memakai `cp` untuk menyalin contoh environment. Skrip, variabel environment, dan pemecahan masalah ada di [panduan pengembangan](docs/development.md).

## Pengujian

Snapshot pengujian (Desember 2026 / UI-V2.9A): **707 tes API**, **5 tes keamanan migrasi DB**, **93 tes unit web**, dan **261 tes Playwright E2E** (**1.066 tes regresi utama**) dengan pemeriksaan Axe WCAG 2.0/2.1 A/AA pada desktop serta mobile `390 px`, ditambah **243 kasus golden routing**.

```powershell
npm run audit:types
npm run typecheck
npm run lint
npm run test:unit --workspace=@transit/web
npm run db:test:setup
$env:TZ='UTC'; $env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'; npm run test --workspace=@transit/api
$env:E2E_USE_PROD_BUILD='1'; npm run test:e2e
```

Langkah build produksi, pengaturan E2E, dan daftar skrip lengkap tersedia di [panduan pengembangan](docs/development.md).

## Roadmap

- Validasi titik naik dan jadwal bus tambahan di koridor Bali barat.
- Perluasan `route_shapes` untuk koridor yang geometri OSM-nya sudah tervalidasi.
- Deploy public beta dengan pemantauan layanan.
- Ekspansi ke kota dan pulau Indonesia lainnya.

## Lisensi

Kode berlisensi [MIT](LICENSE). Data peta dan koordinat © OpenStreetMap contributors ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)); GTFS TransJakarta berlisensi CC BY 4.0; koordinat Wikidata berlisensi CC0. Rincian atribusi ada di [sumber data](docs/coverage-and-sources.md).
