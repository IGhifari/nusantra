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
| LRT Jakarta | PT LRT Jakarta; DJKA (30 Oktober 2026) | https://djka.kemenhub.go.id/post/view?id=4069 | Routing hanya Fase 1A, 6 stasiun Pegangsaan Dua–Velodrome. Operasi komersial Fase 1B belum terverifikasi pada 16 Desember 2026; bukan layanan penumpang yang dijanjikan. |
| Koordinat Stasiun | OpenStreetMap Nominatim & Wikidata (P625) | https://nominatim.openstreetmap.org , https://www.wikidata.org | Cross-check OSM `node`/`way` dan Wikidata P625 untuk seluruh 40 stasiun aktif. |

## 2. Perbedaan Antar Sumber & Resolusi

1. **Status MRT Jakarta Fase 2A (Bundaran HI – Kota):**
   - Beberapa artikel lama memperkirakan segmen Bundaran HI–Monas beroperasi 2026, namun update resmi PT MRT Jakarta menargetkan uji coba pertengahan 2027 dan operasi publik akhir 2027.
   - **Keputusan:** Hanya memasukkan 13 stasiun Fase 1 aktif per 3 Desember 2026.

2. **Nama & Status Stasiun LRT Jakarta Fase 1B (Velodrome – Manggarai):**
   - Klaim sebelumnya mengenai sembilan stasiun komersial dan dua stasiun yang dilewati tidak memiliki bukti operasional spesifik yang cukup. Uji coba dan peresmian tidak membuktikan layanan komersial atau akses penumpang reguler.
   - [DJKA, 30 Oktober 2026](https://djka.kemenhub.go.id/post/view?id=4069) masih membahas pekerjaan, pengujian, dan persyaratan pengajuan izin operasi Fase 1B. Sumber ini tidak membuktikan bahwa layanan komersial telah dibuka pada 16 Desember 2026.
   - **Koreksi 060 (disetujui 16 Desember 2026):** `LJ` hanya melayani `LJ01`–`LJ06` dalam dua arah. `LJ07`, `LJ08`, dan `LJ11` tetap dapat dicari sebagai infrastruktur, dengan pemberitahuan belum terverifikasi; enam entri route-stop dan seluruh 11 transfer terkait dihapus. Tidak dibuat pemberhentian atau jadwal pengganti.
   - Dua shape OSM yang sudah ada dipotong pada proyeksi Velodrome di garis terverifikasi, tanpa menggambar jalur baru. Jarak kumulatif arah balik dimulai ulang di Velodrome. Koordinat stasiun tidak diubah.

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
  - Pengecualian khusus **JPM Dukuh Atas** (`mrt:M12` <-> `lrt:JB01`) tetap menggunakan nilai tersimpan 533 m / 7,1 mnt. [Laporan Tahunan MITJ 2023](https://mitj.co.id/wp-content/uploads/2024/08/Annual-Report-MITJ-2023.pdf) mendokumentasikan pengoperasian JPM. Nilai jarak/waktu adalah estimasi dataset, bukan ukuran jalur resmi dari sumber tersebut. Ambang otomatis tidak dilonggarkan.
  - Transfer **LRT Manggarai–KRL Manggarai** 507 m dihapus melalui 060. Akses komersial untuk pasangan stasiun ini belum terverifikasi; bukan pengecualian jarak yang dapat dipertahankan.

## 4. Isolasi pengujian migrasi historis (16 Desember 2026)

Replay 019 dan 026 pada tes Bodetabek memakai satu koneksi dan transaksi yang selalu di-rollback, termasuk saat assertion gagal. Wrapper transaksi SQL dilepas hanya pada salinan di memori tes; migrasi historis tidak diubah. Snapshot tujuh tabel memastikan seluruh rekaman tetap sama setelah replay. Replay tanpa rollback dapat menghidupkan kembali transfer Harjamukti–Buperta yang dihapus oleh 060, serta menulis ulang route-stop, tarif, jam layanan, dan atribusi lama.
