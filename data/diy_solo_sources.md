# Sumber Data & Verifikasi Wilayah Yogyakarta–Solo (`diy_solo`)

Dokumen ini mencatat sumber resmi, atribusi lisensi OpenStreetMap (ODbL 1.0), tanggal verifikasi, serta status kelengkapan untuk jaringan transportasi publik wilayah **Yogyakarta–Solo** (`region_code = 'diy_solo'`).

- **Tanggal verifikasi:** 6 Desember 2026
- **Cakupan moda:**
  - **KRL Commuter Line Yogyakarta–Palur** (`mode = 'krl_diy'`, 1 rute dua arah, 13 stasiun aktif)
  - **KA Bandara YIA Reguler** (`mode = 'ka_yia'`, 1 rute dua arah, 3 stasiun aktif)
  - **Trans Jogja** (`mode = 'trans_jogja'`, 10 koridor utama `1A`, `1B`, `2A`, `2B`, `3A`, `3B`, `4A`, `4B`, `8`, `10`, 298 halte unik)
- **Status metadata (`data_sources`):** `partial` (koordinat seluruh stasiun & halte bersumber dari OpenStreetMap tanpa titik rekaan, dan tarif/jam operasional bersumber dari informasi resmi KAI Commuter & Dishub DIY; jarak Haversine, waktu tempuh segmen, headway rata-rata, serta cakupan koridor Trans Jogja non-inti & area Solo bersifat parsial/estimasi).

---

## 1. Sumber & Lisensi

