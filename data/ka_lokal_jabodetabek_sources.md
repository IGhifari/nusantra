# Sumber Data Kereta Lokal Lanjutan Jabodetabek (`ka_lokal`)

Verifikasi terakhir: **6 Desember 2026**  
Wilayah: **`jabodetabek`** · Moda: **`ka_lokal`** (warna `#1D4ED8`, non-JakLingko)  
Migrasi terkait: `db/migrations/020_add_ka_lokal_jabodetabek.sql`, `db/migrations/021_add_ka_lokal_walahar.sql`, `db/migrations/023_add_ka_siliwangi.sql`

---

## 1. Ringkasan Layanan

| Kode Rute | Layanan | Operator | Relasi | Stasiun | Tarif | Estimasi Tempuh | Jam Operasional (WIB) | Frekuensi |
|---|---|---|---|---:|---|---:|---|---|
| `LM` | Commuter Line Merak | KAI Commuter | Rangkasbitung – Serang – Merak | 11 | **Rp3.000** flat PSO (`JKT-KA-MERAK`, `fare_estimated: false`) | ~110 mnt | `05:05–23:10` | **7 perjalanan PP/hari** |
| `PG` | KA Pangrango | PT KAI (Persero) Daop 1 Jakarta | Bogor Paledang – Sukabumi | 10 | Mulai **Rp45.000** Ekonomi (`JKT-KA-PANGRANGO`, `fare_estimated: true`) | ~102 mnt | `05:10–21:40` | **4 perjalanan PP/hari** |
| `LW` | Commuter Line Walahar | KAI Commuter | Cikarang – Karawang – Cikampek – Purwakarta | 10 | **Rp4.000** flat PSO (`JKT-KA-WALAHAR`, `fare_estimated: false`) | ~97 mnt | `05:05–20:20` | **5 perjalanan PP/hari** |
| `SL` | KA Siliwangi | PT KAI (Persero) | Sukabumi – Cianjur – Cipatat | 9 | Zona PSO **Rp3.000** (Barat) / **Rp2.000** (Timur) / **Rp5.000** (Lintas Cianjur) (`JKT-KA-SILIWANGI`, `fare_estimated: false`) | ~135 mnt | `05:15–21:45` | **3 perjalanan PP/hari** |

### Catatan Penting Operasional & Tarif
- **Frekuensi Terbatas (Kereta Terjadwal):** Commuter Line Merak (7 perjalanan PP/hari), KA Pangrango (4 perjalanan PP/hari), Commuter Line Walahar (5 perjalanan PP/hari), dan KA Siliwangi (3 perjalanan PP/hari) bukan layanan *turn-up-and-go* seperti KRL Jabodetabek. Penumpang **wajib mengecek jadwal keberangkatan pasti dan memesan tiket terlebih dahulu melalui aplikasi resmi Access by KAI** (atau loket stasiun sesuai kuota).
- **Catatan Ruas Cipatat–Padalarang (`SL`):** Reaktivasi ruas rel **Cipatat – Padalarang** belum beroperasi secara aktif untuk layanan penumpang; layanan KA Siliwangi saat ini berakhir di Stasiun Cipatat (`SL09`), sehingga tidak dihubungkan ke Padalarang di graf.
- **Catatan Commuter Line Jatiluhur:** Layanan pelengkap **Commuter Line Jatiluhur** (2 perjalanan PP/hari, relasi lebih pendek Cikarang – Cikampek, tarif PSO Rp3.000) berbagi lintas Cikarang–Cikampek dengan Walahar dan **belum dimodelkan sebagai rute terpisah** pada rilis ini.
- **Variasi Kelas KA Pangrango (`fare_estimated: true`):** KA Pangrango melayani kelas **Ekonomi** (mulai **Rp45.000**) dan **Eksekutif** (sekitar **Rp80.000** sesuai subkelas). Aplikasi menampilkan tarif acuan kelas Ekonomi (`Rp45.000`) dengan penanda `fare_estimated: true` (`perkiraan`).
- **Tarif Zona Resmi KA Siliwangi (`fare_estimated: false`):** Zona Barat (`SL01` Sukabumi – `SL06` Cianjur) **Rp3.000**, Zona Timur (`SL06` Cianjur – `SL09` Cipatat) **Rp2.000**, dan perjalanan melintasi Stasiun Cianjur (`SL01–SL05` ↔ `SL07–SL09`) **Rp5.000**.
- **Tarif Terpisah & Non-JakLingko:** Keempat layanan memakai sistem tiket terpisah (pemesanan Access by KAI / tiket lokal) dan **tidak** tergabung dalam akumulasi jarak KRL Commuter Line Jabodetabek (`KRL-REG`) maupun **Tarif Integrasi JakLingko**. Penambahan `ka_lokal` di Jabodetabek tidak memengaruhi tarif `ka_lokal` di wilayah `bandung_raya` (`BDG-KA-LOKAL` Rp5.000).
- **Jarak & Waktu Antar-Stasiun:** Jarak segmen (`distance_from_prev_km`) dihitung menggunakan rumus Haversine dari koordinat nyata OpenStreetMap; estimasi waktu tempuh antar-stasiun diproporsikan terhadap jarak segmen agar total perjalanan mendekati waktu tempuh aktual Gapeka 2026 (~110 menit Rangkasbitung–Merak, ~102 menit Bogor Paledang–Sukabumi, ~97 menit Cikarang–Purwakarta, ~135 menit Sukabumi–Cipatat).

