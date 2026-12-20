# Sumber Data — Maluku Utara: KM Express Cantika 08 (Ternate – Sofifi)

- **Wilayah:** `malut` (Maluku Utara, `Asia/Jayapura` / WIT UTC+9, independen)
- **Moda:** `kapal_feri`
- **Rute:** `EC08-TTE-SOF` (`malut:feri:cantika-08`) — PT Pelayaran Dharma Indah
- **Klasifikasi:** **ESTIMATED** (publikasi jadwal Februari 2026, aktivitas penumpang terkonfirmasi September & Desember 2026; keberangkatan, tarif, dan dermaga perlu dikonfirmasi sebelum perjalanan)
- **Tanggal akses seluruh sumber:** 20 Desember 2026

## 1. Bukti Jadwal & Tarif Operasional

| ID Sumber | Penerbit | Tanggal Publikasi / Berlaku | URL Spesifik | Atribut yang Didukung |
|---|---|---|---|---|
| `malut-cantika-08-timetable` | NarasiTimur | 14 Feb 2026 (berlaku 15 Feb 2026) | https://www.narasitimur.id/2026/02/14/km-express-cantika-08-beroperasi-kembali-berikut-jam-keberangkatan-dan-harga-tiket/ | Operasi reguler Senin–Kamis (`service_days = 30`): Ternate 07:00 WIT, Sofifi (Guraping) 16:30 WIT; Jumat–Minggu dialihkan ke Jailolo; tarif umum Eksekutif Rp65.000, VIP Rp80.000 (diskon ASN/POLRI dikecualikan). |
| Corroboration | Tandaseru | 14 Feb 2026 | https://www.tandaseru.com/2026/02/14/besok-km-cantika-08-kembali-beroperasi-layari-rute-ternate-sofifi-dan-jailolo/ | Konfirmasi operasional kembali pasca-*docking* di Bitung mulai 15 Feb 2026 untuk rute Ternate–Sofifi dan Ternate–Jailolo. |
| Corroboration | Kalesang | 30 Des 2025 | https://kalesang.id/2025/12/30/jadwal-dan-harga-tiket-kapal-cantika-rute-ternate-sofifi-dan-jailolo-terbaru-2025/ | Estimasi waktu tempuh 25–30 menit (dimodelkan 30 menit estimasi) dan kelayakan penumpang umum. |
| Corroboration | ANTARA Maluku | 18 Des 2026 | https://ambon.antaranews.com/berita/359759/pemprov-maluku-utara-siapkan-subsidi-transportasi-untuk-17721-pemudik | Konfirmasi lanjutan keberadaan operasional Cantika 08 di perairan Maluku Utara per Desember 2026 (subsidi sementara tidak dijadikan tarif dasar). |

## 2. Bukti Fasilitas Penumpang & Geografi (ODbL 1.0)

| ID Sumber | Fasilitas | Koordinat | Sumber & Objek OSM | Keterangan |
|---|---|---|---|---|
| `malut-cantika-08-facilities` | Pelabuhan Ahmad Yani (Ternate) (`malut:feri:ahmad-yani`) | `0.7800995, 127.3883475` | [OSM node/6766602991](https://api.openstreetmap.org/api/0.6/node/6766602991.json), [ANTARA Foto 16 Sep 2026](https://www.antarafoto.com/id/view/2864464/kapal-cepat-layani-penyeberangan-ternate-sofifi) | Titik keberangkatan & kedatangan penumpang Cantika 08 di Ternate. |
| `malut-cantika-08-facilities` | Pelabuhan Guraping (Sofifi) (`malut:feri:guraping`) | `0.7581385, 127.5948685` | [OSM way/897475225](https://api.openstreetmap.org/api/0.6/way/897475225/full.json), [OSM way/897475224](https://api.openstreetmap.org/api/0.6/way/897475224/full.json), [idalamat.com](https://idalamat.com/alamat/pelabuhan-speed-boat-guraping-478726), [ANTARA Foto 16 Sep 2026](https://www.antarafoto.com/view/2864468/high-speed-boat-serves-the-ternate-sofifi-crossing) | Koordinat representatif dermaga penumpang Guraping (bukan Pelabuhan ASDP Sofifi node/2906595085 maupun pelabuhan speedboat lain node/12899332045). |

## 3. Keterbatasan & Batasan

- Jadwal Februari 2026 belum dikonfirmasi ulang secara independen per Desember 2026 (`time_estimated = TRUE`, `fare_estimated = TRUE`, peringatan eksplisit di `routes.service_warning`).
- Hari Jumat–Minggu dikecualikan (`service_days = 30`) karena kapal melayani rute Jailolo.
- Jarak `23,12 km` adalah estimasi geodesik garis lurus PostGIS; `route_shapes` sengaja dikosongkan sampai lintasan laut terverifikasi tersedia.
- Tidak ada transfer buatan ke Pelabuhan Bastiong, Bandara Sultan Babullah, atau terminal Sofifi lainnya.
