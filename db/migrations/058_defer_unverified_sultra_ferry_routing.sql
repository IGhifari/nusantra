-- Correct unsupported routing availability without altering merged migration 057.
-- Port inventory and historic fare attribution are retained; no sailing is implied.
BEGIN;

UPDATE routes SET is_active = FALSE
WHERE external_id IN ('sultra:feri:torobulu-tampo', 'sultra:feri:amolengo-labuan');

DELETE FROM route_service_windows WHERE route_id IN (
  SELECT id FROM routes
  WHERE external_id IN ('sultra:feri:torobulu-tampo', 'sultra:feri:amolengo-labuan')
);

UPDATE stops SET metadata = metadata || jsonb_build_object(
  'routing_unavailable_reason',
  'Jadwal feri belum terverifikasi. Perencanaan penyeberangan ditunda; konfirmasi keberangkatan langsung ke ASDP. Tidak ada jam keberangkatan berikutnya yang dapat dipastikan.'
)
WHERE external_id IN ('sultra:feri:torobulu', 'sultra:feri:tampo', 'sultra:feri:amolengo', 'sultra:feri:labuan');

UPDATE data_sources SET coverage_notes =
  'Inventaris 4 pelabuhan OSM dipertahankan. Dua rute feri dinonaktifkan oleh migrasi 058 karena jadwal per arah belum terverifikasi; tanpa headway, keberangkatan berikutnya, atau route_shapes yang dijanjikan.',
  status = 'partial'
WHERE code = 'sultra-asdp-ferry';

-- Existing sources do not substantiate payment/boarding semantics or exact tariffs.
UPDATE fares SET pricing_details = pricing_details || '{"estimated":true,"integration_reference":"boarding_assumption_unverified"}'::jsonb
WHERE code = 'SULUT-TRANS-MANADO';

COMMIT;
