# Sumber Data — Surabaya Raya & Tulang Punggung Rel Jawa Timur

Status verifikasi: **8 Desember 2026**  
Migrasi: `db/migrations/034_add_surabaya_and_jatim_rail.sql`  
Region: `surabaya_raya` (`Asia/Jakarta`, aktif, terhubung ke grup konektivitas Pulau Jawa)

## Ringkasan

Migrasi `034` menambahkan **5 layanan rel**, **47 baris perhentian** (39 stasiun unik; beberapa stasiun dipakai lebih dari satu layanan), **22 tautan transfer** `0 m`, dan **5 entri `data_sources`** untuk region `surabaya_raya`. Seluruh layanan memakai mode yang sudah ada, yaitu `ka_lokal`, sehingga tidak ada perubahan CHECK constraint maupun tombol moda baru.

| Layanan | Kode | Relasi | Perhentian | Jarak | Durasi | Tarif acuan | Jendela WIB | Status jadwal |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| KA Sancaka | `SC` | Yogyakarta – Surabaya Gubeng | 8 | ~279,7 km | ~240 mnt | Rp220.000 (Ekonomi, estimasi) | 06:35–22:15 | Terverifikasi |
| KA Ambarawa Ekspres | `AE` | Semarang Poncol – Surabaya Pasarturi | 10 | ~264,3 km | ~265 mnt | Rp100.000 (Ekonomi, estimasi) | 06:15–16:28 | Sebagian; jendela **asumsi** |
| Commuter Line Penataran | `PN` | Surabaya Kota – Malang | 10 | ~89,5 km | ~185 mnt | Rp10.000 + Rp2.000/48 km, maks Rp30.000 | 04:15–23:18 | Terverifikasi |
| KA Probowangi | `PW` | Surabaya Gubeng – Ketapang | 15 | ~270,8 km | ~398 mnt | Rp56.000 (penuh, estimasi) | 05:20–23:56 | Terverifikasi |
| Commuter Line Jenggala | `JG` | Surabaya Pasarturi – Mojokerto | 4 | ~46,0 km | ~84 mnt | Rp5.000 (flat) | 03:25–21:45 | Terverifikasi |

## Stasiun dan Kode

Kode eksternal memakai prefiks `sby:ka:`. Koordinat dan geometri berasal dari OpenStreetMap (Nominatim/OSM API, ODbL 1.0). ID OSM dicatat di metadata `stops`.

### KA Sancaka (`SC`)

| Kode | Stasiun | OSM ID |
| --- | --- | --- |
| `SC01` | Yogyakarta | `way/292847500` |
| `SC02` | Klaten | `way/509468227` |
| `SC03` | Solo Balapan | `way/329867607` |
| `SC04` | Madiun | `way/345716348` |
| `SC05` | Nganjuk | `way/1191960162` |
| `SC06` | Jombang | `way/367102622` |
| `SC07` | Mojokerto | `way/464635360` |
| `SC08` | Surabaya Gubeng | `way/314689113` |

### KA Ambarawa Ekspres (`AE`)

| Kode | Stasiun | OSM ID |
| --- | --- | --- |
| `AE01` | Semarang Poncol | `way/23960267` |
| `AE02` | Semarang Tawang | `way/23960262` |
| `AE03` | Ngrombo | `way/1085772929` |
| `AE04` | Kradenan | `node/7555372496` |
| `AE05` | Randublatung | `way/1335865902` |
| `AE06` | Cepu | `way/643727181` |
| `AE07` | Bojonegoro | `way/515039716` |
| `AE08` | Babat | `way/638560405` |
| `AE09` | Lamongan | `way/635305055` |
| `AE10` | Surabaya Pasarturi | `way/422325280` |

### Commuter Line Penataran (`PN`)

| Kode | Stasiun | OSM ID |
| --- | --- | --- |
| `PN01` | Surabaya Kota | `way/279572424` |
| `PN02` | Surabaya Gubeng | `way/314689113` |
| `PN03` | Wonokromo | `way/376498697` |
| `PN04` | Waru | `way/485786537` |
| `PN05` | Sidoarjo | `way/367072983` |
| `PN06` | Porong | `way/815094692` |
| `PN07` | Bangil | `way/1099970105` |
| `PN08` | Lawang | `way/1337739609` |
| `PN09` | Singosari | `way/530717511` |
| `PN10` | Malang | `way/427952883` |

### KA Probowangi (`PW`)

| Kode | Stasiun | OSM ID |
| --- | --- | --- |
| `PW01` | Surabaya Gubeng | `way/314689113` |
| `PW02` | Sidoarjo | `way/367072983` |
| `PW03` | Bangil | `way/1099970105` |
| `PW04` | Pasuruan | `way/1084071347` |
| `PW05` | Probolinggo | `way/616519760` |
| `PW06` | Lumajang (eks-Klakah) | `node/1360653416` |
| `PW07` | Tanggul | `way/637846977` |
| `PW08` | Rambipuji | `way/648331130` |
| `PW09` | Jember | `way/157804607` |
| `PW10` | Kalisat | `way/1265000897` |
| `PW11` | Kalibaru | `way/1346650219` |
| `PW12` | Kalisetail | `way/363850437` |
| `PW13` | Rogojampi | `way/641122957` |
| `PW14` | Banyuwangi Kota | `way/650849013` |
| `PW15` | Ketapang | `way/437989840` |

