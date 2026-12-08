# Sumber data bus Surabaya Raya

Migrasi `035_add_surabaya_bus_network.sql` memakai data © OpenStreetMap contributors yang tersedia di bawah [Open Database License 1.0](https://www.openstreetmap.org/copyright). Snapshot diperiksa pada 8 Desember 2026. Tarif dan jam layanan menggunakan sumber yang disebutkan di bawah.

## Perolehan data dan cakupan

Katalog [Overpass API](https://maps.mail.ru/osm/tools/overpass/api/interpreter) dicari dengan kueri berikut, lalu diperiksa berdasarkan nama, operator, jaringan, nomor koridor, dan terminal.

```overpass
[out:json][timeout:35];
(
  rel["route"="bus"](-8.0,111.7,-6.60,113.55);
  rel["route_master"="bus"](-8.0,111.7,-6.60,113.55);
);
out tags;
```

Untuk masing-masing relasi yang dipakai, OSM API v0.6 menyediakan daftar anggota berurutan dan koordinat node di `/api/0.6/relation/{id}/full.json`. Seed mengambil anggota `platform`, `platform_entry_only`, dan `platform_exit_only` dalam urutan aslinya. Node Terminal Bunder memakai koordinat anggota relasi [10841176385](https://www.openstreetmap.org/node/10841176385) dan nama dari [way terminal 1577402297](https://www.openstreetmap.org/way/1577402297) yang memuat node itu.

- **Suroboyo Bus R1, Terminal Purabaya ↔ Rajawali.** Arah [9788759](https://www.openstreetmap.org/relation/9788759) memuat 23 halte dan arah [9788760](https://www.openstreetmap.org/relation/9788760) memuat 25 halte. Setelah deduplikasi berdasarkan ID OSM, ada **46 halte**.
- **Trans Jatim K1, Terminal Porong → Terminal Bunder.** [Relasi 17520665](https://www.openstreetmap.org/relation/17520665) memuat **18 halte**.
- **Trans Jatim K2, Terminal Kertajaya → Dukuh Menanggal.** [Relasi 17519350](https://www.openstreetmap.org/relation/17519350) memuat **17 halte**.
- **Trans Jatim K3, Terminal Kertajaya → Terminal Bunder.** [Relasi 17518647](https://www.openstreetmap.org/relation/17518647) memuat **22 halte**. K1/K3 berbagi Terminal Bunder dan K2/K3 berbagi Terminal Kertajaya, sehingga total Trans Jatim **55 halte**.

Terminal Purabaya dan Dukuh Menanggal dipakai oleh kedua operator. Masing-masing mempunyai satu baris per moda dengan koordinat OSM yang sama, sehingga ada **101 baris halte bus dari 99 objek OSM**. Jarak antarpemberhentian dihitung dengan Haversine. Estimasi waktu perjalanan menggunakan jarak antartitik dan kecepatan asumsi, sehingga lintasan dengan halte yang belum terpetakan dapat memiliki celah besar.

### Cakupan yang belum bisa dirutekan

- **Suroboyo Bus R1** pada perpanjangan Rajawali–Tanjung Perak. Relasi yang dipakai berhenti di Rajawali. [Cakupan layanan Pemkot Surabaya](https://www.surabaya.go.id/id/berita/80528/suroboyo-bus-makin-diminati-penumpang-naik-3-kali-lipat-dalam-6-tahun)
- **R2 Kejawan Putih Tambak–UNESA** memiliki relasi lama ITS–UNESA dengan empat anggota halte. **SBT Purabaya–Alun-Alun Contong** memiliki satu anggota halte per arah. Relasi lama **Joyoboyo–Jono Soewojo** hanya punya tiga anggota halte dan belum mencakup perpanjangan ke Osowilangun/Romokalisari. Relasi lama Gunung Anyar–Kenjeran memiliki enam anggota halte dan terminalnya berbeda dari R4. [ITS–UNESA](https://www.openstreetmap.org/relation/9788971), [SBT](https://www.openstreetmap.org/relation/9789001), [Joyoboyo–Jono Soewojo](https://www.openstreetmap.org/relation/13130305), [Gunung Anyar–Kenjeran](https://www.openstreetmap.org/relation/9969904)
- **R4 Purabaya–UNAIR C/ITS** dan **R5 Benowo–Tunjungan** belum memiliki relasi OSM yang cocok dalam penelusuran. [R4 oleh Dishub Surabaya](https://www.youtube.com/watch?v=pZ62A71yOpc), [laporan peluncuran R5](https://www.detik.com/jatim/berita/d-8216825/suroboyo-bus-mulai-layani-rute-benowo-tunjungan-ada-16-armada)
- **Trans Jatim arah balik K1, K2, dan K3** serta **K4 Bunder–Paciran**, **K5 Purabaya–Bangkalan**, **K6 Kertajaya–Porong**, dan **K7 Lamongan–Dukun–Paciran** belum ditemukan dalam katalog relasi OSM yang diperiksa. K1–K3 memiliki peron khusus arah, sehingga aplikasi hanya menyediakan arah yang tercatat. [Cakupan Pemprov Jatim](https://mail.bakorwilbojonegoro.jatimprov.go.id/peringati-harhubnas-2026-gubernur-khofifah-gratiskan-trans-jatim-dan-ajak-warga-beralih-ke-transportasi-publik), [peluncuran K7](https://mail.dp3ak.jatimprov.go.id/berita/link/3130)

## Tarif reguler dan jam WIB

- **Suroboyo Bus.** `SBY-SUROBOYO-BUS` memakai Rp5.000 untuk penumpang umum. Tarif pelajar atau mahasiswa Rp2.500 dengan bukti yang diatur dalam Pasal 9. Jendela 05.30–21.00 WIB mengikuti panduan Pemkot, dengan estimasi headway 15 menit. [Perwali 22/2023 dan status berlaku](https://jdih.surabaya.go.id/peraturan/4292), [lampiran tarif](https://pemerintahan.surabaya.go.id/basis-data/storage/regulations/JDfzKqhIprSwrlFPrdG1yR73rhRBsWdh34Uazq0r.pdf#page=16), [panduan jam layanan](https://tourism.surabaya.go.id/api/helper/show-file/ebook-files/76cf9bc8-fe76-426a-8fa3-efb3808354a4)
- **Trans Jatim reguler.** `JTM-TRANS-JATIM` memakai Rp5.000 untuk penumpang umum. Tarif pelajar dan santri Rp2.500. Jendela WIB mengikuti `opening_hours` relasi OSM, yaitu K1/K3 05.00–21.00 dan K2 04.00–21.00. Publikasi Pemprov mengonfirmasi 05.00–21.00 untuk K1. Headway K1 diperkirakan 15 menit dan K2/K3 20 menit. [Tarif dan jam K1 dari Pemprov](https://api.minio.jatimprov.go.id/kominfo-jatim/files/Majalah%20Potensi%20master%20Edisi%20April%202023%20fix_compressed.pdf#page=12), [tarif Trans Jatim dari DPRD Jatim](https://ftp.dprd.jatimprov.go.id/berita/14261/yang-penting-bagaimana-memberikan-pelayanan-transportasi-terbaik-kep)

Jendela layanan ditandai sebagai asumsi karena headway berupa perkiraan. Planner menampilkan tarif umum per leg bus di luar skema JakLingko dan integrasi 120 menit Metro Jabar Trans. Operator mempunyai kebijakan tiket terusan layanan lokal. [Suroboyo Bus dan WiraWiri](https://surabaya.go.id/id/berita/22727/penumpang-feeder-wira-wiri-terus-bertambah-dishub-surabaya-segera-tambah-rute-di-akhir-tahun-2024), [tiket antarkoridor Trans Jatim](https://www.detik.com/jatim/berita/d-8319948/aturan-tiket-trans-jatim-tarif-cara-bayar-dan-jam-operasional-bus/amp)

## Transfer terverifikasi

`ST_DWithin` menyaring pasangan berdasarkan jarak geodesik tipe PostGIS `geography` sebelum pembulatan `ST_Distance`. Ambangnya 450 m untuk rel–bus dan 300 m untuk bus–bus. Jarak ini diukur antartitik, dan menit jalan kaki merupakan perkiraan.

- **Rel–bus.** Surabaya Kota (PN01) ↔ Tugu Pahlawan 351,2 m, Wonokromo (PN03 dan JG03) ↔ Joyoboyo 2 377,5 m, Waru (PN04) ↔ Bungurasih 315,3 m, dan Porong (PN06) ↔ Gedang 394,8 m.
- **Bus–bus.** Kedua moda bertemu di Terminal Purabaya pada node yang sama (0 m). Penumpang Trans Jatim K2 yang tiba di Dukuh Menanggal bisa pindah ke Suroboyo Bus pada node yang sama (0 m) atau ke Kertomenanggal (54,6 m).
- **Batas cakupan transfer.** Kandidat terdekat ke Gubeng 848,7 m, Pasarturi 620,6 m, Sidoarjo 545,7 m, Mojokerto 732,4 m, dan Lamongan 17.434,0 m. Gubeng dan Pasarturi terhubung lewat sambungan rel ke simpul pindah bus. Terminal Bunder hanya menjadi titik tiba K1/K3 pada arah yang tersedia, sedangkan Terminal Kertajaya menjadi titik berangkat K2/K3.
