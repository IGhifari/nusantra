# Sumber Data KRL Commuter Line Tanjung Priok (Pink Line) & KA Bandara Soekarno-Hatta (Basoetta)

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Sumber Data

### A. Commuter Line Tanjung Priok (Pink Line)
1. **Wikipedia Bahasa Indonesia & Inggris — Commuter Line Tanjung Priok**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Tanjung_Priok`, `https://en.wikipedia.org/wiki/KAI_Commuter_Tanjung_Priok_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: 5 stasiun aktif (`TP01` Jakarta Kota, `TP02` Kampung Bandan, `TP03` Ancol, `TP04` Jakarta International Stadium, `TP05` Tanjung Priok), aturan satu arah Stasiun JIS (hanya berhenti arah barat menuju Jakarta Kota; arah timur menuju Tanjung Priok melintas langsung), warna pink.
2. **Berita operasional Stasiun JIS (Juni 2026) & Gapeka:**
   - Kumparan, IDN Times, Katadata, KeretaApiKita, FortuneIDN (diakses `2026-12-03`): Stasiun JIS mulai melayani naik-turun penumpang sejak Juni 2026 (Peron 1 arah Ancol/Kampung Bandan/Jakarta Kota); headway Pink Line ~30 menit, operasional ~05.00–21.00 WIB.
3. **Koordinat OSM Nominatim & cross-check Wikidata P625 (akses `2026-12-03`):**
   - `Ancol` (`TP03`): OSM `node/5124126895` (`-6.128115, 106.845137`), selisih `14,2 m` dari Wikidata.
   - `Jakarta International Stadium` (`TP04`): OSM `way/1527894677` (`-6.122963, 106.860816`), selisih `46,8 m` dari Wikidata (terkonfirmasi `node/5726702622` & `node/13923399593`).
   - `Tanjung Priok` (`TP05`): OSM `node/5023480157` (`-6.110691, 106.881498`), terkonfirmasi `way/28867510` bangunan Stasiun Tanjung Priuk.
   - `Jakarta Kota` (`B01`, `id=1`) & `Kampung Bandan` (`C07`, `id=577`): memakai ulang stop existing (`0 m`).

### B. KA Bandara Soekarno-Hatta (Commuter Line Basoetta)
4. **Wikipedia Bahasa Indonesia & Inggris — Commuter Line Bandara Soekarno-Hatta**
   - URL: `https://id.wikipedia.org/wiki/Commuter_Line_Bandara_Soekarno-Hatta`, `https://en.wikipedia.org/wiki/Soekarno%E2%80%93Hatta_Airport_Commuter_Line`
   - Tanggal akses: `2026-12-03`
   - Isi: Rute reguler 6 stasiun (`A01` Manggarai, `A02` BNI City, `A03` Duri, `A03a` Rawa Buaya [sejak 1 Maret 2024], `A04` Batu Ceper, `A05` Bandara Soekarno-Hatta), warna biru dongker `#2D2A70`, waktu tempuh reguler ~46–48 menit, headway ~30 menit, serta perpanjangan terbatas 3x PP/hari ke Bogor–Depok Baru sejak 1 Desember 2026.
5. **Berita tarif & Gapeka 2026 (1 Desember 2026):**
   - Kompas, Antara, Detik, CNN Indonesia, Tirto, NTVNews, Owrite, BankMega (diakses `2026-12-03`): sistem tempat duduk bernomor (bukan KRL subsidi), gerbang & tiket terpisah; tarif reguler Jakarta (Manggarai/BNI City/Duri)–Bandara SHIA Rp70.000, parsial Rawa Buaya/Batu Ceper Rp35.000, serta layanan terbatas Bogor/Depok Baru–SHIA 3x PP/hari (Rp85.000 promo / Rp130.000 normal).
6. **Koordinat OSM Nominatim & cross-check Wikidata P625 (akses `2026-12-03`):**
   - `Bandara Soekarno-Hatta` (`A05`): OSM `way/475871027` (`-6.127402, 106.652188`), selisih `2,9 m` dari Wikidata (`-6.127382, 106.652205`).
   - 5 stasiun lainnya (`Manggarai`, `BNI City`, `Duri`, `Rawa Buaya`, `Batu Ceper`): memakai ulang stop KRL existing (`0 m`).

---

## 2. Perbedaan Antar Sumber & Keputusan

| Topik | Perbedaan Antar Sumber | Keputusan yang Diambil |
| --- | --- | --- |
| **Pink Line — 4 vs 5 stasiun (Stasiun JIS satu arah)** | Sumber lama (sebelum Juni 2026) mencantumkan 4 stasiun tanpa JIS; sejak Juni 2026 Stasiun JIS (`TP04`) aktif melayani arah barat (`Tanjung Priok -> Jakarta Kota`), sedangkan arah timur melintas langsung. | Pada `krl:tanjung-priok-line`: `direction_id = 0` (`Jakarta Kota -> Tanjung Priok`, 4 stasiun, melewati JIS) dan `direction_id = 1` (`Tanjung Priok -> Jakarta Kota`, 5 stasiun, berhenti di JIS). Warna `#DB2777` (kontras WCAG AA 4,60:1 vs `#EF509A` 3,1:1). |
| **KA Bandara — cakupan rute (reguler 6 stasiun vs perpanjangan Bogor 3x PP)** | Mayoritas perjalanan (headway ~30 mnt) melayani `Manggarai – Bandara Soekarno-Hatta` (6 stasiun); per 1 Des 2026 ada 3x PP/hari relasi terbatas `Bogor – Depok Baru – Manggarai – SHIA`. | Sesuai keputusan user: dimasukkan rute reguler **`krl:basoetta`** (`Manggarai – BNI City – Duri – Rawa Buaya – Batu Ceper – Bandara Soekarno-Hatta`, headway `30.0 mnt`, waktu tempuh realistis `48 mnt` via `est_minutes_from_prev`). Relasi terbatas 3x PP Bogor–SHIA didokumentasikan di sini. |
| **KA Bandara — tarif terpisah dari `KRL-REG`** | KA Bandara memiliki gerbang & tiket terpisah (bukan KRL subsidi Rp3.000). Skema `routes.mode` hanya menerima `'krl'` atau `'transjakarta'`. | Sesuai keputusan user: tanpa mengubah skema tabel, `routing.js` menghitung tarif KA Bandara (`route_code === 'A'`) terpisah dari integrasi `KRL-REG` dengan tarif parsial (Rp70.000 Jakarta–Bandara SHIA, Rp35.000 Rawa Buaya/Batu Ceper–SHIA atau antarkota, Rp10.000 segmen pendek Manggarai–BNI City–Duri) dan menandai `fare_estimated = true`. |
| **Jarak antar-stasiun** | Jarak segmen baru (`Ancol`, `JIS`, `Tanjung Priok`, `Bandara Soekarno-Hatta`) tidak memiliki tabel PDF resmi 2026 terbuka. | Dihitung langsung dengan PostGIS `ST_Distance` dari koordinat OSM terverifikasi + `metadata.distance_source = "postgis_estimated"`, sehingga `fare_estimated = true` untuk leg yang memakai stasiun baru. |
