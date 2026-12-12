# Sumber Data — Kalimantan Barat & Tengah (migrasi 051)

Audit Langkah 0 + riset 11 Des 2026. Reuse mode `damri` (tanpa mode baru). Region `kalbar` & `kalteng` (Asia/Jakarta / WIB, active). Grup `CONNECTED_REGION_GROUPS` = `['kalbar','kalteng','kalsel']`; **kaltim tetap terisolasi**. **Tanpa mengarang koordinat/halte** — hanya terminal dengan koordinat terverifikasi.

## Wilayah

| Code | Nama | Timezone | Center | Sumber |
| --- | --- | --- | --- | --- |
| `kalbar` | Kalimantan Barat | Asia/Jakarta | -0.02, 109.34 (Pontianak) | Nominatim / admin Kalbar |
| `kalteng` | Kalimantan Tengah | Asia/Jakarta | -2.21, 113.92 (Palangka Raya) | Nominatim / admin Kalteng |

## DAMRI antarkota (`damri`, `fare_estimated`)

Sumber: Nominatim / OSM / [redBus](https://www.redbus.id/) / damri.co.id (Des 2026).

| Rute | Kode | Tarif acuan | pricing_details |
| --- | --- | ---: | --- |
| ALBN Sei Ambawang ↔ Terminal W.A. Gara (Palangka Raya) | `DM-PNK-PR` | Rp725.000 | `{"estimated": true}` |
| W.A. Gara ↔ Terminal Sampit Patih Rumbih | `DM-PR-SMP` | Rp130.000 | `{"estimated": true}` |
| W.A. Gara ↔ Terminal KM 6 Banjarmasin | `DM-PR-BJM` | Rp195.000 | `{"estimated": true}` |

### Terminal terverifikasi

| external_id | Nama | Lat, Lng | Sumber |
| --- | --- | --- | --- |
| `kalbar:damri:ambawang` | ALBN Sei Ambawang | -0.0411411, 109.4033303 | Nominatim |
| `kalteng:damri:wagara` | Terminal Tipe A W.A. Gara | -2.2720073, 113.9067938 | OSM way 784143237 |
| `kalteng:damri:sampit` | Terminal Sampit Patih Rumbih | -2.5407700, 112.9534521 | Nominatim |
| `kalsel:damri:km6` | Terminal KM 6 Banjarmasin (DAMRI) | -3.3477434, 114.6269663 | Nominatim; **identik** `kalsel:bbk:km6` |

- Semua tarif `valid_from <= DATE '2026-12-10'`, `pricing_details.estimated: true`, `fare_estimated` di hasil rute.
- Harga DAMRI dinamis → selalu `fare_estimated`.

## Transfer (≤450 m)

| Pasangan | Jarak | Catatan |
| --- | ---: | --- |
| `kalsel:damri:km6` ↔ `kalsel:bbk:km6` | 0 m | Koordinat identik; lintas WIB↔WITA pada rute Palangka Raya–Banjarmasin |

Transfer diinsert eksplisit via `ST_DWithin` ketat (pola migrasi 049). Grup `CONNECTED_REGION_GROUPS` menambah `kalbar`, `kalteng`, `kalsel`.

## Gap jujur (coverage)

- **Trans Pontianak**: layanan bus kota Pontianak — target Teman Bus BTS **Mei 2027** (belum operasional 2026); tidak ada data rute/halte terverifikasi → **tidak diinput**.
- **Trans Palangka Raya**: tanpa bukti operasional 2026 terverifikasi → **tidak diinput**.
- **Terminal Natai Suka (Pangkalan Bun)**: tanpa koordinat terverifikasi → **tidak diinput**.
- **Terminal Kedamin (Putussibau)**: tanpa koordinat terverifikasi → **tidak diinput**.
- Tanpa `route_shapes`: Overpass tidak mengembalikan koridor DAMRI antarkota Kalimantan Barat–Tengah.
- Jam operasional `is_assumed` (headway turunan dari keberangkatan operator).

## Pemeriksaan

```sql
SELECT mode, region_code, COUNT(*) FROM stops WHERE region_code IN ('kalbar','kalteng') GROUP BY 1,2;
SELECT code, mode, region_code, base_fare_idr FROM fares WHERE region_code IN ('kalbar','kalteng');
SELECT a.external_id, b.external_id, t.walk_distance_m
FROM transfers t
JOIN stops a ON a.id = t.from_stop_id
JOIN stops b ON b.id = t.to_stop_id
WHERE a.external_id LIKE 'kalbar:%' OR a.external_id LIKE 'kalteng:%' OR b.external_id LIKE 'kalsel:damri:%';
```
