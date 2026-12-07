# Sumber Data — Paket C Jawa Barat: DAMRI Bandara Kertajati (BIJB)

Dokumentasi sumber data dan catatan verifikasi untuk migrasi `db/migrations/028_add_damri_kertajati.sql` (verifikasi 7 Desember 2026).

## 1. Cakupan Layanan (`mode = 'damri'`, `region_code = 'bandung_raya'`)
Mode baru **`damri`** (warna UI `#1E3A8A` Navy DAMRI, rasio kontras 10,36:1 terhadap teks putih — WCAG AAA) disiapkan agar dapat dipakai ulang untuk angkutan bandara DAMRI di seluruh Indonesia.

- **Simpul utama bersama:** Bandara Internasional Jawa Barat (BIJB) Kertajati, Majalengka (`DM01`).
- **4 rute dua arah (`03:00–21:00 WIB`, estimasi headway 60 mnt, status `partial`):**
  1. **`DM-BDG`** (`JBR-DAMRI-BDG`): Terminal Leuwipanjang Bandung ↔ Bandara Kertajati (BIJB) via Tol Cisumdawu — estimasi **Rp80.000** (~80 mnt).
  2. **`DM-CRB`** (`JBR-DAMRI-CRB`): Terminal Harjamukti Cirebon ↔ Bandara Kertajati (BIJB) — estimasi **Rp80.000** (~60 mnt).
  3. **`DM-KNG`** (`JBR-DAMRI-KNG`): Terminal Kertawangunan Kuningan ↔ Bandara Kertajati (BIJB) — estimasi **Rp100.000** (~90 mnt).
  4. **`DM-IDM`** (`JBR-DAMRI-IDM`): Terminal Sindang Indramayu ↔ Bandara Kertajati (BIJB) — estimasi **Rp60.000** (~75 mnt).
- **Aturan tarif & integrasi:** Seluruh rute bertanda `fare_estimated: true`, non-JakLingko, dan **tidak** termasuk integrasi gratis 120 menit Metro Jabar Trans. Pemesanan & jadwal keberangkatan mengikuti jadwal penerbangan melalui **DAMRI Apps**.

## 2. Koordinat Simpul (OpenStreetMap Overpass / Nominatim, ODbL 1.0)
1. `DM01` Bandara Kertajati (BIJB) — `way/502226819` (terminal penumpang, dalam `way/772977540`): `-6.651938, 108.157769`
2. `DM02` Terminal Leuwipanjang (DAMRI) — `way/321073551`: `-6.945443, 107.594012`
3. `DM03` Terminal Harjamukti (DAMRI) — `way/1424968834`: `-6.739376, 108.552975`
4. `DM04` Terminal Kertawangunan (DAMRI) — `node/1847844723` (dalam `way/177421464`): `-6.972576, 108.525339`
5. `DM05` Terminal Sindang Indramayu (DAMRI) — `way/234844853` (*Terminal Antarkota Indramayu*, Kec. Sindang): `-6.353594, 108.309919`

## 3. Verifikasi Transfer PostGIS (`<= 450 m`)
- `DM02` Terminal Leuwipanjang ↔ `bdg:mjt:node:11953687683` (`MJT001` Terminal Leuwipanjang, 108 m) & `bdg:mjt:node:3384018115` (`MJT019` Leuwipanjang Soekarno Hatta, 162 m).
- `DM03` Terminal Harjamukti ↔ `bdg:tc:node:13098046327` (`TC01` Terminal Harjamukti BRT Trans Cirebon K2, 85 m).
- `DM01` BIJB Kertajati, `DM04` Terminal Kertawangunan, dan `DM05` Terminal Sindang Indramayu tidak memiliki stop moda lain dalam radius `450 m` sehingga tidak dibuat transfer jalan kaki buatan.
