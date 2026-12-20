-- Phase 15.7I.4: Data-driven service & transfer warning metadata.
-- Additive, idempotent, external_id-scoped backfill replacing hardcoded warning maps in warnings.ts.
-- Semantics:
--   route_service_windows.headway_estimated: TRUE = headway/interval is an explicit estimate
--     (orthogonal to strict operating hours is_assumed=FALSE); FALSE = no explicit estimate flag
--     (does NOT assert independently verified frequency).
--   routes.service_warning: nullable plain-text operational caveat for dataset-specific routes.
--   transfers.transfer_uncertain: TRUE = representative hub transfer whose walking distance and
--     duration are unmeasured estimates; FALSE = no explicit uncertainty flag.

BEGIN;

ALTER TABLE route_service_windows
  ADD COLUMN IF NOT EXISTS headway_estimated BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS service_warning TEXT,
  ADD COLUMN IF NOT EXISTS headway_estimated BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE transfers
  ADD COLUMN IF NOT EXISTS transfer_uncertain BOOLEAN NOT NULL DEFAULT FALSE;

-- 1. Backfill estimated-headway flag on strict-window routes previously hardcoded in ESTIMATED_HEADWAY_WARNINGS.
-- Stored on both routes (resilient to historical 071/074/075 DELETE+INSERT window replays) and route_service_windows.
UPDATE routes r
SET headway_estimated = TRUE
WHERE r.external_id IN (
    'aceh:bus:trans-koetaradja-2a',
    'sumbagsel:bus:radin-inten-tanjungkarang',
    'kaltara:speedboat:tarakan-tanjung-selor'
  )
  AND r.headway_estimated IS DISTINCT FROM TRUE;

UPDATE route_service_windows rsw
SET headway_estimated = TRUE
FROM routes r
WHERE rsw.route_id = r.id
  AND r.external_id IN (
    'aceh:bus:trans-koetaradja-2a',
    'sumbagsel:bus:radin-inten-tanjungkarang',
    'kaltara:speedboat:tarakan-tanjung-selor'
  )
  AND rsw.headway_estimated IS DISTINCT FROM TRUE;

-- 2. Backfill dataset-specific route service warnings previously hardcoded in DAMRI_WARNINGS & KERTAJATI_ROUTE_CODES.
UPDATE routes r
SET service_warning = m.service_warning
FROM (
  VALUES
    ('sumut:damri:kno-plaza-medan-fair', 'Jarak bus KNO adalah estimasi garis lurus, bukan jarak jalan. Konfirmasi jadwal dan tarif di DAMRI Apps.'),
    ('lombok:damri:bizam-mataram', 'Hanya Pool Mataram → BIZAM (WITA). Keberangkatan katalog operator perlu dikonfirmasi; waktu tempuh ~40 menit dan tarif Rp35.000 merupakan estimasi, bukan jaminan boarding atau tiba tepat waktu. Titik peta mewakili fasilitas penumpang; jarak garis lurus dan garis skematis bukan jarak atau jalan sebenarnya.'),
    ('sulsel:damri:bandara-losari', 'DAMRI Bandara Sultan Hasanuddin–Pantai Losari (WITA): jam dan tarif perkiraan; konfirmasi keberangkatan di DAMRI Apps.'),
    ('sulsel:damri:makassar-parepare', 'DAMRI Daya–Parepare (WITA): jadwal terbatas belum terverifikasi per perjalanan; konfirmasi keberangkatan dan tarif di DAMRI Apps.'),
    ('bdg:damri:pnd', 'Layanan DAMRI Stasiun Banjar – Pangandaran (05:00–19:00 WIB; tarif acuan Rp80.000) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.'),
    ('bdg:damri:smd', 'Layanan DAMRI Bandung (Leuwipanjang) – Sumedang (Ciakar) via Tol Cisumdawu (05:00–20:00 WIB; tarif acuan Rp40.000) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.'),
    ('bdg:damri:bdg', 'Layanan DAMRI Bandara Kertajati (03:00–21:00 WIB; tarif estimasi per rute) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.'),
    ('bdg:damri:crb', 'Layanan DAMRI Bandara Kertajati (03:00–21:00 WIB; tarif estimasi per rute) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.'),
    ('bdg:damri:kng', 'Layanan DAMRI Bandara Kertajati (03:00–21:00 WIB; tarif estimasi per rute) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.'),
    ('bdg:damri:idm', 'Layanan DAMRI Bandara Kertajati (03:00–21:00 WIB; tarif estimasi per rute) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.')
) AS m(external_id, service_warning)
WHERE r.external_id = m.external_id
  AND r.service_warning IS DISTINCT FROM m.service_warning;

-- 3. Backfill representative airport rail <-> DAMRI transfer uncertainty (BIM & KNO, both directions).
UPDATE transfers t
SET transfer_uncertain = TRUE
FROM stops s1, stops s2
WHERE t.from_stop_id = s1.id
  AND t.to_stop_id = s2.id
  AND (
    (s1.external_id = 'sumbar:damri:bim' AND s2.external_id = 'sumbar:ka:BIM') OR
    (s1.external_id = 'sumbar:ka:BIM' AND s2.external_id = 'sumbar:damri:bim') OR
    (s1.external_id = 'sumut:damri:kno' AND s2.external_id = 'sumut:ka:KNM') OR
    (s1.external_id = 'sumut:ka:KNM' AND s2.external_id = 'sumut:damri:kno')
  )
  AND t.transfer_uncertain IS DISTINCT FROM TRUE;

COMMIT;
