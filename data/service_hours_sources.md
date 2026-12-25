# Sumber Data Jam Operasional & Headway per Periode (WIB / UTC+7)

Tanggal akses & verifikasi: **5 Desember 2026**

Dokumen ini mendokumentasikan sumber untuk tabel `route_service_windows` (`db/migrations/012_route_service_hours.sql`), satu-satunya sumber kebenaran jam operasional layanan di mesin routing.

> **Perbedaan `route_service_windows` vs `fares.active_hours`:**
> - `route_service_windows` menentukan **apakah layanan beroperasi** dan **headway per periode** pada waktu keberangkatan (`depart_at` WIB).
> - `fares.active_hours` (dibaca oleh `fare.service.js`) hanya menentukan **periode berlakunya aturan tarif** (misalnya tarif pagi TransJakarta Rp2.000 pukul 05:00–07:00 WIB atau tarif jam sibuk LRT Jabodebek Senin–Jumat 06:00–09:00 & 16:00–20:00 WIB), bukan apakah layanan buka/tutup.

## 1. Sumber per Moda / Lini

| Lini / Rute | Jendela Jam (WIB) | Pola Hari | Headway | `is_assumed` | Sumber & URL | Tanggal Akses |
| --- | --- | --- | --- | --- | --- | --- |
| **KRL Bogor (`B`)** | `04:00–23:55` | Harian (`all`) | `10` mnt | `FALSE` | KAI Commuter Gapeka 1 Des 2026 (KA 1131 04:00, KA terakhir ~23:55 via Tribunnews/Katadata; `https://commuterline.id`) | `2026-12-05` |
| **KRL Bogor Cabang Nambo (`B`)** | `04:30–22:50` | Harian (`all`) | `60` mnt | **`TRUE`** | KAI Commuter Gapeka 2026 (`data/nambo_branch_sources.md`: akhir JKT–Nambo 21:15, Nambo–Depok 22:50; awal `04:30` asumsi bertanda) | `2026-12-05` |
| **KRL Cikarang via Manggarai (`C`)** | `04:10–23:30` | Harian (`all`) | `15` mnt | **`TRUE`** | KAI Commuter Gapeka 2026 (KA 5505/5002 `04:10` via BeritaSatu; akhir `23:30` asumsi bertanda; `https://commuterline.id`) | `2026-12-05` |
| **KRL Cikarang via Pasar Senen (`C`)** | `04:10–23:30` | Harian (`all`) | `17` mnt | **`TRUE`** | KAI Commuter Gapeka 2026 (`data/blue_line_sources.md` & BeritaSatu; akhir `23:30` asumsi bertanda) | `2026-12-05` |
| **KRL Rangkasbitung (`R`)** | `03:55–22:45` | Harian (`all`) | `10` mnt | **`TRUE`** | KAI Commuter Gapeka 2026 (KA 1615 `03:55` via Detik; akhir `22:45` asumsi bertanda; `https://commuterline.id`) | `2026-12-05` |
| **KRL Tangerang (`T`)** | `04:27–23:00` | Harian (`all`) | `18` mnt | `FALSE` | KAI Commuter Gapeka 2026 (KA 2001 `04:27`, terakhir 22:37–23:00 via Detik/Tribunnews; `https://commuterline.id`) | `2026-12-05` |
| **KRL Tanjung Priok (`TP`)** | `05:00–20:00` | Harian (`all`) | `30` mnt | `FALSE` | KAI Commuter Gapeka 2026 (KA 2200 `05:00`, terakhir ~19:40–20:00 via Detik/Trip; `https://commuterline.id`) | `2026-12-05` |
| **KA Bandara Basoetta (`A`)** | `05:00–22:00` | Harian (`all`) | `30` mnt | `FALSE` | KAI Commuter Basoetta reguler Manggarai–SHIA (via KeretaApiKita/Traveloka; `https://commuterline.id`) | `2026-12-05` |
| **MRT Jakarta (`M`)** | `05:00–24:00` | `weekday` & `weekend` | Weekday `07:00–09:00` & `17:00–19:00`: `5` mnt; lainnya `10` mnt | `FALSE` | PT MRT Jakarta (`https://jakartamrt.co.id`) | `2026-12-05` |
| **LRT Jabodebek (`CB`, `BK`)** | `05:15–22:45` | `weekday` & `weekend` | Weekday `10` mnt; weekend `16` mnt | `FALSE` | PT KAI Divisi LRT Jabodebek (via CNBC/Kumparan/Detik; `https://www.kai.id`) | `2026-12-05` |
| **LRT Jakarta (`LJ`)** | `06:00–22:00` | Harian (`all`) | `10` mnt | `FALSE` | PT LRT Jakarta & Pemprov DKI Jakarta (`https://www.lrtjakarta.co.id`, `https://www.jakarta.go.id`) | `2026-12-05` |
| **TransJakarta 14 Koridor Utama (`1`–`14`)** | `05:00–22:00` + AMARI `22:00–05:00+1` | Harian (`all`) | Per rute dari `frequencies.txt` GTFS (siang `6.0`–`15.8` mnt; AMARI `20.0`–`30.0` mnt) | `FALSE` | GTFS Resmi PT Transportasi Jakarta (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`, arsip `2026-11-20`, lisensi **CC BY 4.0**) & `https://transjakarta.co.id` | `2026-12-05` |
| **TransJakarta 18 Rute Lintas Koridor & `P11`** | Per rute dari `frequencies.txt` (`05:00–22:00`, kecuali `7F` `05:00–09:30` & `14:00–20:30`; `L13E` `weekday`; `13E` & `9N` `weekend`) | Per `calendar.txt` (`SH`/`HK`/`HL`) | Per rute dari `frequencies.txt` (`5.0`–`20.0` mnt) | `FALSE` | GTFS Resmi PT Transportasi Jakarta (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`, arsip `2026-11-20`, lisensi **CC BY 4.0**) | `2026-12-05` |

## 2. Resolusi Perbedaan Sumber & Daftar Asumsi Bertanda

1. **LRT Jakarta (`06:00–22:00` vs `05:30–23:00` di `fares.active_hours`):**
   - Pengecekan ulang terhadap `lrtjakarta.co.id` dan `jakarta.go.id` (5 Desember 2026) mengonfirmasi jam operasional standar LRT Jakarta adalah **`06:00–22:00 WIB`** setiap hari.
   - Jam `05:30` dan `23:00` hanya muncul pada penyesuaian event khusus/uji coba atau tertukar dengan LRT Jabodebek. Oleh karena itu `route_service_windows` memakai **`06:00–22:00 WIB`** sebagai sumber resmi tunggal jam layanan, sedangkan `fares.active_hours` tidak diubah karena hanya untuk validitas tarif flat `LRT-JKT`.
2. **Aturan Asumsi Bertanda (`is_assumed = TRUE`):**
   - Baris dengan `is_assumed = TRUE` (**KRL Nambo**, **KRL Cikarang via Manggarai & Pasar Senen**, **KRL Rangkasbitung**) **tidak pernah memblokir routing**. Layanan tetap dapat disarankan dan respons menyertakan peringatan `"jam perkiraan"` agar pengguna mengecek jadwal pasti di aplikasi operator (C-Access / Access by KAI).
3. **Hari Libur Nasional:**
   - Skema menggunakan `all`, `weekday` (Senin–Jumat), dan `weekend` (Sabtu–Minggu) karena jadwal libur nasional berubah setiap tahun lewat SKB 3 Menteri. Disclaimer di API/UI menyatakan jadwal mengikuti pola hari kerja dan akhir pekan, sedangkan jadwal khusus hari libur nasional belum dimodelkan dan dapat berbeda sesuai kebijakan operator.
