# PRD: Transit Companion (KRL & TransJakarta)

Versi 0.2 (draft) · 30 November 2026 · Proyek portofolio, dikerjakan solo

## 1. Ringkasan

Transit Companion adalah web app ringan (PWA) untuk pengguna transportasi umum Jabodetabek. Aplikasi ini membantu pengguna merencanakan rute gabungan KRL + TransJakarta beserta estimasi tarif dan waktu tempuh, serta menampilkan laporan kondisi stasiun/halte dari sesama penumpang (kepadatan dan gangguan).

Produk ini dirancang agar tidak bergantung pada data real-time resmi dari operator. Kesan "real-time" datang dari laporan komunitas, sedangkan perencanaan rute memakai data statis.

## 2. Latar Belakang dan Masalah

- Informasi kepadatan gerbong atau halte dan gangguan jalur biasanya tersebar di media sosial dan grup chat, tidak terstruktur, dan cepat basi.
- Perencanaan rute gabungan antarmoda (misalnya KRL lanjut bus) memerlukan membuka beberapa aplikasi.
- Data real-time resmi tidak tersedia sebagai API publik yang stabil, sehingga solusi harus bekerja tanpa itu.

## 3. Tujuan dan Non-Tujuan

### Tujuan

1. Pengguna bisa mendapat saran rute KRL + TransJakarta dari titik A ke B dalam waktu kurang dari 3 detik.
2. Pengguna bisa melapor kondisi stasiun/halte dalam kurang dari 15 detik (maksimal 3 ketukan).
3. Laporan yang tampil relevan dan tidak menyesatkan lewat sistem upvote dan masa kedaluwarsa.
4. Proyek selesai dan bisa didemokan (MVP live) dalam 6 minggu.

### Non-Tujuan (di luar scope MVP)

- Data posisi kendaraan live atau jadwal real-time resmi.
- Pembelian tiket atau pembayaran.
- Dukungan moda lain (MRT, LRT, angkot, ojek online).
- Aplikasi native iOS/Android (cukup PWA).
- Cakupan seluruh lintas KRL. MVP hanya Bogor Line (Jakarta Kota ke Bogor, tanpa cabang Nambo). Lintas lain ditambah setelah MVP berjalan tanpa bug.

## 4. Target Pengguna

**Persona utama: komuter harian.** Mahasiswa atau pekerja yang naik KRL dan/atau TransJakarta hampir tiap hari, membuka aplikasi lewat HP, ingin tahu kondisi sebelum berangkat atau saat di perjalanan.

**Persona sekunder: pengguna sesekali.** Orang yang jarang naik transportasi umum dan butuh panduan rute serta tarif.

## 5. User Stories

| ID | Sebagai | Saya ingin | Supaya |
| --- | --- | --- | --- |
| US-1 | Pengguna | memilih asal dan tujuan lalu melihat rute gabungan | tahu harus naik apa dan transit di mana |
| US-2 | Pengguna | melihat estimasi tarif dan waktu tempuh | bisa menyiapkan biaya dan waktu |
| US-3 | Pengguna | mencari stasiun/halte terdekat dari lokasi saya | cepat menemukan titik naik |
| US-4 | Pengguna | melapor kepadatan atau gangguan di stasiun/halte | membantu penumpang lain |
| US-5 | Pengguna | melihat laporan terbaru di stasiun/halte tertentu | memutuskan rute atau waktu berangkat |
| US-6 | Pengguna | memberi upvote pada laporan yang akurat | laporan yang benar naik ke atas |
| US-7 | Admin | menyembunyikan laporan spam atau tidak pantas | menjaga kualitas data |
| US-8 | Pengguna | membuka aplikasi dengan cepat dari layar utama HP | nyaman dipakai saat bergerak |

## 6. Kebutuhan Fungsional

### 6.1 Peta dan Pencarian Stasiun/Halte (Must)

- FR-1: Menampilkan peta dengan marker stasiun KRL (lintas MVP) dan halte TransJakarta.
- FR-2: Pencarian stasiun/halte berdasarkan nama.
- FR-3: Tombol "terdekat dari saya" memakai geolocation browser (dengan izin pengguna).

### 6.2 Perencana Rute Gabungan (Must)

- FR-4: Pengguna memilih asal dan tujuan (stasiun/halte).
- FR-5: Sistem mencari rute berdasarkan graf jaringan: node = stasiun/halte, edge = perjalanan antar perhentian berurutan, ditambah edge transit antarmoda yang dipetakan manual.
- FR-6: Menampilkan hingga 3 alternatif rute, diurutkan menurut waktu tempuh, lengkap dengan langkah per langkah (naik di mana, turun di mana, pindah ke mana).
- FR-7: Estimasi waktu tempuh dihitung dari jumlah perhentian dikalikan rata-rata waktu per perhentian, ditambah waktu transit dan estimasi tunggu berbasis headway rata-rata. Label hasil sebagai "estimasi".
- FR-8: Estimasi tarif: KRL berdasarkan jarak atau pasangan stasiun asal-tujuan, TransJakarta tarif flat. Tabel tarif diinput manual dan mudah diperbarui.

