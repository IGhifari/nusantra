# Nusantra — Panduan Transportasi Umum Indonesia

[![CI](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml/badge.svg)](https://github.com/IGhifari/nusantra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](.nvmrc)

Nusantra membantu mencari rute transportasi umum, membandingkan waktu dan tarif, serta melihat kondisi perjalanan dalam satu aplikasi. Jaringan yang tersedia mencakup lima wilayah terhubung di Jawa dan jaringan Bali yang dapat dicari serta dilihat di peta.

## Ringkasan Cakupan

| Wilayah | Rute | Perhentian | Transfer internal |
| --- | ---: | ---: | ---: |
| Jabodetabek | 70 | 1.013 | 799 |
| Bandung Raya | 36 | 758 | 345 |
| Yogyakarta–Solo | 20 | 696 | 210 |
| Semarang Raya | 10 | 449 | 134 |
| Surabaya Raya / Jawa Timur | 15 | 194 | 20 |
| Bali / Sarbagita | 6 | 294 | 198 |
| Lintas wilayah | — | — | 69 |
| **Total** | **157** | **3.404** | **1.775** |

**22 moda aktif** di 6 wilayah. Jawa terhubung untuk perencanaan rute; Bali belum terhubung melalui feri. Lihat [rincian cakupan, koridor, dan sumber data](docs/coverage-and-sources.md).

## Tampilan Aplikasi

| Peta desktop | Rute mobile |
| :---: | :---: |
| ![Peta utama desktop Nusantra](docs/screenshots/desktop-map-light.webp) | ![Hasil rute mobile](docs/screenshots/mobile-route-dark.webp) |

<details>
<summary>Tangkapan layar lainnya</summary>

| Desktop | Mobile |
| :---: | :---: |
| ![Peta desktop tema gelap](docs/screenshots/desktop-map-dark.webp) | ![Jaringan Yogyakarta–Solo di mobile](docs/screenshots/mobile-diy-solo.webp) |
| ![Rute Jakarta ke Yogyakarta](docs/screenshots/desktop-cross-java-yogya.webp) | ![Detail stasiun di mobile](docs/screenshots/mobile-stop-detail-demo.webp) |
| ![Perbandingan rute Jakarta–Bandung](docs/screenshots/desktop-jakarta-bandung-whoosh.webp) | ![Formulir laporan](docs/screenshots/mobile-report-sheet.webp) |
| ![Rute Bogor ke Bundaran HI](docs/screenshots/desktop-route-bogor-hi.webp) | ![Jaringan Bandung Raya](docs/screenshots/desktop-bandung-raya.webp) |

![Halaman Tentang Nusantra](docs/screenshots/desktop-about.webp)

</details>

## Fitur Utama

- Pencarian halte terpadu di Jawa dan Bali, dengan cache lokal saat offline.
- Perencana rute multimoda di lima wilayah Jawa; Bali tersedia di pencarian dan peta sambil menunggu koneksi feri.
- Pilihan rute tercepat dan termurah, beserta tarif operator dan integrasi tarif yang berlaku.
- Peta Leaflet mengikuti geometri rel dan jalan yang sudah tervalidasi dari OpenStreetMap; koridor lain memakai urutan halte.
- Informasi waktu layanan lokal WIB dan WITA, termasuk jadwal per perjalanan untuk layanan kereta yang tersedia.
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
  DB --> Java["5 wilayah Jawa terhubung"]
  DB --> Bali["Bali terpisah; WITA"]
```

Web, API, dan konstanta bersama berada dalam workspace `@transit/*`. Detail ada di [arsitektur](docs/architecture.md) dan [spesifikasi produk](docs/prd.md).

## Mulai Cepat

Prasyarat: Node.js >= 20, npm >= 10, dan Docker Desktop. Di Windows PowerShell:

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

Suite saat ini: **281 tes API** dan **79 tes Playwright E2E** dengan Axe WCAG 2A/2AA pada desktop serta mobile 390 px.

```powershell
npm run db:test:setup
npm run lint
$env:DATABASE_URL_TEST='postgresql://postgres:postgres@127.0.0.1:5434/transit_companion_test'; npm run test --workspace=@transit/api
npm run test:e2e
```

Langkah build produksi, pengaturan E2E, dan daftar skrip lengkap tersedia di [panduan pengembangan](docs/development.md).

## Roadmap

- Jembatan feri Jawa–Bali untuk perencanaan rute antarpulau.
- Perluasan `route_shapes` untuk koridor yang geometri OSM-nya sudah tervalidasi.
- Deploy public beta dengan pemantauan layanan.
- Ekspansi ke kota dan pulau Indonesia lainnya.

## Lisensi

Kode berlisensi [MIT](LICENSE). Data peta dan koordinat © OpenStreetMap contributors ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)); GTFS TransJakarta berlisensi CC BY 4.0; koordinat Wikidata berlisensi CC0. Rincian atribusi ada di [sumber data](docs/coverage-and-sources.md).
