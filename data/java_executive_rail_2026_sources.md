# KA komersial utama lintas Jawa · GAPEKA 2026

[Migrasi 038](../db/migrations/038_add_java_executive_rail_gapeka_2026.sql) memuat 11 layanan `ka_lokal` berdasarkan [KP-DJKA 116/2026, Lampiran Daftar Waktu Jawa](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf), berlaku 1 Desember 2026. Waktu WIB dan pemberhentian diperiksa per nomor KA, bukan disalin dari satu pola berhenti untuk semua perjalanan. Pemberhentian `Ls` (langsung) tidak menjadi titik naik turun. Nomor KA yang berganti di tengah perjalanan tetap menjadi satu perjalanan penumpang. © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).

| Layanan (kode API) | Perjalanan reguler yang dimuat | Wilayah administratif rute |
| --- | --- | --- |
| Argo Bromo Anggrek (`ABA`) | 1, 2, 3, 4 | `jabodetabek` |
| Argo Semeru (`ASM`) | 5, 6 | `jabodetabek` |
| Argo Wilis (`AWL`) | 9, 10 | `bandung_raya` |
| Argo Lawu (`ALW`) | 13, 14 | `jabodetabek` |
| Taksaka (`TAK`) | 29, 30, 31, 32, 33, 34 | `jabodetabek` |
| Gajayana (`GJY`) | 49, 50 | `jabodetabek` |
| Purwojaya (`PWJ`) | 66/63, 68/69 | `jabodetabek` |
| Malabar (`MLB`) | 85, 86, 87, 88 | `bandung_raya` |
| Harina (`HRN`) | 97/100, 99/98, 101/104, 103/102 | `bandung_raya` |
| Parahyangan (`PHY`) | 131–140 | `bandung_raya` |
| Blambangan Ekspres (`BEX`) | 146/147, 148/145 | `jabodetabek` |

Total **40 perjalanan reguler** dan **477 panggilan penumpang** dimuat, memakai **74 titik stasiun fisik** (71 titik yang sudah ada dan 3 titik baru). Arah dan waktu kedatangan/keberangkatan mengikuti setiap perjalanan. Waktu lewat tengah malam disimpan sebagai menit ke-1440 dan seterusnya relatif terhadap tanggal berangkat. Pelayanan Harina berubah nomor di Cikampek, Purwojaya di Kroya, dan Blambangan Ekspres di Surabaya Pasarturi; penumpang tetap berada pada satu perjalanan.

## Perjalanan fakultatif dan persilangan

Lampiran juga mencantumkan **8 perjalanan fakultatif**: Parahyangan 141F–142F, Purwojaya 70F/67F, 72F/73F, 74F/71F, 64F/65F, serta Gajayana 79F–80F. Penanda `F` tidak menjamin perjalanan beroperasi setiap hari. Delapan perjalanan itu belum dimasukkan ke graf rute harian; tanggal operasinya perlu dicek pada [Access by KAI](https://www.kai.id/publikasi/siaran-pers/malam-ini-tiket-ka-keberangkatan-1-desember-mulai-bisa-dipesan). Ini juga menghindari tampilan keberangkatan yang belum tentu tersedia.

Baris persilangan yang hanya mencatat berhenti operasional tidak digunakan sebagai perhentian penumpang: Maswati dan Sasaksaat pada Parahyangan, Sasaksaat pada Harina, Warungbandrek/Kawunganten/Manonjaya pada Malabar, Kras pada Gajayana, dan Grati pada Blambangan Ekspres. Stasiun utama yang sekaligus menjadi tempat persilangan tetap dimuat ketika ada dasar pemberhentian penumpang. [KAI mengonfirmasi tambahan pemberhentian Parahyangan di Plered, Cikarang, Karawang, dan Cikampek pada perjalanan tertentu](https://www.kai.id/publikasi/siaran-pers/gapeka-2026-kai-tambah-8466-tempat-duduk-per-hari-pilihan-perjalanan-semakin-luas).

## Titik OSM dan transfer

Tiga koordinat baru diverifikasi langsung melalui [OSM API v0.6](https://api.openstreetmap.org/api/0.6/nodes?nodes=1230007292,3256517629,1229991340): Cilacap (node `1230007292`, `-7.7360952, 109.0069515`), Gumilir (node `3256517629`, `-7.6850659, 109.0424855`), dan Kasugihan (node `1229991340`, `-7.6183957, 109.1217200`). Urutan geografis menuju Kroya ialah Cilacap → Gumilir → Kasugihan → Maos → Kroya. Maos dan Kroya sudah ada sebelum migrasi ini. [KAI menyebut Gumilir sebagai stasiun pelayanan Purwojaya](https://www.kai.id/publikasi/artikel-berita/7515-stasiun-gumilir-layani-62804-pelanggan-pada-januari-mei-2026-tumbuh-5279-persen).

Kandidat transfer untuk tiga titik baru diuji dengan `ST_DWithin` pada `geography` terhadap titik aktif rel dan bus. Tidak ditemukan pasangan hingga **450 m**, sehingga migrasi tidak membuat transfer baru. Seluruh hubungan antarstasiun lama tetap memakai data transfer yang sudah ada; transfer bus–bus tetap dibatasi **300 m** pada migrasi asalnya.

## Tarif komersial

Sebelas layanan ini bukan tarif PSO. [Ketentuan komersial KAI](https://ppid.kai.id/_daop1/media/konten/129_tbb_tba_kereta_api.pdf#page=3) mengenal rentang dan promosi yang berubah menurut permintaan; keputusan lama itu tidak dipakai sebagai harga tiket Desember 2026. Harga sebenarnya bergantung tanggal, kelas, inventori kursi, dan promosi. Karena tidak ada angka resmi tetap yang berlaku untuk semua perjalanan, API memberi `fare_estimated: true` dan `total_est_fare_idr: null` untuk kaki komersial, ditampilkan sebagai tarif belum tersedia. Nilai `base_fare_idr = 0` pada baris `fares` hanyalah placeholder skema dan tidak dikembalikan sebagai tarif. Periksa harga dan kursi di Access by KAI sebelum berangkat. Layanan ini tidak termasuk JakLingko maupun integrasi gratis MJT 120 menit.
