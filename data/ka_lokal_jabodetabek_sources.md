# Sumber Data Kereta Lokal Lanjutan Jabodetabek (`ka_lokal`)

Verifikasi terakhir: **6 Desember 2026**  
Wilayah: **`jabodetabek`** · Moda: **`ka_lokal`** (warna `#1D4ED8`, non-JakLingko)  
Migrasi terkait: `db/migrations/020_add_ka_lokal_jabodetabek.sql`

---

## 1. Ringkasan Layanan

| Kode Rute | Layanan | Operator | Relasi | Stasiun | Tarif | Estimasi Tempuh | Jam Operasional (WIB) | Frekuensi |
|---|---|---|---|---:|---|---:|---|---|
| `LM` | Commuter Line Merak | KAI Commuter | Rangkasbitung – Serang – Merak | 11 | **Rp3.000** flat PSO (`JKT-KA-MERAK`, `fare_estimated: false`) | ~110 mnt | `05:05–23:10` | **7 perjalanan PP/hari** |
| `PG` | KA Pangrango | PT KAI (Persero) Daop 1 Jakarta | Bogor Paledang – Sukabumi | 10 | Mulai **Rp45.000** Ekonomi (`JKT-KA-PANGRANGO`, `fare_estimated: true`) | ~102 mnt | `05:10–21:40` | **4 perjalanan PP/hari** |

### Catatan Penting Operasional & Tarif
- **Frekuensi Terbatas (Kereta Terjadwal):** Baik Commuter Line Merak (7 perjalanan PP/hari) maupun KA Pangrango (4 perjalanan PP/hari) bukan layanan *turn-up-and-go* seperti KRL Jabodetabek. Penumpang **wajib mengecek jadwal keberangkatan pasti dan memesan tiket terlebih dahulu melalui aplikasi resmi Access by KAI** (atau loket stasiun sesuai kuota).
- **Variasi Kelas KA Pangrango (`fare_estimated: true`):** KA Pangrango melayani kelas **Ekonomi** (mulai **Rp45.000**) dan **Eksekutif** (sekitar **Rp80.000** sesuai subkelas). Aplikasi menampilkan tarif acuan kelas Ekonomi (`Rp45.000`) dengan penanda `fare_estimated: true` (`perkiraan`).
- **Tarif Terpisah & Non-JakLingko:** Kedua layanan memakai sistem tiket terpisah (pemesanan Access by KAI / tiket lokal) dan **tidak** tergabung dalam akumulasi jarak KRL Commuter Line Jabodetabek (`KRL-REG`) maupun **Tarif Integrasi JakLingko**. Penambahan `ka_lokal` di Jabodetabek tidak memengaruhi tarif `ka_lokal` di wilayah `bandung_raya` (`BDG-KA-LOKAL` Rp5.000).
- **Jarak & Waktu Antar-Stasiun:** Jarak segmen (`distance_from_prev_km`) dihitung menggunakan rumus Haversine dari koordinat nyata OpenStreetMap; estimasi waktu tempuh antar-stasiun diproporsikan terhadap jarak segmen agar total perjalanan mendekati waktu tempuh aktual Gapeka 2026 (~110 menit Rangkasbitung–Merak, ~102 menit Bogor Paledang–Sukabumi).

---

## 2. Daftar Stasiun & Atribusi Koordinat OpenStreetMap (ODbL 1.0)

Seluruh koordinat geografis 21 stasiun diperoleh langsung dari **OpenStreetMap** melalui API Nominatim (`© OpenStreetMap contributors`, lisensi **ODbL 1.0**, diverifikasi **6 Desember 2026**). Tidak ada koordinat karangan.

### 2.1 Commuter Line Merak (`LM` — 11 Stasiun)