---

## 2. Daftar Stasiun & Atribusi Koordinat OpenStreetMap (ODbL 1.0)

Seluruh koordinat geografis 40 stasiun diperoleh langsung dari **OpenStreetMap** melalui API Nominatim (`© OpenStreetMap contributors`, lisensi **ODbL 1.0**, diverifikasi **6 Desember 2026**). Tidak ada koordinat karangan.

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

### 2.3 Commuter Line Walahar (`LW` — 10 Stasiun)

| Urutan | Kode | Nama Stasiun | Referensi OSM | Latitude | Longitude | Jarak Segmen (km) | Kumulatif (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 1 | `LW01` | Cikarang (KA Lokal) | `node/11185037567` | `-6.255314` | `107.145073` | `0.00` | `0.00` | `0.0` |
| 2 | `LW02` | Lemahabang | `way/1082805898` | `-6.270514` | `107.179652` | `4.18` | `4.18` | `7.6` |
| 3 | `LW03` | Kedunggedeh | `node/656132766` | `-6.269918` | `107.261153` | `9.01` | `13.19` | `14.6` |
| 4 | `LW04` | Karawang | `node/1228413279` | `-6.305083` | `107.300259` | `5.83` | `19.02` | `10.0` |
| 5 | `LW05` | Klari | `node/11738786421` | `-6.349852` | `107.345373` | `7.05` | `26.07` | `11.7` |
| 6 | `LW06` | Kosambi | `node/7835804488` | `-6.369083` | `107.374787` | `3.89` | `29.96` | `7.2` |
| 7 | `LW07` | Dawuan | `node/1228413273` | `-6.393108` | `107.433347` | `7.00` | `36.96` | `11.7` |
| 8 | `LW08` | Cikampek | `node/7835804886` | `-6.406430` | `107.458907` | `3.19` | `40.15` | `6.1` |
| 9 | `LW09` | Cibungur | `node/6466270050` | `-6.467838` | `107.479565` | `7.20` | `47.35` | `12.0` |
| 10 | `LW10` | Purwakarta | `node/6483392223` | `-6.552780` | `107.446532` | `10.13` | `57.48` | `16.2` |

### 2.4 KA Siliwangi (`SL` — 9 Stasiun)

| Urutan | Kode | Nama Stasiun | Referensi OSM | Latitude | Longitude | Jarak Segmen (km) | Kumulatif (km) | Est. Segmen (mnt) |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 1 | `SL01` | Sukabumi (KA Siliwangi) | `node/12001817641` | `-6.924971` | `106.929623` | `0.00` | `0.00` | `0.0` |
| 2 | `SL02` | Gandasoli | `node/1235360981` | `-6.941468` | `106.992051` | `7.13` | `7.13` | `15.7` |
| 3 | `SL03` | Cireungas | `node/1196313314` | `-6.958551` | `107.037160` | `5.33` | `12.46` | `12.3` |
| 4 | `SL04` | Lampegan | `node/1226210092` | `-6.949950` | `107.061370` | `2.84` | `15.30` | `7.5` |
| 5 | `SL05` | Cibeber | `node/1226209916` | `-6.937540` | `107.121172` | `6.74` | `22.04` | `15.0` |
| 6 | `SL06` | Cianjur | `node/12001790867` | `-6.824594` | `107.142642` | `12.78` | `34.82` | `26.6` |
| 7 | `SL07` | Ciranjang | `node/1226209881` | `-6.814202` | `107.251210` | `12.04` | `46.86` | `25.2` |
| 8 | `SL08` | Cipeuyeum | `node/7835804888` | `-6.818469` | `107.298172` | `5.21` | `52.07` | `12.0` |
| 9 | `SL09` | Cipatat | `node/7835804889` | `-6.822039` | `107.386046` | `9.71` | `61.78` | `20.7` |

---

## 3. Tautan Transfer Antarmoda (`transfers`)

| Dari | Ke | Jarak | Est. Jalan | Keterangan |
|---|---|---:|---:|---|
| `LM01` Rangkasbitung (`ka_lokal`) | `R22` Rangkasbitung (`krl`) | `50 m` | `3,0 mnt` | Transfer antar-peron di kompleks Stasiun Rangkasbitung (keluar gate KRL, masuk gate Commuter Line Merak). |
| `LW01` Cikarang (`ka_lokal`) | `C26` Cikarang (`krl`) | `50 m` | `3,0 mnt` | Transfer antar-peron di kompleks Stasiun Cikarang (keluar gate KRL Cikarang Line, masuk gate Commuter Line Walahar). |
| `SL01` Sukabumi (`ka_lokal`) | `PG10` Sukabumi (`ka_lokal`) | `50 m` | `3,0 mnt` | Transfer antar-peron di kompleks Stasiun Sukabumi (KA Pangrango ↔ KA Siliwangi). |
| `PG01` Bogor Paledang (`ka_lokal`) | `B26` Bogor (`krl`) | `396 m` | `5,0 mnt` | Transfer via Skybridge / JPO penghubung Stasiun Bogor – Stasiun Bogor Paledang. |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP021` Halte Taman Topi (`bus_bodetabek`) | `186 m` | `3,0 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`, `TP-K5`, `TP-K6`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP022` Halte Katedral (`bus_bodetabek`) | `236 m` | `3,5 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP020` Halte Jembatan Merah (`bus_bodetabek`) | `262 m` | `3,5 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K2`). |
| `PG01` Bogor Paledang (`ka_lokal`) | `TP045` Bappeda (`bus_bodetabek`) | `291 m` | `4,0 mnt` | Akses ke BisKita Trans Pakuan Bogor (`TP-K6`). |