| Layanan | Sumber Resmi / Fakta Operasional | Sumber Geografis & Lisensi | Tanggal Verifikasi |
|---|---|---|---|
| **KRL Yogyakarta–Palur** (`krl_diy`) | PT Kereta Commuter Indonesia (KAI Commuter Gapeka Des 2026) — 13 stasiun Yogyakarta–Palur, tarif flat **Rp8.000**, jam operasional **04:55–22:55 WIB** ([commuterline.id](https://commuterline.id)) | OpenStreetMap Overpass (`overpass.openstreetmap.fr`) & API v0.6, lisensi **ODbL 1.0** | 2026-12-06 |
| **KA Bandara YIA** (`ka_yia`) | PT Railink / KAI Bandara — layanan Reguler Yogyakarta–Wates–Bandara YIA, tarif reguler **Rp20.000**, jam operasional **04:20–21:30 WIB** ([railink.co.id](https://www.railink.co.id)) | OpenStreetMap Overpass & API v0.6, lisensi **ODbL 1.0** | 2026-12-06 |
| **Trans Jogja** (`trans_jogja`) | Dinas Perhubungan Provinsi DIY — tarif flat non-tunai reguler **Rp2.700** (tunai Rp3.500), jam operasional **05:30–20:30 WIB** ([dishub.jogjaprov.go.id/trans-jogja](https://dishub.jogjaprov.go.id/trans-jogja)) | OpenStreetMap Overpass & API v0.6 (10 relasi loop `network="Trans Jogja"`), lisensi **ODbL 1.0** | 2026-12-06 |

> **Atribusi OSM:** Data geografis perhentian © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright) di bawah lisensi Open Database License (ODbL 1.0).

---

## 2. KRL Yogyakarta–Palur (`krl_diy`)

- **Relasi:** Yogyakarta – Palur (2 arah, `diy:krl:jogja-palur`, kode rute `Y`).
- **Tarif terverifikasi:** Flat **Rp8.000** (`DIY-KRL-PALUR`, KMT / KUE / GoTransit).
- **Jam operasional (`route_service_windows`, WIB):** `04:55–22:55 WIB`, headway rata-rata estimasi `45` menit (`is_assumed = TRUE`, ~27 perjalanan/hari pada Gapeka).
- **Status kelengkapan:** `partial` (13/13 stasiun terverifikasi dengan koordinat OSM; jarak segmen Haversine dan waktu tempuh estimasi).

| No | Kode | Nama Stasiun | OSM Node |
|---:|---|---|---|
| 1 | `YK` | Yogyakarta | `node/12035065368` |
| 2 | `LPN` | Lempuyangan | `node/12032622389` |
| 3 | `MGW` | Maguwo | `node/11885868381` |
| 4 | `BBN` | Brambanan | `node/719118407` |
| 5 | `SWT` | Srowot | `node/7965312134` |
| 6 | `KT` | Klaten | `node/7965313304` |
| 7 | `CE` | Ceper | `node/298610038` |
| 8 | `DL` | Delanggu | `node/298609895` |
| 9 | `GW` | Gawok | `node/1346745480` |
| 10 | `PWS` | Purwosari | `node/2341384902` |
| 11 | `SLO` | Solo Balapan | `node/7965312126` |
| 12 | `SK` | Solo Jebres | `node/3601562828` |
| 13 | `PL` | Palur | `node/1347352069` |

---

## 3. KA Bandara YIA (`ka_yia`)

- **Relasi:** Yogyakarta – Wates – Bandara YIA (2 arah, `diy:yia:reguler`, kode rute `YIA`).
- **Tarif terverifikasi:** Flat reguler **Rp20.000** (`DIY-KA-YIA`).
- **Jam operasional (`route_service_windows`, WIB):** `04:20–21:30 WIB`, headway rata-rata estimasi `35` menit (`is_assumed = TRUE`).
- **Status kelengkapan:** `partial` (3/3 stasiun terverifikasi di OSM: Yogyakarta `node/12035065368`, Wates `node/12148139290`, Bandara YIA `node/9155303920`; sub-relasi Yogyakarta–Wates Rp10.000 dan layanan YIA Xpress Rp50.000 belum dimodelkan terpisah).

---

## 4. Trans Jogja (`trans_jogja`, 10 Koridor Utama)

- **Tarif terverifikasi:** Flat non-tunai reguler **Rp2.700** (`DIY-TRANS-JOGJA`, QRIS / kartu uang elektronik). Tarif tunai (Rp3.500), tarif khusus pelajar (Rp500), serta aturan transit internal antar-koridor Trans Jogja belum dimodelkan terpisah.
- **Jam operasional:** `05:30–20:30 WIB` harian (`route_service_windows`, headway estimasi 12–15 menit).
- **Pemodelan loop:** setiap relasi loop OSM dibagi menjadi `direction_id = 0` (paruh pertama) dan `direction_id = 1` (paruh kedua kembali ke titik awal) agar penumpang dapat merencanakan rute antar-halte mana pun di sepanjang loop.
- **Total halte unik di OSM (10 koridor):** **298 halte**.

| Koridor | Relasi OSM | Halte di Relasi | Rute Utama | Status |
|---|---|---:|---|---|
| **1A** | `rel/5332612` | 46 | Prambanan – Bandara Adisutjipto – Malioboro – Kridosono | `partial` |
| **1B** | `rel/5334914` | 46 | Bandara Adisutjipto – Stasiun Yogyakarta – Ngabean | `partial` |
| **2A** | `rel/1913445` | 53 | Condongcatur – Terminal Jombor – UGM – XT Square | `partial` |
| **2B** | `rel/1761302` | 53 | Condongcatur – Malioboro – Stasiun Lempuyangan – XT Square | `partial` |
| **3A** | `rel/5334915` | 51 | Terminal Giwangan – Bandara Adisutjipto – Condongcatur | `partial` |
| **3B** | `rel/5334916` | 55 | Terminal Giwangan – Stasiun Yogyakarta – Condongcatur | `partial` |
| **4A** | `rel/5334917` | 50 | Terminal Giwangan – Stasiun Lempuyangan – Condongcatur | `partial` |
| **4B** | `rel/5334918` | 42 | Terminal Giwangan – Stasiun Lempuyangan – Condongcatur | `partial` |
| **8** | `rel/9215878` | 49 | Terminal Jombor – Stasiun Yogyakarta – Malioboro | `partial` |
| **10** | `rel/15567400` | 44 | Park & Ride Gamping – Malioboro – Stasiun Lempuyangan – Kusumanegara | `partial` |

---

## 5. Simpul Transfer Jalan Kaki (`transfers`)

Total **133 pasangan transfer dua arah** berbasis koordinat OSM nyata:
- **KRL ↔ KA Bandara YIA (1 pasangan):** antar-peron Stasiun Yogyakarta (`diy:krl:YK` ↔ `diy:yia:YIA-YK`, 50 m / 1,0 mnt).
- **Rel ↔ Trans Jogja (`<= 450 m`, 20 pasangan):**
  - **Stasiun Yogyakarta (`YK` & `YIA-YK`)** ↔ `Abadi Hotel Jogja` (1B, 95 m), `Stasiun Yogyakarta` (1B/3B/8, 194 m), `Abu Bakar Ali` (1B, 327 m), `Malioboro 1` (1A/2A/3A/8/10, 341 m), dsk.
  - **Stasiun Lempuyangan (`LPN`)** ↔ `Lempuyangan Gudang (Utara)` (2B/4B/10, 190 m), `Stasiun Lempuyangan` (2B/4A/10, 228 m), `Atmosukarto` (2A/4A, 283 m).
  - **Stasiun Maguwo (`MGW`)** ↔ `Bandara Adisutjipto` (1A/1B/3A/3B, 147 m).
- **Antar-koridor Trans Jogja (`<= 250 m`, 112 pasangan):** menghubungkan halte berseberangan/berdekatan antar-koridor berbeda di kawasan Malioboro, Kridosono, UGM, Jombor, Condongcatur, Giwangan, dan Ngabean.

---

## 6. Keterbatasan & Catatan Pemodelan

1. **Cakupan Trans Jogja parsial:** baru mencakup 10 koridor inti (`1A`, `1B`, `2A`, `2B`, `3A`, `3B`, `4A`, `4B`, `8`, `10`); koridor pengumpan/tambahan (`5A`, `5B`, `6`, `9`, `11`–`15`, `L1`, `L2`) belum dimasukkan.
2. **Angkutan kota Solo:** **Batik Solo Trans (BST)** di Purwosari/Solo Balapan/Solo Jebres/Palur belum dimasukkan pada tahap ini; konektivitas Solo saat ini dilayani oleh KRL Yogyakarta–Palur.
3. **Variasi tarif:** sub-relasi KA Bandara YIA Yogyakarta–Wates (Rp10.000), layanan YIA Xpress (Rp50.000), tarif tunai Trans Jogja (Rp3.500), serta aturan transit internal Trans Jogja belum dimodelkan terpisah. Skema Tarif Integrasi JakLingko tidak berlaku (`jaklingko.applied` selalu `false`).
4. **Estimasi durasi & headway:** jarak segmen memakai garis lurus (Haversine) dan headway rata-rata ditandai `is_assumed = TRUE`.
