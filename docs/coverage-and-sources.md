# Cakupan Jaringan dan Sumber Data

Jaringan setelah migrasi `001`–`094` (31 Desember 2026): **31 wilayah aktif**, **226 rute aktif**, **3.676 perhentian aktif**, **1.789 transfer**, **31 moda**, **164 route shapes**, dan **220 jendela layanan** (cakupan bersifat parsial/terbatas di sejumlah wilayah luar Jawa; jadwal dan tarif estimasi ditandai eksplisit di API/UI; mendukung zona waktu WIB, WITA, dan WIT). Tiga grup konektivitas aktif terpisah: Jawa–Madura–Bali–Sumbagsel–Jambi–Lombok–Sumbawa, Aceh–Sumut–Riau, dan Kalbar–Kalteng–Kalsel–Kaltim; wilayah lain termasuk Maluku Utara, Maluku, Sorong–Raja Ampat, Teluk Cenderawasih, Kepulauan Riau, dan Bangka Belitung tetap terisolasi sesuai edge transportasi terverifikasi.

| Wilayah | Rute | Perhentian | Transfer internal |
| --- | ---: | ---: | ---: |
| Jabodetabek | 70 | 1.014 | 787 |
| Bandung Raya | 36 | 758 | 345 |
| Yogyakarta–Solo | 20 | 696 | 210 |
| Semarang Raya | 10 | 449 | 134 |
| Surabaya Raya / Jawa Timur | 16 | 195 | 21 |
| Bali / Sarbagita | 8 | 299 | 201 |
| Sumatera Bagian Selatan | 7 | 58 | 2 |
| Jambi | 1 | 1 | 0 |
| Sumatera Barat | 5 | 22 | 2 |
| Riau / Pekanbaru | 1 | 28 | 0 |
| Sumatera Utara | 9 | 37 | 4 |
| Aceh | 3 | 10 | 0 |
| Kalimantan Barat | 3 | 3 | 0 |
| Kalimantan Tengah | 3 | 3 | 0 |
| Kalimantan Timur | 6 | 25 | 0 |
| Kalimantan Selatan | 4 | 10 | 5 |
| Kalimantan Utara | 1 | 2 | 0 |
| Sulawesi Selatan | 8 | 26 | 6 |
| Sulawesi Utara | 2 | 9 | 0 |
| Sulawesi Tengah | 2 | 4 | 0 |
| Sulawesi Tenggara | 0 | 4 | 0 |
| Lombok | 2 | 5 | 0 |
| Sumbawa | 0 | 1 | 0 |
| Timor & Kupang (incl. Rote) | 1 | 2 | 0 |
| Maluku Utara | 2 | 3 | 0 |
| Maluku | 1 | 2 | 0 |
| Sorong–Raja Ampat | 1 | 2 | 0 |
| Teluk Cenderawasih | 1 | 3 | 0 |
| Madura | 1 | 1 | 0 |
| Kepulauan Riau | 1 | 2 | 0 |
| Bangka Belitung | 1 | 2 | 0 |
| Lintas wilayah | — | — | 72 |
| **Total** | **226** | **3.676** | **1.789** |

[Migrasi 094](../db/migrations/094_complete_java_rail_transfers.sql) melengkapi tiga transfer lintas wilayah di Klaten dan Yogyakarta (bukti di [dokumen sumber GAPEKA gelombang 2](../data/java_intercity_batch2_2026_sources.md)); enam usulan KA antarkota Jawa pada dokumen tersebut masih ditunda hingga kalender operasi dan hak naik-turun terverifikasi.

Transfer internal dan lintas wilayah dihitung dari titik asal dan tujuan aktif. Jabodetabek + Bandung Raya memiliki 1.155 transfer bila 10 transfer antara keduanya ikut dihitung.

## Rincian Cakupan per Wilayah

Ringkasan angka di atas mencerminkan database setelah migrasi `088`. Rincian historis per migrasi di bawah mempertahankan konteks sumber dan keterbatasan masing-masing dataset. Sebelas titik inventaris terisolasi memiliki dokumentasi/pemberitahuan layanan; tidak ada titik aktif terisolasi tanpa penjelasan.

### 1. Jabodetabek – Jawa Barat (`jabodetabek` + `bandung_raya`) — 106 rute, 1.772 perhentian, 1.155 transfer

- **KRL Commuter Line & KA Bandara (`mode: krl`) — 8 rute, 85 stasiun:**
  - KRL Bogor Line (`B`, Jakarta Kota – Bogor) + Cabang Nambo (`B`, Jakarta Kota – Nambo)
  - KRL Cikarang Line (`C`, Cikarang – Kampung Bandan via Manggarai & via Pasar Senen)
  - KRL Rangkasbitung Line (`R`, Tanah Abang – Rangkasbitung, termasuk Stasiun Jatake)
  - KRL Tangerang Line (`T`, Duri – Tangerang)
  - KRL Tanjung Priok / Pink Line (`TP`, Jakarta Kota – Tanjung Priok, termasuk Stasiun JIS satu arah barat)
  - KA Bandara Soekarno-Hatta / Basoetta (`A`, Manggarai – Bandara Soekarno-Hatta, pola reguler 6 stasiun)
- **TransJakarta (`mode: transjakarta`) — 32 rute, 528 halte:**
  - **31 rute & 519 halte** dari seed GTFS (`db/seeds/tj_gtfs_seed.sql`, cakupan sebagian BRT/lintas BRT)
  - **1 rute & 9 halte baru** TransJabodetabek `P11` (Bogor – Blok M) dari migrasi `003`
- **MRT Jakarta (`mode: mrt`) — 1 rute, 13 stasiun:**
  - Jalur Utara–Selatan Fase 1 (`M`, Lebak Bulus Grab – Bundaran HI Bank DKI)
- **LRT (`mode: lrt`) — 3 rute, 27 stasiun:**
  - LRT Jabodebek Cibubur Line (`CB`, Dukuh Atas – Harjamukti, 12 stasiun) & Bekasi Line (`BK`, Dukuh Atas – Jatimulya, 14 stasiun; berbagi 8 stasiun trunk Dukuh Atas – Cawang, total 18 stasiun unik)
  - LRT Jakarta (`LJ`, Pegangsaan Dua – Velodrome, 6 stasiun Fase 1A; routing dan transfer Fase 1B ditunda oleh 060 karena operasi komersial belum terverifikasi)
- **Bus Bodetabek (`mode: bus_bodetabek`) — 12 rute, 317 perhentian (6 operator terpisah, non-JakLingko):**
  - **Bus Tayo / Trans Tangerang Ayo (`TY-K1`–`TY-K4`):** 4 koridor, 100 halte, Rp2.000 (`05:00–19:00 WIB`), terhubung ke KRL Batu Ceper, Tanah Tinggi, Tangerang, & TJ CBD Ciledug
  - **BisKita Trans Depok (`TD-K1`):** Terminal Depok – LRT Harjamukti, 45 halte, Rp0 per Des 2026 *(rencana Rp6.000 mulai Jan 2027)*, terhubung ke KRL Depok Baru, LRT Harjamukti, & TJ Buperta Cibubur
  - **BisKita Trans Bekasi Patriot (`BK-K1`):** Summarecon Bekasi – Pasar Alam Vida, 50 halte, Rp6.000, terhubung ke LRT Bekasi Barat
  - **Trans Beken / Trans Bekasi Keren (`TB-K1`):** Terminal Bekasi – Harapan Indah, 22 perhentian (20 halte unik baru + 2 berbagi titik dengan `BK-K1`), Rp4.500, terhubung ke KRL Kranji, Bekasi, Bekasi Timur, LRT Jatimulya, & LRT Bekasi Barat
  - **BisKita Trans Wibawa Mukti (`WB-K1`, Kab. Bekasi):** Stasiun Cikarang – LRT Jatimulya, 51 halte unik, Rp4.300 (`05:00–21:00 WIB`)
  - **BisKita Trans Pakuan Bogor (`TP-K1`, `TP-K2`, `TP-K5`, `TP-K6`):** 4 koridor (Bubulak–Cidangiang, Bubulak–Ciawi via SSA Kebun Raya, Ciparigi–Stasiun Bogor, Parung Banteng–Stasiun Bogor), 51 halte unik, Rp4.000 *(rencana Rp5.000 Jan 2027)*, terhubung ke KRL Stasiun Bogor & TJ P11 Botani Square

#### Jawa Barat, Banten, dan Koridor Penghubung Lintas Pulau Jawa

- **KA Lokal Jabodetabek (`jabodetabek`) — 4 rute, 40 stasiun:** Merak `LM` (`11` stasiun, Rp3.000), Pangrango `PG` Bogor–Sukabumi (`10`, mulai Rp45.000), Siliwangi `SL` Sukabumi–Cianjur–Cipatat (`9`, tarif 3 zona Rp2.000/Rp3.000/Rp5.000), dan Walahar `LW` Cikarang–Purwakarta (`10`, Rp4.000).
- **KA Lokal Bandung Raya, Jawa Barat & Lintas Jawa (`bandung_raya`) — 7 rute, 77 stasiun:**
  - **Commuter Line Bandung Raya (`B`)** Padalarang–Cicalengka (`13` stasiun aktif + Andir *pass-through*, Rp5.000), **Garut (`CG`/`GR`)** Purwakarta–Padalarang (`10`, Rp8.000) & Cicalengka–Cibatu–Garut (`9`, Rp6.000), **KA Gunungjati / Cakrabuana (`GJ`)** Gambir–Cirebon (`7`, mulai Rp150.000), serta **KA Pangandaran (`PN`)** Bandung–Tasikmalaya–Banjar (`8`, mulai Rp100.000).
  - **KA Lodaya (`LD`, Bandung ↔ Solo Balapan via Banjar–Kroya–Kutoarjo–Yogyakarta):** `16` stasiun, ~475 mnt (~7j 55m), tarif acuan `JAVA-KA-LODAYA` mulai **Rp270.000** (`fare_estimated: true`, Access by KAI).
  - **KA Fajar Utama Solo (`FU`, Pasar Senen ↔ Solo Balapan via Cirebon–Purwokerto–Kroya–Yogyakarta):** `14` stasiun, ~465 mnt (~7j 45m), tarif acuan Ekonomi `JAVA-KA-FAJAR-UTAMA` mulai **Rp370.000** (`fare_estimated: true`, Access by KAI).