---

## 4. Sumber Resmi & Lisensi
1. **PT Kereta Commuter Indonesia (KAI Commuter)** — Informasi layanan Commuter Line Merak (Gapeka 2026, tarif PSO Rp3.000, 7 perjalanan PP/hari, 05:05–23:10 WIB) & Commuter Line Walahar (Gapeka 2026, tarif PSO Rp4.000, 5 perjalanan PP/hari, 05:05–20:20 WIB; catatan Jatiluhur 2x PP/hari Rp3.000 belum dimodelkan terpisah): https://commuterline.id
2. **PT Kereta Api Indonesia (Persero)** — Informasi layanan KA Pangrango Bogor Paledang–Sukabumi (Gapeka 2026, 4 perjalanan PP/hari, kelas Ekonomi mulai Rp45.000 & Eksekutif, 05:10–21:40 WIB) dan KA Siliwangi Sukabumi–Cianjur–Cipatat (Gapeka 2026, 3 perjalanan PP/hari, tarif zona PSO Rp3.000/Rp2.000/Rp5.000, 05:15–21:45 WIB, pemesanan Access by KAI; ruas Cipatat–Padalarang belum aktif): https://www.kai.id
3. **OpenStreetMap Contributors (ODbL 1.0)** — Koordinat 40 stasiun melalui Nominatim API: https://www.openstreetmap.org/copyright
