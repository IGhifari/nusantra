# Sumber Data — Maluku: ASDP Feri Hunimua – Waipirit

- **Wilayah:** `maluku` (Maluku, `Asia/Jayapura` / WIT UTC+9, independen dari `malut`)
- **Moda:** `kapal_feri`
- **Rute:** `FERI-HW` (`maluku:feri:hunimua-waipirit`) — PT ASDP Indonesia Ferry (Persero)
- **Klasifikasi:** **ESTIMATED** (operasi penumpang aktif terkonfirmasi; jendela reguler harian 05:30–21:30 WIT didukung multi-sumber dengan pola ~12–13 trip/hari / interval estimasi 75 menit; layanan malam 24 jam akhir pekan tidak dimodelkan karena interval malam tidak dipublikasikan)
- **Tanggal akses seluruh sumber:** 20 Desember 2026

## 1. Bukti Operasional, Jam Layanan, Durasi & Tarif

| ID Sumber | Penerbit | Tanggal Publikasi | URL Spesifik | Atribut yang Didukung |
|---|---|---|---|---|
| `maluku-asdp-hunimua-waipirit-ops` | ANTARA Maluku | 19 Des 2026 | https://ambon.antaranews.com/berita/359780/asdp-ambon-siapkan-11-kapal-layani-penyeberangan-nataru-di-maluku | Konfirmasi armada aktif lintas Hunimua–Waipirit (KMP Erana, KMP Inelika, KMP Rokatenda, KMP Terubuk) untuk penumpang reguler. |
| Corroboration | PT ASDP Indonesia Ferry | 6 Jun 2026 | https://www.asdp.id/siaran-pers/mulai-juni-penyeberangan-hunimua%E2%80%93waipirit-beroperasi-24-jam-tiap-akhir-pekan | Kebijakan operasional 24 jam non-stop tiap akhir pekan (Jumat–Minggu, tanpa publikasi interval malam), tiket via Ferizy; tarif resmi dewasa Ekonomi Rp27.500 (Bisnis Rp34.600, Eksekutif Rp53.600, acuan Keputusan Pemprov Maluku); waktu tempuh rata-rata ~90 menit (kisaran 60–90 menit tergantung cuaca & sandar). |
| Corroboration | Maluku24 | 26 Nov 2026 | https://maluku24.com/amp/27379/asdp-ambon-rilis-jadwal-ferry-26-november-2026-lintasan-hunimua%E2%80%93waipirit-beroperasi-13-kali | Rilis operasional harian ASDP Ambon: 13 keberangkatan dua arah dalam rentang 05:30–21:30 WIT (~interval estimasi 75 menit). |
| Jendela reguler | Maluku24 | 27 Nov 2026 | https://maluku24.com/detail/27385/asdp-ambon-rilis-jadwal-baru-kapal-ferry-maluku-mulai-26-november-2026-hunimua%E2%80%93waipirit-berangkat-perdana-pukul-0530-wit | Jadwal mulai 26 Nov 2026, 05:30–21:30 WIT dari kedua pelabuhan. Diakses 24 Des 2026. Interval 75 menit tetap estimasi, tanpa kesimpulan tentang layanan malam. |
| Corroboration | TribunAmbon & referensi jadwal reguler (Astraotoshop / Koreri) | 2025–2026 | Ringkasan operasional reguler ASDP Ambon (TribunAmbon, Astraotoshop, Koreri) | Mengonfirmasi pola reguler harian 12–13 trip/hari mulai 05:30 WIT hingga ~20:00–21:30 WIT dengan jadwal bergantian interval 60–90 menit (05:30, 07:00, 08:00, 09:30, 10:30, 12:00, 13:00, 14:30, 15:30, 17:00, 18:30, 20:00 WIT; rata-rata ~75 menit). |
| Reference (outlier noted) | ModaHub | Tidak bertanggal | https://modahub.petakpeta.com/rute/kapal_maluku/KPL_15400986/hunimua-waipirit | Mencantumkan tarif Rp27.500 (sejalan ASDP) tetapi durasi indikatif 46 menit dan pola jam yang tidak konsisten; durasi resmi ASDP (~90 menit) digunakan untuk mencegah perkiraan terlalu singkat. |

## 2. Bukti Fasilitas Pelabuhan & Geografi (ODbL 1.0)

| ID Sumber | Fasilitas | Koordinat | Objek OSM | Keterangan |
|---|---|---|---|---|
| `maluku-asdp-hunimua-waipirit-ports` | Pelabuhan Penyeberangan Hunimua (Liang) (`maluku:feri:hunimua`) | `-3.5099474, 128.3461482` | [OSM node/1850658942](https://api.openstreetmap.org/api/0.6/node/1850658942.json), [ticket_validator node/12582820015](https://api.openstreetmap.org/api/0.6/node/12582820015.json) | Terminal feri penumpang & kendaraan Pulau Ambon. |
| `maluku-asdp-hunimua-waipirit-ports` | Pelabuhan Penyeberangan Waipirit (`maluku:feri:waipirit`) | `-3.3367166, 128.3405860` | [OSM node/6743337921](https://api.openstreetmap.org/api/0.6/node/6743337921.json), [ticket_validator node/12582820014](https://api.openstreetmap.org/api/0.6/node/12582820014.json) | Terminal feri penumpang & kendaraan Pulau Seram. |

## 3. Keterbatasan & Batasan

- Model jendela layanan (`route_service_windows`) hanya memodelkan jendela reguler harian terkoroborasi: `day_type = 'all'`, `05:30–21:30 WIT`, ketat `is_assumed = FALSE`, `headway_estimated = TRUE`, `75 mnt` (berdasarkan pola multi-sumber 12–13 trip/hari dengan interval bergantian 60–90 menit). Meskipun ASDP mengumumkan kebijakan operasi 24 jam akhir pekan (Jumat–Minggu), interval keberangkatan malam hari tidak dipublikasikan secara resmi sehingga segmen malam hari (`21:30–05:30 WIT`) sengaja tidak dimodelkan agar tidak mengarang waktu tunggu.
- Jarak `19,17 km` adalah estimasi geodesik garis lurus PostGIS; `route_shapes` sengaja dikosongkan sampai lintasan laut terverifikasi tersedia.
- Tidak ada transfer buatan ke angkutan darat Ambon/Seram dan tidak ada penggabungan graf dengan `malut`.
