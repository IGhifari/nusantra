# Sumber Data — Jembatan Bus Antarkota Sumatra (migrasi 049)

Audit Langkah 0 + survei 1 putaran (11 Des 2026). Aturan transfer ketat: rel↔bus ≤450 m, bus↔bus ≤300 m (PostGIS `ST_DWithin`). Tanpa koordinat/halte yang diarang.

## Status Opsi B (Padang) — DITUNDA

Semua kandidat terminal Padang dan padanan LRT/Trans Sriwijaya/Lampung **> 450 m** dari titik angkut eksisting → tidak lolos ambang. Koridor sumbar↔riau dan sumbar↔sumbagsel menunggu data terminal OSM yang benar atau koordinat dari operator.

| Kandidat (Padang/Palembang/Lampung) | Jarak terdekat | Hasil |
| --- | ---: | --- |
| Bekas ANS → Air Tawar (LRT) | 690 m | ✗ |
| Terminal NPM Jl. Ir. Juanda → LRT/stasiun | > 450 m | ✗ |
| Terminal Karya Jaya → Kramasan | 1.711 m | ✗ |
| Pool DAMRI Tanjung Karang → titik LRT/KA | ~6,7 km | ✗ |

## Koridor dieksekusi (Opsi A)

### 1. Aceh ↔ Sumut — Bus Banda Aceh–Medan (via Langsa)

| Peran | external_id | Koordinat OSM | Sumber |
| --- | --- | --- | --- |
| Terminal Batoh (Aceh) | `aceh:bus:1301314120` | 5.5297499, 95.3288643 | OSM node/1301314120 |
| Terminal Langsa | `aceh:bus:4898349321` | 4.4672728, 97.9758180 | OSM node/4898349321 |
| Medan–Banda Aceh (Sumut) | `sumut:bus:4908742230` | 3.5920999, 98.6270549 | OSM node/4908742230 |

- **Rute**: `aceh:bus:banda-aceh-medan` (`BA-M`), arah 0/1, tanpa `route_shapes`.
- **Transfer lolos**: Sempati Star ↔ Medan–Banda Aceh **37,5 m** (bus↔bus ≤300 m).
- **Tarif** `ACEH-BUS-BATOH-MEDAN`: Economy AC Rp170.000–200.000; DD Rp230.000 — `pricing_details.estimated: true`.
- Layanan sore/malam; lintas hari → `arrival_day_offset +1` bila dijadwalkan per-trip.

### 2. Sumut ↔ Riau — Bus Medan–Pekanbaru (via Binjai)

| Peran | external_id | Koordinat OSM | Sumber |
| --- | --- | --- | --- |
| Sempati Star (Medan) | `sumut:bus:4310441891` | 3.5924213, 98.6269470 | OSM node/4310441891 |
| Terminal Binjai | `sumut:bus:3629165394` | 3.6095609, 98.4972656 | OSM node/3629165394 |
| Pasar Induk AKAP (Pekanbaru) | `riau:bus:1290185426` | 0.5040973, 101.3885440 | OSM way/1290185426 (centroid) |

- **Rute**: `sumut:bus:medan-pekanbaru` (`MP-B`), arah 0/1, tanpa `route_shapes`.
- **Transfer lolos**: Terminal Binjai ↔ `sumut:ka:BIJ` **141,1 m** (rel↔bus ≤450 m).
- **Tarif** `SUMUT-BUS-MEDAN-PEKANBARU`: Rp195.000–345.000 (termurah acuan Rp255.000) — `estimated: true`. Sumber: redBus Des 2026; 16 trip/hari (Makmur 19:30/20:30, dll.).

### Transfer yang DITOLAK (lolos survei, gagal ambang)

| Pasangan | Jarak PostGIS | Ambang | Hasil |
| --- | ---: | ---: | --- |
| Kurnia ↔ Medan–Banda Aceh | 304,1 m | 300 m bus↔bus | ✗ tidak diinsert |
| Kurnia ↔ Sempati Star | 338,9 m | 300 m | ✗ |
| Terminal Kisaran ↔ `sumut:ka:KIS` | 1.322 m | 450 m | ✗ |

## Gap jujur

- **Tanpa `route_shapes`**: Overpass API 502 / mirror kosong — tidak ada relation `route=bus` AKAP Sumatra yang bisa diambil. Ikuti pola 044 Sehati: urutan halte saja.
- **Tanpa per-trip `route_trip_stops`** untuk bus (headway via `route_service_windows` saja).
- **sumbar terisolasi** dari grup Aceh–Sumut–Riau sampai jembatan Padang lolos ≤450 m.
- Harga komersial berubah; semua tarif ditandai estimasi.

## Pemeriksaan

```sql
-- Jarak transfer setelah 049 (harus ≤ ambang)
SELECT f.name, t.name, ROUND(ST_Distance(f.geom, t.geom)::numeric, 1) AS metres
FROM transfers x
JOIN stops f ON f.id = x.from_stop_id
JOIN stops t ON t.id = x.to_stop_id
WHERE f.external_id LIKE 'sumut:bus:%' OR t.external_id LIKE 'sumut:bus:%'
   OR f.external_id LIKE 'aceh:bus:%' OR t.external_id LIKE 'aceh:bus:%';
```
