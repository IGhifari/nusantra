# Sumber Data — Semarang Raya & Tulang Punggung Rel Jawa Tengah (KA Joglosemarkerto & KA Kaligung)

Dokumentasi sumber data dan catatan verifikasi untuk migrasi `db/migrations/031_add_semarang_and_jateng_rail.sql` (verifikasi 7 Desember 2026).

Migrasi ini membuka wilayah aktif baru **`semarang_raya`** (`Semarang Raya`, Pulau Jawa, `Asia/Jakarta`, pusat `-6.9667, 110.4167`, zoom `12`) yang langsung terhubung ke grup 4-wilayah Pulau Jawa (`jabodetabek`, `bandung_raya`, `semarang_raya`, `diy_solo`) menggunakan dua koridor rel utama Jawa Tengah dengan mode eksisting **`ka_lokal`**.

## 1. KA Joglosemarkerto (`JM`, Lingkar Jateng: Purwokerto – Tegal – Semarang – Solo Balapan)
- **Wilayah DB:** `semarang_raya` (terhubung dalam graf 4-wilayah Pulau Jawa `jabodetabek` + `bandung_raya` + `semarang_raya` + `diy_solo`)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting; nol perubahan `CHECK` constraint DB)
- **Tarif acuan (`JTG-KA-JOGLOSEMARKERTO`):** Rp130.000 (`fare_estimated: true`), non-JakLingko. Tarif aktual mengikuti relasi, kelas (Ekonomi/Eksekutif), dan tanggal perjalanan di **Access by KAI**.
- **Estimasi waktu tempuh & jam operasional:** ~405 menit (~6j 45m, total 323,62 km Haversine), operasional `05:10–23:59 WIB` (`310–1439`).
- **Koordinat Stasiun (OpenStreetMap Nominatim, ODbL 1.0):**
  1. `JM01` Purwokerto — `node/12048382009` (`-7.419465, 109.221842`, hub eksisting `bdg:ka:FU07`)
  2. `JM02` Bumiayu — `node/7849153594` (`-7.237281, 109.009886`)
  3. `JM03` Prupuk — `node/7849153593` (`-7.122924, 108.982736`)
  4. `JM04` Slawi — `node/1239880309` (`-6.981897, 109.136560`)
  5. `JM05` Tegal — `node/1236835787` (`-6.867313, 109.142750`)
  6. `JM06` Pemalang — `way/1052576003` (`-6.887505, 109.388189`)
  7. `JM07` Pekalongan — `way/1081140778` (`-6.889603, 109.664468`)
  8. `JM08` Weleri — `way/1313852259` (`-6.970884, 110.069723`)
  9. `JM09` Semarang Poncol — `way/23960267` (`-6.973006, 110.414755`)
  10. `JM10` Semarang Tawang — `way/23960262` (`-6.964446, 110.427859`)
  11. `JM11` Brumbung — `way/1314561791` (`-7.025628, 110.522072`)
  12. `JM12` Kedungjati — `way/907947713` (`-7.163689, 110.635563`)
  13. `JM13` Gundih — `way/374384568` (`-7.218647, 110.900017`)
  14. `JM14` Solo Balapan — `node/7965312126` (`-7.556632, 110.821487`, hub eksisting `diy:krl:SLO`, `bdg:ka:LD16`, `bdg:ka:FU14`)

## 2. KA Kaligung (`KG`, Pantura Jateng: Cirebon – Brebes – Tegal – Pekalongan – Semarang Tawang)
- **Wilayah DB:** `semarang_raya` (terhubung dalam graf 4-wilayah Pulau Jawa `jabodetabek` + `bandung_raya` + `semarang_raya` + `diy_solo`)
- **Moda:** `ka_lokal` (memakai ulang moda eksisting)
- **Tarif acuan (`JTG-KA-KALIGUNG`):** Rp110.000 (`fare_estimated: true`), non-JakLingko. Tarif aktual mengikuti relasi, kelas (Ekonomi/Eksekutif), dan tanggal perjalanan di **Access by KAI**.
- **Estimasi waktu tempuh & jam operasional:** ~210 menit (~3j 30m, total 211,21 km Haversine), operasional `05:00–22:00 WIB` (`300–1320`).
- **Koordinat Stasiun (OpenStreetMap Nominatim, ODbL 1.0):**
  1. `KG01` Cirebon — `node/5529652925` (`-6.705355, 108.555350`, hub eksisting `bdg:ka:GJ07`, `bdg:ka:FU06`)
  2. `KG02` Brebes — `node/7855165785` (`-6.874512, 109.043715`)
  3. `KG03` Tegal — `node/1236835787` (`-6.867313, 109.142750`)
  4. `KG04` Pemalang — `way/1052576003` (`-6.887505, 109.388189`)
  5. `KG05` Pekalongan — `way/1081140778` (`-6.889603, 109.664468`)
  6. `KG06` Weleri — `way/1313852259` (`-6.970884, 110.069723`)
  7. `KG07` Semarang Poncol — `way/23960267` (`-6.973006, 110.414755`)
  8. `KG08` Semarang Tawang — `way/23960262` (`-6.964446, 110.427859`)

## 3. Transfer Nyata Terverifikasi PostGIS (`<= 450 m`)
Seluruh **12 tautan transfer dua arah** merupakan transit antar-peron stasiun (`0 m`, estimasi `3,0 menit`):
- **Hub Purwokerto:** `smg:ka:JM01` ↔ `bdg:ka:FU07` (0 m)
- **Hub Cirebon:** `smg:ka:KG01` ↔ `bdg:ka:GJ07` (0 m) & `smg:ka:KG01` ↔ `bdg:ka:FU06` (0 m). *(Tidak ada transfer buatan ke BRT Trans Cirebon `TC-K2` karena jarak halte terdekat 861 m > 450 m.)*
- **Hub Solo Balapan:** `smg:ka:JM14` ↔ `diy:krl:SLO` (0 m), `smg:ka:JM14` ↔ `bdg:ka:LD16` (0 m), `smg:ka:JM14` ↔ `bdg:ka:FU14` (0 m)
- **Simpul bersama `JM ↔ KG` (6 stasiun Pantura Jateng):** Tegal (`JM05↔KG03`), Pemalang (`JM06↔KG04`), Pekalongan (`JM07↔KG05`), Weleri (`JM08↔KG06`), Semarang Poncol (`JM09↔KG07`), dan Semarang Tawang (`JM10↔KG08`) — seluruhnya 0 m.
