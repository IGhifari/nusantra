# Sumber Data & Keputusan — MRT Jakarta, LRT Jabodebek, & LRT Jakarta

Tanggal akses & verifikasi: **3 Desember 2026**

## 1. Daftar Sumber Resmi & Geospasial

| Layanan | Sumber | URL | Keterangan |
|---|---|---|---|
| MRT Jakarta (Fase 1) | PT MRT Jakarta (Perseroda) | https://jakartamrt.co.id | 13 stasiun Lebak Bulus Grab – Bundaran HI Bank DKI, headway 5 mnt peak / 10 mnt off-peak, waktu tempuh ~30 mnt, jam operasional 05.00–24.00 WIB. |
| Tarif MRT Jakarta | Pergub DKI Jakarta No. 34 Tahun 2019 (via Wikipedia ID & CNBC Indonesia) | https://id.wikipedia.org/wiki/MRT_Jakarta | Matriks tarif resmi 13×13 antar-stasiun (Rp3.000 – Rp14.000). |
| MRT Jakarta Fase 2A | PT MRT Jakarta / Antara / Detik | https://jakartamrt.co.id | Bundaran HI – Monas (Thamrin, Monas) target operasi akhir 2027; hingga Kota 2029. Belum aktif per 3 Des 2026. |
| LRT Jabodebek | PT KAI (Persero) Divisi LRT Jabodebek | https://www.kai.id | 18 stasiun (12 Cibubur Line Dukuh Atas–Harjamukti, 14 Bekasi Line Dukuh Atas–Jatimulya, 8 stasiun berbagi Dukuh Atas–Cawang). Transit lintas gratis di Stasiun Cawang. |
| Tarif LRT Jabodebek | PT KAI / Kementerian Perhubungan (via Detik & IndonesiaBaik) | https://www.kai.id | Rp5.000 km pertama + Rp700/km berikutnya; batas maksimal Rp20.000 jam sibuk (Senin–Jumat 06.00–08.59 & 16.00–19.59 WIB) dan Rp10.000 off-peak / akhir pekan. |
| LRT Jakarta (Fase 1A + 1B) | PT LRT Jakarta / Jakpro / BeritaJakarta / Wikipedia ID | https://www.lrtjakarta.co.id , https://id.wikipedia.org/wiki/LRT_Jakarta | 6 stasiun Fase 1A (Pegangsaan Dua–Velodrome) + 5 stasiun Fase 1B (Velodrome–Manggarai), tarif flat Rp5.000, headway ~10 mnt. |
| Koordinat Stasiun | OpenStreetMap Nominatim & Wikidata (P625) | https://nominatim.openstreetmap.org , https://www.wikidata.org | Cross-check OSM `node`/`way` dan Wikidata P625 untuk seluruh 40 stasiun aktif. |

## 2. Perbedaan Antar Sumber & Resolusi

1. **Status MRT Jakarta Fase 2A (Bundaran HI – Kota):**
   - Beberapa artikel lama memperkirakan segmen Bundaran HI–Monas beroperasi 2026, namun update resmi PT MRT Jakarta menargetkan uji coba pertengahan 2027 dan operasi publik akhir 2027.
   - **Keputusan:** Hanya memasukkan 13 stasiun Fase 1 aktif per 3 Desember 2026.

2. **Nama & Status Stasiun LRT Jakarta Fase 1B (Velodrome – Manggarai):**
   - Perencanaan awal Jakpro menyebut *Pramuka BPKP* dan *Pasar Pramuka*, sedangkan pelaksanaan operasional Fase 1B (uji coba penuh publik Okt–Nov 2026) menggunakan 5 stasiun: **Rawamangun (S07)**, **Pramuka (S08)**, **Matraman (S09)**, **Proklamasi (S10)**, dan **Manggarai (S11)**.
   - Laporan operasional akhir 2026 mencatat **Stasiun Matraman** dan **Stasiun Proklamasi** masih dalam penyelesaian akses/integrasi sehingga kereta sementara lewat langsung (tidak berhenti).
   - **Keputusan:** Memasukkan 9 stasiun yang melayani naik-turun penumpang per 3 Des 2026 (`Pegangsaan Dua` s.d. `Pramuka`, lalu `Manggarai`). `Matraman` dan `Proklamasi` dicatat sebagai belum berhenti dan tidak dimasukkan dulu agar perencana rute tidak mengarahkan penumpang turun di stasiun non-aktif.

3. **Koordinat Stasiun LRT Pulomas di Wikidata vs OSM:**
   - Entri Wikidata `Q9971976` (Pulomas LRT) tercatat menyalin koordinat Stasiun Equestrian (`-6.1841, 106.8913`).
   - **Keputusan:** Menggunakan koordinat terverifikasi OpenStreetMap `node/5984702928` (`way/1214332415`, `-6.177310, 106.893393`, Jl. Raya Kayu Putih, Pulo Gadung) yang tepat berada di antara Boulevard Selatan dan Equestrian.

4. **Koordinat Stasiun MRT Bawah Tanah (M08–M13):**
   - Enam stasiun bawah tanah MRT Jakarta (`Senayan Mastercard` s.d. `Bundaran HI Bank DKI`) tidak memiliki entri building `way` di Nominatim; koordinat diambil dari Wikidata P625 resmi (`Q61365153` s.d. `Q52906919`) yang konsisten sepanjang koridor Jl. Jenderal Sudirman – M.H. Thamrin.

## 3. Keputusan Arsitektur (Dikonfirmasi User)

- **Struktur `mode`:** 4 mode di DB & API (`krl`, `transjakarta`, `mrt`, `lrt`) melalui migrasi idempoten `db/migrations/009_add_mrt_and_lrt.sql` (memperluas `CHECK` constraint pada `stops`, `routes`, `fares`).
- **Tarif per operator:**
  - **MRT Jakarta (`MRT-REG`):** Matriks tarif resmi 13×13 Pergub DKI 34/2019 (`Rp3.000`–`Rp14.000`) untuk stasiun `M01`–`M13`, dengan fallback berbasis jarak `MRT-REG` untuk stasiun mendatang.
  - **LRT Jabodebek (`LRT-JB-PEAK` / `LRT-JB-OFFPEAK`):** `Rp5.000` km pertama + `Rp700`/km, cap `Rp20.000` jam sibuk (Senin–Jumat 06.00–08.59 & 16.00–19.59 WIB) dan `Rp10.000` off-peak / akhir pekan. Terintegrasi antar Cibubur Line & Bekasi Line saat transit di Stasiun Cawang. Karena jarak dihitung lewat PostGIS dari koordinat stasiun, ditandai `fare_estimated: true`.
  - **LRT Jakarta (`LRT-JKT`):** Tarif flat `Rp5.000` per perjalanan, terpisah dari LRT Jabodebek.
  - **Antar-operator:** Bayar terpisah saat pindah operator (tanpa cap integrasi JakLingko Rp10.000).
- **Transfer antar-moda:**
  - Otomatis via PostGIS `ST_DWithin <= 450 m` antara stasiun MRT/LRT dengan KRL/TransJakarta/moda lain.
  - Ditambah 2 jalur integrasi resmi > 450 m: **JPM Dukuh Atas** (`MRT Dukuh Atas BNI` <-> `LRT Jabodebek Dukuh Atas`, ~535 m / 7 mnt) dan **Kawasan Integrasi Manggarai** (`LRT Jakarta Manggarai` <-> `KRL Manggarai`, ~507 m / 6.5 mnt).
