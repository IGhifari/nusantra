# Sumber Data Kereta Cepat Whoosh (`WH`) & KA Feeder Whoosh (`WF`)

Dokumen ini mencatat sumber koordinat, aturan tarif dinamis, kebijakan boarding, serta pembatasan transfer untuk moda **`whoosh`** yang ditambahkan melalui [024_add_whoosh_and_feeder.sql](../db/migrations/024_add_whoosh_and_feeder.sql) (diverifikasi 6 Desember 2026).

## 1. Ringkasan Layanan

| Kode | Layanan | Wilayah | Jumlah Stasiun | Waktu Tempuh | Operasional (WIB) | Tarif Acuan | `fare_estimated` |
| :--- | :--- | :--- | ---: | :--- | :--- | :--- | :--- |
| `WH` | Kereta Cepat Whoosh (Halim – Karawang – Padalarang – Tegalluar Summarecon) | `jabodetabek` + `bandung_raya` | 4 | ~15 mnt (Halim–Karawang), ~32 mnt (Halim–Padalarang), ~47 mnt (Halim–Tegalluar) | `06:00–21:00` (~30 mnt/keberangkatan) | Dinamis Premium Economy mulai Rp75.000–Rp250.000 (Halim–Bandung Rp150.000–Rp350.000) | `true` |
| `WF` | KA Feeder Whoosh (Padalarang – Cimahi – Bandung) | `bandung_raya` | 3 | ~19 mnt (Padalarang–Cimahi 9 mnt, Cimahi–Bandung 10 mnt) | `06:00–21:30` (sinkron jadwal Whoosh) | **Rp0** (gratis khusus pemegang tiket Whoosh) | `false` |

## 2. Aturan Operasional Resmi PT KCIC & PT KAI

