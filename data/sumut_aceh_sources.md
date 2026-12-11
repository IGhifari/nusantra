# Sumatera Utara dan Aceh - sumber migrasi 048

Diverifikasi 10 - 11 Desember 2026. Sumatera Utara (`sumut`) dan Aceh (`aceh`) aktif dalam pencarian terpadu, WIB (`Asia/Jakarta`). Pada migrasi `048` keduanya masih di luar `CONNECTED_REGION_GROUPS`; migrasi `049` kemudian menghubungkan Aceh–Sumut–Riau lewat bus antarkota (lihat [sumatra_intercity_bridge_sources.md](sumatra_intercity_bridge_sources.md)). Tidak ada transfer rel - bus atau bus - bus dari migrasi `048`. Delapan rute/varian KA, 38 stasiun unik (32 Sumatra Utara + 6 Aceh), 145 route_stops, 502 panggilan pada 80 perjalanan, dan 16 shape. Total jaringan pasca-`049`: 180 rute, 3.557 stop aktif, 1.784 transfer, 26 moda, 164 shape pada 89 rute, 186 jendela layanan, dan 111 sumber. Pasca-`050` (Kalimantan Timur & Selatan, tanpa shape/tanpa transfer Kalimantan): 188 rute, 3.587 stop, 1.784 transfer, 28 moda, 164 shape, 194 jendela, dan 114 sumber.

## Sumber primer dan batas kepastian

