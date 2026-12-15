# Sumber Data & Atribusi — DAMRI Bandara & Regional Sulawesi Selatan

**Tahap:** Phase 15.1C (`db/migrations/054_add_sulsel_damri_regional_bus.sql`)  
**Wilayah:** `sulsel` — Sulawesi Selatan (`Asia/Makassar` / WITA, tetap terisolasi)  
**Moda:** `damri` (menggunakan kembali moda eksisting; 0 mode baru)  
**Operator:** Perum DAMRI  
**Tanggal verifikasi:** 2026-12-15

## 1. Layanan Diaktifkan

1. **DAMRI Bandara Sultan Hasanuddin ↔ Pantai Losari (`sulsel:damri:bandara-losari`, `DM-BSH`)**
   - **Arah (PP, 2 simpul):** `DAMRI Bandara Sultan Hasanuddin` ↔ `DAMRI Halte Pualam Pantai Losari` (~45 mnt).
   - **Tarif:** Rp40.000 (`SULSEL-DAMRI-BANDARA`, `estimated: true`).
   - **Jendela layanan:** `06:00–18:00 WITA`, `headway_minutes = 60`, `is_assumed = TRUE` (`source_url = NULL`).
   - **Transfer bus↔bus (`<= 300 m`):**
     - Bandara Sultan Hasanuddin (`sulsel:damri:bandara-hasanuddin` ↔ `sulsel:ts:bandara-hasanuddin`, estimasi `60 m` / `2 mnt`).
     - Pantai Losari (`sulsel:damri:pantai-losari` ↔ `sulsel:ts:pantai-losari`, estimasi `80 m` / `2 mnt`).

2. **DAMRI Makassar (Terminal Regional Daya) ↔ Terminal Induk Parepare (`sulsel:damri:makassar-parepare`, `DM-PRE`)**
   - **Arah (PP, 2 terminal):** `DAMRI Terminal Regional Daya Makassar` ↔ `DAMRI Terminal Induk Parepare` (~180 mnt).
   - **Tarif:** Rp70.000 (`SULSEL-DAMRI-PAREPARE`, `estimated: true`).
   - **Jendela layanan:** `08:30–16:30 WITA` (3×/hari: ~08:30, 11:30, 16:30 WITA), `headway_minutes = 240`, `is_assumed = TRUE` (`source_url = NULL`).

## 2. Inventaris 4 Lokasi Terverifikasi (Nominatim / OSM, ODbL 1.0)

| Kode | Nama | Referensi OSM | Lintang | Bujur | Rute |
|---|---|---|---:|---:|---|
| `DMR-BSH` | DAMRI Bandara Sultan Hasanuddin | `way/562407862` | `-5.0699923` | `119.5318364` | `DM-BSH` |
| `DMR-LSR` | DAMRI Halte Pualam Pantai Losari | `way/819177391` | `-5.1433800` | `119.4075647` | `DM-BSH` |
| `DMR-DYA` | DAMRI Terminal Regional Daya Makassar | `way/407491811` | `-5.1102236` | `119.5080352` | `DM-PRE` |
| `DMR-PRE` | DAMRI Terminal Induk Parepare | `way/1111845479` | `-4.0553651` | `119.6319538` | `DM-PRE` |

## 3. Kandidat Ditunda & Keterbatasan

- **DAMRI Makassar–Sinjai:** `Terminal Sinjai` tidak ditemukan di Nominatim/OSM; ditunda agar tidak mengarang lokasi terminal.
- **DAMRI Bandara–Tanjung Bira / Bulukumba:** tarif tidak tersedia dalam bentuk tetap terstruktur.
- **Makassar–Palopo & Makassar–Toraja:** mayoritas dilayani PO swasta tanpa jadwal publik terpadu.
- **Geometri (`route_shapes`):** ditiadakan karena Overpass tidak tersedia.