- **Whoosh + KA Feeder (`mode: whoosh`) — 3 rute teknis lintas region (`1` Jabodetabek + `2` Bandung Raya), 7 perhentian:** Halim–Karawang–Padalarang–Tegalluar + KA Feeder Padalarang–Cimahi–Bandung (`Rp0` gratis pemegang tiket Whoosh); operasional `06:00–21:00 WIB`, tarif dinamis Premium Economy Rp125.000–Rp250.000.
- **Metro Jabar Trans (`mode: mjt`) — 8 rute, 396 halte:** K1–K6 + Feeder `FD1` & `FD2`; tarif umum Rp4.900 dengan integrasi gratis 120 menit (`Rp0`) antar-MJT.
- **Trans Metro Bandung (`mode: tmb`) — 5 rute (`TMB-K1`–`TMB-K5`), 223 halte unik OSM:** tarif resmi Rp3.000 non-tunai QRIS / Rp4.000 tunai (`05:30–17:30 WIB`, non-JakLingko & tidak termasuk integrasi gratis 120 menit MJT).
- **BRT Trans Cirebon (`mode: trans_cirebon`) — 1 rute (`TC-K2`), 44 halte** (tarif flat Rp5.000).
- **DAMRI Bandara Kertajati & Regional Jawa Barat (`mode: damri`) — 6 rute, 8 terminal/perhentian:** 4 rute BIJB Kertajati (`DM-BDG`, `DM-CRB`, `DM-KNG`, `DM-IDM`) + 2 rute regional Jawa Barat (`DM-PND` Stasiun Banjar–Terminal Pangandaran Rp80.000 & `DM-SMD` Leuwipanjang Bandung–Ciakar Sumedang via Tol Cisumdawu Rp40.000).

### 2. Yogyakarta–Solo (`diy_solo`) — 20 rute, 696 perhentian, 210 transfer dalam wilayah

- **KRL Commuter Line Yogyakarta–Palur (`mode: krl_diy`) — 1 rute, 13 stasiun**, tarif flat Rp8.000 (`04:55–22:55 WIB`).
- **KA Bandara YIA (`mode: ka_yia`) — 1 rute, 3 stasiun** *(Yogyakarta – Wates – Bandara YIA)*, tarif reguler Rp20.000 (`04:20–21:30 WIB`).
- **Trans Jogja (`mode: trans_jogja`) — 10 koridor utama (`1A`, `1B`, `2A`, `2B`, `3A`, `3B`, `4A`, `4B`, `8`, `10`), 298 halte unik**, tarif flat non-tunai Rp2.700 (`05:30–20:30 WIB`).
- **Batik Solo Trans (`mode: batik_solo_trans`) — 5 koridor (`BST-K1`–`K5`), 357 halte unik OSM**, tarif umum Rp3.700 cashless (`05:00–21:00 WIB`), terhubung ke Solo Balapan, Purwosari, Solo Jebres, & Palur.

Migrasi `036` menambahkan Prameks hingga Kebumen, Batara Kresna hingga Wonogiri, BIAS hingga Caruban, serta Kedung Sepur Weleri–Ngrombo di Semarang Raya. [Sumber jadwal, koordinat, dan tarif](../data/java_local_rail_2026_sources.md)

### 3. Surabaya Raya / Jawa Timur (`surabaya_raya`) — 16 rute, 195 perhentian, 21 transfer dalam wilayah

- **KA Sancaka (`SC`, `mode: ka_lokal`) — 8 stasiun**, Yogyakarta – Klaten – Solo Balapan – Madiun – Nganjuk – Jombang – Mojokerto – Surabaya Gubeng, ~279,7 km / ~240 mnt, tarif acuan Ekonomi mulai Rp220.000 (`fare_estimated: true`).
- **KA Ambarawa Ekspres (`AE`, `mode: ka_lokal`) — 10 stasiun**, Semarang Poncol – Semarang Tawang – Ngrombo – Kradenan – Randublatung – Cepu – Bojonegoro – Babat – Lamongan – Surabaya Pasarturi, ~264,3 km / ~265 mnt, tarif acuan Ekonomi mulai Rp100.000; jendela layanan ditandai asumsi.
- **Commuter Line Penataran (`PN`, `mode: ka_lokal`) — 10 stasiun**, Surabaya Kota – Surabaya Gubeng – Wonokromo – Waru – Sidoarjo – Porong – Bangil – Lawang – Singosari – Malang, ~89,5 km / ~185 mnt, tarif PSO jarak Rp10.000 sampai 47 km + Rp2.000/48 km (maks Rp30.000).
- **KA Probowangi (`PW`, `mode: ka_lokal`) — 15 stasiun**, Surabaya Gubeng – Sidoarjo – Bangil – Pasuruan – Probolinggo – Lumajang (eks-Klakah) – Tanggul – Rambipuji – Jember – Kalisat – Kalibaru – Kalisetail – Rogojampi – Banyuwangi Kota – Ketapang, ~270,8 km / ~398 mnt, tarif acuan penuh Rp56.000.
- **Commuter Line Jenggala (`JG`, `mode: ka_lokal`) — 4 perhentian**, Surabaya Pasarturi – Surabaya Gubeng – Wonokromo – Mojokerto, ~46 km / ~84 mnt, tarif flat Rp5.000. Surabaya Kota hanya dilintasi (`Pos Surabaya Kota ls`), bukan perhentian.
- **Suroboyo Bus (`SB-R1`)** melayani segmen Purabaya ↔ Rajawali dengan 46 halte OSM. Tarif umum Rp5.000.
- **Trans Jatim reguler (`TJ-K1`–`TJ-K3`)** memiliki 55 halte OSM dengan satu arah terpetakan per koridor. Tarif umum Rp5.000. Rincian arah dan cakupan tersedia di [sumber data bus Surabaya Raya](../data/surabaya_bus_sources.md).
- **GAPEKA 2026:** Dhoho beroperasi satu arah di koridor Surabaya → Kertosono → Kediri → Tulungagung → Blitar → Malang. Supas, Blorasura, dan Pandanwangi dimuat dengan pemberhentian per nomor KA. [Cakupan dan batasan](../data/java_local_rail_2026_sources.md)
- **Konektivitas:** migrasi `035` menambah 5 tautan rel–bus (maks. 450 m) dan 3 tautan bus–bus (maks. 300 m). Jaringan rel memiliki 11 transfer internal `0 m` di Surabaya Gubeng, Surabaya Pasarturi, Wonokromo, Mojokerto, Sidoarjo, & Bangil; 11 transfer lintas region ke Yogyakarta, Solo Balapan, Semarang Poncol, & Semarang Tawang.

### 4. Semarang Raya (`semarang_raya`) — 10 rute, 449 perhentian, 134 transfer internal

- Rel Jawa Tengah meliputi Joglosemarkerto, Kaligung, Kedung Sepur Weleri–Ngrombo, dan layanan lintas wilayah yang berhenti di Semarang. Rincian stasiun dan keterbatasan jadwal ada di [sumber rel Jateng](../data/jateng_rail_sources.md) dan [sumber rel lokal 2026](../data/java_local_rail_2026_sources.md).
- Bus yang terpetakan meliputi Trans Semarang, Trans Jateng, serta Trans Banyumas. Cakupan halte dan koridor yang belum tersedia di OSM dicatat di [sumber bus Semarang](../data/semarang_bus_sources.md) dan [sumber Trans Banyumas](../data/solo_banyumas_bus_sources.md).

### 5. Bali / Sarbagita (`bali`) — 7 rute, 298 perhentian, 201 transfer internal

Trans Metro Dewata K1–K5 dan Trans Sarbagita TS1 menggunakan 294 baris halte dari 271 node fisik OSM. Bus Gilimanuk–Mengwi–Ubung menambah 3 titik, sementara Pelabuhan Gilimanuk menambah satu titik. TMD bertarif umum Rp4.400 dengan integrasi gratis 180 menit; TS1 saat ini Rp0 selama program Dishub Bali dengan wajib tap kartu. Feri Ketapang–Gilimanuk memiliki dua arah shape OSM, terhubung ke Stasiun Ketapang (385 m) dan bus Gilimanuk (246 m). Jadwal dan tarif feri/bus adalah estimasi. Waktu Bali memakai WITA (`Asia/Makassar`). [Sumber Bali](../data/bali_transit_sources.md) dan [feri/bus](../data/java_bali_ferry_sources.md).

### 6. Sumatera Bagian Selatan (`sumbagsel`) — 6 rute, 56 perhentian, 2 transfer internal

