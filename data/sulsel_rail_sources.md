# Sumber Data & Atribusi — Sulawesi Selatan (KA Perintis Trans-Sulawesi)

**Tahap:** Phase 15.1A (`db/migrations/052_add_sulsel_rail_network.sql`)  
**Wilayah:** `sulsel` — Sulawesi Selatan (`Sulawesi`, `Asia/Makassar` / WITA, terisolasi dari grup lintas pulau)  
**Moda:** `ka_lokal` (menggunakan kembali moda eksisting; tanpa perubahan CHECK constraint)  
**Tanggal verifikasi:** 2026-12-15

## 1. Layanan Operasional Terverifikasi

1. **KA Lontara (`sulsel:ka:lontara`, kode `LNT`)**
   - **Relasi:** Stasiun Mandai ↔ Stasiun Garongkong (PP, 2 arah)
   - **Urutan stasiun (10 stasiun):** Mandai → Maros → Rammang-Rammang → Pangkajene → Labakkang → Ma'rang → Mandalle → Tanete Rilau → Barru → Garongkong (dan sebaliknya).
   - **Operator:** Balai Pengelola Kereta Api (BPKA) Sulawesi Selatan / DJKA Kemenhub.
   - **Jendela layanan (`route_service_windows`):** `07:00–18:00 WITA`, `headway_minutes = 420` (2×/hari pagi ~07:00 & siang ~14:07 WITA, selaras pola `kuala-stabas`), `is_assumed = TRUE`.

2. **KA Andalan Celebes (`sulsel:ka:andalan-celebes`, kode `ACL`)**
   - **Relasi:** Stasiun Mangilu ↔ Stasiun Garongkong (PP, 2 arah)
   - **Urutan stasiun (7 stasiun):** Mangilu → **Labakkang** → Ma'rang → Mandalle → Tanete Rilau → Barru → Garongkong (dan sebaliknya).
   - **Resolusi diskrepansi 6 vs 7 stasiun:** Percabangan rel dari Stasiun Mangilu bertemu lintas utama Makassar–Parepare di **Stasiun Labakkang** (`-4.7597439, 119.5619807`), sehingga total pemberhentian adalah **7 stasiun** (6 stasiun berbagi fisik dengan KA Lontara: Labakkang s.d. Garongkong).
   - **Jendela layanan (`route_service_windows`):** `15:00–19:00 WITA`, `headway_minutes = 720` (1×/hari sesi sore KA SS3 15:47 & SS4 17:14 WITA, selaras pola `rajabasa`/`bukit-serelo`), `is_assumed = TRUE`.

## 2. Inventaris 11 Stasiun Fisik (OpenStreetMap API v0.6, ODbL 1.0)

Seluruh 11 objek bangunan stasiun (`building=train_station`) diverifikasi langsung melalui `https://api.openstreetmap.org/api/0.6/way/<id>.json` pada 2026-12-15. Kode `SS-*` adalah pengenal internal Nusantra (bukan kode resmi KAI).

| Kode Internal | Nama Stasiun | OSM Way ID | Lintang | Bujur | Layanan |
|---|---|---:|---:|---:|---|
| `SS-MND` | Stasiun Mandai | `way/1203531897` | `-5.0510200` | `119.5281870` | KA Lontara |
| `SS-MRS` | Stasiun Maros | `way/1133501817` | `-5.0223949` | `119.5474061` | KA Lontara |
| `SS-RMM` | Stasiun Rammang-Rammang | `way/1119533400` | `-4.9265979` | `119.5944909` | KA Lontara |
| `SS-PKJ` | Stasiun Pangkajene | `way/1451862436` | `-4.8680404` | `119.5837026` | KA Lontara |
| `SS-LBK` | Stasiun Labakkang | `way/1294677923` | `-4.7597439` | `119.5619807` | KA Lontara, KA Andalan Celebes (persimpangan) |
| `SS-MGL` | Stasiun Mangilu | `way/1375828197` | `-4.7793457` | `119.6297506` | KA Andalan Celebes |
| `SS-MRG` | Stasiun Ma'rang | `way/1293812244` | `-4.6644897` | `119.5859047` | KA Lontara, KA Andalan Celebes |
| `SS-MDL` | Stasiun Mandalle | `way/1294752141` | `-4.6053714` | `119.6049351` | KA Lontara, KA Andalan Celebes |
| `SS-TNR` | Stasiun Tanete Rilau | `way/1186523975` | `-4.4868696` | `119.6121546` | KA Lontara, KA Andalan Celebes |
| `SS-BRU` | Stasiun Barru | `way/1186517443` | `-4.4152971` | `119.6269489` | KA Lontara, KA Andalan Celebes |
| `SS-GRK` | Stasiun Garongkong | `way/1293836322` | `-4.3807696` | `119.6166861` | KA Lontara, KA Andalan Celebes |

## 3. Tarif & Jadwal (Bidang Estimasi)

- **Tarif (`SULSEL-KA-PERINTIS-SHORT` & `SULSEL-KA-PERINTIS-LONG`):** Hanya pasangan stasiun terverifikasi yang mengembalikan nominal tarif (`Mandai/Maros ↔ Labakkang` dan `Labakkang ↔ Garongkong` = Rp5.000; `Mandai/Maros ↔ Garongkong` = Rp10.000, keduanya `estimated: true`). Pasangan stasiun lain yang belum memiliki sumber tarif resmi mengembalikan `fare_unavailable` (`fareIdr: null`) tanpa ambang jarak buatan.
- **Durasi segmen (`est_minutes_from_prev`):** Diestimasi proporsional dari jarak PostGIS (~50 km/jam rata-rata termasuk berhenti stasiun; ~106 mnt Mandai–Garongkong, ~72 mnt Mangilu–Garongkong sesuai waktu tempuh publikasi ~1 jam 12 menit).
- **Geometri (`route_shapes`):** Ditiadakan pada Phase 15.1A karena Overpass API mengembalikan HTTP `502 Bad Gateway`; tidak dibuat garis lurus buatan.

## 4. Sumber & Lisensi

- **OpenStreetMap API v0.6** (`https://api.openstreetmap.org/api/0.6/way/1203531897.json` s.d. `way/1293836322.json`) — Lisensi ODbL 1.0 (diverifikasi 2026-12-15).
- **Detik Sulsel** (`https://www.detik.com/sulsel/`) — Pemberitaan operasional KA Lontara (Mandai–Garongkong) dan KA Andalan Celebes (Garongkong–Mangilu 7 stasiun via Labakkang).
- **Kontan & Kompas** — Pemberitaan tarif subsidi KA Perintis Sulsel Rp5.000–Rp10.000.

## 5. Cakupan yang Ditunda (Batch Berikutnya)

- Perpanjangan Mandai–Palanro (`Stasiun Mangkoso` belum tersedia di OSM, `Takkalasi`, `Palanro`).
- Trans Sulsel K1, K2, K4, K5 (moda baru `trans_sulsel`), DAMRI Bandara Sultan Hasanuddin, serta feri Sulawesi–Kalimantan.
