-- Phase 15.7I.3: Data-driven route fare references (routes.fare_code -> fares.code)
-- Idempotent additive migration. Backfills DAMRI route-to-fare mappings by stable external_id
-- without modifying fare amounts, schedules, or route activation status.

BEGIN;

ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS fare_code TEXT REFERENCES fares(code);

WITH damri_fare_map(external_id, fare_code) AS (
  VALUES
    ('lombok:damri:bizam-mataram', 'LOMBOK-DAMRI-BIZAM-MATARAM'),
    ('bdg:damri:bdg', 'JBR-DAMRI-BDG'),
    ('bdg:damri:crb', 'JBR-DAMRI-CRB'),
    ('bdg:damri:kng', 'JBR-DAMRI-KNG'),
    ('bdg:damri:idm', 'JBR-DAMRI-IDM'),
    ('bdg:damri:pnd', 'JBR-DAMRI-PND'),
    ('bdg:damri:smd', 'JBR-DAMRI-SMD'),
    ('sumbagsel:damri:bakauheni-tanjungkarang', 'DAMRI-BAKAUHENI-TANJUNGKARANG'),
    ('kaltim:damri:ikn', 'KTI-DAMRI-IKN'),
    ('kaltim:damri:samarinda', 'KTI-DAMRI-SMQ'),
    ('kalsel:damri:banjarmasin', 'KTI-DAMRI-BJM'),
    ('kalsel:damri:bjm-balikpapan', 'KTI-DAMRI-BJM'),
    ('sulsel:damri:bandara-losari', 'SULSEL-DAMRI-BANDARA'),
    ('sulsel:damri:makassar-parepare', 'SULSEL-DAMRI-PAREPARE'),
    ('kalbar:damri:palangkaraya', 'KBR-DAMRI-PR'),
    ('kalteng:damri:sampit', 'KTG-DAMRI-SMP'),
    ('kalteng:damri:banjarmasin', 'KTG-DAMRI-BJM'),
    ('kalsel:damri:syamsudin-noor', 'KSL-DAMRI-BDJ'),
    ('jambi:damri:palembang-jambi', 'JAMBI-DAMRI-PLM-JMB'),
    ('sumbar:damri:bim-bukittinggi', 'SUMBAR-DAMRI-BIM-BKT'),
    ('sumut:damri:kno-plaza-medan-fair', 'SUMUT-DAMRI-KNO-PMF')
)
UPDATE routes r
SET fare_code = m.fare_code
FROM damri_fare_map m
WHERE r.external_id = m.external_id
  AND r.fare_code IS DISTINCT FROM m.fare_code;

COMMIT;
