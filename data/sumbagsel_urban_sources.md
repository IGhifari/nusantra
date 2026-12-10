# Sumatera Bagian Selatan lanjutan — transit perkotaan Palembang

Migrasi [046](../db/migrations/046_add_sumbagsel_urban_transit.sql) (10 Desember 2026) menambahkan layanan transit perkotaan pertama di region `sumbagsel`: **LRT Sumatera Selatan** dari Stasiun DJKA sampai Bandara Sultan Mahmud Badaruddin II. Region dan tulang punggung antarkota sudah ada sejak [migrasi 045](sumatra_sunda_strait_sources.md); migrasi ini hanya menambah satu rute `lrt` tanpa mode baru dan tanpa region baru.

- **6 rute, 57 perhentian berprefiks `sumbagsel:`** (44 perhentian lama + 13 stasiun LRT).
- **141 baris `route_stops`** (115 lama + 26 baru) dan **184 jendela layanan** global.
- **2 shape OSM** baru (satu per arah); seluruh 13 stasiun berada ≤250 m dari geometri.
- **Tarif tetap terisolasi** pada `region_code = 'sumbagsel'`; tidak menyentuh JakLingko, LRT Jakarta, atau LRT Jabodebek.
- **Tidak ada transfer baru**: tiga transfer PostGIS lama tetap, LRT tidak tersambung palsu ke Stasiun Kertapati.

## Sumber data

| Data | Sumber | Lisensi | Tanggal | Status |
| --- | --- | --- | --- | --- |
| 13 stasiun dan 2 arah LRT | OpenStreetMap [relation/9732461](https://www.openstreetmap.org/relation/9732461) (DJKA → Bandara) dan [relation/9732463](https://www.openstreetmap.org/relation/9732463) (Bandara → DJKA) | ODbL 1.0 | 10 Desember 2026 | `verified` |
| Tarif LRT | KAI Divre III / BPKARSS: Rp5.000 antar-stasiun non-bandara, Rp10.000 ke/dari Bandara SMB II | Sumber publik | 10 Desember 2026 | `partial` |
| Jam operasional | KAI: 05:05–20:43 WIB, headway 15–18 menit | Sumber publik | 10 Desember 2026 | `partial` |
| Jarak dan waktu tempuh per segmen | Dihitung dari posisi node OSM (`ST_DistanceSphere`) dengan asumsi 4 menit per segmen | Turunan OSM | 10 Desember 2026 | `assumed` |
| Shape rel | OSM relation/9732461 (387 verteks → 63) dan relation/9732463 (389 verteks → 67), disederhanakan 8 m | ODbL 1.0 | 10 Desember 2026 | `verified` |

## Layanan dan jadwal

### LRT Sumatera Selatan (`LRT-SS`)

- **DJKA ↔ Bandara SMB II, dua arah, 13 stasiun.**
- Urutan arah DJKA → Bandara: DJKA, Jakabaring, Polresta, Ampera, Cinde, Dishub, Bumi Sriwijaya, Demang, Garuda Dempo, RSUD, Punti Kayu, Asrama Haji, Bandara SMB II. Arah balik memakai urutan terbalik.
- Panjang jalur **18,60 km** dengan waktu tempuh ujung-ke-ujung **48 menit** (asumsi 4 menit per segmen); sumber operator menyebut 47–49 menit.
- Jam operasional **05:05–20:43 WIB** dengan headway **15–18 menit**; planner memakai headway 15 menit dan menandai jendela sebagai asumsi (`is_assumed = TRUE`).
- Kode stasiun bandara adalah `BDR`; deteksi tarif bandara memakai kode ini pada `from_stop.code`/`to_stop.code`.

### Tarif

| Kode | Cakupan | Tarif |
| --- | --- | ---: |
| `SMB-LRT-REG` | Perjalanan yang tidak naik/turun di Bandara SMB II | Rp5.000 |
| `SMB-LRT-BANDARA` | Naik atau turun di Stasiun Bandara SMB II | Rp10.000 |

Kedua aturan berskema `flat`, aktif 05:05–20:43, berlaku sejak 1 Januari 2026, dan hanya cocok untuk `region_code = 'sumbagsel'` + `mode = 'lrt'`. Pemilihan aturan berada di `computeGenericRegionFare` (`apps/api/src/services/fare.service.js`) sehingga tidak bertabrakan dengan tarif LRT Jakarta/Jabodebek di Jabodetabek.

## Konektivitas dan isolasi

- **Tidak ada transfer** antara LRT dan jaringan lama. Jarak terdekat Stasiun Kertapati (`sumbagsel:ka:KPT`) ke stasiun LRT adalah **3.329 m** (Ampera), jauh di atas ambang 450 m; Jakabaring 3.779 m dan DJKA 4.633 m.
- Tiga transfer PostGIS region tetap: `jkt:ka:LM11` ↔ Pelabuhan Merak (106 m), Dermaga 2 ↔ Terminal Bakauheni (406 m), dan Pool DAMRI ↔ Stasiun Tanjung Karang (203 m).
- Rute LRT tetap dapat dicari di dalam region yang sama dan muncul di peta terpadu dengan warna `#C2410C`.

## Coverage gap (belum tersedia)

Wilayah metropolitan Palembang dan Lampung memiliki layanan bus yang belum bisa dimodelkan karena tidak ada relasi rute OSM yang lengkap:

- **Trans Musi Jaya / Teman Bus (Palembang).** Tidak ada relasi `route=bus` di bounding box Palembang; hanya ada 27 node `bus_stop` tanpa tag rute. Rute dan halte tidak dikarang.
- **Feeder LRT Musi Emas.** Layanan pengumpan gratis (Rp0) yang kembali beroperasi 4 November 2026; belum ada relasi OSM sehingga tidak dimasukkan.
- **Trans Lampung (Bandar Lampung).** Diluncurkan 28 April 2026 dengan tarif Rp5.000; tidak ada relasi rute maupun `bus_stop` di bounding box Bandar Lampung.

Ketiga layanan dicatat sebagai gap, bukan ditebak. Penambahan menunggu relasi OSM yang terverifikasi atau data resmi operator/Dishub.
