# Sumber Data Bus Bodetabek (Jabodetabek — Mode `bus_bodetabek`)

Dokumen ini mencatat sumber data geografis, tarif, jam operasional, atribusi lisensi, dan keterbatasan cakupan layanan bus perkotaan Bodetabek yang dimasukkan ke wilayah `jabodetabek` melalui migrasi `db/migrations/019_add_bus_bodetabek.sql`.

- **Tanggal verifikasi:** 2026-12-06
- **Mode gabungan:** `bus_bodetabek` (label UI: **Bus Bodetabek**)
- **Wilayah:** `jabodetabek` (WIB / `Asia/Jakarta`)
- **Lisensi koordinat & halte:** OpenStreetMap contributors — **Open Database License (ODbL 1.0)** (diambil dari Overpass API & OSM API v0.6; **tidak ada koordinat rekaan**).
- **Status integrasi tarif:** Seluruh layanan `bus_bodetabek` memiliki tarif **terpisah per operator**, **tidak** termasuk Tarif Integrasi JakLingko, dan **tidak** ikut aturan transit gratis internal TransJakarta.

---

## Ringkasan Cakupan Per Kota / Operator

| Operator & Kota | Kode Rute | Relasi / Node OSM | Halte Unik | Tarif (Des 2026) | Jam Operasional (WIB) | Hub Transfer `<= 450m` | Status |
|---|---|---|---:|---|---|---|:-:|
| **Bus Tayo / Trans Tangerang Ayo** (Kota Tangerang) | `TY-K1` – `TY-K4` (4 koridor, 2 arah) | `rel/17772209`, `17772230`, `17776265`, `17776488`, `17770414`, `17770465`, `17777595`, `17777726` | **100** | **Rp2.000** (non-tunai) | `05:00–19:00` | KRL Batu Ceper (204m), KRL Tanah Tinggi (47–312m), KRL Tangerang (297m), TJ CBD Ciledug (15–19m) | `partial` |
| **BisKita Trans Depok** (Kota Depok) | `TD-K1` (Terminal Depok – LRT Harjamukti, 2 arah) | `rel/18350459`, `rel/18350573` + platform `network="Trans Depok"` (`node/7241946904`, `node/11684382598`, `node/12644276447`–`12644276490`) | **45** | **Rp0** (promo non-tunai Des 2026; rencana **Rp6.000** mulai **1 Jan 2027**) | `05:00–21:00` | KRL Depok Baru (65m; ITC/Saladin/Balaikota 343–419m), LRT Harjamukti (107m), TJ Buperta Cibubur (354m) | `partial` |
| **BisKita Trans Bekasi Patriot** (Kota Bekasi) | `BK-K1` (Summarecon Bekasi – Pasar Alam Vida, 2 arah) | Platform `network="Trans Bekasi Patriot"` (`node/7702011865`, `node/12385033079`–`12385033091`, `node/12646523960`–`12646533248`) + `Summarecon Bekasi` (`node/9201422134`) | **50** | **Rp6.000** (non-tunai) | `05:00–21:00` | LRT Bekasi Barat (63m; Revo Mall/Tol Barat/Simpang Pekayon 261–421m) | `partial` |
| **BisKita Trans Pakuan** (Kota Bogor) | `TP-K1` (Terminal Bubulak – Cidangiang, 2 arah) | `rel/20237323` (`node/14051283379`..`node/14051293407`, `way/158840510` Halte Cidangiang) | **16** | **Rp4.000** (non-tunai; rencana **Rp5.000** Jan 2027) | `05:00–21:00` | TJ P11 Botani Square (92m dari Cidangiang, 197m dari Kebun Raya) | `partial` |

Total penambahan ke wilayah `jabodetabek`: **7 rute**, **211 halte unik**, dan **89 pasangan transfer jalan kaki** (20 transfer intermodal ke KRL/LRT/TransJakarta `<= 450m` dan 69 transfer antar-koridor/arah Bus Bodetabek `<= 250m`).

---

## Fakta Resmi & Aturan Tarif Per Operator

