# Sumber Data & Atribusi — Sulawesi Tenggara (Feri Publik ASDP)

**Koreksi 15.2H.1, migrasi 058:** routing kedua lintasan dinonaktifkan. Bukti yang tersimpan tidak menyediakan jadwal per arah yang dapat diverifikasi. Dua service window/headway dihapus; 4 pelabuhan OSM tetap menjadi inventaris geografis yang dapat dicari. Tidak ada keberangkatan, waktu tunggu, tarif perjalanan, atau jam berikutnya yang dijanjikan API. `data_sources` tetap sah untuk inventaris pelabuhan, bukan bukti operasi feri. Nominatim/OSM hanya mendukung atribusi geografis; URL operasional resmi yang mendukung jadwal belum tersedia. Tidak dilakukan riset operasional baru.

**Tahap:** Phase 15.2D (`db/migrations/057_add_sultra_transit_network.sql`)  
**Wilayah:** `sultra` — Sulawesi Tenggara (`Asia/Makassar` / WITA, terisolasi)  
**Moda:** `kapal_feri` (menggunakan kembali moda eksisting; 0 mode baru)  
**Operator:** PT ASDP Indonesia Ferry (Persero)  
**Tanggal verifikasi:** 2026-12-15

## 1. Catatan Historis Migrasi 057 — Tidak Lagi Routable
1. **`ASDP-TRB` (`sultra:feri:torobulu-tampo`):** Pelabuhan Feri Torobulu ↔ Pelabuhan Feri Tampo (Muna), durasi ~180 mnt (`2,5–3,5 jam`), jendela `07:00–19:00 WITA` (`headway_minutes = 180`, `is_assumed = TRUE`, ~4–5 trip/hari), tarif pejalan kaki dewasa **Rp31.000** (`SULTRA-ASDP-TOROBULU-TAMPO`, `estimated: true`; terpisah dari tarif kendaraan).
2. **`ASDP-AML` (`sultra:feri:amolengo-labuan`):** Pelabuhan Feri Amolengo ↔ Pelabuhan Feri Labuan (Buton Utara), durasi ~60 mnt, jendela `08:00–17:00 WITA` (`headway_minutes = 180`, `is_assumed = TRUE`), tarif pejalan kaki belum terverifikasi → **`fare_unavailable: true`** (`null`, bukan `Rp0`).

## 2. Inventaris 4 Pelabuhan Feri Terverifikasi (Nominatim / OSM, ODbL 1.0)

| Kode | Nama Pelabuhan | Referensi OSM | Lintang | Bujur | Lintasan |
|---|---|---|---:|---:|---|
| `FR-TRB` | Pelabuhan Feri Torobulu | `way/312168638` | `-4.4458001` | `122.4556247` | Torobulu–Tampo |
| `FR-TMP` | Pelabuhan Feri Tampo | `way/604162561` | `-4.6244006` | `122.7092826` | Torobulu–Tampo |
| `FR-AML` | Pelabuhan Feri Amolengo | `way/1135910627` | `-4.4191630` | `122.8503850` | Amolengo–Labuan |
| `FR-LBN` | Pelabuhan Feri Labuan | `way/604129535` | `-4.4719190` | `122.9043759` | Amolengo–Labuan |

## 3. Layanan Ditunda & Keterbatasan
- **DAMRI Kendari–Baubau:** ditunda karena perjalanan terpadu bus+feri (`mulai Rp180.000`) berisiko double-charging tarif feri dan belum memiliki titik naik/turun terverifikasi di kedua ujung.
- **Geometri (`route_shapes`):** ditiadakan (tidak membuat garis lurus laut buatan).
- **Konektivitas:** kedua lintasan feri sengaja terpisah (2 komponen); tidak ada koneksi darat buatan antarpulau.