- **KA PSO Divre III/IV (`mode: ka_lokal`) — 3 rute, 40 stasiun:** Ekspres Rajabasa `RAJ` Kertapati–Tanjungkarang (S7/S8, Rp32.000), Kuala Stabas `KSB` Tanjungkarang–Baturaja (S4–S6, Rp30.000), dan Bukit Serelo `BSR` Kertapati–Lubuk Linggau (S9/S10, Rp32.000) mengikuti GAPEKA 2026. Tanjungrambang sengaja dikecualikan dari daftar nama stasiun sumber.
- **Feri Merak–Bakauheni (`mode: kapal_feri`) — 1 rute, 2 pelabuhan:** Pelabuhan Merak (titik administratif `jabodetabek`) ke Dermaga 2 Bakauheni, 27,36 km, tarif acuan pejalan kaki ASDP Rp22.700 (estimasi; Rp23.400 pada siaran pers 2024). Lintasan 24 jam; durasi 120 menit dan headway 60 menit adalah estimasi.
- **DAMRI Bakauheni–Tanjung Karang (`mode: damri`) — 1 rute, 2 terminal:** Terminal Pelabuhan Bakauheni ke Pool DAMRI Tanjung Karang, 75,01 km, tarif flat Rp70.000 arah Bakauheni (Rp55.000 arah balik), estimasi.
- **LRT Sumatera Selatan (`mode: lrt`) — 1 rute, 13 stasiun:** DJKA ↔ Bandara SMB II dua arah, 18,60 km, 48 menit (estimasi 4 menit/segmen). Tarif Rp5.000 antar-stasiun non-bandara (`SMB-LRT-REG`) dan Rp10.000 bila naik/turun di bandara (`SMB-LRT-BANDARA`); operasional 05:05–20:43 WIB, headway 15–18 menit (asumsi). Dua arah memiliki shape OSM; tarif terisolasi pada region `sumbagsel` dan tidak memakai skema JakLingko/LRT Jabodebek. [Sumber dan batasan](../data/sumbagsel_urban_sources.md)
- **Konektivitas:** tiga transfer PostGIS ≤450 m menghubungkan `jkt:ka:LM11` ↔ Pelabuhan Merak (106 m), Dermaga 2 ↔ Terminal Bakauheni (406 m), dan Pool DAMRI ↔ Stasiun Tanjung Karang (203 m); `sumbagsel` masuk `CONNECTED_REGION_GROUPS`. Enam arah KA dan dua arah LRT memiliki shape rel; feri belum memiliki relasi shape OSM. Tidak ada transfer LRT–KA: Stasiun Kertapati berjarak 3.329 m dari stasiun LRT terdekat. Jadwal dan tarif memakai WIB. [Sumber dan batasan](../data/sumatra_sunda_strait_sources.md)

## Data dan Atribusi

Seluruh data jaringan, koordinat, jam operasional, dan aturan tarif dicatat dengan URL dan tanggal verifikasi pada 33 dokumen `data/*_sources.md` berikut, ditambah seed dan lembar data awal (status verifikasi mayoritas **`partial`** karena jadwal/jarak/transit sebagian bersifat estimasi):

| Lini / Layanan | Ringkasan Sumber | Tanggal Verifikasi | Dokumen Sumber |
| --- | --- | --- | --- |
| **TransJakarta (seed dasar)** | GTFS TransJakarta via TUMI Data Hub (`gtfs-jakarta`); memuat sebagian jaringan (**31 rute**, **519 halte**) | April 2024 | [db/seeds/tj_gtfs_seed.sql](../db/seeds/tj_gtfs_seed.sql) |
| **TransJabodetabek P11 (Bogor – Blok M)** | GTFS resmi PT Transportasi Jakarta (`gtfs.transjakarta.co.id`, arsip `2026-11-20`) | 3 Desember 2026 | [data/p11_sources.md](../data/p11_sources.md) |
| **KRL Bogor Line (utama)** | Wikipedia (`KAI Commuter Bogor Line`) + koordinat OpenStreetMap Nominatim (`stasiun_bogor_line.xlsx`) | 2026 (seed awal) | [data/stasiun_bogor_line.xlsx](../data/stasiun_bogor_line.xlsx) |
| **KRL Bogor Cabang Nambo** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/nambo_branch_sources.md](../data/nambo_branch_sources.md) |
| **KRL Cikarang Line (Blue Line)** | KAI Commuter, Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/blue_line_sources.md](../data/blue_line_sources.md) |
| **KRL Rangkasbitung Line (Green Line)** | KAI Commuter (Gapeka 2026 & Stasiun Jatake), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/green_line_sources.md](../data/green_line_sources.md) |
| **KRL Tangerang Line (Brown Line)** | KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/brown_line_sources.md](../data/brown_line_sources.md) |
| **KRL Tanjung Priok (Pink) & KA Bandara Basoetta** | KAI Commuter (Gapeka 2026, operasional JIS satu arah), Wikipedia ID/EN, OSM Nominatim & Wikidata P625 | 3 Desember 2026 | [data/pink_basoetta_sources.md](../data/pink_basoetta_sources.md) |
| **MRT Jakarta, LRT Jabodebek, & LRT Jakarta** | PT MRT Jakarta (Pergub DKI 34/2019), PT KAI LRT Jabodebek, PT LRT Jakarta (hanya Fase 1A untuk routing), DJKA, OSM & Wikidata P625 | 16 Desember 2026 | [data/mrt_lrt_sources.md](../data/mrt_lrt_sources.md) |
| **Jam Operasional & Headway per Periode (WIB)** | GTFS Resmi PT Transportasi Jakarta (20 Nov 2026, CC BY 4.0, per rute), PT MRT Jakarta, PT KAI / KAI Commuter (Gapeka 2026), PT LRT Jakarta | 5 Desember 2026 | [data/service_hours_sources.md](../data/service_hours_sources.md) |
| **Tarif Integrasi JakLingko (Jabodetabek)** | PT JakLingko Indonesia — FAQ Tarif Integrasi (`Rp2.500 + Rp250/km`, maks `Rp10.000`, jendela `180 mnt` tap-out pertama → terakhir; TJ BRT + MRT + LRT Jakarta) | 5 Desember 2026 | [data/jaklingko_fare_sources.md](../data/jaklingko_fare_sources.md) |
| **Aturan Tarif Transit TransJakarta** | PT Transjakarta (akun resmi X, balasan layanan pelanggan; BRT–BRT area berbayar gratis, keluar halte / non-BRT bayar ulang; status `partial`) | 6 Desember 2026 | [data/tj_transit_fare_sources.md](../data/tj_transit_fare_sources.md) |
| **Bandung Raya (KA Lokal & Metro Jabar Trans)** | KAI Commuter Wilayah 2 Bandung, Dishub Jabar / Metro Jabar Trans (`K1`–`K6`), & OpenStreetMap Overpass (ODbL 1.0) | 6 Desember 2026 | [data/bandung_raya_sources.md](../data/bandung_raya_sources.md) |
| **Yogyakarta–Solo (KRL DIY, KA YIA, & Trans Jogja)** | KAI Commuter (Gapeka Des 2026), KAI Bandara YIA, Dishub DIY (`dishub.jogjaprov.go.id/trans-jogja`), & OpenStreetMap (ODbL 1.0) | 6 Desember 2026 | [data/diy_solo_sources.md](../data/diy_solo_sources.md) |
| **Bus Bodetabek (Tangerang, Depok, Bekasi, Bogor)** | Pemkot/Dishub Tangerang (Bus Tayo K1–K4), Depok (BisKita K1), Bekasi (BisKita Patriot K1 & Trans Beken K1), Bogor (BisKita Trans Pakuan K1/K2/K5/K6), & OpenStreetMap Overpass/Nominatim (ODbL 1.0) | 6 Desember 2026 | [data/bodetabek_bus_sources.md](../data/bodetabek_bus_sources.md) |
| **KA Lokal Jabodetabek, Merak, Sukabumi, Siliwangi, Walahar** | KAI Commuter / PT KAI (Gapeka 2026) & OpenStreetMap | 7 Desember 2026 | [data/ka_lokal_jabodetabek_sources.md](../data/ka_lokal_jabodetabek_sources.md) |
| **Whoosh & KA Feeder** | PT KCIC & OpenStreetMap | 6 Desember 2026 | [data/whoosh_sources.md](../data/whoosh_sources.md) |
| **Pantura Cirebon, Priangan Timur, BRT Trans Cirebon** | Dishub Jawa Barat/Cirebon, operator layanan, & OpenStreetMap | 7 Desember 2026 | [data/jabar_pantura_priangan_sources.md](../data/jabar_pantura_priangan_sources.md) |
| **DAMRI BIJB Kertajati** | DAMRI, BIJB Kertajati, Dishub Jawa Barat, & OpenStreetMap | 7 Desember 2026 | [data/damri_kertajati_sources.md](../data/damri_kertajati_sources.md) |
| **DAMRI Regional Jabar (Pangandaran & Sumedang) & Trans Metro Bandung (`TMB-K1`–`K5`)** | Perum DAMRI (DAMRI Apps), Dishub Kota Bandung (UPT Angkutan / TMB, Rp3.000 QRIS non-MJT 120 mnt), & OpenStreetMap Overpass/Nominatim (ODbL 1.0) | 7 Desember 2026 | [data/jabar_expansion_sources.md](../data/jabar_expansion_sources.md) |
| **Penghubung Lintas Pulau Jawa (KA Lodaya `LD` & KA Fajar Utama Solo `FU`)** | PT KAI (Gapeka 2025 / Access by KAI; tarif acuan `LD` Rp270.000 & `FU` Rp370.000, `fare_estimated: true`) & OpenStreetMap Nominatim/Overpass (ODbL 1.0) | 7 Desember 2026 | [data/java_intercity_sources.md](../data/java_intercity_sources.md) |
| **Surabaya Raya / Jawa Timur (KA Sancaka `SC`, Ambarawa Ekspres `AE`, Penataran `PN`, Probowangi `PW`, Jenggala `JG`)** | PT KAI / KAI Commuter (GAPEKA 2026, jadwal & tarif PSO), Wikipedia ID/EN, & OpenStreetMap Nominatim/Overpass (ODbL 1.0) | 8 Desember 2026 | [data/jatim_rail_sources.md](../data/jatim_rail_sources.md) |
| **Suroboyo Bus dan Trans Jatim reguler (K1–K3)** | OpenStreetMap API v0.6 dan Overpass (ODbL 1.0), Pemkot Surabaya, Pemprov Jawa Timur | 8 Desember 2026 | [data/surabaya_bus_sources.md](../data/surabaya_bus_sources.md) |
| **Sebelas KA komersial lintas Jawa GAPEKA 2026** | KP-DJKA 116/2026, PT KAI, OpenStreetMap API v0.6 (ODbL 1.0) | 9 Desember 2026 | [data/java_executive_rail_2026_sources.md](../data/java_executive_rail_2026_sources.md) |
| **Bali — Trans Metro Dewata dan Trans Sarbagita (migrasi 042)** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/bali_transit_sources.md](../data/bali_transit_sources.md) |
| **Feri Ketapang–Gilimanuk dan bus Gilimanuk–Mengwi–Ubung (migrasi 044)** | OpenStreetMap API v0.6 (ODbL 1.0), ASDP, dan Sehati; tarif/jam estimasi | 10 Desember 2026 | [data/java_bali_ferry_sources.md](../data/java_bali_ferry_sources.md) |
| **Sumatera Bagian Selatan (migrasi 045)** | KAI/DJKA GAPEKA 2026, ASDP, DAMRI, & OpenStreetMap (ODbL 1.0); tarif feri/DAMRI estimasi | 10 Desember 2026 | [data/sumatra_sunda_strait_sources.md](../data/sumatra_sunda_strait_sources.md) |
| **Transit perkotaan Palembang — LRT Sumatera Selatan (migrasi 046)** | OpenStreetMap relation/9732461 & 9732463 (ODbL 1.0); tarif KAI Divre III/BPKARSS; jam & waktu tempuh estimasi | 10 Desember 2026 | [data/sumbagsel_urban_sources.md](../data/sumbagsel_urban_sources.md) |
| **Sumatera Utara dan Aceh (migrasi 048)** | KP-DJKA 117/2026 GAPEKA SUMBAGUT, Railink, Dishub Aceh, & OpenStreetMap API v0.6 (ODbL 1.0); tarif Sribilah estimasi | 10 Desember 2026 | [data/sumut_aceh_sources.md](../data/sumut_aceh_sources.md) |
| **Jembatan bus antarkota Sumatra — Aceh–Medan–Pekanbaru (migrasi 049)** | OpenStreetMap API v0.6 (ODbL 1.0); tarif operator estimasi dari pola pasar/redBus; transfer PostGIS ≤450/300 m | 11 Desember 2026 | [data/sumatra_intercity_bridge_sources.md](../data/sumatra_intercity_bridge_sources.md) |
| **Kalimantan Timur & Selatan — Bacitra, Trans Banjarbakula, DAMRI (migrasi 050)** | OpenStreetMap API v0.6 (ODbL 1.0), Nominatim, situs/berita resmi operator; tanpa route_shapes; DAMRI tarif estimasi | 11 Desember 2026 | [data/kalimantan_east_south_sources.md](../data/kalimantan_east_south_sources.md) |
| **Kalimantan Barat & Tengah — DAMRI antarkota (migrasi 051)** | Nominatim/OSM (ODbL 1.0), redBus/DAMRI; tanpa route_shapes; DAMRI tarif estimasi | 12 Desember 2026 | [data/kalimantan_west_central_sources.md](../data/kalimantan_west_central_sources.md) |
| **Sumber Data — Semarang Raya & Tulang Punggung Rel Jawa Tengah (KA Joglosemarkerto & KA Kaligung)** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/jateng_rail_sources.md](../data/jateng_rail_sources.md) |
| **Kereta lokal, komuter, dan bandara Jawa · GAPEKA 2026** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/java_local_rail_2026_sources.md](../data/java_local_rail_2026_sources.md) |
| **KA Ekonomi PSO lintas Jawa · GAPEKA 2026** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/java_pso_rail_2026_sources.md](../data/java_pso_rail_2026_sources.md) |
| **Geometri jalur peta — migrasi 039** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/route_shapes_sources.md](../data/route_shapes_sources.md) |
| **Sumber Data — Jaringan Bus Perkotaan & Aglomerasi Semarang Raya (Trans Semarang & BRT Trans Jateng)** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/semarang_bus_sources.md](../data/semarang_bus_sources.md) |
| **Sumber Data — Bus Perkotaan Solo & Purwokerto/Banyumas (Batik Solo Trans & Trans Banyumas)** | Rincian sumber, cakupan, dan batasan tersedia di dokumen terkait | Lihat dokumen | [data/solo_banyumas_bus_sources.md](../data/solo_banyumas_bus_sources.md) |

