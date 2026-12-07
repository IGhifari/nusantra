# Sumber Data — Ekspansi Regional Jawa Barat (DAMRI Banjar–Pangandaran & Bandung–Sumedang)

Dokumentasi sumber data dan catatan verifikasi untuk segmen DAMRI regional pada migrasi `db/migrations/029_add_pangandaran_sumedang_tmb.sql` (verifikasi 7 Desember 2026). Untuk Trans Metro Bandung (`TMB` K1–K5), lihat pula `data/bandung_raya_sources.md`.

## 1. Cakupan Layanan (`mode = 'damri'`, `region_code = 'bandung_raya'`)

Memperluas moda **`damri`** (warna UI `#1E3A8A`, rasio kontras 10,36:1 terhadap teks putih — WCAG AAA) dengan 2 rute regional strategis Jawa Barat yang melengkapi jaringan DAMRI Bandara Kertajati (`028`):

1. **`DM-PND`** (`JBR-DAMRI-PND`): **Stasiun Banjar (`DM06`) ↔ Terminal Pangandaran (`DM07`)**
   - Jarak garis lurus PostGIS: `36,16 km` (~64 km ruas jalan via Kalipucang), estimasi waktu tempuh **~110 menit**.
   - Tarif acuan: **Rp80.000** (`fare_estimated: true`), jam operasional `05:00–19:00 WIB`, estimasi headway `60 menit`.
   - Menghubungkan layanan KA Pangandaran (`PN08` Stasiun Banjar) langsung ke Pangandaran via transfer jalan kaki `40 m` (1,0 mnt) sehingga rute multimoda Bandung → Pangandaran terhitung **Rp180.000** (`PN` Rp100.000 + `DM-PND` Rp80.000).
2. **`DM-SMD`** (`JBR-DAMRI-SMD`): **Terminal Leuwipanjang Bandung (reuse `DM02`) ↔ Terminal Ciakar Sumedang (`DM08`)**
   - Jarak garis lurus PostGIS: `38,53 km` (~45 km via Tol Cisumdawu), estimasi waktu tempuh **~60 menit**.
   - Tarif acuan: **Rp40.000** (`fare_estimated: true`), jam operasional `05:00–20:00 WIB`, estimasi headway `60 menit`.
   - Memakai ulang simpul `DM02` Terminal Leuwipanjang yang sudah ada sejak migrasi `028`.

- **Aturan tarif & integrasi:** Seluruh rute DAMRI bertanda `fare_estimated: true`, menampilkan peringatan untuk mengecek jadwal & memesan tiket di **DAMRI Apps**, bersifat non-JakLingko, dan **tidak** termasuk integrasi gratis 120 menit Metro Jabar Trans.

## 2. Koordinat Simpul (OpenStreetMap Overpass / Nominatim, ODbL 1.0)

| Kode | Nama Simpul | OSM ID | Latitude | Longitude | Catatan |
|---|---|---|---:|---:|---|
| `DM06` | Stasiun Banjar (DAMRI) | `way/1118240139` | `-7.376572` | `108.542216` | Pelataran parkir pelanggan Stasiun Banjar (samping gedung `way/798057281`); jarak ke `PN08` Stasiun Banjar **40 m** (`Terminal Bus Kota Banjar` `way/1158066141` berjarak 1.819 m `> 450 m`) |
| `DM07` | Terminal Pangandaran (DAMRI) | `node/2406592826` | `-7.684599` | `108.652021` | `amenity=bus_station` (*Terminal Bus Pangandaran*) |
| `DM02` | Terminal Leuwipanjang (DAMRI) | `way/321073551` | `-6.945443` | `107.594012` | Simpul eksisting dari migrasi `028` (dipakai ulang tanpa duplikasi) |
| `DM08` | Terminal Ciakar Sumedang (DAMRI) | `node/3377559907` | `-6.825732` | `107.921422` | `amenity=bus_station` (*Terminal Ciakar Sumedang*, Jl. Prabu Gajah Agung) |

## 3. Verifikasi Transfer PostGIS (`<= 450 m`)

- `DM06` Stasiun Banjar (DAMRI) ↔ `bdg:ka:PN08` Stasiun Banjar: **40 m** (1,0 mnt).
- `DM02` Terminal Leuwipanjang (DAMRI) ↔ halte MJT Leuwipanjang (108 m & 162 m dari `028`) + 3 halte TMB Leuwipanjang (`Terminal Leuwipanjang` 108 m, `Leuwipanjang Soekarno Hatta` 162 m, `Seberang Terminal Leuwipanjang` 204 m).
- `DM07` Terminal Pangandaran & `DM08` Terminal Ciakar Sumedang tidak memiliki simpul moda lain dalam radius `450 m`, sehingga tidak dibuat transfer jalan kaki buatan.