1. **Bus Tayo / Trans Tangerang Ayo (PT Tangerang Nusantara Global / Pemkot Tangerang)**
   - Tarif resmi non-tunai: **Rp2.000** flat per perjalanan (QRIS / kartu uang elektronik).
   - Jam operasional: `05:00–19:00 WIB` setiap hari.
   - Kode aturan tarif DB: `BODETABEK-TANGERANG`.
   - Rujukan resmi: https://tangerangkota.go.id

2. **BisKita Trans Depok (Dishub Kota Depok / BPTJ)**
   - Tarif per Desember 2026: **Rp0** (masa subsidi/uji coba gratis, tetap melakukan tap kartu uang elektronik non-tunai).
   - **Catatan rencana tarif 2027:** Berdasarkan pengumuman Pemkot/Dishub Depok, tarif berbayar **Rp6.000** direncanakan berlaku mulai **1 Januari 2027**. Perbarui baris `BODETABEK-DEPOK` pada tabel `fares` saat SK tarif resmi mulai diberlakukan.
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-DEPOK`.
   - Rujukan resmi: https://depok.go.id

3. **BisKita Trans Bekasi Patriot (Dishub Kota Bekasi / BPTJ)**
   - Tarif resmi non-tunai: **Rp6.000** flat per perjalanan (pembayaran kartu uang elektronik).
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-BEKASI`.
   - Rujukan resmi: https://bekasikota.go.id

4. **BisKita Trans Pakuan (Perumda Trans Pakuan / Dishub Kota Bogor)**
   - Tarif resmi non-tunai per Desember 2026: **Rp4.000** flat per perjalanan (tarif khusus pelajar/lansia/disabilitas Rp2.000 belum dimodelkan terpisah).
   - **Catatan rencana tarif 2027:** Pemkot/Dishub Bogor merencanakan penyesuaian tarif reguler menjadi **Rp5.000** mulai **Januari 2027**. Perbarui baris `BODETABEK-BOGOR` pada tabel `fares` saat tarif baru berlaku efektif.
   - Jam operasional: `05:00–21:00 WIB`.
   - Kode aturan tarif DB: `BODETABEK-BOGOR`.
   - Rujukan resmi: https://kotabogor.go.id

---

## Keterbatasan Data (`partial`)

Seluruh 4 entri `data_sources` bertanda `partial` karena alasan berikut:
1. **Kota Bogor (BisKita Trans Pakuan):** Baru **K1** (`Terminal Bubulak – Cidangiang`, `rel/20237323`, 16 platform) yang memiliki daftar halte lengkap di OSM. Relasi **K2** (`rel/20243092` `TPK-2`) di OSM belum memiliki member halte, dan koridor **K5** (Stasiun Bogor–Ciparigi) serta **K6** (Stasiun Bogor–Parung Banteng) belum terpetakan di OSM sehingga tidak dikarang dan belum dimasukkan. Karena OSM baru memetakan arah berangkat K1, arah balik `direction_id = 1` menggunakan urutan balik 16 platform OSM yang sama.
2. **Kota Depok (BisKita Trans Depok):** Baru **K1** (`Terminal Depok – LRT Harjamukti`) yang dimasukkan (45 halte unik sepanjang koridor K1 dari OSM). Koridor **K2** (Bojongsari) belum tersedia di OSM, sedangkan halte non-K1 (GDC/Cilodong/Mikrotrans D10A) di luar cakupan BisKita K1 tidak dicampur.
3. **Kota Bekasi (BisKita Trans Bekasi Patriot):** Baru **K1** (`Summarecon Bekasi – Pasar Alam Vida`, 50 halte unik dari OSM) yang dimasukkan. Layanan Trans Beken koridor lain serta Trans Wibawa Mukti Kabupaten Bekasi (`rel/18793470`/`18793609`, 0 member halte di OSM) belum terpetakan lengkap di OSM.
4. **Estimasi waktu tempuh & headway:** Jarak antar-halte menggunakan Haversine dari koordinat OSM (kecepatan rata-rata bus perkotaan 20 km/jam), dan headway (12–15 menit) merupakan estimasi (`is_assumed = TRUE`).