**Catatan & disclaimer:**
- **Cakupan TransJakarta & Bus Bodetabek bersifat sebagian:** TransJakarta mencakup **31 rute BRT** + **1 rute `P11`**, sedangkan Bus Bodetabek hanya memuat halte/koridor yang memiliki koordinat nyata di OSM (beberapa halte mikro & koridor yang belum di OSM dicatat jujur di [data/bodetabek_bus_sources.md](../data/bodetabek_bus_sources.md)).
- **Jam operasional vs jam tarif:** `route_service_windows` adalah satu-satunya sumber jam operasional routing (baris `is_assumed = TRUE` tidak memblokir rute, hanya menampilkan `"jam perkiraan"`), sedangkan `fares.active_hours` di `fare.service.js` hanya mengatur periode berlakunya aturan tarif.
- **Disclaimer estimasi:** seluruh tarif, jam operasional, dan durasi di aplikasi bersifat **estimasi** berdasarkan aturan tarif statis, jarak PostGIS/Haversine koordinat OSM, headway per periode, dan durasi rata-rata segmen; bukan jadwal atau penagihan resmi operator. Jadwal mengikuti pola hari kerja dan akhir pekan; jadwal khusus hari libur nasional belum dimodelkan dan dapat berbeda sesuai kebijakan operator.
- **Atribusi:** data GTFS TransJakarta bersumber dari **PT Transportasi Jakarta** dengan lisensi **CC BY 4.0** (`https://gtfs.transjakarta.co.id/files/file_gtfs.zip`) dan arsip dasar TUMI Data Hub (proyek portofolio non-komersial); peta & koordinat memanfaatkan **OpenStreetMap** (`© OpenStreetMap contributors`, ODbL 1.0) serta **Wikidata** (`P625`, CC0).

### Sumatera Barat dan Riau - migrasi 047

Sumbar (`sumbar`, WIB) memuat 20 stasiun dan empat rute/varian: Pariaman Ekspres Pauh Lima-Naras serta Padang-Naras, Minangkabau Ekspres Pulau Aie-BIM (tanpa berhenti Lubuk Buaya), dan Lembah Anai Padang-Kayutanam. Sebanyak 28 perjalanan memakai jadwal per-trip KP-DJKA 118/2026. Panggilan Berh/Sb tanpa angka jam ditandai estimasi; jam terminal tetap persis sumber. Tarif hanya pada pasangan terverifikasi, selainnya `fare_unavailable`.

Riau (`riau`, WIB) memuat TMP K1 satu arah Pandau - Ramayana STC: 27 halte, Rp4.000, mode `trans_metro_pekanbaru`. Delapan shape kereta dan satu bus berasal dari OSM. Sejak migrasi `049`, Riau terhubung ke Sumut/Aceh lewat bus Medan–Pekanbaru; Sumbar tetap di luar `CONNECTED_REGION_GROUPS` dan tidak memiliki transfer baru. Trans Padang, TMP balik K1, dan koridor TMP lainnya adalah coverage gap. [Inventaris, jadwal, tarif, dan batasan lengkap](../data/sumbar_riau_sources.md).

### Sumatera Utara dan Aceh - migrasi 048

Sumut (`sumut`, WIB) memuat 32 stasiun dan tujuh rute GAPEKA 2026: KA Bandara Kualanamu-Meden (mode `ka_bandara`, 24 perjalanan, Rp50.000), Sribilah Utama, Putri Deli, Siantar Ekspres, dua varian Sri Lelawangsa, dan Datuk Belambangan. Putri Deli memakai tarif pasangan Tanjungbalai/Kisaran-Meden Rp27.000 dengan relasi dekat Rp24.000; Sribilah Rp60.000 Ekonomi ditandai estimasi dengan rentang kelas di `pricing_details`; Datuk Belambangan belum bertarif sehingga `fare_unavailable`.

Aceh (`aceh`, WIB) memuat Cut Meutia Kutablang-Muara Satu: enam stasiun, delapan perjalanan fakultatif GAPEKA 2026, tarif Rp2.000. Satu perjalanan tanpa tabel rinci diturunkan dari perjalanan pasangannya dan ditandai estimasi; layanan sempat berhenti pascabanjir sehingga status sumber `partial`. Delapan rute memakai 16 shape (14 relasi OSM dan rantai 22 way Cut Meutia, celah 0 m). Sejak migrasi `049`, Aceh–Sumut–Riau terhubung dalam grup `CONNECTED_REGION_GROUPS` via bus antarkota; lihat [jembatan bus Sumatra](../data/sumatra_intercity_bridge_sources.md). Trans Koetaradja, Bus Listrik Medan, dan angkot adalah coverage gap. [Inventaris, jadwal, tarif, dan batasan lengkap](../data/sumut_aceh_sources.md).

### Jembatan bus antarkota Sumatra - migrasi 049

Migrasi `049` menambah dua koridor `bus_antarkota` tanpa `route_shapes` (Overpass tidak mengembalikan `route=bus` AKAP): Banda Aceh–Medan via Langsa (`aceh:bus:banda-aceh-medan`) dan Medan–Pekanbaru via Binjai (`sumut:bus:medan-pekanbaru`). Enam terminal OSM, 12 `route_stops` Haversine, dua jendela layanan (`is_assumed`), dua transfer PostGIS yang lolos ambang (Binjai 141 m rel↔bus; Sempati Star↔Medan–Banda Aceh 38 m bus↔bus), dan dua tarif `pricing_details.estimated: true`. Opsi B Padang ditunda: seluruh kandidat >450 m. [Sumber, jarak, dan celah lengkap](../data/sumatra_intercity_bridge_sources.md).

