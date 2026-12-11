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

## Pemeriksaan

```sql
SELECT mode, region_code, COUNT(*) FROM stops WHERE region_code IN ('kaltim','kalsel') GROUP BY 1,2;
SELECT code, mode, region_code FROM fares WHERE region_code IN ('kaltim','kalsel');
SELECT COUNT(*) FROM transfers t JOIN stops s ON s.id = t.from_stop_id WHERE s.region_code IN ('kaltim','kalsel');
```
