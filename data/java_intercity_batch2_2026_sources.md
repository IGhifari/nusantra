# Jawa antarkota gelombang 2 — pemeriksaan GAPEKA 2026

Diperiksa 31 Desember 2026. [KP-DJKA 116/2026, Lampiran Jawa](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf), SHA-256 `5149c60ca7a739081bf32e13779bd574f89f2e4665fb5e2b1dcda247899710a4`. [KAI mengonfirmasi pemberlakuan 1 Desember 2026](https://www.kai.id/publikasi/siaran-pers/empat-hari-gapeka-2026-berlaku-kai-ajak-pelanggan-sesuaikan-rencana-perjalanan-dan-perhatikan-jam-keberangkatan). Tidak ditemukan perubahan resmi yang menggantikan tabel ini dalam pencarian DJKA/KAI. Salinan bertanda tangan pada hlm. 5 menetapkan keputusan pada 30 Oktober 2026. Diktum Keenam (hlm. 4) memulai program perjalanan pada 1 Desember 2026. Tanggal akhir belum terverifikasi.

## Keputusan

[Migrasi 094](../db/migrations/094_complete_java_rail_transfers.sql) menambah tiga transfer dan satu catatan sumber berstatus parsial. Keenam usulan TRG, BMA, SBR, ADW, AMR dan JBY ditunda. Halaman pembuka PDF 90, 76, 184, 103, 109 dan 268 menyebut angkutan penumpang sesuai GAPEKA. Tidak ada kalender hari operasi eksplisit per nomor di tabel tersebut. Nomor tanpa akhiran F tidak cukup untuk menetapkan seluruh hari (`service_days` bawaan 127). Tabel waktu juga belum membuktikan izin naik dan turun secara terpisah di setiap titik. Jangan menganggap persilangan, pemberhentian teknis atau BLB sebagai layanan penumpang. Tidak ada KA fakultatif, geometri, tarif atau perjalanan baru yang diaktifkan.

Mengikuti [acuan komersial 038](java_executive_rail_2026_sources.md), tanpa harga terverifikasi gunakan kebijakan harga dinamis tidak tersedia. Jangan menjanjikan harga nol, menerapkan tarif PSO, atau menyajikan estimasi tanpa referensi. Periksa tiket melalui [KAI](https://booking.kai.id/).

## Transfer penumpang

GAPEKA PDF hlm. 305 menunjukkan Sancaka 109/110 berhenti di Klaten dan berakhir/berawal di Yogyakarta. Lihat pula Fajar Utama Solo 184 di KT (426), Commuter Line Yogyakarta di KT (835) dan KA Bandara YIA di YK (769–771). [Identitas Sancaka](jatim_rail_sources.md), [peron KA antarkota](java_intercity_sources.md) dan [akses KRL/bandara](diy_solo_sources.md) mendukung perpindahan pada kompleks penumpang yang sama. Setiap pasangan sudah terhubung dua arah melalui satu representasi stasiun perantara sebelum 094.

| Asal ↔ tujuan | Perantara lama | Jarak PostGIS dibulatkan |
| --- | --- | ---: |
| diy:krl:KT ↔ sby:ka:SC02 | bdg:ka:LD15 | 11 m |
| bdg:ka:FU13 ↔ sby:ka:SC02 | bdg:ka:LD15 | 11 m |
| diy:yia:YIA-YK ↔ sby:ka:SC01 | bdg:ka:LD14 | 14 m |

Tiga menit mengikuti batas bawah estimasi jalan kaki migrasi 038 dan transfer pembanding LD15/LD14. Jarak antartitik bukan lintasan aktual melalui gerbang. Tiket dan pemeriksaan ulang dapat memerlukan waktu tambahan. Sambungan tidak dijamin. Tidak ada perubahan akses Feeder Whoosh.

## Bukti waktu calon layanan

Halaman PDF dihitung mulai 1. Urutan mencakup entri waktu selain Ls untuk pemeriksaan, belum menjadi daftar izin komersial. WIB tiba/berangkat, tanda minus untuk waktu kosong, +1 untuk hari berikutnya. Daftar ringkas hlm. 53 menggunakan Argo Muria, tabel rinci menggunakan Muria. Jayabaya 92/93 dan 94/91 berganti nomor di SBI dalam perjalanan yang sama.

| KA | Nama | Arah | Halaman | Urutan dan waktu |
| --- | --- | --- | --- | --- |
| 7 | Bima | SGU - GMR | 77–79 | SGU -/19:10, MR 19:41/19:43, JG 19:59/20:01, KTS 20:13/20:15, NJ 20:31/20:33, MN 21:05/21:10, SLO 22:13/22:16, YK 22:56/23:01, KTA 23:47/23:50, KM 00:10+1/00:12+1, KYA 00:45+1/00:47+1, PWT 01:08+1/01:13+1, CN 02:57+1/03:01+1, BKS 05:11+1/05:13+1, JNG 05:24+1/05:26+1, GMR 05:40+1/- |
| 8 | Bima | GMR - SGU | 80–82 | GMR -/16:45, BKS 17:09/17:11, CN 19:20/19:24, PWT 21:09/21:14, KYA 21:36/21:38, KM 22:11/22:13, KTA 22:34/22:37, YK 23:22/23:27, SLO 00:07+1/00:10+1, MN 01:13+1/01:18+1, NJ 01:50+1/01:52+1, KTS 02:08+1/02:10+1, JG 02:23+1/02:25+1, MR 02:43+1/02:45+1, SGU 03:21+1/- |
| 11 | Turangga | SGU - BD | 91–93 | SGU -/19:55, MR 20:27/20:29, JG 20:45/20:47, KTS 21:00/21:02, NJ 21:18/21:20, MN 21:53/21:58, SLO 23:01/23:04, YK 23:44/23:49, KTA 00:32+1/00:35+1, KM 00:56+1/00:59+1, KYA 01:32+1/01:34+1, BJR 02:36+1/02:41+1, CI 03:03+1/03:05+1, TSM 03:25+1/03:28+1, CPD 04:12+1/04:22+1, BD 05:58+1/- |
| 12 | Turangga | BD - SGU | 93–96 | BD -/17:45, CPD 19:22/19:32, TSM 20:16/20:18, CI 20:38/20:40, BJR 21:01/21:04, KYA 22:05/22:08, KM 22:42/22:44, KTA 23:05/23:10, YK 23:56/00:01+1, SLO 00:40+1/00:43+1, MN 01:46+1/01:51+1, NJ 02:23+1/02:25+1, KTS 02:42+1/02:44+1, JG 02:57+1/02:59+1, MR 03:17+1/03:19+1, SGU 03:55+1/- |
| 15 | Argo Dwipangga | SLO - GMR | 104–106 | SLO -/20:25, KT 20:47/20:49, YK 21:10/21:15, PWT 23:08/23:13, CN 00:55+1/00:59+1, GMR 03:35+1/- |
| 16 | Argo Dwipangga | GMR - SLO | 106–108 | GMR -/08:15, BKS 08:39/08:40, CN 10:49/10:53, PWT 12:38/12:43, YK 14:35/14:40, KT 15:01/15:03, SLO 15:27/- |
| 17 | Muria | SMT - GMR | 110–111 | SMT -/05:40, PK 06:42/06:44, TG 07:23/07:25, CN 08:13/08:17, KW 09:58/10:00, BKS 10:32/10:34, JNG 10:46/10:48, GMR 11:02/- |
| 18 | Muria | GMR - SMT | 111–113 | GMR -/16:35, BKS 16:59/17:01, CN 19:08/19:12, TG 20:00/20:02, PML 20:22/20:24, PK 20:48/20:51, SMT 21:55/- |
| 19 | Muria | SMT - GMR | 113–114 | SMT -/22:40, PK 23:41/23:43, TG 00:23+1/00:26+1, CN 01:14+1/01:18+1, BKS 03:27+1/03:29+1, GMR 03:54+1/- |
| 20 | Muria | GMR - SMT | 114–116 | GMR -/07:20, BKS 07:43/07:45, CN 09:55/09:59, TG 10:48/10:50, PK 11:28/11:30, BTG 11:38/11:40, SMT 12:38/- |
| 21 | Muria | SMT - GMR | 116–117 | SMT -/17:05, BTG 17:59/18:01, PK 18:11/18:13, TG 18:53/18:55, CN 19:43/19:47, BKS 22:00/22:02, JNG 22:15/22:17, GMR 22:32/- |
| 22 | Muria | GMR - SMT | 117–119 | GMR -/23:15, JNG 23:28/23:30, BKS 23:42/23:44, CN 01:58+1/02:02+1, TG 02:50+1/02:52+1, PK 03:31+1/03:33+1, SMT 04:38+1/- |
| 23 | Muria | SMT - GMR | 119–121 | SMT -/06:20, PK 07:21/07:23, PML 07:45/07:47, TG 08:07/08:09, CN 08:57/09:01, KW 10:42/10:44, BKS 11:16/11:18, JNG 11:29/11:31, GMR 11:45/- |
| 24 | Muria | GMR - SMT | 121–122 | GMR -/12:30, BKS 12:52/12:54, KW 13:24/13:26, CN 15:09/15:13, TG 16:01/16:03, PK 16:41/16:43, BTG 16:52/16:54, SMT 17:52/- |
| 25 | Muria | SMT - GMR | 122–124 | SMT -/19:10, BTG 20:03/20:05, PK 20:15/20:17, TG 20:56/20:58, CN 21:46/21:50, KW 23:31/23:33, BKS 00:04+1/00:06+1, JNG 00:18+1/00:20+1, GMR 00:35+1/- |
| 26 | Muria | GMR - SMT | 124–125 | GMR -/06:20, JNG 06:33/06:35, BKS 06:47/06:49, KW 07:18/07:20, CN 09:04/09:09, TG 09:58/10:01, PML 10:20/10:22, PK 10:44/10:46, SMT 11:50/- |
| 27 | Muria | SMT - GMR | 125–127 | SMT -/14:00, PK 15:01/15:03, PML 15:25/15:27, TG 15:47/15:49, CN 16:37/16:41, KW 18:25/18:27, BKS 18:57/18:59, JNG 19:10/19:12, GMR 19:26/- |
| 28 | Muria | GMR - SMT | 127–128 | GMR -/20:10, BKS 20:32/20:34, CN 22:44/22:49, TG 23:38/23:41, PML 23:59/00:01+1, PK 00:23+1/00:25+1, SMT 01:30+1/- |
| 55 | Sembrani | SBI - GMR | 185–187 | SBI -/07:20, BJ 08:28/08:30, CU 08:55/08:57, SMT 10:26/10:31, PK 11:32/11:34, TG 12:13/12:15, CN 13:03/13:08, BKS 15:17/15:19, GMR 15:44/- |
| 56 | Sembrani | GMR - SBI | 187–189 | GMR -/08:45, BKS 09:07/09:09, CN 11:19/11:23, SMT 13:46/13:51, CU 15:23/15:25, BJ 15:51/15:53, SBI 17:03/- |
| 57 | Sembrani | SBI - GMR | 189–192 | SBI -/21:30, LMG 21:58/22:00, BJ 22:42/22:44, CU 23:09/23:11, SMT 00:45+1/00:51+1, CN 03:13+1/03:17+1, BKS 05:25+1/05:27+1, GMR 05:51+1/- |
| 58 | Sembrani | GMR - SBI | 192–194 | GMR -/18:35, BKS 18:59/19:01, CN 21:07/21:11, TG 22:00/22:02, PK 22:39/22:41, SMT 23:41/23:46, CU 01:22+1/01:24+1, BJ 01:50+1/01:52+1, LMG 02:35+1/02:37+1, SBI 03:06+1/- |
| 92 | Jayabaya | PSE - SBI | 269–271 | PSE -/22:15, JNG 22:25/22:27, BKS 22:39/22:41, KW 23:12/23:14, CKP 23:30/23:32, HGL 00:08+1/00:10+1, JTB 00:40+1/00:42+1, CNP 01:13+1/01:18+1, TG 02:06+1/02:09+1, PML 02:28+1/02:30+1, CO 02:43+1/02:45+1, PK 02:57+1/03:00+1, WLR 03:33+1/03:35+1, SMC 04:02+1/04:07+1, NBO 04:51+1/04:53+1, RBG 05:34+1/05:36+1, CU 05:55+1/05:58+1, BJ 06:24+1/06:26+1, BBT 06:51+1/06:53+1, LMG 07:12+1/07:14+1, SBI 07:43+1/- |
| 93 | Jayabaya | SBI - ML | 271–272 | SBI -/07:48+1, SGU 08:02+1/08:07+1, SDA 08:33+1/08:35+1, BG 08:58+1/09:00+1, LW 09:38+1/09:41+1, ML 10:05+1/- |
| 94 | Jayabaya | ML - SBI | 272–272 | ML -/13:50, LW 14:13/14:21, BG 14:55/14:57, SDA 15:19/15:24, SGU 15:50/15:55, SBI 16:09/- |
| 91 | Jayabaya | SBI - PSE | 272–275 | SBI -/16:15, LMG 16:44/16:47, BBT 17:08/17:11, BJ 17:38/17:40, CU 18:06/18:09, RBG 18:28/18:30, NBO 19:09/19:11, SMC 19:58/20:03, WLR 20:33/20:35, PK 21:10/21:13, CO 21:27/21:29, PML 21:43/21:45, TG 22:06/22:09, CNP 22:55/23:00, JTB 23:30/23:32, HGL 00:03+1/00:05+1, CKP 00:47+1/00:49+1, KW 01:05+1/01:07+1, BKS 01:37+1/01:39+1, JNG 01:50+1/01:52+1, PSE 02:03+1/- |

## Kandidat padanan stasiun

Titik aktif WIB dari basis data tes. Pemetaan awal mengikuti 038 bila tersedia. Pemilihan ID logis akhir tetap memerlukan pengecekan konektivitas sebelum aktivasi. Tidak ada penggabungan ID. Koordinat dari data proyek © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).

**Comal (CO)** tidak ditemukan dengan nama Comal. GAPEKA mencatat KA 92 dan 91 berhenti di sana. [Pemberitaan keterangan KAI](https://www.liputan6.com/bisnis/read/8326969/ka-jayabaya-berhenti-di-stasiun-comal-mulai-desember-2026) juga menyebut pelayanan penumpang. Sebelum JBY dimuat, periksa alias dan koordinat OSM serta konfirmasi cakupan penambahan stasiun jika belum terwakili.

| Kode | Nama | ID | Wilayah | Lintang | Bujur |
| --- | --- | --- | --- | ---: | ---: |
| BBT | Babat | sby:ka:AE08 | surabaya_raya | -7.1060402 | 112.1687506 |
| BD | Bandung | bdg:ka:BD | bandung_raya | -6.914258 | 107.602124 |
| BG | Bangil | sby:ka:PW03 | surabaya_raya | -7.5988368 | 112.7784832 |
| BJ | Bojonegoro | sby:ka:AE07 | surabaya_raya | -7.1642103 | 111.8868232 |
| BJR | Banjar | bdg:ka:PN08 | bandung_raya | -7.376233 | 108.542335 |
| BKS | Bekasi | bdg:ka:GJ02 | bandung_raya | -6.236214 | 106.998744 |
| BTG | Batang | java:pso:osm:5333585229 | semarang_raya | -6.9098111 | 109.7476469 |
| CI | Ciamis | bdg:ka:PN07 | bandung_raya | -7.3293 | 108.356133 |
| CKP | Cikampek | bdg:ka:GJ03 | bandung_raya | -6.40643 | 107.458907 |
| CN | Cirebon | bdg:ka:GJ07 | bandung_raya | -6.705355 | 108.55535 |
| CNP | Cirebon Prujakan | java:pso:osm:1236835806 | bandung_raya | -6.7194171 | 108.5584643 |
| CPD | Cipeundeuy | bdg:ka:PN05 | bandung_raya | -7.093549 | 108.100653 |
| CU | Cepu | sby:ka:AE06 | surabaya_raya | -7.1544472 | 111.5906525 |
| GMR | Gambir | bdg:ka:GJ01 | bandung_raya | -6.176655 | 106.830647 |
| HGL | Haurgeulis | bdg:ka:GJ05 | bandung_raya | -6.458515 | 107.940964 |
| JG | Jombang | sby:ka:SC06 | surabaya_raya | -7.5580145 | 112.2332659 |
| JNG | Jatinegara | java:pso:osm:4797813240 | jabodetabek | -6.2149252 | 106.8703394 |
| JTB | Jatibarang | bdg:ka:GJ06 | bandung_raya | -6.472795 | 108.306428 |
| KM | Kebumen | java:ka:osm:1259619004 | diy_solo | -7.681968 | 109.6624674 |
| KT | Klaten | bdg:ka:LD15 | bandung_raya | -7.712354 | 110.602974 |
| KTA | Kutoarjo | java:ka:osm:1259618910 | diy_solo | -7.7260691 | 109.9071767 |
| KTS | Kertosono | java:ka:osm:719069369 | surabaya_raya | -7.5921805 | 112.1006422 |
| KW | Karawang | jkt:ka:LW04 | jabodetabek | -6.305083 | 107.300259 |
| KYA | Kroya | bdg:ka:LD09 | bandung_raya | -7.630225 | 109.25375 |
| LMG | Lamongan | sby:ka:AE09 | surabaya_raya | -7.1125634 | 112.4202193 |
| LW | Lawang | sby:ka:PN08 | surabaya_raya | -7.83667 | 112.6977246 |
| ML | Malang | sby:ka:PN10 | surabaya_raya | -7.9775053 | 112.6370284 |
| MN | Madiun | sby:ka:SC04 | surabaya_raya | -7.618837 | 111.5246205 |
| MR | Mojokerto | sby:ka:JG04 | surabaya_raya | -7.4723503 | 112.4340497 |
| NBO | Ngrombo | java:ka:osm:1266240004 | semarang_raya | -7.1453819 | 110.9005668 |
| NJ | Nganjuk | sby:ka:SC05 | surabaya_raya | -7.6001167 | 111.9029256 |
| PK | Pekalongan | smg:ka:KG05 | semarang_raya | -6.889603 | 109.664468 |
| PML | Pemalang | smg:ka:JM06 | semarang_raya | -6.887505 | 109.388189 |
| PSE | Pasar Senen | bdg:ka:FU01 | bandung_raya | -6.174423 | 106.844574 |
| PWT | Purwokerto | smg:ka:JM01 | semarang_raya | -7.419465 | 109.221842 |
| RBG | Randublatung | sby:ka:AE05 | surabaya_raya | -7.1923119 | 111.3979532 |
| SBI | Surabaya Pasarturi | sby:ka:AE10 | surabaya_raya | -7.2482618 | 112.7311334 |
| SDA | Sidoarjo | sby:ka:PW02 | surabaya_raya | -7.4570362 | 112.7128212 |
| SGU | Surabaya Gubeng | sby:ka:SC08 | surabaya_raya | -7.2653107 | 112.7526427 |
| SLO | Solo Balapan | java:ka:osm:7965312126 | diy_solo | -7.5566323 | 110.821487 |
| SMC | Semarang Poncol | sby:ka:AE01 | surabaya_raya | -6.973006 | 110.4147552 |
| SMT | Semarang Tawang | smg:ka:JM10 | semarang_raya | -6.964446 | 110.427859 |
| TG | Tegal | smg:ka:JM05 | semarang_raya | -6.867313 | 109.14275 |
| TSM | Tasikmalaya | bdg:ka:PN06 | bandung_raya | -7.322232 | 108.223938 |
| WLR | Weleri | smg:ka:JM08 | semarang_raya | -6.970884 | 110.069723 |
| YK | Yogyakarta | java:ka:osm:12035065368 | diy_solo | -7.7892387 | 110.3634648 |