### Kalimantan Timur dan Kalimantan Selatan - migrasi 050

Kaltim (`kaltim`, WITA) memuat lima rute / 23 stop: koridor Bacitra K1 Semayang–Sepinggan, K2A Sepinggan–Samarinda Seberang via MT Haryono, dan K2B Sepinggan–Samarinda Seberang via Ahmad Yani (mode `bacitra`, tarif Rp4.500 jarak jauh / Rp2.000 jarak dekat, jendela integrasi 90 menit, efektif 6 Desember 2026), plus DAMRI IKN–Samarinda (Rp160.000) dan DAMRI Samarinda–Balikpapan (Rp310.000) dengan `pricing_details.estimated: true` dan `fare_estimated`. Kalsel (`kalsel`, WITA) memuat tiga rute / 7 stop: Trans Banjarbakula Banjarmasin–Banjarbaru–Martapura (`trans_banjarbakula`, Rp5.000, jendela integrasi 90 menit) dan dua DAMRI Banjarmasin–Batulicin / Banjarmasin–Sampit (Rp43.000, estimasi). Overpass Kalimantan tidak mengembalikan koridor → tanpa `route_shapes` dan **tanpa transfer** (kedua region terisolasi, di luar `CONNECTED_REGION_GROUPS`). Jam operasional memakai WITA (`regionTimeZone`); paritas mode penuh (CHECK, `TRANSIT_MODES`, `MODE_ORDER`, warna WCAG AA, label UI). [Inventaris, jadwal, tarif, gap OSM, dan batasan lengkap](../data/kalimantan_east_south_sources.md).

