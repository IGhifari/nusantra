-- Phase 15.4C: preserve searchable inventory without promising passenger service.
-- These three migration-050 records have no route-stop or transfer edges.
-- Exact boarding locations and direction-specific service remain unverified
-- on 16 December 2026; see data/kalimantan_east_south_sources.md.
BEGIN;

UPDATE stops s SET metadata = s.metadata || jsonb_build_object(
  'routing_unavailable_reason', pending.reason
)
FROM (VALUES
  ('kalsel:bbk:syamsudin-noor',
   'Titik naik-turun dan layanan Trans Banjarbakula pada lokasi inventaris Bandara Syamsudin Noor ini belum terverifikasi. Perencanaan dari/ke titik ini ditunda; konfirmasi lokasi halte, arah, dan jadwal langsung ke operator.'),
  ('kalsel:bbk:simpang-empat',
   'Layanan dan urutan pemberhentian Trans Banjarbakula pada titik inventaris Simpang Empat Banjarbaru ini belum terverifikasi. Perencanaan dari/ke titik ini ditunda; konfirmasi halte dan arah layanan langsung ke operator.'),
  ('kaltim:bacitra:melawai',
   'Lokasi halte, arah naik-turun, dan layanan Bacitra pada titik inventaris Melawai ini belum terverifikasi. Perencanaan dari/ke titik ini ditunda; konfirmasi lokasi halte dan jadwal langsung ke operator.')
) AS pending(external_id, reason)
WHERE s.external_id = pending.external_id;

COMMIT;