| Urutan | Kode | Nama Stasiun | Referensi OSM | Latitude | Longitude | Jarak Segmen (km) | Kumulatif (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 1 | `LM01` | Rangkasbitung | `way/998224047` | `-6.352639` | `106.251112` | `0.00` | `0.00` | `0.0` |
| 2 | `LM02` | Jambubaru | `node/5311399822` | `-6.302998` | `106.260485` | `5.62` | `5.62` | `9.8` |
| 3 | `LM03` | Catang | `way/1317056156` | `-6.265724` | `106.267973` | `4.23` | `9.85` | `7.7` |
| 4 | `LM04` | Cikeusal | `way/1132375506` | `-6.217074` | `106.244720` | `5.99` | `15.84` | `10.3` |
| 5 | `LM05` | Walantaka | `way/1132375505` | `-6.155416` | `106.218817` | `7.43` | `23.27` | `12.4` |
| 6 | `LM06` | Serang | `way/1067062963` | `-6.112278` | `106.158579` | `8.21` | `31.48` | `13.6` |
| 7 | `LM07` | Karangantu | `node/1190110909` | `-6.039166` | `106.161984` | `8.14` | `39.62` | `13.5` |
| 8 | `LM08` | Tonjong Baru | `node/9120108311` | `-6.031296` | `106.121460` | `4.57` | `44.19` | `8.2` |
| 9 | `LM09` | Cilegon | `node/1190110908` | `-6.019731` | `106.053105` | `7.67` | `51.86` | `12.8` |
| 10 | `LM10` | Krenceng | `node/9167208014` | `-6.009824` | `106.023117` | `3.49` | `55.35` | `6.6` |
| 11 | `LM11` | Merak | `node/12105567570` | `-5.930241` | `105.996794` | `9.32` | `64.67` | `15.1` |

*Catatan: Di OSM stasiun `LM02` tercatat sebagai `Jambu Baru` (`node/5311399822` / `way/1390097847`); dalam graf menggunakan ejaan resmi KAI Commuter `Jambubaru`.*

### 2.2 KA Pangrango (`PG` — 10 Stasiun)

| Urutan | Kode | Nama Stasiun | Referensi OSM | Latitude | Longitude | Jarak Segmen (km) | Kumulatif (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 1 | `PG01` | Bogor Paledang | `node/9794787443` | `-6.597852` | `106.790669` | `0.00` | `0.00` | `0.0` |
| 2 | `PG02` | Batutulis | `node/1989244032` | `-6.626143` | `106.809740` | `3.79` | `3.79` | `8.0` |
| 3 | `PG03` | Maseng | `node/1235353417` | `-6.702780` | `106.814568` | `8.54` | `12.33` | `16.2` |
| 4 | `PG04` | Cigombong | `node/1235353418` | `-6.742249` | `106.802938` | `4.57` | `16.90` | `9.3` |
| 5 | `PG05` | Cicurug | `node/12001817642` | `-6.790115` | `106.779769` | `5.91` | `22.81` | `11.6` |
| 6 | `PG06` | Parungkuda | `node/3318197253` | `-6.846661` | `106.760564` | `6.64` | `29.45` | `12.9` |
| 7 | `PG07` | Cibadak | `node/1196313268` | `-6.888289` | `106.780434` | `5.12` | `34.57` | `10.3` |
| 8 | `PG08` | Karangtengah | `node/1196313145` | `-6.896360` | `106.822417` | `4.72` | `39.29` | `9.6` |
| 9 | `PG09` | Cisaat | `node/1235360980` | `-6.913999` | `106.887552` | `7.45` | `46.74` | `14.3` |
| 10 | `PG10` | Sukabumi | `node/12001817641` | `-6.924971` | `106.929623` | `4.80` | `51.54` | `9.8` |

---

## 3. Tautan Transfer Antarmoda (`transfers`)

| Dari | Ke | Jarak | Est. Jalan | Keterangan |
|---|---|---:|---:|---|
| `LM01` Rangkasbitung (`ka_lokal`) | `R22` Rangkasbitung (`krl`) | `50 m` | `3,0 mnt` | Transfer antar-peron di kompleks Stasiun Rangkasbitung (keluar gate KRL, masuk gate Commuter Line Merak). |
| `PG01` Bogor Paledang (`ka_lokal`) | `B26` Bogor (`krl`) | `396 m` | `5,0 mnt` | Transfer via Skybridge / JPO penghubung Stasiun Bogor – Stasiun Bogor Paledang. |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP021` Halte Taman Topi (`bus_bodetabek`) | `186 m` | `3,0 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`, `TP-K5`, `TP-K6`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP022` Halte Katedral (`bus_bodetabek`) | `236 m` | `3,5 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP020` Halte Jembatan Merah (`bus_bodetabek`) | `262 m` | `3,5 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP045` Bappeda (`bus_bodetabek`) | `291 m` | `4,0 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K6`). |

---

## 4. Sumber Resmi & Lisensi
1. **PT Kereta Commuter Indonesia (KAI Commuter)** — Informasi layanan Commuter Line Merak (Gapeka 2026, tarif PSO Rp3.000, 7 perjalanan PP/hari, operasional 05:05–23:10 WIB): https://commuterline.id
2. **PT Kereta Api Indonesia (Persero)** — Informasi layanan KA Pangrango Bogor Paledang–Sukabumi (Gapeka 2026, 4 perjalanan PP/hari, kelas Ekonomi mulai Rp45.000 & Eksekutif, operasional 05:10–21:40 WIB, pemesanan Access by KAI): https://www.kai.id
3. **OpenStreetMap Contributors (ODbL 1.0)** — Koordinat 21 stasiun melalui Nominatim API: https://www.openstreetmap.org/copyright
