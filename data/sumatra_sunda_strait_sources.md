# Sumatera Bagian Selatan — sumber, cakupan, dan batasan

Migrasi [045](../db/migrations/045_add_sumatra_sunda_strait_backbone.sql) (10 Desember 2026) menambah region `sumbagsel` beserta tulang punggung penghubung Jawa–Sumatra melalui Selat Sunda: tiga KA PSO Divre III/IV, feri Merak–Bakauheni, dan DAMRI Bakauheni–Tanjung Karang. Seluruh layanan memakai WIB (`Asia/Jakarta`).

- **5 rute, 44 perhentian berprefiks `sumbagsel:`** (40 stasiun KA, 2 pelabuhan feri, 2 terminal DAMRI; Pelabuhan Merak secara administratif tercatat di `jabodetabek`).
- **115 baris `route_stops`**, **183 jendela layanan** global saat migrasi 045, dan **3 transfer PostGIS ≤450 m**.
- **6 shape rel** dari relasi OSM. Feri belum memiliki relasi shape sehingga leg planner memakai penghubung titik halte.

## Sumber data

| Data | Sumber | Lisensi | Tanggal | Status |
| --- | --- | --- | --- | --- |
| Jadwal dan 40 stasiun KA | KAI/DJKA GAPEKA 2026 (SK KP-DJKA 116–119/2026), halaman [S7 Rajabasa](https://168railway.com/gapeka-2026/ka/s7-exspres-rajabasa), [S4 Kuala Stabas](https://168railway.com/gapeka-2026/ka/s4-kuala-stabas), [S9 Bukit Serelo](https://168railway.com/gapeka-2026/ka/s9-bukit-serelo) | Sumber publik | 10 Desember 2026 | `verified` |
| Tarif KA PSO | KAI (Rp30.000–Rp32.000; relasi parsial historis Rp29.000) | Sumber publik | 10 Desember 2026 | `partial` |
| Titik feri | OpenStreetMap [way/531146156](https://www.openstreetmap.org/way/531146156) (Merak) dan [way/542826366](https://www.openstreetmap.org/way/542826366) (Dermaga 2 Bakauheni) | ODbL 1.0 | 10 Desember 2026 | `verified` |
| Tarif feri | ASDP ([asdp.id](https://asdp.id/)), Rp22.700 pejalan kaki dewasa (2025); siaran pers 2024 menyebut Rp23.400 | Sumber publik | 10 Desember 2026 | `partial` |
| Titik DAMRI | OpenStreetMap [node/14136699501](https://www.openstreetmap.org/node/14136699501) (Terminal Pelabuhan Bakauheni) dan [way/154318847](https://www.openstreetmap.org/way/154318847) (Pool DAMRI Tanjung Karang, Jl. Kota Raja No.1) | ODbL 1.0 | 10 Desember 2026 | `verified` |
| Tarif/jadwal DAMRI | DAMRI ([info rute Lampung](https://damri.co.id/id/info-rute/lampung)), flat Rp70.000 arah Bakauheni, Rp55.000 arah balik; jam estimasi | Sumber publik | 10 Desember 2026 | `partial` |
| Shape rel | OSM [20973793](https://www.openstreetmap.org/relation/20973793)/[20973794](https://www.openstreetmap.org/relation/20973794) (Rajabasa), [21706439](https://www.openstreetmap.org/relation/21706439)/[21706440](https://www.openstreetmap.org/relation/21706440) (Kuala Stabas), [20973799](https://www.openstreetmap.org/relation/20973799)/[20973800](https://www.openstreetmap.org/relation/20973800) (Bukit Serelo) | ODbL 1.0 | 10 Desember 2026 | `verified` |

## Layanan dan jadwal

### KA Ekspres Rajabasa (`RAJ`)

- **Kertapati–Tanjungkarang, dua arah.** S7 Kertapati 08:30–18:15; S8 Tanjungkarang 08:30–18:00.
- 22 perhentian arah Kertapati dan 25 perhentian arah balik (termasuk Martapura, Lubuk Batang, Giham, Simpang, dan Kramasan yang hanya dilayani satu arah).
- Tarif flat PSO **Rp32.000** (`SMB-KA-RAJABASA`), estimasi relasi parsial mulai Rp29.000.
- Jendela `08:30–18:15` dengan headway **720 menit** ditandai asumsi karena hanya satu perjalanan per arah per hari.

### KA Kuala Stabas (`KSB`)

- **Tanjungkarang–Baturaja, dua arah.** S4 06:30 dan S6 13:30 dari Tanjungkarang; S3 06:30 dan S5 14:00 dari Baturaja.
- 17 perhentian per arah; arah Baturaja–Tanjungkarang juga berhenti di Kalibalangan.
- Tarif flat PSO **Rp30.000** (`SMB-KA-KUALA-STABAS`); jadwal 2025 menyebut Rp29.000.
- Jendela `06:30–19:40`, headway **420 menit** (asumsi).

### KA Bukit Serelo (`BSR`)

- **Kertapati–Lubuk Linggau, dua arah.** S9 Kertapati 09:00–15:40; S10 Lubuk Linggau 10:15–16:55.
- 13 perhentian per arah; arah Lubuk Linggau–Kertapati juga berhenti di Saung Naga, Sukaraja, dan Gunung Megang.
- Tarif flat PSO **Rp32.000** (`SMB-KA-BUKIT-SERELO`).
- Jendela `09:00–16:55`, headway **720 menit** (asumsi).

### Feri Merak–Bakauheni (`FERI-MB`)

- **Pelabuhan Merak–Dermaga 2 Bakauheni, dua arah**, panjang lintasan **27,36 km**.
- Operasional 24 jam dengan headway dan durasi **60/120 menit** yang merupakan estimasi, bukan jadwal ASDP terbit.
- Tarif acuan pejalan kaki dewasa **Rp22.700** (`ASDP-MERAK-BAKAUHENI`, estimasi; cek Ferizy).

### DAMRI Bakauheni–Tanjung Karang (`DM-BKH`)

- **Terminal Pelabuhan Bakauheni–Pool DAMRI Tanjung Karang, dua arah**, **75,01 km**.
- Jendela `05:00–21:00`, headway **60 menit** dan durasi **150 menit** (estimasi).
- Tarif flat **Rp70.000** arah Bakauheni (`DAMRI-BAKAUHENI-TANJUNGKARANG`); halaman DAMRI yang sama mencantumkan Rp55.000 arah balik.

## Stasiun KA (40)

Koordinat berasal dari node/way OpenStreetMap; jarak segmen dihitung Haversine/`ST_DistanceSphere` dan disimpan pada `route_stops`.

| Kode | Nama | Latitude | Longitude |
| --- | --- | ---: | ---: |
| TNK | Tanjungkarang | -5.4088201 | 105.2600972 |
| LAR | Labuan Ratu | -5.3724545 | 105.2523267 |
| RJS | Rejosari | -5.2940655 | 105.1878162 |
| TGI | Tegineneng | -5.2022884 | 105.1720813 |
| BKI | Bekri | -5.0726360 | 105.1362092 |
| HJP | Haji Pemanggilan | -5.0020928 | 105.1069072 |
| SLS | Sulusuban | -4.9457451 | 105.0829472 |
| KB | Kotabumi | -4.8218118 | 104.8812569 |
| KAG | Kalibalangan | -4.8665025 | 104.9727132 |
| KTP | Ketapang | -4.7173879 | 104.7986548 |
| NRR | Negara Ratu | -4.6568112 | 104.7376573 |
| TLY | Tulung Buyut | -4.6260349 | 104.6652045 |
| NGN | Negeri Agung | -4.5718744 | 104.6062258 |
| BBU | Blambangan Umpu | -4.4981168 | 104.5202829 |
| GHM | Giham | -4.4204980 | 104.4939275 |
| WAY | Waytuba | -4.3777626 | 104.4089811 |
| MP | Martapura | -4.3163324 | 104.3465948 |
| BTA | Baturaja | -4.1272035 | 104.1618125 |
| LBT | Lubuk Batang | -4.0577358 | 104.2174240 |
| PNW | Peninjawan | -3.8796600 | 104.3764639 |
| MET | Metur | -3.7906900 | 104.3450075 |
| PGG | Pagergunung | -3.6874377 | 104.3171814 |
| PBM | Prabumulih | -3.4329772 | 104.2410568 |
| PYK | Payakabung | -3.1994005 | 104.6049810 |
| SIG | Simpang | -3.1047100 | 104.6992693 |
| KAS | Kramasan | -3.0486792 | 104.7379138 |
| KPT | Kertapati | -3.0169256 | 104.7511497 |
| BIB | Blimbing Pendopo | -3.4431835 | 103.9757634 |
| PNG | Penanggiran | -3.4818665 | 103.8130512 |
| ME | Muara Enim | -3.6524700 | 103.7760932 |
| MLI | Muara Lawai | -3.6571946 | 103.7328252 |
| LT | Lahat | -3.7894725 | 103.5372128 |
| BGM | Bunga Mas | -3.7032802 | 103.3681318 |
| TI | Tebing Tinggi | -3.5846484 | 103.0813923 |
| MSL | Muara Saling | -3.4326810 | 103.0414131 |
| KOP | Kota Padang | -3.4259904 | 102.9670236 |
| LLG | Lubuk Linggau | -3.2934341 | 102.8643449 |
| SNA | Saung Naga | -3.6260453 | 103.1893600 |
| SUA | Sukaraja | -3.6634136 | 103.2720641 |
| GNM | Gunung Megang | -3.4540711 | 103.8667362 |

Blimbing Pendopo dan Gunung Megang memakai titik tengah `way` OSM karena tidak tersedia node stasiun. Tanjungrambang sengaja dikecualikan dari daftar nama stasiun pada sumber GAPEKA sehingga tidak dimuat.

## Transfer PostGIS

| Dari | Ke | Jarak | Catatan |
| --- | --- | ---: | --- |
| `jkt:ka:LM11` (Stasiun Merak) | `sumbagsel:ferry:531146156` (Pelabuhan Merak) | **106 m** | Transfer internal `jabodetabek` |
| `sumbagsel:ferry:542826366` (Dermaga 2 Bakauheni) | `sumbagsel:damri:14136699501` (Terminal Pelabuhan Bakauheni) | **406 m** | Feri ↔ DAMRI |
| `sumbagsel:damri:154318847` (Pool DAMRI Tanjung Karang) | `sumbagsel:ka:TNK` (Stasiun Tanjungkarang) | **203 m** | DAMRI ↔ KA |

Semua pasangan diperiksa `ST_DWithin` ≤450 m sebelum dimasukkan. Karena Pelabuhan Merak tercatat di `jabodetabek`, transfer LM11–Merak dihitung sebagai transfer internal Jabodetabek, bukan lintas wilayah.

## Shape rel (Batch 5)

| Rute | Relasi OSM | Vertex asli → disederhanakan |
| --- | --- | ---: |
| Rajabasa arah 0 | [20973793](https://www.openstreetmap.org/relation/20973793) | 3.596 → 883 |
| Rajabasa arah 1 | [20973794](https://www.openstreetmap.org/relation/20973794) | 3.607 → 880 |
| Kuala Stabas arah 0 | [21706439](https://www.openstreetmap.org/relation/21706439) | 2.242 → 555 |
| Kuala Stabas arah 1 | [21706440](https://www.openstreetmap.org/relation/21706440) | 2.268 → 555 |
| Bukit Serelo arah 0 | [20973799](https://www.openstreetmap.org/relation/20973799) | 3.059 → 837 |
| Bukit Serelo arah 1 | [20973800](https://www.openstreetmap.org/relation/20973800) | 3.043 → 832 |

Geometri disederhanakan Douglas–Peucker 8 m dan lolos validasi generator terhadap seluruh halte `route_stops`: jarak halte dan kedua ujung ≤250 m serta proyeksi tidak mundur.

## Batasan

- **Jadwal per perjalanan belum dimodelkan.** Ketiga KA memakai `route_service_windows` dengan `is_assumed = TRUE`; headway 720/420 menit adalah indikator frekuensi, bukan jadwal resmi. Keberangkatan aktual mengikuti GAPEKA dan dapat berubah.
- **Tarif feri dan DAMRI adalah estimasi.** ASDP memiliki dua angka terbit (Rp22.700 dan Rp23.400); DAMRI mencantumkan arah balik lebih murah. Aplikasi memakai satu tarif flat per arah dan menandai `fare_estimated: true`.
- **Feri tanpa shape.** Tidak ada relasi OSM lintasan feri yang tervalidasi; garis leg memakai penghubung titik pelabuhan.
- **Sebagian stasiun hanya satu arah.** Martapura, Lubuk Batang, Giham, Simpang, Kramasan, Kalibalangan, Saung Naga, Sukaraja, dan Gunung Megang tidak muncul di kedua arah, sesuai GAPEKA.
- **Wilayah administratif Merak.** Titik Pelabuhan Merak berada di `jabodetabek`, sehingga agregat perhentian `sumbagsel` (43) tidak termasuk titik tersebut walaupun rutenya berprefiks `sumbagsel:`.
- **Data Cagar.** Migrasi 045 idempoten (`ON CONFLICT`), aman dijalankan ulang; `route_shapes` memakai `ON CONFLICT (route_id, direction_id)`.
