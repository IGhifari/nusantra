-- Migration 013: Metadata table for transit data sources & attribution (/api/meta/sources, /tentang)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Rule: status='verified' is reserved ONLY for entries without assumed/estimated data;
-- entries with partial coverage or marked assumptions MUST use 'partial' or 'assumed'.

CREATE TABLE IF NOT EXISTS data_sources (
    id              BIGSERIAL PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE,
    mode            TEXT NOT NULL CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'all')),
    service_label   TEXT NOT NULL,
    source_name     TEXT NOT NULL,
    source_url      TEXT,
    license         TEXT,
    verified_at     DATE NOT NULL,
    coverage_notes  TEXT,
    doc_path        TEXT,
    status          TEXT NOT NULL DEFAULT 'partial' CHECK (status IN ('verified', 'partial', 'assumed')),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_data_sources_mode ON data_sources (mode, code);

INSERT INTO data_sources (
    code, mode, service_label, source_name, source_url, license,
    verified_at, coverage_notes, doc_path, status
) VALUES
    (
        'tj-gtfs-base', 'transjakarta',
        'TransJakarta BRT (Seed Dasar 31 Rute)',
        'GTFS TransJakarta via TUMI Data Hub (gtfs-jakarta)',
        'https://gtfs.transjakarta.co.id/files/file_gtfs.zip',
        'CC BY 4.0 (PT Transportasi Jakarta)',
        DATE '2024-04-01',
        'Cakupan sebagian: 31 rute BRT & 519 halte; belum mencakup Non-BRT, Mikrotrans, maupun TransJabodetabek lain.',
        'db/seeds/tj_gtfs_seed.sql',
        'partial'
    ),
    (
        'tj-p11', 'transjakarta',
        'TransJabodetabek P11 (Bogor – Blok M)',
        'GTFS Resmi PT Transportasi Jakarta (arsip 20 Nov 2026) & Pemprov DKI Jakarta',
        'https://gtfs.transjakarta.co.id/files/file_gtfs.zip',
        'CC BY 4.0 (PT Transportasi Jakarta)',
        DATE '2026-12-03',
        '19 titik halte unik (2 arah penuh P11-R01 & P11-R02), headway 20 menit; waktu segmen proporsional jarak (~95 menit total).',
        'data/p11_sources.md',
        'partial'
    ),
    (
        'krl-bogor-main', 'krl',
        'KRL Bogor Line (Utama Jakarta Kota – Bogor)',
        'KAI Commuter, Wikipedia ID & OpenStreetMap Nominatim',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL (OpenStreetMap)',
        DATE '2026-12-03',
        '24 stasiun utama dengan jarak tabel awal & aturan tarif KRL-REG; waktu tempuh rata-rata antar stasiun.',
        'data/stasiun_bogor_line.xlsx',
        'partial'
    ),
    (
        'krl-bogor-nambo', 'krl',
        'KRL Bogor Cabang Nambo (Red Line)',
        'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '3 stasiun cabang aktif (Pondok Rajeg, Cibinong, Nambo); jarak segmen cabang dihitung PostGIS (fare_estimated=true).',
        'data/nambo_branch_sources.md',
        'partial'
    ),
    (
        'krl-cikarang', 'krl',
        'KRL Cikarang Line (Blue Line)',
        'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '26 stasiun aktif (Stasiun Karet tutup sementara 1 Sep–31 Des 2026; Pasar Senen satu arah); jarak PostGIS (fare_estimated=true).',
        'data/blue_line_sources.md',
        'partial'
    ),
    (
        'krl-rangkasbitung', 'krl',
        'KRL Rangkasbitung Line (Green Line)',
        'KAI Commuter (Gapeka 2026 & Stasiun Jatake), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '20 stasiun aktif termasuk Jatake (R11); jarak antar-stasiun dihitung PostGIS (fare_estimated=true).',
        'data/green_line_sources.md',
        'partial'
    ),
    (
        'krl-tangerang', 'krl',
        'KRL Tangerang Line (Brown Line)',
        'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '11 stasiun aktif Duri–Tangerang; jarak antar-stasiun dihitung PostGIS (fare_estimated=true).',
        'data/brown_line_sources.md',
        'partial'
    ),
    (
        'krl-pink-basoetta', 'krl',
        'KRL Tanjung Priok (Pink Line) & KA Bandara Basoetta',
        'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
        'https://commuterline.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        'Pink Line 5 stasiun (JIS satu arah barat) & Basoetta reguler 6 stasiun (tarif terpisah Rp10.000–Rp70.000, fare_estimated=true).',
        'data/pink_basoetta_sources.md',
        'partial'
    ),
    (
        'mrt-lrt-jakarta', 'mrt',
        'MRT Jakarta (Fase 1 Utara–Selatan)',
        'PT MRT Jakarta (Perseroda), Pergub DKI 34/2019, OSM Nominatim & Wikidata P625',
        'https://jakartamrt.co.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '13 stasiun Lebak Bulus Grab–Bundaran HI Bank DKI dengan matriks tarif resmi 13x13 Pergub DKI 34/2019.',
        'data/mrt_lrt_sources.md',
        'verified'
    ),
    (
        'lrt-jabodebek-jakarta', 'lrt',
        'LRT Jabodebek (Cibubur & Bekasi) & LRT Jakarta (Fase 1A + 1B)',
        'PT KAI LRT Jabodebek, PT LRT Jakarta, OSM Nominatim & Wikidata P625',
        'https://www.lrtjakarta.co.id',
        'Informasi publik operator; koordinat ODbL / CC0',
        DATE '2026-12-03',
        '18 stasiun LRT Jabodebek (jarak PostGIS, fare_estimated=true) & 9 stasiun aktif LRT Jakarta (Matraman & Proklamasi belum berhenti).',
        'data/mrt_lrt_sources.md',
        'partial'
    ),
    (
        'service-hours-all', 'all',
        'Jam Operasional & Headway per Periode (WIB)',
        'GTFS Resmi TransJakarta (20 Nov 2026), PT MRT Jakarta, PT KAI / KAI Commuter (Gapeka 2026), PT LRT Jakarta',
        'https://gtfs.transjakarta.co.id/files/file_gtfs.zip',
        'CC BY 4.0 (TransJakarta GTFS) & informasi publik operator',
        DATE '2026-12-05',
        '32 rute TransJakarta diturunkan per rute dari frequencies.txt GTFS; MRT/LRT/4 lini KRL bersumber resmi/media; 3 lini KRL (Nambo, Cikarang, Rangkasbitung) masih memiliki jam awal/akhir bertanda asumsi (is_assumed=true, tidak memblokir rute).',
        'data/service_hours_sources.md',
        'partial'
    )
ON CONFLICT (code) DO UPDATE SET
    mode           = EXCLUDED.mode,
    service_label  = EXCLUDED.service_label,
    source_name    = EXCLUDED.source_name,
    source_url     = EXCLUDED.source_url,
    license        = EXCLUDED.license,
    verified_at    = EXCLUDED.verified_at,
    coverage_notes = EXCLUDED.coverage_notes,
    doc_path       = EXCLUDED.doc_path,
    status         = EXCLUDED.status,
    updated_at     = NOW();
