# Sumber Data & Atribusi — Sulawesi Utara (Trans Manado BTS)

**Tahap:** Phase 15.2B (`db/migrations/055_add_sulut_transit_network.sql`)  
**Wilayah:** `sulut` — Sulawesi Utara (`Asia/Makassar` / WITA, terisolasi)  
**Moda:** `trans_manado` (moda ke-30, kategori `bus`)  
**Operator:** Kementerian Perhubungan (BTS / Teman Bus Trans Manado)  
**Tanggal verifikasi:** 2026-12-15

## 1. Koridor Diaktifkan (Subset Simpul Terverifikasi)
- **`TM-K1` (`sulut:tm:k1`):** Terminal Malalayang ↔ Manado Town Square ↔ Terminal Kalimas (3 simpul/arah, **Partial**).
- **`TM-K2` (`sulut:tm:k2`):** Terminal Kalimas ↔ Tikala ↔ Kantor Wali Kota Manado ↔ Lippo Plaza Kairagi ↔ Transmart Kairagi ↔ Kairagi ↔ Bandara Sam Ratulangi (7 simpul/arah, **Partial**).
- **Interchange K1 ↔ K2:** Berbagi halte fisik `Terminal Kalimas` (`sulut:tm:kalimas`) tanpa baris transfer redundan.

## 2. Inventaris 9 Halte Simpul Terverifikasi (Nominatim / OSM, ODbL 1.0)

| Kode | Nama Halte | Referensi OSM | Lintang | Bujur | Koridor |
|---|---|---|---:|---:|---|
| `TM-MLY` | Terminal Malalayang | `way/1429134969` | `1.4583314` | `124.7940120` | K1 |
| `TM-MTS` | Halte Manado Town Square | `way/247064974` | `1.4714045` | `124.8312362` | K1 |
| `TM-KLM` | Terminal Kalimas | `node/10547834078` | `1.4959861` | `124.8417447` | K1, K2 (interchange) |
| `TM-TKL` | Halte Tikala | `node/1308724329` | `1.4843908` | `124.8466157` | K2 |
| `TM-WLK` | Halte Kantor Wali Kota Manado | `way/1115640887` | `1.4843369` | `124.8492319` | K2 |
| `TM-LPP` | Halte Lippo Plaza Kairagi | `way/478798867` | `1.5012002` | `124.8917658` | K2 |
| `TM-TMR` | Halte Transmart Kairagi | `node/13140283740` | `1.5032886` | `124.9005172` | K2 |
| `TM-KRG` | Halte Kairagi | `node/1308674099` | `1.5093273` | `124.8905056` | K2 |
| `TM-MDC` | Halte Bandara Sam Ratulangi | `way/1311301594` | `1.5420093` | `124.9225639` | K2 |

## 3. Tarif, Jadwal, & Layanan Ditunda
- **Tarif (`SULUT-TRANS-MANADO`):** Acuan Rp6.000 dan integrasi 90 menit belum memiliki URL kebijakan resmi yang dapat ditelusuri dalam bukti tersimpan. Migrasi 058 menandainya estimasi. Perhitungan memakai asumsi waktu naik pertama: tunggu sebelum naik pertama dikecualikan; perjalanan, jalan kaki dan tunggu berikutnya dihitung sampai naik berikutnya (batas inklusif 90 menit). Ini bukan jaminan aturan tap/pembayaran operator. API/UI meminta konfirmasi operator. Moda angkutan lain memutus integrasi; tarif khusus tidak diterapkan otomatis. OSM/Nominatim tidak membuktikan kebijakan tarif.
- **Jam operasional:** `05:00–21:00 WITA`, `headway_minutes = 15`, `is_assumed = TRUE`.
- [Manado Post, 28 November 2025](https://manadopost.jawapos.com/kapol/2511280042/bus-bts-trans-manado-mulai-beroperasi-dari-pukul-0500-2100) melaporkan jam harian seluruh armada saat peluncuran. Diakses 24 Desember 2026. K1 dan K2 memakai jam jaringan sebagai asumsi untuk kedua arah. Interval 15 menit dan jadwal terkini per terminal belum terkonfirmasi.
- **Ditunda:** DAMRI Bandara Sam Ratulangi ↔ Tomohon / Bitung (hanya 2 keberangkatan/hari dengan tarif minimum "mulai Rp30.000" tanpa tarif pasti per rute) dan `route_shapes` (Overpass tidak tersedia).
