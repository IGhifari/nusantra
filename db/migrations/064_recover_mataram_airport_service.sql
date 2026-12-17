-- Recover only the independently supported Pool Mataram -> BIZAM direction.
-- Current operator catalogue + passenger counter directory; 40-minute estimate:
-- https://repository.ummat.ac.id/8630/ (2024 field study, checked 2026-12-17).
-- Daily airport/Pool operation corroborated by DAMRI's 2024-07-20 passenger release
-- and the airport public-transport page. No reverse/Epicentrum service is inferred.
BEGIN;

UPDATE routes SET name='DAMRI Pool Mataram → Bandara Lombok', is_active=TRUE,
  avg_headway_minutes=60, avg_stop_minutes=40, updated_at=NOW()
WHERE external_id='lombok:damri:bizam-mataram';

UPDATE stops SET metadata=(metadata - 'routing_unavailable_reason') ||
  '{"coordinate_accuracy":"representative_passenger_facility","distance_source":"postgis_estimated","service_scope":"Pool Mataram to BIZAM only; confirm boarding and ticket with DAMRI"}'::jsonb,
  updated_at=NOW()
WHERE external_id IN ('lombok:damri:bizam','lombok:damri:pool-mataram');

UPDATE stops SET latitude=-8.7630645, longitude=116.2738172,
  metadata=metadata || '{"source":"OpenStreetMap contributors","osm_ref":"node/5029663622","facility":"Damri bus station","routing_origin_unavailable_reason":"Keberangkatan DAMRI Bandara Lombok (BIZAM) belum terverifikasi per perjalanan. Hanya arah Pool Mataram ke BIZAM tersedia dalam perencana; konfirmasi arah balik ke operator."}'::jsonb
WHERE external_id='lombok:damri:bizam';

DELETE FROM route_service_windows WHERE route_id IN
  (SELECT id FROM routes WHERE external_id='lombok:damri:bizam-mataram');
DELETE FROM route_stops WHERE route_id IN
  (SELECT id FROM routes WHERE external_id='lombok:damri:bizam-mataram');

INSERT INTO route_stops(route_id,direction_id,stop_id,stop_sequence,
  distance_from_prev_km,cumulative_distance_km,est_minutes_from_prev)
SELECT r.id,0,s.id,v.seq,
  CASE WHEN v.seq=1 THEN 0 ELSE round((ST_Distance(
    ST_SetSRID(ST_MakePoint(s.longitude,s.latitude),4326)::geography,
    ST_SetSRID(ST_MakePoint(p.longitude,p.latitude),4326)::geography)/1000)::numeric,2) END,
  CASE WHEN v.seq=1 THEN 0 ELSE round((ST_Distance(
    ST_SetSRID(ST_MakePoint(s.longitude,s.latitude),4326)::geography,
    ST_SetSRID(ST_MakePoint(p.longitude,p.latitude),4326)::geography)/1000)::numeric,2) END,v.minutes
FROM routes r CROSS JOIN (VALUES
  ('lombok:damri:pool-mataram',1,0),('lombok:damri:bizam',2,40)
) v(ext,seq,minutes) JOIN stops s ON s.external_id=v.ext
JOIN stops p ON p.external_id='lombok:damri:pool-mataram'
WHERE r.external_id='lombok:damri:bizam-mataram';

-- valid_from is the dataset verification floor, not a claim of service inauguration.
-- time_estimated keeps catalogue times/arrival estimates visibly provisional.
INSERT INTO route_trip_stops(route_id,direction_id,trip_code,stop_id,valid_from,
  arrival_minute,departure_minute,time_estimated,service_days,valid_until)
SELECT r.id,0,'DM-MTR-BIL-'||lpad(h::text,2,'0'),s.id,DATE '2026-12-17',
  h*60+v.offset_min,h*60+v.offset_min,TRUE,127,NULL
FROM routes r CROSS JOIN generate_series(4,15) h
CROSS JOIN (VALUES ('lombok:damri:pool-mataram',0),('lombok:damri:bizam',40)) v(ext,offset_min)
JOIN stops s ON s.external_id=v.ext
WHERE r.external_id='lombok:damri:bizam-mataram';

UPDATE fares SET service_name='DAMRI Pool Mataram → BIZAM',base_fare_idr=35000,
  max_fare_idr=35000,valid_from=DATE '2026-12-17',
  pricing_details='{"estimated":true,"scope":"Pool Mataram to BIZAM only","source":"https://damri.co.id/id/info-rute/mataram"}'::jsonb,
  notes='Rp35.000 menurut katalog operator; konfirmasi harga aktual. Hanya Pool Mataram ke BIZAM.',updated_at=NOW()
WHERE code='LOMBOK-DAMRI-BIZAM-MATARAM';

UPDATE data_sources SET service_label='DAMRI Pool Mataram → BIZAM (one direction)',
  source_name='DAMRI catalogue/counter; UMMAT 2024 field study; OpenStreetMap contributors',
  source_url='https://damri.co.id/id/info-rute/mataram',
  license='OSM geography: ODbL 1.0; operational facts separately attributed',
  verified_at=DATE '2026-12-17',status='partial',doc_path='data/mataram_airport_recovery_sources.md',
  coverage_notes='12 keberangkatan katalog 04:00–15:00 WITA; harian berdasarkan bukti operasi bandara/Pool. Durasi ~40 menit dan tarif Rp35.000 estimasi. Tidak menjamin boarding, koneksi, arah balik atau Epicentrum. Tanpa geometri jalan.',updated_at=NOW()
WHERE code='lombok-damri-bizam';
COMMIT;