- **Pemesanan tiket:** Melalui [ticket.kcic.co.id](https://ticket.kcic.co.id), aplikasi resmi **Whoosh**, atau kanal mitra resmi (Access by KAI, Livin' by Mandiri, BRImo, BNI, dll.). Bukan bagian integrasi tarif JakLingko.
- **Tarif dinamis (Dynamic Pricing Whoosh):** Tarif kelas Premium Economy bervariasi tergantung waktu keberangkatan, hari (weekday/weekend/libur), dan tingkat keterisian kursi (kisaran Rp150.000–Rp350.000 untuk Halim ↔ Padalarang/Tegalluar). Estimasi di Nusantra menggunakan nilai acuan:
  - Halim (`WH01`) ↔ Karawang (`WH02`): **Rp125.000** (`fare_estimated: true`)
  - Halim (`WH01`) ↔ Padalarang (`WH03`) / Tegalluar (`WH04`): **Rp250.000** (`fare_estimated: true`)
  - Karawang (`WH02`) ↔ Padalarang (`WH03`) / Tegalluar (`WH04`): **Rp175.000** (`fare_estimated: true`)
  - Padalarang (`WH03`) ↔ Tegalluar (`WH04`): **Rp75.000** (`fare_estimated: true`)
- **Aturan gerbang boarding:** Gerbang boarding Stasiun Whoosh dibuka **30 menit** sebelum jadwal keberangkatan dan ditutup **5 menit** sebelum kereta berangkat; penumpang disarankan tiba di stasiun minimal 30 menit sebelumnya.
- **Pembatasan KA Feeder Whoosh (`WF`):** Layanan KA Feeder Whoosh (Padalarang – Cimahi – Bandung) **hanya berlaku gratis (Rp0) bagi pemegang tiket Whoosh** relasi dari/ke Stasiun Padalarang. Mesin pencarian rute Nusantra (`pathfinder.js`) secara ketat memblokir penggunaan `WF` untuk perjalanan lokal tanpa segmen `WH` sehingga rute lokal `Padalarang → Bandung` tetap diarahkan ke Commuter Line Bandung Raya (Rp5.000).

## 3. Koordinat Stasiun (OpenStreetMap Nominatim, Lisensi ODbL 1.0)

© OpenStreetMap contributors, tersedia di bawah lisensi [ODbL 1.0](https://www.openstreetmap.org/copyright).

| External ID | Kode | Nama Stasiun | Wilayah | OSM ID | Latitude | Longitude |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: |
| `jkt:whoosh:WH01` | `WH01` | Halim (Whoosh) | `jabodetabek` | `way/1213782524` | `-6.245613` | `106.884624` |
| `jkt:whoosh:WH02` | `WH02` | Karawang (Whoosh) | `jabodetabek` | `way/917251096` | `-6.364438` | `107.219357` |
| `bdg:whoosh:WH03` | `WH03` | Padalarang (Whoosh) | `bandung_raya` | `node/11536873493` | `-6.842864` | `107.496612` |
| `bdg:whoosh:WH04` | `WH04` | Tegalluar Summarecon (Whoosh) | `bandung_raya` | `node/5851210256` | `-6.963812` | `107.714698` |
| `bdg:whoosh:WF01` | `WF01` | Padalarang (KA Feeder) | `bandung_raya` | `node/10693460259` | `-6.842266` | `107.496909` |
| `bdg:whoosh:WF02` | `WF02` | Cimahi (KA Feeder) | `bandung_raya` | `node/3370786793` | `-6.885879` | `107.536037` |
| `bdg:whoosh:WF03` | `WF03` | Bandung (KA Feeder) | `bandung_raya` | `node/10693460294` | `-6.914258` | `107.602124` |

## 4. Verifikasi Jarak Transfer & Keterbatasan Lokasi

Seluruh tautan jalan kaki dihitung via PostGIS (`ST_Distance` geografi WGS84) dengan batas tegas **`<= 450 m`**:

- **Tautan terverifikasi (`<= 450 m`):**
  - `WH01` Halim ↔ `lrt:BK09` LRT Jabodebek Halim: **276 m** (4,5 mnt, skybridge).
  - `WH03` Padalarang ↔ `WF01` Padalarang (KA Feeder): **74 m** (3,0 mnt); ↔ `bdg:ka:PDL` & `bdg:ka:CG10`: **74 m** (3,0 mnt); ↔ `bdg:mjt:node:11536873493` Halte MJT K2 Stasiun Kereta Cepat Padalarang: **20 m** (1,5 mnt).
  - `WF02` Cimahi ↔ `bdg:ka:CMI` Stasiun Cimahi: **50 m** (2,5 mnt; halte MJT terdekat berjarak 897 m sehingga tidak ditautkan).
  - `WF03` Bandung ↔ `bdg:ka:BD` Stasiun Bandung: **50 m** (2,5 mnt); ↔ Halte MJT Stasiun Bandung (**197 m**), Stasiun Hall (**200 m**), dan Stasiun Timur (**287 m**).
- **Keterbatasan yang diketahui (tanpa transfer jalan kaki buatan):**
  - **`WH02` Karawang:** Berlokasi di kawasan Wanakerta, berjarak **~11,1 km** dari Stasiun Karawang KAI (`jkt:ka:LW04`). Akses lanjutan menggunakan kendaraan pribadi/daring atau shuttle lokal.
  - **`WH04` Tegalluar Summarecon:** Berjarak **~1,66 km** dari Stasiun Cimekar (`bdg:ka:CMK`) dan >5 km dari koridor MJT terdekat. Akses lanjutan menggunakan shuttle DAMRI atau kendaraan daring (di luar cakupan jalan kaki).
  - **TransJakarta di sekitar `WH01` Halim:** Halte TransJakarta BRT terdekat (`Simpang Cawang`) berjarak **958 m** (>450 m), sehingga integrasi utama dari pusat Jakarta ke Stasiun Halim dimodelkan melalui **LRT Jabodebek Halim (`BK09`, 276 m)**.