**Koreksi ketersediaan Kalimantan `061` (16 Desember 2026):** inventaris `kalsel:bbk:syamsudin-noor`, `kalsel:bbk:simpang-empat`, dan `kaltim:bacitra:melawai` diklasifikasikan **LIMITED**, tetap dapat dicari dan ditampilkan di nearby/peta, tetapi bukan titik boarding terverifikasi. Ketiganya sejak `050` tidak memiliki route-stop atau transfer. Koordinat dan atribusi lama dipertahankan tanpa mengklaim kesesuaian lokasi halte; routing dua arah kini menjelaskan keterbatasan melalui `routing_unavailable_reason` dengan `next_service_at: null`. Tidak ada rute, jadwal, tarif, atau transfer yang ditambahkan. Jumlah dataset tetap sama; migrasi menjadi 61. [Bukti resmi, tanggal, koordinat inventaris, dan batasan](../data/kalimantan_east_south_sources.md#koreksi-ketersediaan-061--16-desember-2026).

### Kalimantan Barat dan Kalimantan Tengah - migrasi 051

Kalbar (`kalbar`, WIB) dan Kalteng (`kalteng`, WIB) aktif dengan tiga rute DAMRI antarkota (mode `damri`, tanpa mode baru): Sei Ambawang ↔ Terminal Tipe A W.A. Gara (Rp725.000), W.A. Gara ↔ Sampit Patih Rumbih (Rp130.000), dan W.A. Gara ↔ Terminal KM 6 Banjarmasin (Rp195.000) — semua `pricing_details.estimated: true` dan `fare_estimated`, `valid_from` 10 Desember 2026. Empat terminal terverifikasi Nominatim/OSM; `kalsel:damri:km6` berbagi koordinat dengan `kalsel:bbk:km6` sehingga transfer ≤450 m (0 m) menghubungkan grup `['kalbar','kalteng','kalsel']` di `CONNECTED_REGION_GROUPS` (rute Palangka Raya–Banjarmasin melintasi WIB↔WITA). Kaltim tetap di luar grup. Tanpa `route_shapes` (Overpass tidak mengembalikan koridor). Coverage gap: Trans Pontianak (target Teman Bus BTS Mei 2027), Trans Palangka Raya, serta terminal Natai Suka (Pangkalan Bun) dan Kedamin (Putussibau) yang koordinatnya belum terverifikasi. [Inventaris, tarif, dan batasan lengkap](../data/kalimantan_west_central_sources.md).

### Sulawesi Selatan - migrasi 052, 053 & 054

Sulsel (`sulsel`, WITA `Asia/Makassar`) aktif sebagai wilayah ke-16 (terisolasi di luar `CONNECTED_REGION_GROUPS`) dengan 26 titik dan 8 rute:
- **Rel Perintis Trans-Sulawesi (`mode: ka_lokal`, migrasi 052):** 11 stasiun fisik terverifikasi OSM API v0.6, **KA Lontara** (`LNT`, Mandai ↔ Garongkong, 10 stasiun) dan **KA Andalan Celebes** (`ACL`, Mangilu ↔ Garongkong via Stasiun Labakkang, 7 stasiun). Tarif terverifikasi pasangan stasiun Rp5.000/Rp10.000 (`estimated: true`), pasangan lain `fare_unavailable`; jendela WITA `is_assumed = TRUE`; tanpa `route_shapes`. [Sumber rel](../data/sulsel_rail_sources.md).
- **Trans Sulsel (`mode: trans_sulsel`, migrasi 053):** moda ke-29 (`bus`), 11 halte simpul terverifikasi Nominatim/OSM, 4 koridor (K1 Panakkukang–Galesong, K2 Unhas–Bandara–Stasiun Mandai, K4 Cappa Bungayya–Pelabuhan Soekarno-Hatta, K5 Unhas Tamalanrea–Teknik Gowa), transfer rel↔bus `80 m` di Stasiun Mandai (`K2 ↔ KA Lontara`), tarif umum Rp4.600 non-tunai (`estimated: false`), jam `05:30–21:00 WITA` (`headway_minutes = 15`, `is_assumed = TRUE`), tanpa `route_shapes`. K3 ditunda. [Sumber Trans Sulsel](../data/sulsel_urban_sources.md).
- **DAMRI Bandara & Regional Sulsel (`mode: damri`, migrasi 054):** 4 terminal/halte terverifikasi Nominatim/OSM, 2 rute (`DM-BSH` Bandara Sultan Hasanuddin ↔ Pantai Losari Rp40.000 estimasi; `DM-PRE` Terminal Daya Makassar ↔ Terminal Induk Parepare Rp70.000 estimasi), transfer bus↔bus ke Trans Sulsel di Bandara (`60 m`) dan Pantai Losari (`80 m`); jadwal WITA `is_assumed = TRUE`; tanpa `route_shapes`. Sinjai, Tanjung Bira, Palopo, dan Toraja ditunda. [Sumber DAMRI Sulsel](../data/sulsel_damri_regional_sources.md).

### Sulawesi Utara - migrasi 055

Sulut (`sulut`, WITA `Asia/Makassar`) aktif sebagai wilayah ke-17 (terisolasi di luar `CONNECTED_REGION_GROUPS`) dengan moda ke-30 `trans_manado` (`bus`), 9 halte simpul terverifikasi Nominatim/OSM, dan 2 koridor BTS Trans Manado: `TM-K1` (Terminal Malalayang ↔ Terminal Kalimas, 3 simpul) dan `TM-K2` (Terminal Kalimas ↔ Bandara Sam Ratulangi, 7 simpul). K1 dan K2 berbagi halte fisik `Terminal Kalimas` dengan tarif acuan `Rp6.000` dan asumsi integrasi antarkoridor `90 menit` (estimasi; kebijakan pembayaran resmi belum terverifikasi); jam `05:00–21:00 WITA` (`headway_minutes = 15`, `is_assumed = TRUE`), tanpa `route_shapes`. DAMRI Bandara Sam Ratulangi (Tomohon/Bitung) ditunda. [Sumber Trans Manado](../data/sulut_transit_sources.md).

### Sulawesi Tengah - migrasi 056

Sulteng (`sulteng`, WITA `Asia/Makassar`) aktif sebagai wilayah ke-18 (terisolasi di luar `CONNECTED_REGION_GROUPS`) dengan moda ke-31 `trans_palu` (`bus`), 4 halte simpul terverifikasi Nominatim/OSM, dan 2 koridor BTS Trans Palu (PT Bagong Transport): `TP-K4A` (Terminal Tipo ↔ Taman GOR, 3 simpul) dan `TP-K4B` (Terminal Tipo ↔ Bandara Mutiara SIS Al-Jufrie, 3 simpul). K4A dan K4B berbagi halte fisik `Terminal Tipo` & `Palu Grand Mall`; tarif umum resmi `Rp5.000` non-tunai (tanpa asumsi integrasi antarkoridor); jam `05:30–18:40 WITA` (K4A) & `05:30–20:48 WITA` (K4B) (`headway_minutes = 20`, `is_assumed = TRUE`), tanpa `route_shapes`. DAMRI AKAP Makassar–Palu ditunda ke Phase 15.2G. [Sumber Trans Palu](../data/sulteng_transit_sources.md).

### Sulawesi Barat - Phase 15.2F ditunda

Sulbar belum diaktifkan. Publikasi BPTD 19 Agustus 2025 memuat lima kandidat DAMRI, termasuk layanan Pelabuhan Mamuju–Tipalayo yang bergantung keberangkatan kapal; jadwal balik, hari operasi lengkap, lokasi naik, durasi, dan validitas terkini belum memadai untuk routing. Layanan bandara Tampa Padang juga belum terverifikasi. Tidak ada region kosong, migrasi 058, atau konektivitas antardaerah baru; angka cakupan tetap 19 wilayah. [Bukti dan batasan Sulbar](../data/sulbar_transit_research.md).

### Gorontalo - Phase 15.2E ditunda

Gorontalo belum diaktifkan: layanan DAMRI bandara hanya memiliki bukti peluncuran historis 2014; lokasi naik, jadwal, durasi, dan tarif terkini belum terverifikasi. BRT Trans NKRI memiliki bukti resmi 2026 dan poster keberangkatan, tetapi inventaris halte per arah, titik naik, durasi, dan masa berlaku jadwal belum lengkap untuk routing. Tidak ada region kosong, migrasi 058, transfer, atau geometri buatan. Angka cakupan tetap 19 wilayah. [Bukti dan batasan Gorontalo](../data/gorontalo_transit_research.md).

### Sulawesi Tenggara - migrasi 057

Sultra (`sultra`, WITA) mempertahankan inventaris 4 pelabuhan OSM. Migrasi 058 menonaktifkan routing Torobulu?Tampo dan Amolengo?Labuan serta menghapus headway yang tidak didukung jadwal per arah. API memberi pemberitahuan jadwal belum terverifikasi tanpa keberangkatan berikutnya. Tidak ada ride edge aktif di antara pelabuhan; sumber geografis tetap terdaftar. [Catatan sumber historis](../data/sultra_transit_sources.md).

[Koreksi 15.2H.1, hitungan, dan utang teknis terpisah](../data/sulawesi_correctness_connectivity.md).


## Lombok & Konektivitas Bali–Lombok (Phase 15.3)

- **Wilayah baru**: `lombok` (`Lombok`, Nusa Tenggara, WITA `Asia/Makassar`), terhubung dengan `bali` melalui Feri ASDP Padangbai–Lembar (`CONNECTED_REGION_GROUPS` tulang punggung Jawa–Bali–Lombok).
- **Layanan diterima (`ACCEPTED`)**:
  - **Feri ASDP Padangbai–Lembar (`FERI-PL`, `kapal_feri`)**: PT ASDP Indonesia Ferry (via Ferizy), beroperasi 24 jam (headway asumsi ~120 mnt, durasi ~270 mnt, estimasi tarif pejalan kaki dewasa Rp65.000). Menghubungkan Pelabuhan Padangbai (`bali`, OSM `way/1089535625`) dan Pelabuhan Lembar (`lombok`, OSM `way/1575959229`).
- **Layanan terbatas (`LIMITED` — perhentian dapat dicari, routing ditunda)**:
  - **DAMRI Bandara Lombok–Mataram (`DM-BIZAM`, `damri`)**: 3 objek inventaris OSM (aerodrome BIZAM `way/404339178`, kantor Pool DAMRI `node/2690663226`, gedung Epicentrum `way/366649309`) tetap aktif untuk pencarian, namun bukan bukti koordinat titik naik penumpang. Routing tetap ditunda (`is_active = FALSE`); pola berjadwal Pool→bandara yang dipublikasikan operator belum melengkapi bukti titik naik, hari berlaku, dan durasi perjalanan.
- **Layanan ditunda (`DEFERRED`)**:
  - **Trans Mataram (Dishub Kota Mataram)**: layanan bus gratis Senin–Sabtu armada terbatas 16 kursi tanpa inventaris halte & jadwal lengkap.
  - **DAMRI Bandara Ngurah Rai–Padangbai–Amed**: hanya 1 trip/hari tidak terkonfirmasi pada jadwal resmi DAMRI 2026.
  - **DAMRI BIZAM–Senggigi / Mandalika / Bangsal**: jadwal KSPN fluktuatif menyesuaikan penerbangan tanpa jadwal tetap terverifikasi.
  - **Bus umum Lembar–Mataram**: katalog DAMRI menyebut Lembar pada lintasan Mandalika–BangkoBangko; titik naik, waktu panggilan di Lembar, izin perjalanan lokal dan tarif ruas pendek belum terverifikasi. Tidak dibuat koneksi feri–bus atau tautan jalan kaki buatan.
- **Sumber**: PT ASDP Indonesia Ferry (`asdp.id`, `ferizy.com`), Perum DAMRI (`damri.co.id`), Angkasa Pura BIZAM (`lombok-airport.co.id`), OpenStreetMap Nominatim (ODbL 1.0, diverifikasi 2026-12-16).

**Tindak lanjut Phase 15.5B (2026-12-17, dokumentasi saja):** Pool→BIZAM berstatus `PARTIAL`; arah balik, Epicentrum, Lembar–Mataram dan Mataram–Kayangan tetap `DEFERRED`. Halaman operator dan bandara belum dapat direkonsiliasi untuk tarif/jam produk Mataram yang sama; tidak ada aktivasi, migrasi `064`, perubahan koordinat, kalender, tarif, transfer, atau grup region. [Bukti operasional, geografis dan syarat aktivasi](../data/lombok_land_transport_research.md).

**Phase 15.5C — Sumbawa (2026-12-17, dokumentasi saja):** Kayangan–Poto Tano berstatus `PARTIAL`: ditemukan bukti operator mengenai operasi harian 24 jam, durasi sekitar dua jam dan tarif pejalan kaki historis, serta node dermaga penumpang dan dua relasi OSM per arah. Interval/keberangkatan terkini, penetapan dermaga dan tarif lengkap yang berlaku belum cukup terverifikasi; angka `interval` OSM bukan jadwal operator. Koridor darat belum lolos gate, termasuk konflik produk Empang/Labangka dan hak perjalanan lokal yang belum terbukti. Region `sumbawa` tidak diaktifkan, migrasi `064` tidak dibuat, dan tidak ada klaim koneksi Bali–Sumbawa tanpa Lembar–Kayangan. [Bukti, koordinat, batas arsitektur dan layanan ditunda](../data/sumbawa_transit_research.md).

**Phase 15.5D — Flores (2026-12-17, dokumentasi saja):** Sape–Labuan Bajo dan DAMRI Bandara Komodo berstatus `PARTIAL`; Labuan Bajo–Ruteng serta kandidat koridor lain tetap `DEFERRED`. Jadwal feri historis memiliki perbedaan hari operasi arah balik; jadwal terkini, penetapan dermaga dan tarif lengkap belum terverifikasi. Relasi OSM per arah tidak membuktikan waktu berlayar atau akses penumpang terkini. Tidak ada region baru, migrasi `064`, perubahan kalender, transfer, atau grup konektivitas; Sape tidak dipindahkan ke Flores dan tidak ada klaim perjalanan Bali/Lombok–Flores. [Bukti operasional, terminal, kalender dan syarat aktivasi](../data/flores_transit_research.md).

**Phase 15.5E — Sumba (2026-12-17, dokumentasi saja):** Sape–Waikelo, Labuan Bajo–Waingapu dan DAMRI Waingapu–Tabundung berstatus `PARTIAL`; kandidat lain tetap `DEFERRED`. Bukti pembukaan kembali dan inventaris operator belum menetapkan jadwal per arah terkini, akses boarding, durasi dan tarif lengkap. Node/relasi OSM bukan jadwal operasional. Tidak ada region baru, migrasi `064`, sumber aktif palsu, atau koneksi antarpulau buatan. Sape tetap milik Sumbawa; tidak ada klaim perjalanan lengkap Bali/Lombok/Flores–Sumba. [Bukti, koordinat kandidat dan syarat aktivasi](../data/sumba_transit_research.md).


**Phase 15.5E.1 — Pemulihan dataset:** Migrasi `064` mengaktifkan kembali hanya Pool Mataram→BIZAM: 12 keberangkatan katalog 04:00–15:00 WITA, harian menurut bukti operasi bandara/Pool, durasi ~40 menit dan tarif Rp35.000 estimasi. Arah balik/Epicentrum tetap ditunda. Total 204 rute aktif; 12 titik terisolasi terdokumentasi. Catatan penundaan 15.5B di atas adalah historis dan digantikan hanya untuk arah ini. Tidak ada region, transfer atau geometri jalan baru. [Sumber aktif dan batas ketidakpastian](../data/mataram_airport_recovery_sources.md).

## Remediasi Transfer Jabodetabek (Phase 15.4B — Migrasi 060)

- **Transfer dihapus**:
  - `krl:B26` (Stasiun Bogor) ↔ `tj:B08181P` (Botani Square): dihapus karena jarak jalan kaki `1.918 m` (`25 mnt`) melampaui batas wajar transfer rel↔bus `450 m`.
  - `bodetabek:td:node:11684382598` (Stasiun LRT Harjamukti 1) ↔ `tj:B00226P` (Buperta Cibubur): dihapus karena jarak `352 m` melampaui batas bus↔bus `300 m` tanpa fasilitas integrasi pejalan kaki khusus.
- **Pengecualian integrasi pejalan kaki terdokumentasi (dipertahankan)**:
  - `mrt:M12` (MRT Dukuh Atas BNI) ↔ `lrt:JB01` (LRT Jabodebek Dukuh Atas): `533 m` (`7,1 mnt`) melalui JPM Dukuh Atas (PT MITJ, `mitj.co.id`, diverifikasi `2026-12-16`).
  - Jarak `533 m` dan waktu `7,1 mnt` merupakan estimasi dataset, bukan pengukuran jalur resmi. [Laporan Tahunan MITJ 2023](https://mitj.co.id/wp-content/uploads/2024/08/Annual-Report-MITJ-2023.pdf) mendukung keberadaan JPM operasional; pengecualian hanya berlaku pada pasangan ini.
- **Fase 1B ditunda (persetujuan pengguna `2026-12-16`)**: operasi komersial dan akses LRT Manggarai–KRL belum terverifikasi. [DJKA, 30 Oktober 2026](https://djka.kemenhub.go.id/post/view?id=4069) membahas kesiapan dan izin, bukan konfirmasi pembukaan komersial. `LJ` dipangkas ke Pegangsaan Dua–Velodrome; `LJ07`, `LJ08`, `LJ11` tetap dapat dicari dengan pemberitahuan tidak tersedia untuk routing. Seluruh 11 transfer terkait dihapus, termasuk Manggarai–KRL `507 m`. Dua shape OSM dipotong pada Velodrome; tidak ada koordinat atau jalur baru.
- **Jumlah bersih**: penghapusan dua transfer semula menghasilkan `1.789` transfer global / `1.577` di lima region Jawa. Deferral Fase 1B menghapus 11 lagi: `1.778` global / `1.566` di lima region Jawa. Replay historis pada tes Bodetabek di-rollback agar hasil ini tidak tercemar oleh 019/026.


## Remediasi Integritas Graf DM-BJM (Phase 15.4D — Migrasi 062)

- **Layanan ditunda (`LIMITED`)**: `DM-BJM` (`kalsel:damri:banjarmasin`, DAMRI Batu Ampar–Banjarmasin) dinonaktifkan (`is_active = FALSE`, jendela layanan dihapus) karena melintasi `kaltim` dan `kalsel` yang berada pada grup konektivitas wilayah terpisah.
- **Inventaris tetap dapat dicari**: `kalsel:damri:gambut` (`DAMRI Gambut Barakat`) dipertahankan sebagai perhentian aktif dengan `routing_unavailable_reason` eksplisit (`next_service_at: null`), sementara `kaltim:bacitra:batu-ampar` tetap melayani rute Bacitra aktif.


## Timor & Kupang (Phase 15.5F — Migrasi 065)

- **Wilayah baru**: `timor` (`Timor & Kupang`, Nusa Tenggara, WITA `Asia/Makassar`, terisolasi).
- **Layanan aktif (`ESTIMATED`)**: **Express Bahari Kupang (Tenau) ↔ Rote (Ba'a)** (`EB-KPG`, `kapal_feri`, `2` terminal penumpang terverifikasi OSM `way/139219978` & `way/1577663055`, jadwal harian estimasi `09:00–11:15` WITA dan `12:00–14:15` WITA, tarif estimasi Rp187.000; rincian di `data/timor_kupang_sources.md`).
- **Layanan ditunda (`DEFERRED`)**: DAMRI Bandara El Tari, bemo/angkot perkotaan Kupang, DAMRI Trans-Timor (ALBN), dan ASDP Bolok–Pantai Baru.


## Konektivitas Lombok–Sumbawa (Phase 15.5G — Migrasi 066)

- **Wilayah baru**: `sumbawa` (`Sumbawa`, Nusa Tenggara, WITA `Asia/Makassar`, terhubung dengan `lombok` melalui `FERI-KP`).
- **Layanan aktif (`ESTIMATED`)**: **Feri ASDP Kayangan ↔ Poto Tano** (`FERI-KP`, `kapal_feri`, `2` pelabuhan feri terverifikasi OSM `way/323292116` & `way/611450663`, beroperasi 24 jam dengan headway asumsi ~90 mnt / interval 1–2 jam, durasi ~120 mnt, estimasi tarif pejalan kaki dewasa Rp18.800 via Ferizy; rincian di `data/sumbawa_ferry_sources.md`).
- **Batasan**: Tidak ada koneksi darat buatan antara Lembar/Mataram dan Kayangan; rute menerus Bali–Sumbawa belum tersedia.


## Ekspansi DAMRI Kalimantan Barat (Phase 15.6B — Migrasi 067)

- **Layanan aktif (`ESTIMATED`)**:
  - **DAMRI Pontianak (ALBN Sei Ambawang) → Singkawang (Singkawang Grand Mall)** (`DM-PNK-SKW`, `damri`, `kalbar`, arah pergi `08:00–12:00` WIB, ~`240 mnt`, tarif acuan estimasi `KALBAR-DAMRI-SINGKAWANG` Rp110.000 via migrasi `090`).
  - **DAMRI Pontianak (ALBN Sei Ambawang) ↔ Sintang (Sungai Durian)** (`DM-PNK-STG`, `damri`, `kalbar`, jadwal harian estimasi `08:00–16:00` WIB, ~`480 mnt`, tarif acuan estimasi `KALBAR-DAMRI-SINTANG` Rp160.000 via migrasi `090`).
- Berbagi simpul eksisting `kalbar:damri:ambawang` sehingga terhubung ke jaringan `kalbar`–`kalteng`–`kalsel` tanpa transfer buatan; rincian di `data/kalbar_damri_expansion_sources.md`.

### Kalimantan Tengah — Ekspansi DAMRI (Phase 15.6C, Migrasi 068; tarif estimasi Migrasi 090)
- **DAMRI Palangka Raya (Terminal W.A. Gara) ↔ Pangkalan Bun (Terminal Natai Suka)** (`DM-PR-PKB`, `damri`, `kalteng`, WIB `Asia/Jakarta`): 1 perhentian baru terverifikasi OSM (`kalteng:damri:pangkalan-bun`, `node/4763212489`, `-2.6740379, 111.6526669`), berbagi `kalteng:damri:wagara`. Jadwal estimasi harian (`service_days = 127`, `time_estimated = TRUE`): pergi `08:00` → `18:30` WIB (`630` menit / 10,5 jam), pulang `19:00` → `05:30+1` WIB (overnight). Tarif acuan estimasi `KALTENG-DAMRI-PKB` Rp220.000 (`fare_estimated: true`, terisolasi dari `KTG-DAMRI-SMP` & `KTG-DAMRI-BJM`). Sumber: `data/kalteng_damri_expansion_sources.md`.

### Kalimantan Selatan — DAMRI Bandara Syamsudin Noor (Phase 15.6D, Migrasi 069)
- **DAMRI Bandara Syamsudin Noor ↔ Terminal Gambut Barakat Km 17 ↔ Siring Km 0 Banjarmasin** (`DM-BDJ`, `damri`, `kalsel`, WITA `Asia/Makassar`): 2 perhentian baru (`kalsel:damri:syamsudin-noor`, `kalsel:damri:siring`), pemulihan sah `kalsel:damri:gambut`, 4 transfer 0 m same-hub (`Gambut Barakat` & `Siring Km 0`), batas jadwal harian WITA (`09:30` & `19:00` dari Bandara, `07:00` & `17:00` dari Siring, durasi ~`60` menit), tarif `KSL-DAMRI-BDJ` `Rp75.000` estimasi. `DM-BJM` tetap nonaktif dan `kalsel:bbk:syamsudin-noor` mempertahankan pemberitahuan tunda. Sumber: `data/kalsel_airport_damri_sources.md`.

### Kalimantan Timur — ASDP Feri Kariangau–Penajam (Phase 15.6E, Migrasi 070)
- **ASDP Feri Kariangau (Balikpapan) ↔ Penajam (Penajam Paser Utara)** (`FERI-KPN`, `kapal_feri`, `kaltim`, WITA `Asia/Makassar`): 2 pelabuhan terverifikasi OSM (`kaltim:feri:kariangau` `node/3255306668`, `kaltim:feri:penajam` `node/5828393010`), jendela layanan 24 jam harian (`00:00–24:00` WITA, estimasi headway `60` menit & penyeberangan `60` menit), tarif pejalan kaki dewasa `KALTIM-ASDP-KARIANGAU-PENAJAM` `Rp19.600` estimasi. Komponen feri lokal tanpa transfer buatan (`3,94 km` ke halte Bacitra terdekat). Sumber: `data/kaltim_ferry_sources.md`.

### Kalimantan Utara — Speedboat Reguler Tarakan–Tanjung Selor (Phase 15.6F, Migrasi 071)
- **Wilayah aktif ke-23 (`kaltara`, Kalimantan Utara, WITA `Asia/Makassar`)**: terisolasi dari grup wilayah lain.
- **Speedboat Reguler Tarakan (Pelabuhan Tengkayu I / SDF) ↔ Tanjung Selor (Pelabuhan Kayan II)** (`SB-TRK-TJS`, `kapal_feri`, `kaltara`): 2 pelabuhan terverifikasi OSM (`kaltara:speedboat:tengkayu-1` `node/6845898924`, `kaltara:speedboat:kayan-2` `way/1312946630`), jendela layanan harian `07:00–16:10` WITA (estimasi headway `30` menit, durasi ~`80` menit; tidak beroperasi malam hari), tarif `KALTARA-SPEEDBOAT-TRK-TJS` `Rp145.000` estimasi. Sumber: `data/kaltara_speedboat_sources.md`.

### Konektivitas Antarwilayah Kalimantan — DAMRI Banjarmasin–Balikpapan (Phase 15.6G, Migrasi 072)
- **DAMRI Banjarmasin (Terminal Gambut Barakat) ↔ Balikpapan (Terminal Tipe A Batu Ampar)** (`DM-BJM-BPN`, `damri`, `kalsel`, WITA `Asia/Makassar`): menggunakan ulang `kalsel:damri:gambut` dan `kaltim:bacitra:batu-ampar` (0 stop duplikat, 0 transfer buatan), jadwal harian estimasi `10:00` → `23:00` WITA (pergi) & `13:00` → `02:00+1` WITA (pulang, overnight), durasi `780` menit (13 jam est.), tarif `KTI-DAMRI-BJM` `Rp310.000` estimasi. Memperluas `CONNECTED_REGION_GROUPS` menjadi `['kalbar', 'kalteng', 'kalsel', 'kaltim']` (`kaltara` tetap terisolasi; `DM-BJM` historis tetap nonaktif). Sumber: `data/kalimantan_interregional_sources.md`.

### Jambi — Konektivitas DAMRI Palembang–Jambi (Phase 15.7B, Migrasi 073)
- **Wilayah aktif ke-24 (`jambi`, Jambi, WIB `Asia/Jakarta`)**: terhubung ke `sumbagsel` pada `CONNECTED_REGION_GROUPS`.
- **DAMRI Palembang (Pool KM 9 / Alang-Alang Lebar) → Jambi (Terminal Alam Barajo)** (`DM-PLM-JMB`, `damri`, `jambi`, WIB): 2 perhentian baru (`sumbagsel:damri:alang-alang-lebar` `relation/10713149`, `jambi:damri:alam-barajo` `node/5026015934`), jadwal harian estimasi arah pergi `20:00` → `05:00+1` WIB (`540` menit / 9 jam overnight), tarif `JAMBI-DAMRI-PLM-JMB` `Rp150.000` estimasi. Arah balik Jambi→Palembang ditunda menunggu jadwal tetap terverifikasi. Tanpa transfer buatan (`2,55 km` ke LRT Asrama Haji). Sumber: `data/jambi_damri_sources.md`.

### Lampung — Bus Bandara Radin Inten II (Phase 15.7C, Migrasi 074)
- **Bus Bandara Trans Lampung (Bandara Radin Inten II ↔ Tanjung Karang)** (`TLP-TKG`, `bus_antarkota`, `sumbagsel`, WIB `Asia/Jakarta`): 1 perhentian baru terverifikasi OSM (`sumbagsel:bus:radin-inten-2`, `relation/18488456`, `-5.2467371, 105.1820628`) berbagi hub Tanjung Karang (`sumbagsel:damri:154318847`), jendela layanan harian ketat `04:30–21:00` WIB (estimasi headway `60` menit, durasi `55` menit), tarif `SUMBAGSEL-BUS-BANDARA-TKG` `Rp25.000` estimasi. Terhubung langsung ke `DM-BKH` (Bakauheni–Merak–Jawa) dan transfer jalan kaki eksisting ke `Stasiun Tanjungkarang` (`RAJ`/`KSB`). Sumber: `data/lampung_airport_shuttle_sources.md`.

### Aceh — Trans Koetaradja Koridor 2A Bandara SIM (Phase 15.7D, Migrasi 075)
- **Trans Koetaradja Koridor 2A (Pusat Kota / Masjid Raya Baiturrahman ↔ Bandara Sultan Iskandar Muda)** (`TKR-2A`, `bus_antarkota`, `aceh`, WIB `Asia/Jakarta`): 2 perhentian baru terverifikasi OSM (`aceh:bus:baiturrahman` `way/61164428`, `aceh:bus:bandara-sim` `way/302810274`), jendela layanan harian ketat `06:00–18:00` WIB (estimasi headway `30` menit, durasi `35` menit), tarif `ACEH-TKR-2A` **`Rp0` (gratis subsidi APBD Aceh)**. Tanpa transfer buatan (`2,95 km` ke Terminal Bus Batoh). Sumber: `data/aceh_airport_shuttle_sources.md`.

### Sumatera Barat — DAMRI KSPN BIM–Bukittinggi (Phase 15.7E, Migrasi 076)
- **DAMRI KSPN Bandara Internasional Minangkabau (BIM) ↔ Bukittinggi (Jam Gadang / Lapangan Kantin)** (`DM-BIM-BKT`, `damri`, `sumbar`, WIB `Asia/Jakarta`): 2 perhentian baru (`sumbar:damri:bim`, `sumbar:damri:bukittinggi` `way/1375076612`) + 2 transfer `0m` (`1.0m`) same-hub ke `sumbar:ka:BIM` (`SB-M`), jadwal harian estimasi `09:00` → `13:00` WIB (pergi) & `14:00` → `18:00` WIB (pulang), tarif `SUMBAR-DAMRI-BIM-BKT` `Rp25.000` estimasi. Sumber: `data/sumbar_damri_expansion_sources.md`.

### Phase 15.7F — Sumut DAMRI Kualanamu Connectivity (`sumut`, `DM-KNO-PMF`)
- Migrasi `078` menghitung jarak KNO–Plaza Medan Fair di kedua arah dengan PostGIS `ST_Distance(geography, geography)` antara titik terminal di [data sumber](../data/sumut_damri_kualanamu_sources.md). Angka 24,17 km adalah estimasi garis lurus. Jarak jalan sebenarnya belum terverifikasi.
- Di KNO dan BIM, koordinat bersama menghasilkan 0 m di basis data. Durasi pindah 1 menit merupakan asumsi. Jarak pejalan kaki dan waktu antarperon belum diukur. Graf memuat satu sisi per arah untuk transfer identik.
- **Route**: `DM-KNO-PMF` — DAMRI Bandara Kualanamu (KNO) – Plaza Medan Fair (`damri`, WIB, `time_estimated = TRUE`, `service_days = 127`, hourly `08:00..23:00` KNO→PMF / `04:00..19:00` PMF→KNO, `75m` est. toll duration, `SUMUT-DAMRI-KNO-PMF` Rp40.000 estimated fare, unmapped `sumut` DAMRI isolated to `fare_unavailable = true`).
- **Hub Transfer**: 2 directed same-hub `0m` (`1.0m`) transfers `sumut:damri:kno ↔ sumut:ka:KNM` connecting `DM-KNO-PMF` to `SU-BA` (KA Bandara Kualanamu ↔ Stasiun Medan).
- **Sources**: Perum DAMRI (`damri.co.id`), Bandara Internasional Kualanamu (`kualanamuairport.id`), Kompas, Kumparan, OSM ODbL 1.0 (`data/sumut_damri_kualanamu_sources.md`, observed `2026-12-19`).

### Cakupan wilayah dari GET /api/regions

Setiap wilayah tetap memiliki `active_routes_count` (rute aktif milik wilayah) dan `active_stops_count` (perhentian aktif yang bisa dicari, termasuk titik tertunda). Panel **Cakupan wilayah** memakai objek `coverage` dari respons yang sama. Memilih wilayah di panel hanya mengubah informasi yang ditampilkan.

- `served_active_routes` menghitung ID rute aktif berbeda yang memiliki perhentian aktif setempat di `route_stops`. `served_stops` menghitung ID perhentian berbeda pada rute tersebut. Arah berulang tidak menggandakan hitungan. Rute lintas wilayah dihitung di setiap wilayah yang dilayani, jadi gunakan angka kepemilikan untuk total nasional.
- `inactive_owned_routes` menghitung rute nonaktif milik wilayah. Status nonaktif tidak menjelaskan penyebabnya.
- `classification` memakai urutan berikut untuk semua wilayah, termasuk wilayah baru. Nol rute yang melayani berarti `unavailable` (Belum tersedia). Satu berarti `limited_corridor` (Koridor terbatas), termasuk satu ujung feri atau layanan masuk saja. Sedikitnya 8 rute dan 100 perhentian yang dilayani berarti `broader_network` (Jaringan luas). Sisanya berarti `partial_network` (Cakupan parsial).
- Ambang produk ini membedakan jaringan dengan banyak pilihan rute **dan** titik layanan dari simpul antarkota atau satu jalur panjang. Angka mengukur isi basis data, bukan kelengkapan di lapangan. Keanggotaan rute tidak menjamin hak naik dua arah, jadwal hari ini, atau koneksi antarkomponen. Contohnya Jambi hanya menerima perjalanan dari Palembang.

Di dalam `coverage.confidence`, `scheduled_routes` menghitung rute yang dilayani dengan rekaman perjalanan di salah satu tabel jadwal. `estimated_time_routes` menghitung rute dengan setidaknya satu penanda `time_estimated`. `strict_window_routes` dan `assumed_window_routes` menghitung rute dengan setidaknya satu jendela ketat atau asumsi. Kelompok bisa tumpang tindih. Hitungan mengukur ketersediaan metadata tanpa menyaring tanggal keberangkatan.

`active_fare_rules` dan `zero_base_fare_rules` menghitung aturan tarif aktif milik wilayah dan bagian dengan tarif dasar nol. Tidak ada aturan lokal bukan berarti perjalanan gratis atau tarif lintas wilayah tidak tersedia. Gunakan hasil perencanaan untuk tarif, estimasi dan status tarif tidak tersedia. `fare_verification` dan `headway_verification` bernilai `unknown` karena tidak ada bukti verifikasi menyeluruh. Jendela ketat tetap bisa memakai interval estimasi (TKR-2A, TLP-TKG, SB-TRK-TJS).

### Phase 15.7H.9–H.10 — Ringkasan Cakupan 24 Wilayah & Provenance Sumber (`DATA-P3-03`)
- **Acuan tunggal baseline (`78` migrasi):** `24` wilayah aktif, `31` moda aktif, `218` rute aktif (`owned`), `3.661` perhentian aktif, `1.786` transfer, `164` geometri jalur, `214` jendela layanan.
- **Koreksi klasifikasi Sumbawa & konektivitas Lombok–Sumbawa:**
  - `sumbawa`: memiliki `0` rute *owned*, tetapi **dilayani `1` rute aktif (`FERI-KP`: Kayangan ↔ Poto Tano)** pada `sumbawa:feri:pototano` — diklasifikasikan sebagai **ujung koridor feri aktif terpilih**, bukan *Deferred*.
  - `lombok` & `sumbawa` memiliki **0 transfer internal** dan terdiri dari **3 komponen graf terpisah**: (1) `Pelabuhan Lembar` terhubung ke Bali via `FERI-PL`, (2) `Pool DAMRI Mataram → BIZAM` (`DM-BIZAM`, satu arah, terisolasi), (3) `Pelabuhan Kayangan ↔ Pelabuhan Poto Tano` (`FERI-KP`, terisolasi), ditambah `Lombok Epicentrum Mall` sebagai titik pencarian non-rute (*isolated searchable stop*). Tidak ada rute kontinu Bali–Lombok–Sumbawa di graf saat ini.
  - `sultra`: `0` rute aktif (`2` feri `ASDP-AML`/`ASDP-TRB` berstatus `is_active = FALSE` / *Deferred*, tidak dapat dirutekan).
- **Status Provenance Sumber (`DATA-P3-03`):** Sebagian baris `data_sources` historis (mis. `acehprov.go.id`, `ferizy.com`, `damri.co.id`, `commuterline.id`, `openstreetmap.org`) menyimpan URL beranda domain karena operator tidak menerbitkan halaman jadwal statis per rute atau membatasi jadwal di aplikasi pemesanan. URL generik tersebut dipertahankan apa adanya tanpa mengarang tautan dalam (*deep link*), sementara kutipan spesifik koridor dicatat di berkas `data/*_sources.md` terkait.
