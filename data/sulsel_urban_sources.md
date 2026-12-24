# Sumber Data & Atribusi — Trans Sulsel (Bus Perkotaan Mamminasata)

**Tahap:** Phase 15.1B (`db/migrations/053_add_trans_sulsel_network.sql`)  
**Wilayah:** `sulsel` — Sulawesi Selatan (`Asia/Makassar` / WITA, tetap terisolasi)  
**Moda:** `trans_sulsel` (moda ke-29, kategori `bus`)  
**Operator:** Pemprov Sulsel / Dishub Sulsel / DAMRI (BTS Mamminasata)  
**Tanggal verifikasi:** 2026-12-15

## 1. Koridor Diaktifkan (Subset Simpul Terverifikasi)

| Kode | Nama Koridor | Urutan Simpul Terverifikasi (PP) | Status Cakupan |
|---|---|---|---|
| `TS-K1` | Trans Sulsel K1 | Pergi: Panakkukang → Mall Ratu Indah → Pantai Losari → Galesong (4); Pulang: Galesong → Mall Ratu Indah → Panakkukang (3, tanpa Pantai Losari searah) | **Partial** (subset simpul, bukan daftar halte lengkap) |
| `TS-K2` | Trans Sulsel K2 | PP: Unhas Tamalanrea ↔ RSAU dr. Dody Sardjoto ↔ Bandara Sultan Hasanuddin ↔ Stasiun Mandai (4/arah) | **Partial** (subset simpul; integrasi bandara & rel) |
| `TS-K4` | Trans Sulsel K4 | Pergi: Cappa Bungayya → Pantai Losari → Pelabuhan Soekarno-Hatta (3); Pulang: Pelabuhan Soekarno-Hatta → Cappa Bungayya (2, jalur balik tidak melewati Pantai Losari) | **Partial** (subset simpul, bukan daftar halte lengkap) |
| `TS-K5` | Trans Sulsel K5 | PP: Unhas Tamalanrea ↔ Unhas Teknik Gowa (2/arah) | **Partial** (subset simpul terminal utama) |

**Koridor ditunda:** Koridor 3 (`K3`) tidak diaktifkan karena status operasionalnya belum terkonfirmasi.

## 2. Inventaris 11 Halte Simpul Terverifikasi (OSM / Nominatim, ODbL 1.0)

| Kode Internal | Nama Halte | Referensi OSM | Lintang | Bujur | Koridor |
|---|---|---|---:|---:|---|
| `TSS-UHT` | Halte Unhas Tamalanrea | `way/1507151796` | `-5.1325657` | `119.4884552` | K2, K5 |
| `TSS-RSD` | Halte RSAU dr. Dody Sardjoto | `way/1574347047` | `-5.0721666` | `119.5349186` | K2 |
| `TSS-BSH` | Halte Bandara Sultan Hasanuddin | `way/562407862` | `-5.0699923` | `119.5318364` | K2 |
| `TSS-MND` | Halte Stasiun Mandai | `way/1203531897` | `-5.0510200` | `119.5281870` | K2 (transfer rel↔bus 0 m ke `sulsel:ka:mandai`) |
| `TSS-PNK` | Halte Panakkukang Square | `way/182347656` | `-5.1581476` | `119.4484867` | K1 |
| `TSS-MRI` | Halte Mall Ratu Indah | `way/193312320` | `-5.1532849` | `119.4173080` | K1 |
| `TSS-LSR` | Halte Pantai Losari | `way/819177391` | `-5.1433800` | `119.4075647` | K1, K4 |
| `TSS-GLS` | Halte Pelabuhan Galesong | `way/1316369704` | `-5.3241534` | `119.3569816` | K1 |
| `TSS-CPB` | Terminal Cappa Bungayya | `way/343659651` | `-5.2172496` | `119.4465825` | K4 |
| `TSS-PSH` | Halte Pelabuhan Soekarno-Hatta | `node/14459997634` | `-5.1230786` | `119.4090800` | K4 |
| `TSS-UTG` | Halte Unhas Teknik Gowa | `way/106049932` | `-5.2312292` | `119.5011244` | K5 |

## 3. Tarif, Jam Operasional, Transfer & Keterbatasan

- **Tarif (`SULSEL-TRANS-SULSEL`):** Tarif umum resmi **Rp4.600** non-tunai (e-money / QRIS, `estimated: false`). Tarif khusus Rp2.000 (pelajar/mahasiswa/lansia/disabilitas) memerlukan pendaftaran dan tidak diterapkan otomatis.
- **Jam operasional:** `05:30–21:00 WITA` (`start_minute = 330`, `end_minute = 1260`), `headway_minutes = 15`, `is_assumed = TRUE`.
- [detikSulsel, 8 November 2026](https://www.detik.com/sulsel/berita/d-8743887/rute-lengkap-bus-trans-sulsel-terbaru-2026-lengkap-koridor-1-2-5) mengutip Pemprov untuk jam harian seluruh jaringan dan merinci K1, K2, K5. Diakses 24 Desember 2026. Jam kedua arah tetap asumsi, interval 15 menit estimasi. K4 tidak tercantum sehingga URL jendelanya tetap kosong.
- **Transfer terverifikasi:** `sulsel:ts:mandai` ↔ `sulsel:ka:mandai` (estimasi jalan kaki **80 m** / `2 mnt` dari pelataran halte bus ke gedung stasiun, memenuhi batas `<= 450 m` rel↔bus; koordinat keduanya merujuk kompleks `way/1203531897`). Persimpangan bus–bus K2↔K5 di `Halte Unhas Tamalanrea` dan K1↔K4 arah pergi di `Halte Pantai Losari` memakai halte fisik bersama tanpa baris transfer redundan.
- **Keterbatasan:** Halte antara non-simpul yang belum terverifikasi di OSM tidak dikarang; `route_shapes` ditiadakan karena Overpass tidak tersedia.
