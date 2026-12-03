# Dokumentasi Sumber Data Rute TransJabodetabek P11 (Bogor - Blok M)

**Tanggal akses:** 3 Desember 2026

## 1. Sumber Data (berdasarkan prioritas)

### (a) Sumber Resmi Primer — GTFS Resmi PT Transportasi Jakarta
- **URL:** `https://gtfs.transjakarta.co.id/files/file_gtfs.zip`
- **Timestamp arsip GTFS:** `2026-11-20 15:58:16`
- **Data yang diambil:**
  - `routes.txt`: `route_id=P11`, `route_short_name=P11`, `route_long_name="Bogor - Blok M"`, `route_desc="Transjabodetabek"`, `route_type=3`, `route_color=ffff6d`.
  - `trips.txt`:
    - `P11-R01` (`direction_id=0`, `Bogor - Blok M`, `service_id=SH` harian Senin–Minggu, 12 perhentian)
    - `P11-R02` (`direction_id=1`, `Blok M - Bogor`, `service_id=SH` harian Senin–Minggu, 10 perhentian)
    - `P11-R09` (`direction_id=0`, `Pintu Tol Citeureup 1 - Blok M`, `service_id=HK` Senin–Jumat, 8 perhentian — variasi short-turn subset dari `P11-R01`)
  - `stops.txt` & `stop_times.txt`: seluruh ID halte, nama resmi, urutan `stop_sequence`, dan koordinat 6 desimal untuk 19 titik halte unik.
  - `frequencies.txt`: `P11-R01` & `P11-R02` beroperasi `05:00:00`–`22:00:00` WIB dengan `headway_secs=1200` (20 menit).
  - `fare_rules.txt` & `fare_attributes.txt`: `route_id=P11` menggunakan `fare_id=FP` (Rp3.500).

### (b) Portal Resmi Pemerintah
- **Pemprov DKI Jakarta (`jakarta.go.id`):** mengonfirmasi jam operasional 05.00–22.00 WIB setiap hari, tarif pagi Rp2.000 (05.00–07.00 WIB) dan tarif reguler Rp3.500 (07.00–22.00 WIB), serta estimasi waktu tempuh 90–110 menit via Tol Jagorawi.
- **Pemkot Bogor (`kotabogor.go.id`):** mengonfirmasi peluncuran rute Juni 2025, tarif Rp2.000/Rp3.500, dan rincian total ~20 titik pemberhentian pada konfigurasi awal (9 titik di Jakarta + 11 titik di luar Jakarta/Bogor).

### (c) Berita & Pembanding
- **Detik, CNN Indonesia, JawaPos, Kumparan, Moovit (2025–2026):** mengonfirmasi relokasi permanen titik ujung Bogor sejak **30 Juni 2025** dari Halte Cidangiang / Terminal Baranangsiang ke **Botani Square (area parkir Pool DAMRI)** agar penaikan dan penurunan berada di satu lokasi terintegrasi.

## 2. Perbedaan Antar Sumber & Keputusan yang Diambil

| Aspek | Sumber Berita / Peluncuran Awal (Juni 2025) | GTFS Resmi TransJakarta (20 Nov 2026) | Keputusan |
| --- | --- | --- | --- |
| **Titik ujung Bogor** | Halte Cidangiang (naik) & Terminal Baranangsiang (turun) | **Botani Square** (`B08181P`, `-6.601931, 106.806343`) untuk kedua arah | Mengikuti **GTFS resmi** (konfigurasi permanen pasca-30 Juni 2025); Cidangiang & Baranangsiang tidak dimasukkan. |
| **Jumlah halte (13 vs 20)** | Berita menyebut 12–13 halte per arah atau 20 titik total gabungan | **12 halte** arah Bogor → Blok M (`P11-R01`), **10 halte** arah Blok M → Bogor (`P11-R02`), total **19 titik halte unik** | Mengikuti **GTFS resmi** untuk kedua arah penuh (`P11-R01` & `P11-R02`). Variasi short-turn `P11-R09` tidak dibuat sebagai rute terpisah karena seluruh haltenya subset dari `P11-R01`. |
| **Arah pulang (Blok M → Bogor)** | Sebagian artikel lama mencantumkan Kejaksaan Agung, Tegal Mampang, dan Sentul City (khusus akhir pekan/libur nasional) | `P11-R02` langsung dari Blok M Jalur 4 → Pasar Santa → Rawa Barat → Pancoran Arah Timur → Pancoran Tugu Arah Timur → Buperta Cibubur → Pintu Tol Citeureup 2 → Monumen Pancakarsa → Mall Bellanova Sentul → Botani Square | Mengikuti **GTFS resmi 20 Nov 2026** (prioritas sumber primer). Catatan bahwa layanan akhir pekan Sentul City tidak muncul di `P11-R02` GTFS terbaru didokumentasikan di sini. |
| **Halte Blok M** | Sebagian menyebut Blok M Jalur 5, GTFS resmi mencantumkan `Blok M Jalur 4` (`B06579P`, 23 m dari halte `Blok M` eksisting `tj:P00017`) | `B06579P` (`-6.243474, 106.801880`), jarak 23 m dari `tj:P00017` | **Memakai halte eksisting `tj:P00017` (`Blok M`)** agar tidak ada duplikat (< 50 m) dan langsung terhubung ke Koridor 1 & seluruh transfer Blok M. |
| **Headway** | Berita peluncuran menyebut ~15 menit (16 bus) | GTFS `frequencies.txt`: `1200` detik (**20 menit**), 05:00–22:00 WIB | Memakai **20.0 menit** sesuai GTFS resmi terbaru (`avg_headway_minutes = 20.0`). |
| **Waktu tempuh segmen** | `jakarta.go.id`: 90–110 menit via Tol Jagorawi | GTFS `stop_times.txt` memakai kecepatan dummy (~266 menit, tidak realistis) | Mengisi `est_minutes_from_prev` proporsional jarak segmen sehingga total waktu berkendara ~95 menit (konsisten dengan referensi resmi `jakarta.go.id`). |
| **Transfer Stasiun Bogor ↔ Botani Square** | Jarak PostGIS nyata antara `krl:B26` (Stasiun Bogor) dan `tj:B08181P` (Botani Square) adalah **1.918 m** (di atas ambang 450 m di `transfers_krl_tj.sql`) | Tidak termasuk dalam `transfers.txt` GTFS | Menjalankan logika PostGIS `transfers_krl_tj.sql` (<= 450 m KRL↔TJ, <= 150 m TJ↔TJ) untuk halte baru **ditambah** transfer eksplisit `Stasiun Bogor ↔ Botani Square` (`1918 m`, `25.0 mnt`, catatan koneksi angkot/jalan kaki) agar pencarian `Bogor → Blok M` menampilkan opsi KRL sekaligus P11. |
| **Tarif** | Rp2.000 (05.00–07.00 WIB) & Rp3.500 (07.00–22.00 WIB) | `fare_id=FP` (Rp3.500) | Cocok 100% dengan aturan `TJ-PAGI` & `TJ-REG` eksisting di `fare.service.js`; tidak perlu aturan tarif baru. |
