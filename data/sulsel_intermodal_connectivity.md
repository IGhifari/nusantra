# Audit Konektivitas Antarmoda — Sulawesi Selatan (`sulsel`)

**Tahap:** Phase 15.1D (Audit Konektivitas Read-Only + Tes Regresi; tanpa migrasi `055` karena seluruh transfer valid `<= 300 m` / `<= 450 m` sudah lengkap dan akurat)  
**Tanggal verifikasi:** 2026-12-15  
**Wilayah:** `sulsel` (`Asia/Makassar` / WITA, tetap terisolasi di luar `CONNECTED_REGION_GROUPS`)

## 1. Inventaris Rute & Komponen Terhubung

Total di `sulsel`: **8 rute**, **26 titik aktif**, **3 moda** (`ka_lokal`, `trans_sulsel`, `damri`), **6 baris transfer terarah** (3 pasang dua arah).

### Komponen 1 — Jaringan Antarmoda Utama (7 rute, 24 titik, 3 moda)
- **Rel Perintis (`ka_lokal`):** `KA Lontara` (`LNT`) & `KA Andalan Celebes` (`ACL`), berbagi 6 stasiun fisik (`Labakkang` s.d. `Garongkong`) tanpa baris transfer redundan.
- **Bus Perkotaan (`trans_sulsel`):**
  - `TS-K2` terhubung ke `KA Lontara` di **Stasiun Mandai** (`80 m` / `2 mnt` estimasi, `<= 450 m`) dan berbagi fisik dengan `TS-K5` di **Halte Unhas Tamalanrea**.
  - `TS-K1` & `TS-K4` berbagi fisik di **Halte Pantai Losari** (khusus arah pergi `dir 0`; jalur balik `dir 1` asimetris tanpa Pantai Losari).
- **DAMRI Bandara (`damri`):** `DM-BSH` (Bandara Sultan Hasanuddin ↔ Pantai Losari) menghubungkan koridor utara (`TS-K2` di Bandara, `60 m` / `2 mnt`) ke koridor pusat kota (`TS-K1`/`TS-K4` di Pantai Losari, `80 m` / `2 mnt`).

### Komponen 2 — Layanan Regional Terisolasi (1 rute, 2 titik)
- **`DM-PRE` (`DAMRI Makassar (Daya)–Parepare`):** `Terminal Regional Daya` berjarak `~3,3 km` dari halte terdekat (`Halte Unhas Tamalanrea`), jauh di atas ambang bus–bus `300 m`. Tidak dibuat transfer buatan.

## 2. Pasangan Transfer Eksplisit Terverifikasi

| Dari | Ke | Jenis | Jarak Estimasi | Durasi | Status |
|---|---|---|---:|---:|---|
| `sulsel:ka:mandai` | `sulsel:ts:mandai` | Rel ↔ Bus (`<= 450 m`) | `80 m` | `2 mnt` | Valid (2 arah) |
| `sulsel:ts:bandara-hasanuddin` | `sulsel:damri:bandara-hasanuddin` | Bus ↔ Bus (`<= 300 m`) | `60 m` | `2 mnt` | Valid (2 arah) |
| `sulsel:ts:pantai-losari` | `sulsel:damri:pantai-losari` | Bus ↔ Bus (`<= 300 m`) | `80 m` | `2 mnt` | Valid (2 arah) |

## 3. Kandidat Transfer yang Ditolak / Ditunda
- `sulsel:ts:rsau-dody` ↔ `bandara-hasanuddin` (`418 m` PostGIS): melebihi ambang bus–bus `300 m` dan sudah terhubung langsung pada `TS-K2`.
- `sulsel:damri:daya` ↔ `sulsel:ts:unhas-tamalanrea` (`~3.300 m`): jauh melebihi ambang `300 m`.

## 4. Perjalanan Antarmoda Terverifikasi & Keterbatasan
- **3 moda (`ka_lokal` → `trans_sulsel` → `damri`):** `Stasiun Labakkang` → `DAMRI Halte Pualam Pantai Losari` (via `KA Lontara` → transfer `80 m` Mandai → `TS-K2` → transfer `60 m` Bandara → `DM-BSH`, pukul `08:00 WITA`).
- **Rel ↔ Bus:** `Stasiun Mandai` ↔ `Halte Unhas Tamalanrea` (via transfer `80 m` Mandai + `TS-K2`).
- **Bus ↔ Bus:** `Bandara Sultan Hasanuddin` → `Unhas Teknik Gowa` (berbagi `Unhas Tamalanrea` K2↔K5); `Panakkukang Square` → `Pelabuhan Soekarno-Hatta` (berbagi `Pantai Losari` K1 `dir 0` → K4 `dir 0`).
- **Tidak terjangkau (sesuai data):** rute dari/ke `Terminal Daya` / `Terminal Parepare` menuju jaringan Makassar/rel; rute yang menuntut naik di `Pantai Losari` pada arah balik (`dir 1`) K1/K4.
- **Keterbatasan:** seluruh jendela layanan memakai `is_assumed = TRUE`, jarak transfer merupakan estimasi jalan kaki (`60–80 m`), cakupan halte Trans Sulsel bersifat parsial (simpul utama), dan tanpa `route_shapes`.
