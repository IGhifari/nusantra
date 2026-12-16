# Sumber Data — Kalimantan Timur & Selatan (migrasi 050)

Audit Langkah 0 + riset 11 Des 2026. Mode baru: `bacitra` (Balikpapan), `trans_banjarbakula` (Banjar). DAMRI antarkota tetap mode `damri`. **Tanpa mengarang koordinat/halte** — hanya titik Nominatim/OSM/operator yang terverifikasi. Transfer: kaltim & kalsel **terisolasi** (8B) — pasangan terminal ≫450 m, tidak ada transfer internal antarmoda.

## Wilayah

| Code | Nama | Timezone | Center | Sumber |
| --- | --- | --- | --- | --- |
| `kaltim` | Kalimantan Timur | Asia/Makassar | -1.27, 116.86 (Balikpapan) | Nominatim / admin Kaltim |
| `kalsel` | Kalimantan Selatan | Asia/Makassar | -3.32, 114.59 (Banjarmasin) | Nominatim / admin Kalsel |

## Bacitra Balikpapan (`bacitra`)

Sumber: [arusbawah.co](https://arusbawah.co/) (28 Jul 2026), [kaltimpost](https://kaltimpost.id/) / wartabanjar (6 Des 2026 — tarif berlaku), PMK 79/2026.

- **Tarif**: Rp4.500 (jarak jauh) / Rp2.000 (jarak dekat), berlaku **6 Des 2026**. Integrasi transfer **90 menit**.
- **Jam**: 05:30–20:20 WITA (K1/K2A/K2B).
- **Rute** (subset terverifikasi, tanpa shape — Overpass bbox Balikpapan 0 `bus_stop`/`platform`):
  - **K1** Semayang ↔ Sepinggan (via Klandasan, Sudirman, Bandara)
  - **K2A** Batu Ampar ↔ via MT Haryono (Simpang Batu Ampar, Pasar Butun, PLN MT Haryono, Siloam, …)
  - **K2B** Batu Ampar ↔ via Ahmad Yani (Grand City, …) — subset ujung terverifikasi
- **Halte terverifikasi Nominatim/OSM** (contoh): Semayang, Sepinggan, Terminal Damai, Gedung Parkir Klandasan, Lapangan Merdeka, Simpang Plaza, SAMSAT Markoni, Halte BCA, Masjid Al-Aqsha, SDN 007, Terminal Rasa, RS Pertamina, Melawai, Simpang Batu Ampar, Pasar Butun, Grand City, PLN MT Haryono, RS Siloam, SMK Setia Budi, Batu Ampar, PO Pulau Indah.

## Trans Banjarbakula (`trans_banjarbakula`)

Sumber: Wikipedia Trans Banjarbakula, [temanbus.com/banjarmasin](https://temanbus.com/banjarmasin), Dishub Kalsel.

- **Tarif**: Rp5.000. Integrasi transfer **90 menit**.
- **Koridor resmi**: 1A, 1B, 2, 3 (215 pemberhentian total operator).
- **Subset eksekusi** (hanya ujung/terminal terverifikasi Nominatim):
  - **1B** Gambut Barakat KM17 ↔ Taman Siring KM0 (62 pemberhentian resmi; subset terminal + halte terverifikasi)
  - **3** Terminal Induk KM6 ↔ arah Anjir/Martapura (subset KM6 + titik terverifikasi)
- **Titik terverifikasi**: Terminal Gambut Barakat (-3.4306420, 114.6805429), Terminal KM6 (-3.3477434, 114.6269663), Taman Siring 0 Km (-3.3150739, 114.5925353), Bandara Syamsudin Noor (-3.4412117, 114.7572252), Simpang Empat Banjarbaru (-3.4446421, 114.8480755), Karang Jati (-3.3283965, 114.6044869).

## DAMRI antarkota Kaltim (`damri`, `fare_estimated`)

Sumber: [redBus DAMRI Balikpapan](https://www.redbus.id/), damri.co.id.

| Rute | Tarif acuan | pricing_details |
| --- | ---: | --- |
| Batu Ampar ↔ IKN (Nusantara) | Rp43.000 | `{"estimated": true}` |
| Batu Ampar ↔ Samarinda | Rp160.000 | `{"estimated": true}` |
| Batu Ampar ↔ Banjarmasin | Rp310.000 | `{"estimated": true}` |

- Terminal Samarinda: Terminal Bus Sungai Kunjang (-0.5295965, 117.1106732) Nominatim.
- IKN: kawasan Nusantara/Sepaku (-0.9730669, 116.7087104) Nominatim.
- DAMRI Banjarmasin beroperasi dari Gambut Barakat (damri.co.id).

## Transfer (8B — isolasi)

Semua pasangan terminal/komuter lintas moda **> 450 m** (min KM6–Taman Siring ≈ 5,3 km). **Tidak ada baris `transfers`** yang diinsert. Grup `CONNECTED_REGION_GROUPS` tidak menambah kaltim/kalsel.

## Gap jujur

- **Tanpa `route_shapes`**: Overpass `overpass.osm.ch` 0 hasil `highway=bus_stop` & `public_transport=platform` di bbox Balikpapan & Banjarmasin; mirror lain 406/429/502.
- **Subset Banjarbakula**: 215 pemberhentian resmi belum semua terkoordinat — hanya subset terverifikasi (keputusan 8C).
- **Jam tutup Bacitra** dan headway harian belum eksplisit per koridor di sumber operator → `is_assumed` pada jendela layanan.
- Harga DAMRI dinamis → selalu `fare_estimated`.
- Kaltim & kalsel **terisolasi** sampai ada transfer ≤450 m terbukti (mis. DAMRI ↔ Bacitra di Batu Ampar bila nanti ada data halte DAMRI di terminal yang sama).

## Koreksi ketersediaan 061 — 16 Desember 2026

Tiga titik berikut dibuat sebagai inventaris aktif oleh `050`, tetapi **tidak pernah dimasukkan ke urutan route-stop pada migrasi tersebut**. Tidak ada rute aktif/nonaktif, jendela layanan, atau transfer yang terhubung pada ketiganya. Sebelum koreksi, pencarian dan nearby menampilkan titik, tetapi routing dua arah hanya mengembalikan daftar kosong tanpa penjelasan.

| External ID | Koordinat inventaris 050 (tidak diubah) | Klasifikasi dan batas bukti |
| --- | --- | --- |
| `kalsel:bbk:syamsudin-noor` | `-3.4412117, 114.7572252` | **LIMITED**: inventaris lokasi bandara; titik naik-turun Trans Banjarbakula, arah, dan urutan koridor pada koordinat ini belum terverifikasi. |
| `kalsel:bbk:simpang-empat` | `-3.4446421, 114.8480755` | **LIMITED**: inventaris Simpang Empat Banjarbaru; keanggotaan koridor dan layanan penumpang pada titik tersimpan belum terverifikasi. |
| `kaltim:bacitra:melawai` | `-1.2440714, 116.8983048` | **LIMITED**: inventaris bernama Melawai; kecocokan koordinat dengan halte fisik, arah naik-turun, dan urutan layanan belum terverifikasi. Nama Melawai pada pemberitaan rute tidak membuktikan identitas titik ini. |

Klasifikasi LIMITED mempertahankan inventaris pencarian, **bukan sertifikasi bahwa koordinat merupakan halte penumpang terverifikasi**. Atribusi lama `Nominatim` tidak menyimpan ID OSM atau URL objek yang dapat mengikat titik ini ke halte tertentu. Tidak dibuat koordinat pengganti, asumsi relokasi, atau klaim penghentian permanen.

Bukti resmi yang diperiksa pada **16 Desember 2026**:

- [Dishub Kalsel: rapat pengembangan Trans Banjarbakula](https://dishubprovkalsel.id/posts/dishub-kalsel-gelar-rapat-koordinasi-pengembangan-layanan-trans-banjarbakula), terbit **21 Oktober 2026**, diperbarui **16 Desember 2026**: membahas rencana koridor Nusa Indah–Cempaka–Martapura dan feeder. Ini bukan inventaris halte per arah atau konfirmasi layanan pada dua titik tersimpan.
- [Media Center Pemprov Kalsel: integrasi layanan](https://diskominfomc.kalselprov.go.id/2026/02/26/dishub-kalsel-perkuat-konektivitas-angkutan-perkotaan-dan-antar-kabupaten-melalui-integrasi-layanan/), **26 Februari 2026**: mendukung keberadaan jaringan dan rencana integrasi bandara; tidak menetapkan pasangan koordinat, keberangkatan, atau urutan halte yang diperlukan untuk pemulihan boarding.
- [Otoritas Bandara Syamsudin Noor: survei transportasi bus](https://syamsudinnoor-airport.co.id/id/berita/index/survey-potensi-kebutuhan-penumpang-bandara-syamsudin-noor-atas-transportasi-bus-1), **19 Januari 2016**: bukti historis lokasi dan studi kebutuhan, **bukan bukti operasi 2026**.
- [Pemkot Balikpapan: pengembangan Bacitra](https://balikpapan.go.id/berita/read/9906/bacitra-disiapkan-perluas-layanan-ke-balikpapan-timur-dan-utara), **30 September 2026**: mengonfirmasi koridor Semayang–Sepinggan dan koridor Batu Ampar, tetapi tidak mengonfirmasi pemberhentian Melawai pada koordinat inventaris.
- [Dishub Balikpapan: titik naik-turun BCT](https://dishub.balikpapan.go.id/konten/dishub-balikpapan-siapkan-titik-pemberhentian-bct), **7 Maret 2026**: menunjukkan bahwa izin naik/turun harus spesifik lokasi dan arah. Tidak dipakai sebagai bukti halte Melawai.
- Dokumen terminal Banjarbaru `https://sakip.banjarbarukota.go.id/uploads/RPJMD_KOTA_BANJARBARU.pdf` tidak dapat divalidasi ulang karena halaman akun ditangguhkan. Tidak dipakai untuk menyatakan layanan aktif.

`061` hanya menambahkan `metadata.routing_unavailable_reason` spesifik pada tiga external ID. Semua tetap aktif untuk pencarian/nearby/peta; tidak ada edge boarding atau transfer baru. Routing sebagai asal maupun tujuan menampilkan alasan belum terverifikasi dan `next_service_at: null`, termasuk malam hari dan pergantian tanggal WITA. Rute penumpang yang sudah terhubung tidak berubah.

Replay historis `050` pada tes kini memakai satu koneksi dan transaksi yang selalu di-rollback dalam `finally`; metadata `061` tidak boleh terhapus setelah tes, termasuk jika assertion gagal. Migrasi historis tidak diubah. Statistik tetap **20 region, 31 moda, 204 rute aktif, 3.639 stop aktif, 1.778 transfer, 164 shape, 210 jendela layanan**; hanya jumlah migrasi bertambah menjadi **61**. Tidak ada perubahan lisensi atau entri `data_sources` baru.

## Kueri pemeriksaan

```sql
SELECT mode, region_code, COUNT(*) FROM stops WHERE region_code IN ('kaltim','kalsel') GROUP BY 1,2;
SELECT code, mode, region_code FROM fares WHERE region_code IN ('kaltim','kalsel');
SELECT COUNT(*) FROM transfers t JOIN stops s ON s.id = t.from_stop_id WHERE s.region_code IN ('kaltim','kalsel');
```
