-- 094: Complete verified Java rail passenger transfers at Klaten (KT) and Yogyakarta (YK).
-- Evidence (including deferred Java intercity batch 2 candidates): data/java_intercity_batch2_2026_sources.md
BEGIN;

-- Transfers: explicit same-station passenger interchanges, not a proximity sweep.
WITH pairs(origin, destination) AS (
    VALUES ('diy:krl:KT', 'sby:ka:SC02'),
           ('bdg:ka:FU13', 'sby:ka:SC02'),
           ('diy:yia:YIA-YK', 'sby:ka:SC01')
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT a.id, b.id, ROUND(ST_Distance(a.geom, b.geom))::int, 3, TRUE,
       '094: perpindahan dalam stasiun KT/YK, estimasi jalan kaki, bukan jaminan sambungan'
FROM pairs p
JOIN stops a ON a.external_id = p.origin AND a.is_active
JOIN stops b ON b.external_id = p.destination AND b.is_active
WHERE ST_DWithin(a.geom, b.geom, 450)
  AND NOT EXISTS (
      SELECT 1 FROM transfers t
      WHERE (t.from_stop_id, t.to_stop_id) IN ((a.id, b.id), (b.id, a.id))
  )
ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING;

INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url,
                          license, verified_at, coverage_notes, doc_path, status)
VALUES ('java-rail-transfer-kt-yk-2026', 'ka_lokal', 'diy_solo',
        'Transfer KA Sancaka di Klaten dan Yogyakarta',
        'DJKA (GAPEKA Jawa 2026), OpenStreetMap contributors',
        'https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf',
        'ODbL 1.0 (OpenStreetMap)', DATE '2026-12-31',
        'Tiga transfer dalam stasiun. Waktu berjalan berupa estimasi, sambungan tidak dijamin.',
        'data/java_intercity_batch2_2026_sources.md', 'partial')
ON CONFLICT (code) DO NOTHING;

COMMIT;
