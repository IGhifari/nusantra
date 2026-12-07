# Sumber Data — Menyatukan Pulau Jawa (KA Lodaya & KA Fajar Utama Solo)

Dokumentasi sumber data dan catatan verifikasi untuk migrasi `db/migrations/030_connect_java_diy_solo.sql` (verifikasi 7 Desember 2026).

Migrasi ini menghubungkan jaringan **Jabodetabek – Jawa Barat** (`jabodetabek`, `bandung_raya`) dengan **Yogyakarta–Solo** (`diy_solo`) menggunakan dua koridor kereta api jarak jauh utama PT KAI dengan mode eksisting `ka_lokal`.

## 1. KA Lodaya (`LD`, Bandung ↔ Solo Balapan)
- **Wilayah DB:** `bandung_raya` (terhubung dalam satu graf 3-wilayah Pulau Jawa `jabodetabek` + `bandung_raya` + `diy_solo`)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting)
- **Tarif acuan (`JAVA-KA-LODAYA`):** Rp270.000 (`fare_estimated: true`), non-JakLingko. Tarif aktual mengikuti kelas (Ekonomi/Eksekutif) dan tanggal perjalanan di **Access by KAI**.
- **Estimasi waktu tempuh & jam operasional:** ~475 menit (~7j 55m), `06:30–23:30 WIB` (~2 perjalanan PP/hari: Lodaya Pagi & Lodaya Malam).
- **Koordinat Stasiun (OpenStreetMap Nominatim / Overpass, ODbL 1.0):**
  1. `LD01` Bandung — `node/10693460294` (`-6.914258, 107.602124`)
  2. `LD02` Kiaracondong — `node/5298718924` (`-6.924750, 107.646277`)
  3. `LD03` Cibatu — `node/1229556924` (`-7.100024, 107.979436`)
  4. `LD04` Cipeundeuy — `node/1229557268` (`-7.093549, 108.100653`)
  5. `LD05` Tasikmalaya — `node/1229612698` (`-7.322232, 108.223938`)
  6. `LD06` Ciamis — `node/1229613016` (`-7.329300, 108.356133`)
  7. `LD07` Banjar — `node/11290494430` (`-7.376233, 108.542335`)
  8. `LD08` Sidareja — `node/1229991249` (`-7.486406, 108.807531`)
  9. `LD09` Kroya — `way/650915732` (`-7.630225, 109.253750`)
  10. `LD10` Gombong — `way/304638209` (`-7.610709, 109.506969`)
  11. `LD11` Kebumen — `way/857433008` (`-7.681782, 109.662426`)
  12. `LD12` Kutoarjo — `way/953922406` (`-7.725912, 109.907561`)
  13. `LD13` Wates — `node/12148139290` (`-7.859489, 110.157629`)
  14. `LD14` Yogyakarta — `node/12035065368` (`-7.789239, 110.363465`)
  15. `LD15` Klaten — `node/7965313304` (`-7.712354, 110.602974`)
  16. `LD16` Solo Balapan — `node/7965312126` (`-7.556632, 110.821487`)

## 2. KA Fajar Utama Solo (`FU`, Pasar Senen ↔ Solo Balapan)
- **Wilayah DB:** `bandung_raya` (terhubung dalam satu graf 3-wilayah Pulau Jawa `jabodetabek` + `bandung_raya` + `diy_solo`)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting)
- **Tarif acuan (`JAVA-KA-FAJAR-UTAMA`):** Rp370.000 (`fare_estimated: true`), non-JakLingko. Tarif aktual mengikuti kelas (Ekonomi/Eksekutif) dan tanggal perjalanan di **Access by KAI**.
- **Estimasi waktu tempuh & jam operasional:** ~465 menit (~7j 45m), `05:40–23:00 WIB` (~2 perjalanan PP/hari: Fajar Utama Solo & Senja Utama Solo).
- **Koordinat Stasiun (OpenStreetMap Nominatim / Overpass, ODbL 1.0):**
  1. `FU01` Pasar Senen — `krl:C04` (`-6.174423, 106.844574`)
  2. `FU02` Bekasi — `node/3469731328` (`-6.236214, 106.998744`)
  3. `FU03` Karawang — `node/1228413279` (`-6.305083, 107.300259`)
  4. `FU04` Haurgeulis — `node/1228535077` (`-6.458515, 107.940964`)
  5. `FU05` Jatibarang — `node/1228535069` (`-6.472795, 108.306428`)
  6. `FU06` Cirebon — `node/5529652925` (`-6.705355, 108.555350`)
  7. `FU07` Purwokerto — `node/12048382009` (`-7.419465, 109.221842`)
  8. `FU08` Kroya — `way/650915732` (`-7.630225, 109.253750`)
  9. `FU09` Kebumen — `way/857433008` (`-7.681782, 109.662426`)
  10. `FU10` Kutoarjo — `way/953922406` (`-7.725912, 109.907561`)
  11. `FU11` Wates — `node/12148139290` (`-7.859489, 110.157629`)
  12. `FU12` Yogyakarta — `node/12035065368` (`-7.789239, 110.363465`)
  13. `FU13` Klaten — `node/7965313304` (`-7.712354, 110.602974`)
  14. `FU14` Solo Balapan — `node/7965312126` (`-7.556632, 110.821487`)

## 3. Transfer Nyata Terverifikasi PostGIS (`<= 450 m`)
- **Jabodetabek & Pantura:** `FU01` Pasar Senen ↔ `krl:C04` (0 m); `FU02` Bekasi ↔ `krl:C21`, `bdg:ka:GJ02`, `bodetabek:tb:node:3469731328` (0 m); `FU03` Karawang ↔ `jkt:ka:LW04` (0 m); `FU04` Haurgeulis ↔ `bdg:ka:GJ05` (0 m); `FU05` Jatibarang ↔ `bdg:ka:GJ06` (0 m); `FU06` Cirebon ↔ `bdg:ka:GJ07` (0 m; tidak ada transfer buatan ke `TC-K2` karena 861 m > 450 m).
- **Bandung Raya & Priangan Timur:** `LD01` Bandung ↔ `bdg:ka:BD`, `bdg:ka:PN01`, `bdg:whoosh:WF03` (0 m), MJT Stasiun Bandung (197 m), MJT/TMB Stasiun Hall (200 m); `LD02` Kiaracondong ↔ `bdg:ka:KAC`, `bdg:ka:PN02` (0 m); `LD03` Cibatu ↔ `bdg:ka:GR06`, `bdg:ka:PN04` (0 m); `LD04`–`LD07` ↔ `PN05`–`PN08` (0 m) dan `LD07` Banjar ↔ `bdg:damri:DM06` DAMRI Pangandaran (40 m).
- **Jawa Tengah & Yogyakarta–Solo:** `LD09`/`LD11`/`LD12`/`LD13`/`LD14`/`LD15`/`LD16` ↔ `FU08`/`FU09`/`FU10`/`FU11`/`FU12`/`FU13`/`FU14` (0 m); `LD13`/`FU11` Wates ↔ `diy:yia:WT` (0 m); `LD14`/`FU12` Yogyakarta ↔ `diy:krl:YK` (0 m), `diy:yia:YIA-YK` (0 m), Trans Jogja Abadi Hotel (95 m), Trans Jogja Stasiun Yogyakarta (194 m), Trans Jogja Malioboro 1 (341 m); `LD15`/`FU13` Klaten ↔ `diy:krl:KT` (0 m); `LD16`/`FU14` Solo Balapan ↔ `diy:krl:SLO` (0 m).