- Jadwal: [DJKA KP-DJKA 117 Tahun 2026](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20117%20TAHUN%202026%20GAPEKA%20SUMBAGUT.pdf), lampiran daftar waktu GAPEKA Sumatera Bagian Utara, berlaku 1 Desember 2026. Setiap jam kedatangan/keberangkatan disalin per nomor KA dan per arah; tidak memakai headway rata-rata.
- Tarif KA Bandara: [Railink](https://www.railink.co.id/), Rp50.000 flat. Promo Rp40.000 tidak dipakai karena tidak berlaku umum.
- Koordinat dan lintasan: OSM API v0.6 (bukan tebakan). Copyright OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).
- Cut Meutia: [Dinas Perhubungan Aceh](https://dishub.acehprov.go.id/2025/10/15/kereta-api-cut-meutia-moda-transportasi-terjangkau-di-provinsi-aceh), tarif Rp2.000, delapan perjalanan fakultatif, layanan sempat terhenti pascabanjir. Status sumber `partial`: jam dapat berubah.
- Tarif Sribilah Ekonomi Rp60.000 adalah estimasi pasar; rentang resmi kelas Eksekutif Rp115.000 - Rp275.000 dan Bisnis Rp85.000 dicatat di `pricing_details`, bukan ditebak sebagai tarif tunggal.
- Coverage gap: Trans Koetaradja (Banda Aceh), Bus Listrik Medan, dan angkot belum memiliki urutan halte OSM terverifikasi pada audit ini. Tidak diimpor sebagai rute, mode, atau stop.

## Jadwal per-trip

`route_trip_stops` mempertahankan jam yang diterbitkan per trip dan arah. Tabel berikut merangkum jumlah perjalanan (kedua arah) dan cakupan stop; angka panggilan menunjukkan baris jadwal aktual, sehingga trip yang melewati sebagian stasiun tidak dipaksa berhenti di semua `route_stops`.

| Rute | Layanan | Moda | Perjalanan | Stop arah 0/1 | route_stops | Panggilan |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `SU-BA` | KA Bandara Kualanamu - Medan | `ka_bandara` | 24 | 5 / 5 | 10 | 120 |
| `SU-SR` | Sribilah Utama Rantau Prapat - Medan | `ka_lokal` | 6 | 16 / 16 | 32 | 88 |
| `SU-PD` | Putri Deli Tanjungbalai - Medan | `ka_lokal` | 6 | 16 / 17 | 33 | 97 |
| `SU-SE` | Siantar Ekspres Siantar - Medan | `ka_lokal` | 4 | 13 / 13 | 26 | 52 |
| `SU-SL` | Sri Lelawangsa Kuala Bingai/Binjai - Medan | `ka_lokal` | 20 | 3 / 3 | 6 | 43 |
| `SU-SLB` | Sri Lelawangsa Lubuk Pakam - Medan | `ka_lokal` | 4 | 5 / 5 | 10 | 20 |
| `SU-DB` | Datuk Belambangan Siantar - Lalang | `ka_lokal` | 8 | 8 / 8 | 16 | 36 |
| `AC-CM` | Cut Meutia Kutablang - Muara Satu | `ka_lokal` | 8 | 6 / 6 | 12 | 46 |

Anchor terverifikasi: `U1` berangkat Kualanamu 06:45 WIB dan tiba Medan 07:29 WIB. Satu perjalanan fakultatif tanpa tabel rinci di PDF diturunkan dari perjalanan pasangannya (selisih 190 menit) dan disimpan `time_estimated=TRUE`; semua jam terminal yang tercetak tetap persis sumber.

## Tarif

Tarif dibatasi `region_code` + rute + pasangan stasiun. Tidak ada fallback tarif generik.

| Kode | Rute | Tarif | Status |
| --- | --- | ---: | --- |
| `SUMUT-BANDARA` | KA Bandara | Rp50.000 flat | Pasti |
| `SUMUT-SRIBILAH` | Sribilah | Rp60.000 (Ekonomi) | Estimasi |
| `SUMUT-PUTRI-DELI` | Putri Deli | Rp27.000 TNB/KIS - MDN; Rp24.000 bila <= 15 km | Pasti |
| `SUMUT-SIANTAR` | Siantar Ekspres | Rp22.000 flat | Pasti |
| `SUMUT-SRI-LELAWANGSA` | Sri Lelawangsa | KBG - MDN Rp7.000; BIJ - MDN Rp5.000; BIJ - KBG Rp2.000; minimum Rp5.000 | Pasti |
| `ACEH-CUT-MEUTIA` | Cut Meutia | Rp2.000 flat | Pasti |
| `SU-DB` | Datuk Belambangan | - | `fare_unavailable` |

Pasangan di luar tabel mengembalikan `fare_unavailable`; perencana tidak memakai tarif termurah atau asumsi jarak.

## Inventaris stasiun OSM

| Kode | Nama | Node OSM | Latitude | Longitude |
| --- | --- | --- | ---: | ---: |
| ARB | Araskabu | [14243954533](https://www.openstreetmap.org/node/14243954533) | 3.6139852 | 98.8471803 |
| BAP | Bandar Khalipah | [14243954521](https://www.openstreetmap.org/node/14243954521) | 3.5940812 | 98.7575998 |
| BDT | Bandar Tinggi | [14247183863](https://www.openstreetmap.org/node/14247183863) | 3.2845066 | 99.3037327 |
| BIJ | Binjai | [12917060878](https://www.openstreetmap.org/node/12917060878) | 3.6097136 | 98.4985267 |
| BJL | Baja Linggei | [14246965203](https://www.openstreetmap.org/node/14246965203) | 3.1673076 | 99.1108727 |
| BLI | Bahlias | [5345257234](https://www.openstreetmap.org/node/5345257234) | 3.2016303 | 99.3404706 |
| BTK | Batang Kuis | [14243954523](https://www.openstreetmap.org/node/14243954523) | 3.6109657 | 98.8011251 |
| DMR | Dolok Merangir | [14246965235](https://www.openstreetmap.org/node/14246965235) | 3.1171405 | 99.1169568 |
| KBG | Kuala Bingai | [12909859016](https://www.openstreetmap.org/node/12909859016) | 3.7073366 | 98.4293045 |
| KIS | Kisaran | [14250404250](https://www.openstreetmap.org/node/14250404250) | 2.9862773 | 99.6202555 |
| KNM | Kualanamu | [14243954537](https://www.openstreetmap.org/node/14243954537) | 3.633837 | 98.877472 |
| LAG | Lalang | [14247183932](https://www.openstreetmap.org/node/14247183932) | 3.3696321 | 99.4245934 |
| LBP | Lubuk Pakam | [14244597429](https://www.openstreetmap.org/node/14244597429) | 3.5640259 | 98.878628 |
| LDT | Lidahtanah | [14244629451](https://www.openstreetmap.org/node/14244629451) | 3.5628603 | 99.0146779 |
| LMP | Lima Puluh | [14249158165](https://www.openstreetmap.org/node/14249158165) | 3.1736127 | 99.4129635 |
| LTD | Laut Tador | [14247183831](https://www.openstreetmap.org/node/14247183831) | 3.2817946 | 99.2555791 |
| MBM | Mambang Muda | [14252415451](https://www.openstreetmap.org/node/14252415451) | 2.5648414 | 99.6511906 |
| MBU | Marbau | [14253457086](https://www.openstreetmap.org/node/14253457086) | 2.2604544 | 99.82089 |
| MDN | Medan | [14243747958](https://www.openstreetmap.org/node/14243747958) | 3.5904323 | 98.6801956 |
| PBA | Perbaungan | [14244629430](https://www.openstreetmap.org/node/14244629430) | 3.5668412 | 98.9515296 |
| PHA | Padang Halaban | [14253457027](https://www.openstreetmap.org/node/14253457027) | 2.3144948 | 99.820308 |
| PME | Pamingke | [14252989947](https://www.openstreetmap.org/node/14252989947) | 2.3768829 | 99.7611798 |
| PRA | Perlanaan | [14249032281](https://www.openstreetmap.org/node/14249032281) | 3.175637 | 99.3652436 |
| PUR | Pulau Raja | [14252415394](https://www.openstreetmap.org/node/14252415394) | 2.6971391 | 99.6169272 |
| RAP | Rantau Prapat | [14255314308](https://www.openstreetmap.org/node/14255314308) | 2.1134647 | 99.8217931 |
| RPH | Rampah | [14244664504](https://www.openstreetmap.org/node/14244664504) | 3.4854106 | 99.1387439 |
| SBJ | Sei Bejangkar | [14249393656](https://www.openstreetmap.org/node/14249393656) | 3.1063879 | 99.556492 |
| SIR | Siantar | [14246961081](https://www.openstreetmap.org/node/14246961081) | 2.9593477 | 99.0622513 |
| TBI | Tebing Tinggi | [14246837705](https://www.openstreetmap.org/node/14246837705) | 3.326275 | 99.1683437 |
| TGD | Tanjung Gading | [14247183895](https://www.openstreetmap.org/node/14247183895) | 3.3114972 | 99.3489482 |
| TKE | Teluk Mengkudu | [14244654566](https://www.openstreetmap.org/node/14244654566) | 3.5304374 | 99.0908874 |
| TNB | Tanjungbalai | [14250424007](https://www.openstreetmap.org/node/14250424007) | 2.9705018 | 99.7999874 |
| BKH | Bungkaih | [5016844214](https://www.openstreetmap.org/node/5016844214) | 5.2598247 | 96.9651531 |
| GRK | Geurugok | [7913388185](https://www.openstreetmap.org/node/7913388185) | 5.2285654 | 96.8791291 |
| KBL | Kutablang | [5767966559](https://www.openstreetmap.org/node/5767966559) | 5.2111057 | 96.8435748 |
| KRG | Krueng Geukueh | [5016844212](https://www.openstreetmap.org/node/5016844212) | 5.2436902 | 97.0206848 |
| KRM | Krueng Mane | [5016844215](https://www.openstreetmap.org/node/5016844215) | 5.2512429 | 96.9226121 |
| MUS | Muara Satu | [11834651234](https://www.openstreetmap.org/node/11834651234) | 5.2102199 | 97.0765974 |

## Shape dan validasi

Tujuh rute memakai relasi OSM dua arah; Cut Meutia memakai rantai way `railway=rail` karena relasinya tidak memuat urutan way yang valid. Tidak ada shape yang gagal validasi PostGIS (0 invalid), dan celah endpoint maksimum di bawah 400 m.

| Rute | Relasi / sumber | Vertex asli -> disederhanakan |
| --- | --- | ---: |
| `SU-BA` | 21472797 / 21472794 | 260/259 -> 43/40 |
| `SU-SR` | 21472786 / 21472785 | 1848/1849 -> 387/384 |
| `SU-PD` | 21472789 / 21472788 | 1037/1035 -> 180/176 |
| `SU-SE` | 21472792 / 21472791 | 1105/1104 -> 218/215 |
| `SU-SL` | 21472446 / 21472447 | 209/210 -> 33/31 |
| `SU-SLB` | 21472796 / 21472795 | 241/240 -> 36/33 |
| `SU-DB` | 21479781 / 21479782 | 848/849 -> 198/197 |
| `AC-CM` | way-chain Cut Meutia (22 way) | 247 -> 48 per arah |

Cut Meutia dirangkai dengan Dijkstra antar-endpoint way (ambang 260 m), total celah 0 m, 29,09 km, endpoint 0 m dari Kutablang dan 2 m dari Muara Satu. Semua shape disederhanakan 8 m dan disimpan dengan atribusi sumber OSM.

## Coverage gap dan transfer yang ditolak

- **Trans Koetaradja (Banda Aceh):** belum ada relasi dengan urutan halte terverifikasi; tarif dan headway belum dipastikan.
- **Bus Listrik Medan dan angkot:** koridor belum memiliki urutan halte OSM yang konsisten. Keberadaan halte lepas bukan dasar merekonstruksi rute.
- **Transfer:** tidak ada transfer baru. Sumut dan Aceh tetap terisolasi; rute lintas region (mis. Sumut - Jabodetabek atau Sumut - Aceh) mengembalikan HTTP 400.

## Moda dan aksesibilitas

`ka_bandara` adalah mode baru untuk Railink Kualanamu - Medan; tujuh rute lain memakai `ka_lokal`. Mode disinkronkan ke CHECK schema, `packages/shared`, `MODE_ORDER` API, dan peta web (26 moda). Warna terang #0E7490 memiliki kontras 5,36:1 terhadap teks putih, 5,00:1 terhadap #F7F7F5, dan lolos WCAG AA. Aksen gelap #67C9DE memiliki kontras 9,11:1 terhadap #121B22 dan 9,94:1 terhadap #0B1116.
