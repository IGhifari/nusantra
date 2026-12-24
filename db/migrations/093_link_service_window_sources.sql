-- Sources checked 2026-12-24. These reports support the hours only.
-- The Sulsel list excludes K4. Manado hours apply at network level.
UPDATE route_service_windows AS w
SET source_url = evidence.url
FROM routes AS r
JOIN (VALUES
  ('sulsel:ts:k1', 330, 1260, 'https://www.detik.com/sulsel/berita/d-8743887/rute-lengkap-bus-trans-sulsel-terbaru-2026-lengkap-koridor-1-2-5'),
  ('sulsel:ts:k2', 330, 1260, 'https://www.detik.com/sulsel/berita/d-8743887/rute-lengkap-bus-trans-sulsel-terbaru-2026-lengkap-koridor-1-2-5'),
  ('sulsel:ts:k5', 330, 1260, 'https://www.detik.com/sulsel/berita/d-8743887/rute-lengkap-bus-trans-sulsel-terbaru-2026-lengkap-koridor-1-2-5'),
  ('sulut:tm:k1', 300, 1260, 'https://manadopost.jawapos.com/kapol/2511280042/bus-bts-trans-manado-mulai-beroperasi-dari-pukul-0500-2100'),
  ('sulut:tm:k2', 300, 1260, 'https://manadopost.jawapos.com/kapol/2511280042/bus-bts-trans-manado-mulai-beroperasi-dari-pukul-0500-2100'),
  ('maluku:feri:hunimua-waipirit', 330, 1290, 'https://maluku24.com/detail/27385/asdp-ambon-rilis-jadwal-baru-kapal-ferry-maluku-mulai-26-november-2026-hunimua%E2%80%93waipirit-berangkat-perdana-pukul-0530-wit')
) AS evidence(external_id, opening, closing, url) ON evidence.external_id = r.external_id
WHERE w.route_id = r.id
  AND w.day_type = 'all'
  AND w.start_minute = evidence.opening
  AND w.end_minute = evidence.closing
  AND w.source_url IS NULL;