### 6.3 Laporan Komunitas (Must)

- FR-9: Formulir laporan cepat: pilih stasiun/halte, jenis laporan (kepadatan: lengang / ramai / penuh sesak; gangguan: keterlambatan / jalur terganggu / lainnya), catatan opsional maksimal 140 karakter.
- FR-10: Setiap laporan menyimpan timestamp dan ditampilkan sebagai "x menit lalu".
- FR-11: Laporan otomatis kedaluwarsa (disembunyikan dari tampilan utama) setelah jendela waktu tertentu, default 60 menit untuk kepadatan dan 3 jam untuk gangguan.
- FR-12: Upvote pada laporan (satu suara per pengguna per laporan). Laporan diurutkan berdasarkan kombinasi kebaruan dan jumlah upvote.
- FR-13: Ringkasan status per stasiun/halte, misalnya "Ramai · 3 laporan dalam 30 menit terakhir".
- FR-14: Pembatasan laju (rate limit): maksimal 5 laporan per pengguna atau perangkat per jam.

### 6.4 Pembaruan Langsung (Should)

- FR-15: Laporan baru muncul di halaman stasiun/halte yang sedang dibuka tanpa refresh, memakai WebSocket (fallback polling jika gagal).

### 6.5 Akun dan Moderasi (Should)

- FR-16: Pelaporan dan upvote bisa dilakukan sebagai tamu (identitas perangkat anonim) agar hambatan rendah. Login ditunda sampai setelah MVP.
- FR-17: Panel admin sederhana untuk menyembunyikan atau menghapus laporan, dan tombol "laporkan penyalahgunaan" pada setiap laporan.

### 6.6 PWA (Should)

- FR-18: Dapat dipasang ke layar utama HP, memiliki manifest, ikon, dan cache untuk aset statis serta data jaringan statis.
- FR-19: Tampilan responsif mobile-first dengan dukungan dark mode.

### 6.7 Nice to Have (setelah MVP)

- Rute favorit tersimpan.
- Notifikasi push untuk gangguan di lintas favorit.
- Penambahan lintas KRL dan koridor TransJakarta lainnya.
- Impor otomatis berkala dari sumber data terbuka.

## 7. Data

| Data | Sumber | Cara pengelolaan |
| --- | --- | --- |
| Halte, rute, urutan perhentian TransJakarta | Dataset GTFS Transjakarta (TUMI Data Hub, terakhir diperbarui April 2024) | Impor sekali ke database lewat skrip, validasi manual |
| Stasiun dan urutan KRL | Tidak ditemukan dataset publik resmi; daftar stasiun Bogor Line diambil dari Wikipedia (KAI Commuter Bogor Line) | Input manual untuk Bogor Line: 24 stasiun aktif (file stasiun\_bogor\_line.xlsx); koordinat masih harus diisi dari OpenStreetMap atau Google Maps |
| Titik transit KRL ke halte | Tidak tersedia di dataset | Dipetakan manual |
| Tarif KRL dan TransJakarta | Situs resmi operator | Tabel/JSON manual, cek ulang sebelum rilis |
| Headway rata-rata | Perkiraan dari jadwal publik | Konstanta per lintas, dapat diubah |
| Laporan kepadatan dan gangguan | Pengguna | Disimpan di database sendiri |

Catatan lisensi: dataset GTFS Transjakarta tidak mencantumkan lisensi yang jelas. Untuk proyek portofolio non-komersial, cantumkan atribusi sumber di README dan halaman "Tentang", dan jangan klaim data sebagai milik sendiri. Verifikasi ulang ketersediaan dan lisensi data sebelum rilis publik.

## 8. Kebutuhan Non-Fungsional

- **Performa:** hasil rute tampil kurang dari 3 detik; halaman awal kurang dari 2 detik pada koneksi 4G.
- **Ketahanan:** aplikasi tetap berfungsi tanpa API pihak ketiga karena semua data jaringan ada di database sendiri.
- **Keamanan dan privasi:** lokasi pengguna hanya dipakai di sisi klien untuk mencari terdekat dan tidak disimpan; identitas tamu berupa ID acak; validasi dan sanitasi semua input laporan; rate limit di API.
- **Aksesibilitas:** kontras warna memadai, ukuran target ketuk minimal 44 px, label jelas untuk pembaca layar.
- **Kompatibilitas:** browser modern di Android dan iOS (Chrome, Safari), serta desktop.
- **Pemeliharaan:** skrip impor data dapat dijalankan ulang; tarif dan headway terpisah dari kode.

