-- Migration 012: Route operating hours & period headways (WIB / UTC+7)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources documented in data/service_hours_sources.md (accessed 2026-12-05).

CREATE TABLE IF NOT EXISTS route_service_windows (
    id                BIGSERIAL PRIMARY KEY,
    route_id          BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    day_type          TEXT NOT NULL CHECK (day_type IN ('all', 'weekday', 'weekend')),
    start_minute      SMALLINT NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
    end_minute        SMALLINT NOT NULL CHECK (end_minute BETWEEN 1 AND 2880 AND end_minute > start_minute),
    headway_minutes   NUMERIC(5,2) NOT NULL CHECK (headway_minutes > 0),
    is_assumed        BOOLEAN NOT NULL DEFAULT FALSE,
    source_name       TEXT NOT NULL,
    source_url        TEXT,
    verified_at       DATE NOT NULL,
    notes             TEXT,
    UNIQUE (route_id, day_type, start_minute, end_minute)
);

CREATE INDEX IF NOT EXISTS idx_route_service_windows_route
    ON route_service_windows (route_id, day_type, start_minute);

-- Helper upsert block: refresh known service windows idempotently by routes.external_id
WITH seed_windows (
    route_ext_id, day_type, start_minute, end_minute, headway_minutes,
    is_assumed, source_name, source_url, verified_at, notes
) AS (
    VALUES
    -- -----------------------------------------------------------------------
    -- KRL Commuter Line & KA Bandara (Gapeka 1 Des 2026)
    -- -----------------------------------------------------------------------
    ('krl:bogor-line', 'all', 240, 1435, 10.00, FALSE,
        'KAI Commuter Gapeka 2026 (via Tribunnews & Katadata)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama Bogor 04:00 WIB (KA 1131), KA terakhir Jakarta Kota-Bogor ~23:55 WIB'),
    ('krl:bogor-line-nambo', 'all', 270, 1370, 60.00, TRUE,
        'KAI Commuter Gapeka 2026 (parsial, jam awal perkiraan)', 'https://commuterline.id', DATE '2026-12-05',
        'Jam akhir JKT-Nambo 21:15 & Nambo-Depok 22:50 WIB resmi; jam awal 04:30 WIB adalah perkiraan bertanda'),
    ('krl:cikarang-line', 'all', 250, 1410, 15.00, TRUE,
        'KAI Commuter Gapeka 2026 (parsial, jam akhir perkiraan)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama 04:10 WIB (KA 5505/5002) resmi; batas akhir 23:30 WIB adalah perkiraan bertanda'),
    ('krl:cikarang-line-senen', 'all', 250, 1410, 17.00, TRUE,
        'KAI Commuter Gapeka 2026 (parsial, jam akhir perkiraan)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama 04:10 WIB resmi, headway 17 mnt Gapeka 2026; batas akhir 23:30 WIB adalah perkiraan bertanda'),
    ('krl:rangkasbitung-line', 'all', 235, 1365, 10.00, TRUE,
        'KAI Commuter Gapeka 2026 (parsial, jam akhir perkiraan)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama 03:55 WIB (KA 1615) resmi; batas akhir 22:45 WIB adalah perkiraan bertanda'),
    ('krl:tangerang-line', 'all', 267, 1380, 18.00, FALSE,
        'KAI Commuter Gapeka 2026 (via Detik & Tribunnews)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama 04:27 WIB (KA 2001), KA terakhir 22:37-23:00 WIB, 61 perjalanan/arah'),
    ('krl:tanjung-priok-line', 'all', 300, 1200, 30.00, FALSE,
        'KAI Commuter Gapeka 2026 (via Detik & Trip)', 'https://commuterline.id', DATE '2026-12-05',
        'KA pertama Jakarta Kota 05:00 WIB (KA 2200), berakhir ~19:40-20:00 WIB'),
    ('krl:basoetta', 'all', 300, 1320, 30.00, FALSE,
        'KAI Commuter Basoetta (via KeretaApiKita & Traveloka)', 'https://commuterline.id', DATE '2026-12-05',
        'Relasi reguler Manggarai-Bandara SHIA 05:00-22:00 WIB, headway ~30 menit'),

    -- -----------------------------------------------------------------------
    -- MRT Jakarta (Resmi PT MRT Jakarta)
    -- -----------------------------------------------------------------------
    ('mrt:north-south', 'weekday', 300, 1440, 10.00, FALSE,
        'PT MRT Jakarta', 'https://jakartamrt.co.id', DATE '2026-12-05',
        'Operasional harian 05:00-24:00 WIB, headway off-peak 10 menit'),
    ('mrt:north-south', 'weekday', 420, 540, 5.00, FALSE,
        'PT MRT Jakarta', 'https://jakartamrt.co.id', DATE '2026-12-05',
        'Jam sibuk pagi hari kerja 07:00-09:00 WIB, headway 5 menit'),
    ('mrt:north-south', 'weekday', 1020, 1140, 5.00, FALSE,
        'PT MRT Jakarta', 'https://jakartamrt.co.id', DATE '2026-12-05',
        'Jam sibuk sore hari kerja 17:00-19:00 WIB, headway 5 menit'),
    ('mrt:north-south', 'weekend', 300, 1440, 10.00, FALSE,
        'PT MRT Jakarta', 'https://jakartamrt.co.id', DATE '2026-12-05',
        'Akhir pekan & hari libur 05:00-24:00 WIB, headway flat 10 menit'),

    -- -----------------------------------------------------------------------
    -- LRT Jabodebek & LRT Jakarta
    -- -----------------------------------------------------------------------
    ('lrt:jabodebek-cibubur', 'weekday', 315, 1365, 10.00, FALSE,
        'PT KAI Divisi LRT Jabodebek (via CNBC & Kumparan)', 'https://www.kai.id', DATE '2026-12-05',
        'Hari kerja ~05:15-22:45 WIB (Harjamukti 05:18, akhir Dukuh Atas ~22:44 WIB)'),
    ('lrt:jabodebek-cibubur', 'weekend', 315, 1365, 16.00, FALSE,
        'PT KAI Divisi LRT Jabodebek (via CNBC & Detik)', 'https://www.kai.id', DATE '2026-12-05',
        'Akhir pekan ~05:15-22:45 WIB, headway ~15-20 menit'),
    ('lrt:jabodebek-bekasi', 'weekday', 315, 1365, 10.00, FALSE,
        'PT KAI Divisi LRT Jabodebek (via CNBC & Kumparan)', 'https://www.kai.id', DATE '2026-12-05',
        'Hari kerja ~05:15-22:45 WIB (Jatimulya 05:12, akhir Dukuh Atas ~22:44 WIB)'),
    ('lrt:jabodebek-bekasi', 'weekend', 315, 1365, 16.00, FALSE,
        'PT KAI Divisi LRT Jabodebek (via CNBC & Detik)', 'https://www.kai.id', DATE '2026-12-05',
        'Akhir pekan ~05:15-22:45 WIB, headway ~15-20 menit'),
    ('lrt:jakarta-line', 'all', 360, 1320, 10.00, FALSE,
        'PT LRT Jakarta & Pemprov DKI Jakarta', 'https://www.lrtjakarta.co.id', DATE '2026-12-05',
        'Operasional reguler 06:00-22:00 WIB (perpanjangan 05:30/23:00 hanya saat event/uji coba khusus)'),

    -- -----------------------------------------------------------------------
    -- TransJakarta: 14 Koridor Utama BRT 24 Jam (Reguler 05:00-22:00 + AMARI 22:00-05:00+1)
    -- Diturunkan per rute dari GTFS resmi PT Transportasi Jakarta (2026-11-20, frequencies.txt)
    -- -----------------------------------------------------------------------
    ('tj:1', 'all', 300, 1320, 6.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 1 siang (frequencies.txt 360 dtk)'),
    ('tj:1', 'all', 1320, 1740, 30.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 1 AMARI 22:00-05:00 WIB (1800 dtk)'),
    ('tj:2', 'all', 300, 1320, 15.30, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 2 siang (frequencies.txt median 920 dtk)'),
    ('tj:2', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 2 AMARI 22:00-05:00 WIB (1200 dtk)'),
    ('tj:3', 'all', 300, 1320, 12.40, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 3 siang (frequencies.txt)'),
    ('tj:3', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 3 AMARI 22:00-05:00 WIB (1200 dtk)'),
    ('tj:4', 'all', 300, 1320, 14.20, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 4 siang (frequencies.txt)'),
    ('tj:4', 'all', 1320, 1740, 30.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 4 AMARI 22:00-05:00 WIB'),
    ('tj:5', 'all', 300, 1320, 6.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 5 siang (frequencies.txt 360 dtk)'),
    ('tj:5', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 5 AMARI 22:00-05:00 WIB'),
    ('tj:6', 'all', 300, 1320, 6.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 6 siang (frequencies.txt 360 dtk)'),
    ('tj:6', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 6 AMARI 22:00-05:00 WIB (1200 dtk)'),
    ('tj:7', 'all', 300, 1320, 6.70, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 7 siang (frequencies.txt 400 dtk)'),
    ('tj:7', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 7 AMARI 22:00-05:00 WIB'),
    ('tj:8', 'all', 300, 1320, 6.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 8 siang (frequencies.txt 360 dtk)'),
    ('tj:8', 'all', 1320, 1740, 30.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 8 AMARI 22:00-05:00 WIB'),
    ('tj:9', 'all', 300, 1320, 6.70, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 9 siang (frequencies.txt 400 dtk)'),
    ('tj:9', 'all', 1320, 1740, 26.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 9 AMARI 22:00-05:00 WIB (1560 dtk)'),
    ('tj:10', 'all', 300, 1320, 8.50, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 10 siang (frequencies.txt 510 dtk)'),
    ('tj:10', 'all', 1320, 1740, 25.10, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 10 AMARI 22:00-05:00 WIB (1505 dtk)'),
    ('tj:11', 'all', 300, 1320, 6.20, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 11 siang (frequencies.txt 300-450 dtk)'),
    ('tj:11', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 11 AMARI 22:00-05:00 WIB'),
    ('tj:12', 'all', 300, 1320, 15.80, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 12 siang (frequencies.txt)'),
    ('tj:12', 'all', 1320, 1740, 30.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 12 AMARI 22:00-05:00 WIB (1800 dtk)'),
    ('tj:13', 'all', 300, 1320, 13.30, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 13 siang (frequencies.txt)'),
    ('tj:13', 'all', 1320, 1740, 30.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 13 AMARI 22:00-05:00 WIB (1800 dtk)'),
    ('tj:14', 'all', 300, 1320, 7.50, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 14 siang (frequencies.txt 450 dtk)'),
    ('tj:14', 'all', 1320, 1740, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'Koridor 14 AMARI 22:00-05:00 WIB (1200 dtk)'),

    -- -----------------------------------------------------------------------
    -- TransJakarta: 18 Rute Lintas Koridor & TransJabodetabek P11 (Per-Rute GTFS)
    -- -----------------------------------------------------------------------
    ('tj:2A', 'all', 300, 1320, 15.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:3F', 'all', 300, 1320, 12.80, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:3H', 'all', 300, 1320, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH/HK 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:4D', 'all', 300, 1320, 15.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 900 dtk)'),
    ('tj:5C', 'all', 300, 1320, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:6A', 'all', 300, 1320, 9.50, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:6B', 'all', 300, 1320, 14.70, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:6V', 'all', 300, 1320, 11.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 660 dtk)'),
    ('tj:7F', 'all', 300, 570, 15.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH sesi pagi 05:00-09:30 WIB (frequencies.txt)'),
    ('tj:7F', 'all', 840, 1230, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH sesi sore 14:00-20:30 WIB (frequencies.txt)'),
    ('tj:9A', 'all', 300, 1320, 5.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 300 dtk)'),
    ('tj:9C', 'all', 300, 1320, 5.70, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 342 dtk)'),
    ('tj:9N', 'weekend', 300, 1320, 17.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'HL (akhir pekan) 05:00-22:00 WIB (1020 dtk)'),
    ('tj:9ST', 'all', 300, 1320, 15.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 900 dtk)'),
    ('tj:10H', 'all', 300, 1320, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 1200 dtk)'),
    ('tj:13B', 'all', 300, 1320, 8.90, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt)'),
    ('tj:13E', 'weekend', 300, 1320, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'HL (akhir pekan) 05:00-22:00 WIB (1200 dtk)'),
    ('tj:L13E', 'weekday', 300, 1320, 6.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'HK (hari kerja) 05:00-22:00 WIB (360 dtk)'),
    ('tj:P11', 'all', 300, 1320, 20.00, FALSE, 'GTFS Resmi PT Transportasi Jakarta (2026-11-20)', 'https://gtfs.transjakarta.co.id/files/file_gtfs.zip', DATE '2026-12-05', 'SH 05:00-22:00 WIB (frequencies.txt 1200 dtk)')
)
INSERT INTO route_service_windows (
    route_id, day_type, start_minute, end_minute, headway_minutes,
    is_assumed, source_name, source_url, verified_at, notes
)
SELECT
    r.id, s.day_type, s.start_minute, s.end_minute, s.headway_minutes,
    s.is_assumed, s.source_name, s.source_url, s.verified_at, s.notes
FROM seed_windows s
JOIN routes r ON r.external_id = s.route_ext_id
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
    headway_minutes = EXCLUDED.headway_minutes,
    is_assumed      = EXCLUDED.is_assumed,
    source_name     = EXCLUDED.source_name,
    source_url      = EXCLUDED.source_url,
    verified_at     = EXCLUDED.verified_at,
    notes           = EXCLUDED.notes;
