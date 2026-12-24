# Sumatera Barat dan Riau - sumber migrasi 047

Diverifikasi 10 Desember 2026. Sumbar dan Riau aktif dalam pencarian terpadu, WIB (`Asia/Jakarta`), tetapi masing-masing terisolasi dari `CONNECTED_REGION_GROUPS`. Tidak ada jembatan antarkota atau transfer baru. 20 stasiun unik, 27 halte TMP, lima rute/varian, 119 route_stops, 298 panggilan pada 28 perjalanan KA, dan sembilan shape. Total jaringan: 170 rute, 3.513 stop aktif, 1.782 transfer, 25 moda, 148 shape pada 81 rute, 184 jendela layanan, dan 103 sumber.

## Sumber primer dan batas kepastian

- Jadwal: [DJKA KP-DJKA 118 Tahun 2026](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20118%20TAHUN%202026%20GAPEKA%20SUMBAGBAR.pdf), lampiran daftar waktu halaman PDF 13 - 25, berlaku 1 Desember 2026. Salinan untuk akses unduhan: [alurail](https://alurail.web.id/download/gapeka-2026/KP-DJKA-118-TAHUN-2026-GAPEKA-SUMBAGBAR.pdf).
- Koordinat dan lintasan: API OpenStreetMap v0.6, bukan koordinat hasil tebakan. Copyright OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Hasil Overpass yang lebih lama tidak dipakai untuk menimpa data API terbaru.
- Tarif Pariaman Rp5.000 dan Minangkabau relasi penuh Pulau Aie - BIM Rp10.000: [rilis KAI melalui ANTARA, 2026](https://sumbar.antaranews.com/amp/berita/745274/kai-divre-ii-sumbar-sediakan-31168-tempat-duduk-untuk-libur-tahun-baru-imlek).
- Tarif Lembah Anai Padang - Kayutanam Rp5.000 dan Padang - Duku Rp3.000: [rilis KAI melalui RRI, 1 Januari 2026](https://rri.co.id/padang/regional/2081504/contact.html). Kayutanam - Duku Rp3.000: [pemberitaan pengumuman operator](https://id.alongwalker.co/z/213875.html). Dua relasi pendek dicatat eksplisit; tidak digeneralisasi menjadi matriks semua stasiun.
- TMP Rp4.000 umum: [publikasi Pemko Pekanbaru](https://www.pekanbaru.go.id/berkas_file/majalah/emag-2025-01-103-30643.pdf). [Pemko mengonfirmasi kegiatan layanan pada Juni 2026](https://www.pekanbaru.go.id/index.php/p/news/hari-jadi-pekanbaru-ada-tarif-khusus-bus-tmp-hanya-rp-242). Promo Juni tidak dipakai sebagai tarif Desember. Matriks operasional seluruh delapan koridor 2026 belum terverifikasi.

## Jadwal per-trip dan tarif

`route_trip_stops` mempertahankan setiap jam kedatangan/keberangkatan yang diterbitkan, arah dan tanggal efektif; mesin memakai trip, bukan headway rata-rata. Kolom ringkasan avg_headway_minutes dihitung dari selisih keberangkatan terminal resmi per arah, bukan interval tetap atau input rekaan. Pariaman terdiri atas enam perjalanan Pauh Lima - Naras dan empat perjalanan Padang - Naras. Bukit Putus ditandai `Ls` dan tidak menjadi tempat naik/turun. Lubuk Buaya juga `Ls` pada seluruh Minangkabau Ekspres, walaupun relasi stop OSM memasukkannya; BIM ditambahkan dari stasiun OSM sesuai GAPEKA.

GAPEKA menulis `Berh/Sb` tanpa jam pada sebagian panggilan. Sebanyak 142 dari 298 panggilan tidak mencantumkan jam. Hanya waktu antara anchor tersebut diinterpolasi dan disimpan `time_estimated=TRUE`, sesuai kontrak jadwal migrasi 036; angka ini bukan jadwal resmi. Jam terminal dan anchor yang dicetak tetap persis sumber. Penumpang harus mengonfirmasi jam panggilan tak berangka melalui Access by KAI. Pada migrasi `092` (diakses `2026-12-24`), `TMP-1` (`riau:tmp:k1`) menggunakan jendela layanan harian `06:00–20:00` WIB (`is_assumed = FALSE`, `headway_estimated = TRUE`, headway perkiraan `~15` menit / kisaran 10–15 menit; bus terakhir ~19:10–20:00 WIB) sehingga tidak lagi diasumsikan beroperasi 24 jam sambil tetap mengungkapkan bahwa jadwal & headway bersifat estimasi.

**Batas bukti TMP-1 (24 Desember 2026).** [Majalah Pemko Pekanbaru](https://www.pekanbaru.go.id/berkas_file/majalah/emag-2025-01-103-30643.pdf) tidak dapat dibuka saat pemeriksaan. Jam jaringan tidak membuktikan keberangkatan Pandau–Ramayana STC. Batas jam dan interval K1 pada migrasi 092 tetap estimasi.

Tarif selalu non-JakLingko dan dibatasi `region_code='sumbar'` + rute + pasangan stasiun. Pariaman Rp5.000. Minangkabau Rp10.000 hanya PLA - BIM. Lembah Anai Rp5.000 hanya KTN - PD; Rp3.000 hanya KTN - DUK dan PD - DUK. Pasangan lain mengembalikan `fare_unavailable`; tidak memakai tarif generik termurah atau asumsi berdasarkan jarak.

| KA | Varian | Asal | Tujuan | Berangkat WIB | Tiba WIB |
| --- | --- | --- | --- | --- | --- |
| B1 | pariaman | NRS | IMA | 05:45 | 08:11 |
| B2 | pariaman-padang | PD | NRS | 05:40 | 07:40 |
| B3 | pariaman | NRS | IMA | 08:25 | 10:55 |
| B4 | pariaman | IMA | NRS | 08:40 | 11:09 |
| B5 | pariaman-padang | NRS | PD | 12:05 | 14:04 |
| B6 | pariaman | IMA | NRS | 11:25 | 13:57 |
| B7 | pariaman | NRS | IMA | 14:25 | 16:46 |
| B8 | pariaman-padang | PD | NRS | 15:00 | 17:04 |
| B9 | pariaman-padang | NRS | PD | 17:45 | 19:51 |
| B10 | pariaman | IMA | NRS | 17:15 | 19:41 |
| B20 | minangkabau | PLA | BIM | 06:05 | 07:06 |
| B21 | minangkabau | BIM | PLA | 07:25 | 08:21 |
| B22 | minangkabau | PLA | BIM | 08:30 | 09:26 |
| B23 | minangkabau | BIM | PLA | 10:05 | 11:02 |
| B24 | minangkabau | PLA | BIM | 11:10 | 12:08 |
| B25 | minangkabau | BIM | PLA | 12:25 | 13:25 |
| B26 | minangkabau | PLA | BIM | 13:50 | 14:50 |
| B27 | minangkabau | BIM | PLA | 15:00 | 15:58 |
| B28 | minangkabau | PLA | BIM | 16:25 | 17:23 |
| B29 | minangkabau | BIM | PLA | 17:35 | 18:37 |
| B30 | minangkabau | PLA | BIM | 18:50 | 19:53 |
| B31 | minangkabau | BIM | PLA | 20:05 | 21:01 |
| B41 | lembah-anai | KTN | PD | 05:30 | 07:04 |
| B42 | lembah-anai | PD | KTN | 08:15 | 09:51 |
| B43 | lembah-anai | KTN | PD | 10:55 | 12:39 |
| B44 | lembah-anai | PD | KTN | 13:20 | 14:59 |
| B45 | lembah-anai | KTN | PD | 15:35 | 17:17 |
| B46 | lembah-anai | PD | KTN | 18:25 | 20:03 |

## Inventaris stasiun OSM

Kode Tarandam mengikuti GAPEKA `TDM`; tag OSM memakai `TDA`. Naras menggunakan node stop_position relasi. Semua kode ini terlokalisasi oleh region.

| Kode | Nama | Node OSM | Latitude | Longitude |
| --- | --- | --- | ---: | ---: |
| IMA | Pauh Lima | [5353920731](https://www.openstreetmap.org/node/5353920731) | -0.9378747 | 100.4349542 |
| KAJ | Kampung Juar | [12492459509](https://www.openstreetmap.org/node/12492459509) | -0.9650444 | 100.4128965 |
| PD | Padang | [12035877482](https://www.openstreetmap.org/node/12035877482) | -0.9417514 | 100.3738559 |
| AI | Alai | [5353920732](https://www.openstreetmap.org/node/5353920732) | -0.9255979 | 100.3658354 |
| ATR | Air Tawar | [7722412068](https://www.openstreetmap.org/node/7722412068) | -0.9007054 | 100.3509734 |
| TAB | Tabing | [5353920733](https://www.openstreetmap.org/node/5353920733) | -0.8667953 | 100.3423786 |
| LBY | Lubuk Buaya | [5241997124](https://www.openstreetmap.org/node/5241997124) | -0.8337782 | 100.3277294 |
| DUK | Duku | [1626782518](https://www.openstreetmap.org/node/1626782518) | -0.7869796 | 100.3169233 |
| PRU | Pasar Usang | [5722676666](https://www.openstreetmap.org/node/5722676666) | -0.7364828 | 100.3104628 |
| LA | Lubuk Alung | [5722676667](https://www.openstreetmap.org/node/5722676667) | -0.6785453 | 100.2892571 |
| PAK | Pauh Kambar | [5361877221](https://www.openstreetmap.org/node/5361877221) | -0.6513214 | 100.2195424 |
| KI | Kurai Taji | [5361876623](https://www.openstreetmap.org/node/5361876623) | -0.6330752 | 100.1702041 |
| CPH | Cimparuh | [12495380436](https://www.openstreetmap.org/node/12495380436) | -0.6312751 | 100.1396077 |
| PMN | Pariaman | [6038591742](https://www.openstreetmap.org/node/6038591742) | -0.6267333 | 100.1164352 |
| NRS | Naras | [14265252519](https://www.openstreetmap.org/node/14265252519) | -0.5706613 | 100.0976973 |
| PLA | Pulau Aie | [7098231828](https://www.openstreetmap.org/node/7098231828) | -0.9606745 | 100.3660883 |
| TDM | Tarandam | [7913390985](https://www.openstreetmap.org/node/7913390985) | -0.9511501 | 100.3683082 |
| BIM | Bandara Internasional Minangkabau | [7740106686](https://www.openstreetmap.org/node/7740106686) | -0.7833205 | 100.286582 |
| SCN | Sicincin | [5722701561](https://www.openstreetmap.org/node/5722701561) | -0.5661026 | 100.277905 |
| KTN | Kayu Tanam | [5722701562](https://www.openstreetmap.org/node/5722701562) | -0.547947 | 100.3309864 |

## Shape dan validasi

Batch 7 mempertahankan diff importer. Pariaman memakai relasi 21520606/21520607 (159 vertex per arah); varian pendek dipotong tepat pada proyeksi Padang, tanpa menggambar ruas penghubung baru (124 vertex per arah). Lembah Anai 21522278/21522279 (134 vertex per arah). Minangkabau 21522496/21522497 (70 vertex per arah), dengan pembalikan geometri arah balik sesuai endpoint stasiun. TMP 19442437 (45 vertex).

Kesembilan arah lolos validasi PostGIS (maksimum stop-ke-jalur 101,5 m, nol waktu mundur): jarak semua stop dan kedua endpoint <=250 m serta nol proyeksi mundur. Jumlah stop 15/13/10/8 mengikuti layanan resmi; anggota stop OSM tidak otomatis menjadi pemberhentian penumpang. Semua shape menggunakan way yang terhubung, disederhanakan 8 m. Varian pendek tetap mengatribusikan relasi asal.

## TMP K1: hanya arah Pandau - Ramayana STC

27 platform berurutan pada [relasi 19442437](https://www.openstreetmap.org/relation/19442437). Pasangan stop_position/platform pada titik yang sama tidak diduplikasi. Tarif umum Rp4.000. Tidak menyalin urutan secara terbalik untuk membuat layanan balik.

| Urutan | Halte | Node OSM | Latitude | Longitude |
| ---: | --- | --- | ---: | ---: |
| 1 | Pandau | [12799691487](https://www.openstreetmap.org/node/12799691487) | 0.4187265 | 101.463174 |
| 2 | Blok B 2 | [13058962990](https://www.openstreetmap.org/node/13058962990) | 0.4193568 | 101.4613907 |
| 3 | Masjid Raya Pandau 2 | [12799691489](https://www.openstreetmap.org/node/12799691489) | 0.4206567 | 101.4581691 |
| 4 | Kopkar Raya | [12799691490](https://www.openstreetmap.org/node/12799691490) | 0.4228926 | 101.4576849 |
| 5 | Kantor Desa 2 | [12799691491](https://www.openstreetmap.org/node/12799691491) | 0.4276559 | 101.4600179 |
| 6 | SPBU Pandau 2 | [12799691492](https://www.openstreetmap.org/node/12799691492) | 0.4325224 | 101.4622577 |
| 7 | Duta Mas 2 | [12799691493](https://www.openstreetmap.org/node/12799691493) | 0.4350156 | 101.4594026 |
| 8 | Pasar RS 2 | [12799691494](https://www.openstreetmap.org/node/12799691494) | 0.4375563 | 101.4553937 |
| 9 | SD Pasir Putih 2 | [12799691495](https://www.openstreetmap.org/node/12799691495) | 0.4406772 | 101.450041 |
| 10 | Simpang Kartama 2 | [12799691496](https://www.openstreetmap.org/node/12799691496) | 0.4423394 | 101.4488603 |
| 11 | UIR 2 | [12799691497](https://www.openstreetmap.org/node/12799691497) | 0.4486271 | 101.4514865 |
| 12 | Kelapa Sawit 2 | [12813230211](https://www.openstreetmap.org/node/12813230211) | 0.4537301 | 101.4527449 |
| 13 | Aur Kuning 2 | [12813230212](https://www.openstreetmap.org/node/12813230212) | 0.4561579 | 101.4525813 |
| 14 | Puskesmas Simpang Tiga 2 | [12813230213](https://www.openstreetmap.org/node/12813230213) | 0.4633438 | 101.4532729 |
| 15 | Gelanggang Remaja | [12813230214](https://www.openstreetmap.org/node/12813230214) | 0.4749368 | 101.4538727 |
| 16 | Hotel Ratu Mayang Garden 2 | [12813230215](https://www.openstreetmap.org/node/12813230215) | 0.4824052 | 101.4540669 |
| 17 | Kasah | [12813230216](https://www.openstreetmap.org/node/12813230216) | 0.4881142 | 101.4543673 |
| 18 | Pasar Dupa | [12813230217](https://www.openstreetmap.org/node/12813230217) | 0.4962273 | 101.4552514 |
| 19 | Simpang Harapan Raya 2 | [12813230218](https://www.openstreetmap.org/node/12813230218) | 0.499215 | 101.4543093 |
| 20 | Bulog | [12813230219](https://www.openstreetmap.org/node/12813230219) | 0.5039321 | 101.4530214 |
| 21 | Cempedak | [12813230220](https://www.openstreetmap.org/node/12813230220) | 0.5062621 | 101.4510134 |
| 22 | Halte Bus RS Tabrani | [6041161853](https://www.openstreetmap.org/node/6041161853) | 0.5085644 | 101.449912 |
| 23 | Patimura | [12813230221](https://www.openstreetmap.org/node/12813230221) | 0.5114029 | 101.4486398 |
| 24 | MPP | [4214846385](https://www.openstreetmap.org/node/4214846385) | 0.5141301 | 101.4473116 |
| 25 | Bank Riau Kepri Syariah | [12813230222](https://www.openstreetmap.org/node/12813230222) | 0.5194202 | 101.4472908 |
| 26 | RRI | [12813230223](https://www.openstreetmap.org/node/12813230223) | 0.5223325 | 101.4473072 |
| 27 | Ramayana STC | [12372750877](https://www.openstreetmap.org/node/12372750877) | 0.5290927 | 101.4473373 |

## Coverage gap dan transfer yang ditolak

- **Trans Padang:** [Dishub](https://dishub.padang.go.id/data-halte) mencantumkan tarif umum Rp3.500, pelajar/mahasiswa Rp1.500, serta operasi 06.00 - 19.00 WIB. [Pemko, November 2026](https://padang.go.id/index.php/berita/pemko-padang-dan-perumda-psm-tindak-lanjuti-keluhan-layanan-trans-padang) mengonfirmasi layanan aktif. Enam koridor belum mendapatkan kandidat relasi dengan urutan halte valid dalam audit; keberadaan halte lepas bukan dasar merekonstruksi koridor.
- **Tabing - Trans Padang:** node stasiun 5353920733 dan halte 5300118777 berjarak PostGIS 49,8 m. Meskipun memenuhi batas 450 m, tidak dibuat transfer karena koridor busnya belum terverifikasi. Tidak ada transfer rel - bus atau bus - bus baru.
- **TMP balik K1, relasi 19442436:** way ada, anggota halte belum tersedia. Tidak dibuat arah balik.
- **TMP 1A, 2, 4A, 4B, 4C, 8A:** relasi yang diperiksa menyediakan way tanpa anggota halte berurutan. Koridor 3 belum memperoleh kandidat urutan halte terverifikasi. Semuanya coverage gap untuk routing, bukan pernyataan bahwa bus berhenti beroperasi.
- Tidak menambahkan Trans Padang sebagai mode atau stop produksi. Riau tidak kosong: memuat satu arah TMP K1 yang lolos audit.

## Moda dan aksesibilitas

Semua KA memakai `ka_lokal`; tidak ada `ka_bandara` atau penyalahgunaan label `ka_yia`. Mode baru TMP `trans_metro_pekanbaru` disinkronkan dengan CHECK schema, shared, API dan web. Warna terang #326451 memiliki kontras 6,82:1 terhadap putih dan 6,36:1 terhadap #F7F7F5. Aksen gelap #84C9AD memiliki kontras 9,07:1 terhadap #121B22 dan 9,89:1 terhadap #0B1116. Badge memakai tulisan putih pada warna gelap, sedangkan aksen peta mengikuti tema.
