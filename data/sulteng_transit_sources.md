# Sumber Data & Atribusi — Sulawesi Tengah (Trans Palu BRT/BTS)

**Tahap:** Phase 15.2C (`db/migrations/056_add_sulteng_transit_network.sql`)  
**Wilayah:** `sulteng` — Sulawesi Tengah (`Asia/Makassar` / WITA, terisolasi)  
**Moda:** `trans_palu` (moda ke-31, kategori `bus`)  
**Operator:** PT Bagong Transport (Trans Palu BTS)  
**Tanggal verifikasi:** 2026-12-15

## 1. Koridor Diaktifkan (Subset Simpul Terverifikasi)
- **`TP-K4A` (`sulteng:tp:k4a`):** Terminal Tipo Palu ↔ Palu Grand Mall ↔ Taman GOR Palu (3 simpul/arah, **Partial**; K4/K4A tidak diduplikasi).
- **`TP-K4B` (`sulteng:tp:k4b`):** Terminal Tipo Palu ↔ Palu Grand Mall ↔ Bandara Mutiara SIS Al-Jufrie (3 simpul/arah, **Partial**).
- **Interchange K4A ↔ K4B:** Berbagi halte fisik `Terminal Tipo Palu` dan `Halte Palu Grand Mall` tanpa baris transfer redundan.

## 2. Inventaris 4 Halte Simpul Terverifikasi (Nominatim / OSM, ODbL 1.0)

| Kode | Nama Halte | Referensi OSM | Lintang | Bujur | Koridor |
|---|---|---|---:|---:|---|
| `TP-TPO` | Terminal Tipo Palu | `way/849664486` | `-0.8618306` | `119.8263829` | K4A, K4B (interchange) |
| `TP-PGM` | Halte Palu Grand Mall | `way/1347725764` | `-0.8834236` | `119.8426033` | K4A, K4B |
| `TP-GOR` | Halte Taman GOR Palu | `way/724213632` | `-0.8959003` | `119.8723653` | K4A |
| `TP-PLW` | Halte Bandara Mutiara SIS Al-Jufrie | `way/317408406` | `-0.9173642` | `119.9071453` | K4B |

## 3. Tarif, Jadwal, & Layanan Ditunda
- **Koreksi atribusi 15.2H.1:** URL kebijakan resmi untuk nominal dan aturan pembayaran belum tersimpan; klaim “resmi” di catatan awal di bawah belum terverifikasi ulang. OSM/Nominatim hanya merupakan sumber geografis. Aturan harga satu koridor tetap dipertahankan; Rp10.000 antarkoridor tetap estimasi, bukan total resmi terkonfirmasi. Tidak ada URL sumber yang dikarang.
- **Tarif (`SULTENG-TRANS-PALU`):** Tarif acuan historis **Rp5.000** non-tunai (`estimated: false`) untuk perjalanan satu koridor. Tarif pelajar/mahasiswa Rp2.500 tidak diterapkan otomatis. Karena kebijakan integrasi tarif antarkoridor Trans Palu belum terkonfirmasi, perpindahan antarkoridor (`K4A ↔ K4B`, total `Rp10.000`) ditandai `fare_estimated = true`.
- **Jam operasional:** K4A `05:30–18:40 WITA` (`330–1120`), K4B `05:30–20:48 WITA` (`330–1248`), `headway_minutes = 20`, `is_assumed = TRUE`, `source_url = NULL`.
- **Perlu konfirmasi koridor.** Cuplikan terindeks [jadwal Pemkot Palu 2026, hlm. 15](https://palukota.go.id/wp-content/uploads/2026/01/Jam-Operasional-Bus-Transpalu-2026.pdf#page=15) menyebut 4B Terminal Tipo–Taman GOR, sedangkan model memakai 4B untuk bandara. Baris terakhir memuat 20:19 dan 20:48. Pemeriksaan 24 Desember 2026 tidak dapat membuka PDF penuh untuk memastikan versi, tanggal berlaku, atau jam naik terakhir. Kedua jendela tetap asumsi.
- **Ditunda:** DAMRI AKAP Makassar–Palu (ditunda ke Phase 15.2G) dan `route_shapes` (Overpass tidak tersedia).