Nama resmi stasiun eks-Klakah diverifikasi sebagai **Lumajang (eks-Klakah)**. Metadata menyimpan `old_name: "Klakah"` dan `ref: "KK"`.

### Commuter Line Jenggala (`JG`)

| Kode | Stasiun | OSM ID |
| --- | --- | --- |
| `JG01` | Surabaya Pasarturi | `way/422325280` |
| `JG02` | Surabaya Gubeng | `way/314689113` |
| `JG03` | Wonokromo | `way/376498697` |
| `JG04` | Mojokerto | `way/464635360` |

**Catatan penting:** GAPEKA 2026/168Railway menunjukkan Surabaya Kota sebagai **`Pos Surabaya Kota ls`** (dilintasi langsung), bukan perhentian naik/turun. Karena itu JG hanya memiliki 4 perhentian, bukan 5. Surabaya Kota tetap tersedia melalui `PN01` pada Penataran.

## Tarif

| Kode tarif | Layanan | Skema | Nilai | Estimasi? |
| --- | --- | --- | --- | --- |
| `JTG-KA-SANCAKA` | SC | `flat` | Rp220.000 | Ya |
| `JTG-KA-AMBARAWA` | AE | `flat` | Rp100.000 | Ya |
| `JTG-CL-PENATARAN` | PN | `distance` | Rp10.000 sampai 47 km; +Rp2.000 per 48 km; maks Rp30.000 | Tidak |
| `JTG-KA-PROBOWANGI` | PW | `flat` | Rp56.000 (tarif penuh) | Ya |
| `JTG-CL-JENGGALA` | JG | `flat` | Rp5.000 | Tidak |

Tarif SC/AE/PW adalah tarif acuan kelas Ekonomi paling rendah; tarif aktual bersifat dinamis menurut relasi, kelas, dan tanggal pembelian. Semua layanan **non-JakLingko** dan tidak memakai integrasi tarif Jabodetabek.

## Transfer Terverifikasi

Migrasi membuat **22 pasangan transfer** `0 m` (seluruhnya `<= 450 m` menurut PostGIS), terdiri dari:

- **11 transfer lintas region:** Yogyakarta (`SC01` ↔ `diy:krl:YK`, `bdg:ka:LD14`, `bdg:ka:FU12`), Solo Balapan (`SC03` ↔ `diy:krl:SLO`, `bdg:ka:LD16`, `bdg:ka:FU14`, `smg:ka:JM14`), Semarang Poncol (`AE01` ↔ `smg:ka:JM09`, `smg:ka:KG07`), Semarang Tawang (`AE02` ↔ `smg:ka:JM10`, `smg:ka:KG08`).
- **11 transfer dalam region:** Surabaya Gubeng (`SC08`/`PN02`/`PW01`/`JG02`, 6 pasangan), Surabaya Pasarturi (`AE10` ↔ `JG01`), Wonokromo (`PN03` ↔ `JG03`), Mojokerto (`SC07` ↔ `JG04`), Sidoarjo (`PN05` ↔ `PW02`), Bangil (`PN07` ↔ `PW03`).

Tidak ada transfer Surabaya Kota ↔ Jenggala karena JG tidak berhenti di Surabaya Kota.

## Sumber

- **PT KAI / Access by KAI** — GAPEKA 2026, jadwal, relasi, dan tarif acuan: <https://booking.kai.id/>
- **KAI Commuter** — GAPEKA 2026 Wilayah 8 Surabaya, Penataran, dan Jenggala: <https://kci.id/>
- **168Railway** — GAPEKA 2026 Commuter Line Jenggala, termasuk status `Pos Surabaya Kota ls`: <https://168railway.com/gapeka-2026/krl/jenggala>
- **OpenStreetMap / Nominatim** — koordinat stasiun dan geometri (ODbL 1.0): <https://www.openstreetmap.org/>
- **Traveloka / tiket.com** — pembanding jadwal Ambarawa Ekspres dan ketersediaan tiket: <https://www.traveloka.com/> dan <https://www.tiket.com/>

## Verifikasi Database

Setelah `npm run db:migrate`:

```sql
SELECT COUNT(*) FROM regions WHERE code = 'surabaya_raya' AND status = 'active'; -- 1
SELECT COUNT(*) FROM stops WHERE region_code = 'surabaya_raya' AND is_active; -- 47
SELECT COUNT(*) FROM routes WHERE region_code = 'surabaya_raya' AND is_active; -- 5
SELECT COUNT(*) FROM fares WHERE region_code = 'surabaya_raya' AND is_active; -- 5
SELECT COUNT(*) FROM route_stops rs JOIN routes r ON r.id = rs.route_id
 WHERE r.region_code = 'surabaya_raya'; -- 94
SELECT COUNT(*) FROM route_service_windows rsw JOIN routes r ON r.id = rsw.route_id
 WHERE r.region_code = 'surabaya_raya'; -- 5
SELECT COUNT(*) FROM data_sources WHERE region_code = 'surabaya_raya'; -- 5
```

Total jaringan setelah migrasi: **121 rute aktif**, **2.913 baris perhentian**, **1.496 transfer**, **52 sumber data**, **18 moda**, **5 region aktif**.