## 9. Arsitektur dan Tech Stack (usulan)

- **Frontend:** Next.js (PWA), Tailwind CSS, library peta (Leaflet dengan tile OpenStreetMap, mengikuti kebijakan penggunaan tile).
- **Backend:** Express.js, REST API, WebSocket untuk pembaruan laporan.
- **Database:** PostgreSQL dengan ekstensi PostGIS untuk query stasiun/halte terdekat (FR-3).
- **Routing:** algoritma graf sendiri (Dijkstra atau A\*) di backend atas graf yang dibangun dari tabel perhentian dan transit.
- **Hosting:** disesuaikan dengan kebutuhan demo (frontend di platform statis/serverless, backend dan database di layanan gratis atau murah).

Tabel inti yang diperlukan: stops, routes, route\_stops, transfers, fares, reports, report\_votes, users/devices.

## 10. Metrik Keberhasilan

Karena ini proyek portofolio, metrik dibagi menjadi dua jenis.

**Metrik produk (jika diuji ke pengguna nyata):**

- Persentase pencarian rute yang menghasilkan minimal 1 hasil: target di atas 90% untuk pasangan perhentian di dalam cakupan.
- Waktu rata-rata membuat laporan: di bawah 15 detik.
- Jumlah laporan per hari dan rasio upvote terhadap laporan sebagai indikator keterlibatan.

**Metrik proyek:**

- MVP live dengan URL publik dan README yang jelas.
- Setidaknya 5-10 orang teman mencoba dan memberi masukan.
- Studi kasus singkat di portofolio (masalah, keputusan desain, hasil).

## 11. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Data KRL tidak tersedia secara otomatis | Rute KRL tidak lengkap | Input manual 1 lintas dulu, perluas bertahap |
| Lisensi data GTFS tidak jelas | Masalah penggunaan | Atribusi, hanya non-komersial, cek ulang sebelum rilis |
| Data GTFS usang atau memiliki error | Rute tidak akurat | Validasi dengan validator GTFS, cek manual halte populer |
| Laporan spam atau palsu | Kepercayaan turun | Rate limit, upvote, kedaluwarsa otomatis, moderasi admin |
| Sedikit pengguna sehingga sedikit laporan | Fitur terlihat kosong | Seed data demo yang diberi label jelas, undang kelompok kecil (komunitas kampus) |
| Scope membesar | Proyek tidak selesai | Patuhi daftar Non-Tujuan; fitur Nice to Have hanya setelah MVP live |
| Estimasi waktu tidak akurat | Pengguna salah paham | Label "estimasi", tampilkan asumsi, jangan klaim real-time |

## 12. Rencana Pengerjaan (estimasi 6 minggu, 10-15 jam/minggu)

| Minggu | Fokus | Hasil |
| --- | --- | --- |
| 1 | Setup proyek, desain skema database, impor GTFS TransJakarta, input data KRL 1 lintas | Database terisi, peta menampilkan marker |
| 2 | API stasiun/halte, pencarian, "terdekat dari saya", halaman detail | FR-1 sampai FR-3 selesai |
| 3 | Graf jaringan dan algoritma rute, data transit dan tarif | FR-4 sampai FR-8 selesai |
| 4 | Laporan komunitas: formulir, upvote, kedaluwarsa, ringkasan status, rate limit | FR-9 sampai FR-14 selesai |
| 5 | WebSocket, akun tamu, panel admin sederhana, PWA | FR-15 sampai FR-19 selesai |
| 6 | Polesan UI, pengujian dengan teman, perbaikan bug, deploy, README dan studi kasus | MVP live dan siap dipamerkan |

## 13. Pertanyaan Terbuka

1. Lintas KRL untuk MVP: sudah diputuskan Bogor Line. Lintas lain menyusul setelah MVP berjalan tanpa bug.
2. Data KRL: daftar stasiun Bogor Line sudah ada. Yang masih terbuka: koordinat stasiun, tarif KRL, dan titik transit ke halte TransJakarta.
3. Identitas pengguna: untuk MVP tamu saja, tanpa login (dapat diubah jika perlu).
4. Berapa lama masa kedaluwarsa laporan yang paling masuk akal setelah diuji ke pengguna nyata?
5. Apakah perlu izin atau konfirmasi lisensi dari Transjakarta sebelum aplikasi dipublikasikan luas?

## 14. Lampiran: Definisi Selesai (Definition of Done) MVP

- Semua fitur Must (6.1, 6.2, 6.3) berfungsi di HP dan desktop.
- Aplikasi dapat diakses lewat URL publik dan dapat dipasang sebagai PWA.
- README memuat deskripsi, tangkapan layar, cara menjalankan, sumber data dan atribusi, serta keterbatasan yang diketahui.
- Tidak ada kunci rahasia di repositori; input pengguna divalidasi.
