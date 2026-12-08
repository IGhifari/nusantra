# KA Ekonomi PSO lintas Jawa · GAPEKA 2026

[Migrasi 037](../db/migrations/037_add_java_pso_rail_gapeka_2026.sql) memuat tujuh layanan berdasarkan [SK DJKA KP-DJKA 116/2026](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf#page=602), berlaku sejak 1 Desember 2026. Nomor KA, pemberhentian dan waktu WIB dicocokkan dengan Lampiran Daftar Waktu, halaman PDF 602–650. [KAI](https://www.kai.id/publikasi/siaran-pers/gapeka-2026-kai-pangkas-waktu-tempuh-ka-pso-hingga-92-menit-perjalanan-bersubsidi-kini-lebih-singkatc) menjelaskan perubahan waktu tempuh layanan PSO.

## Rute dan tarif

Ambang dan tarif per penumpang mengikuti [KM 165 Tahun 2024, lampiran B](https://jdih.kemenhub.go.id/api/media?data=KoK2MBHAHlsL9N5Q644E1Y4TwR9YaHAvp4vSExTUeyFF8RiIuWEQNW44uR4noY79ov49ZJrnmS5Dw8W8uDt30VLN8gldm77I7Ag4OXHTRJICoNLA6nnUq6R6r5RMelL94xSoEIFVZH3ElIO9iey8aIV1lP4Gi0XPkSuy2FezDxa4aJBM8qrOoMFkgMzKltDSSJTaCjIlnq734daGf3pSXJiORZlm#page=6).

| Kode | Wilayah rute | Perjalanan | Tarif hingga ambang | Tarif di atas ambang |
| --- | --- | --- | ---: | ---: |
| ALG Airlangga | jabodetabek | 306 Jakarta → Surabaya Pasarturi dan 305 arah balik | Rp49.000 (290 km) | Rp104.000 |
| STJ Sri Tanjung | surabaya_raya | 312/313 Lempuyangan → Surabaya Kota → Ketapang dan 314/311 arah balik | Rp88.000 (460 km) | Rp94.000 |
| KHP Kahuripan | bandung_raya | 308 Kiaracondong → Blitar dan 307 arah balik | Rp80.000 (526 km) | Rp84.000 |
| BGW Bengawan | jabodetabek | 316 Pasar Senen → Purwosari dan 315 arah balik | Rp70.000 (425 km) | Rp74.000 |
| SRY Serayu | bandung_raya | 318/319 dan 322/323 Pasar Senen → Kroya → Purwokerto, 320/317 dan 324/321 arah balik | Rp63.000 (332 km) | Rp67.000 |
| KJS Kutojaya Selatan | bandung_raya | 326 Kiaracondong → Kutoarjo dan 325 arah balik | Rp58.000 (240 km) | Rp62.000 |
| TAL Tawang Alun | surabaya_raya | 328/329 Malang Kotalama → Bangil → Ketapang dan 330/327 arah balik | Rp58.000 (235 km) | Rp62.000 |

Jarak lintas untuk tarif dicocokkan dengan tabel jarak kumulatif tiap nomor KA. Planner menggunakan jarak lintas dan tarif relasi penuh dari regulasi. Harga pasangan tanpa data yang cukup ditampilkan sebagai tarif belum tersedia. Jarak geometri pada hasil rute memakai jarak sferis antartitik OSM. Tarif PSO ini dibayar terpisah dari integrasi JakLingko dan Metro Jabar Trans. [Contoh jarak lintas Airlangga](https://alurail.web.id/jadwal/airlangga-306) · [Sri Tanjung](https://alurail.web.id/jadwal/sri-tanjung-312) · [Kahuripan](https://alurail.web.id/jadwal/kahuripan-308)

## Pemberhentian penumpang

Perubahan nomor KA pada pelayanan tembus tetap merupakan satu perjalanan. Sri Tanjung melewati Wonokromo dan Surabaya Gubeng pada kedua sisi kunjungan ke Surabaya Kota. Setiap kedatangan dan keberangkatan memiliki urutan sendiri, dengan ID stasiun yang sama untuk kedua kunjungan. Waktu setelah pukul 00.00 WIB disimpan relatif terhadap tanggal keberangkatan awal.

Pemberhentian operasional yang belum terverifikasi sebagai titik naik-turun dikeluarkan dari data penumpang, termasuk Kras, Bojong, Meluwung, Malasan, Sasaksaat, Nagreg, Ciawi, Karangpucung, Bumiwaluya, Maswati, Cilame, Manonjaya, Cipari, Langen, Awipari, Grati, dan Jatiroto. Rajapolah dimuat untuk Serayu, sementara lampiran mencatat persilangan untuk Kahuripan di sana. Sumpiuh dimuat untuk Kutojaya Selatan. Waktu persilangan tetap tercermin di sela kedatangan dan keberangkatan stasiun penumpang.

## OSM dan transfer

Jaringan memakai ulang 78 titik `ka_lokal` dan menambah 15 titik stasiun. Penugasan wilayah rute mengelompokkan layanan dan tarif di API, sementara titik mempertahankan wilayah asalnya. ID node dan koordinat stasiun baru diverifikasi lewat [OSM API v0.6](https://wiki.openstreetmap.org/wiki/API_v0.6). © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).

`ST_DWithin` pada tipe `geography` membatasi penambahan transfer rel–rel dan rel–bus hingga 450 m sebelum jarak dibulatkan. Jarak ini mengukur antartitik dan durasi berjalan merupakan estimasi.
