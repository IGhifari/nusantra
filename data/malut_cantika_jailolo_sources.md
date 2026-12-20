# Sumber Data — Maluku Utara: KM Express Cantika 08 (Ternate – Jailolo)

- **Wilayah:** `malut` (Maluku Utara, `Asia/Jayapura` / WIT UTC+9, independen)
- **Moda:** `kapal_feri`
- **Rute:** `EC08-TTE-JLO` (`malut:feri:cantika-08-jailolo`) — PT Pelayaran Dharma Indah
- **Klasifikasi:** **ESTIMATED** (publikasi jadwal Februari 2026 dengan aktivitas operasional Cantika 08 terkonfirmasi hingga Desember 2026; waktu tempuh 45–56 menit dimodelkan 55 menit estimasi; jadwal & tarif perlu dikonfirmasi sebelum perjalanan)
- **Tanggal akses seluruh sumber:** 20 Desember 2026

## 1. Bukti Jadwal & Tarif Operasional

| ID Sumber | Penerbit | Tanggal Publikasi / Berlaku | URL Spesifik | Atribut yang Didukung |
|---|---|---|---|---|
| `malut-cantika-08-jailolo-timetable` | NarasiTimur | 14 Feb 2026 (berlaku 15 Feb 2026) | https://www.narasitimur.id/2026/02/14/km-express-cantika-08-beroperasi-kembali-berikut-jam-keberangkatan-dan-harga-tiket/ | Operasi reguler Jumat–Minggu (`service_days = 97`): keberangkatan dari Ternate (Pelabuhan Ahmad Yani) pagi dan Jailolo 16:30 WIT; tarif umum Eksekutif Rp100.000, VIP Rp150.000; eksklusif dari layanan Sofifi Senin–Kamis (`service_days = 30`). |
| Corroboration | Tandaseru | 14 Feb 2026 | https://www.tandaseru.com/2026/02/14/besok-km-cantika-08-kembali-beroperasi-layari-rute-ternate-sofifi-dan-jailolo/ | Konfirmasi operasional kembali KM Express Cantika 08 untuk rute Ternate–Sofifi dan Ternate–Jailolo mulai 15 Feb 2026. |
| Corroboration | Kalesang | 30 Des 2025 | https://kalesang.id/2025/12/30/jadwal-dan-harga-tiket-kapal-cantika-rute-ternate-sofifi-dan-jailolo-terbaru-2025/ | Estimasi waktu tempuh Ternate–Jailolo sekitar 45–56 menit (dimodelkan 55 menit estimasi), tarif Eksekutif Rp100.000 / VIP Rp150.000, kelayakan penumpang umum. |
| Corroboration | ANTARA Maluku | 18 Des 2026 | https://ambon.antaranews.com/berita/359759/pemprov-maluku-utara-siapkan-subsidi-transportasi-untuk-17721-pemudik | Konfirmasi lanjutan keberadaan operasional Cantika 08 di perairan Maluku Utara per Desember 2026 (subsidi sementara dikecualikan dari tarif dasar). |

## 2. Bukti Fasilitas Penumpang & Geografi (ODbL 1.0)

| ID Sumber | Fasilitas | Koordinat | Sumber & Objek OSM | Keterangan |
|---|---|---|---|---|
| Reused (`malut-cantika-08-facilities`) | Pelabuhan Ahmad Yani (Ternate) (`malut:feri:ahmad-yani`) | `0.7800995, 127.3883475` | [OSM node/6766602991](https://api.openstreetmap.org/api/0.6/node/6766602991.json) | Titik keberangkatan & kedatangan penumpang Cantika 08 di Ternate (sama dengan rute Sofifi). |
| `malut-cantika-08-jailolo-port` | Pelabuhan Jailolo (`malut:feri:jailolo`) | `1.0573369, 127.4698239` | [OSM node/9598470757](https://api.openstreetmap.org/api/0.6/node/9598470757.json), [pier way/202715876](https://api.openstreetmap.org/api/0.6/way/202715876/full.json) | Terminal penumpang/feri Jailolo, Halmahera Barat. |

## 3. Keterbatasan & Batasan

- Jadwal Februari 2026 belum dikonfirmasi ulang secara independen per Desember 2026 (`time_estimated = TRUE`, `fare_estimated = TRUE`, peringatan eksplisit di `routes.service_warning`).
- Hari Senin–Kamis dikecualikan (`service_days = 97`: Jumat–Minggu saja) karena armada yang sama melayani rute Ternate–Sofifi pada Senin–Kamis (`service_days = 30`). Tidak ada perjalanan tumpang tindih.
- Jarak `~31,97 km` adalah estimasi geodesik garis lurus PostGIS; `route_shapes` sengaja dikosongkan sampai lintasan laut terverifikasi tersedia.
- Tidak ada transfer buatan ke pelabuhan Ternate lain (Bastiong/Dufa-Dufa) atau angkutan darat.
