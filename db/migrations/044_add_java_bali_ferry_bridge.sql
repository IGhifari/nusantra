-- Java-Bali ferry bridge. OSM API v0.6 geometry (ODbL 1.0); fare references in data/java_bali_ferry_sources.md.
BEGIN;

DO $$ DECLARE tab text; BEGIN
  FOREACH tab IN ARRAY ARRAY['stops','routes','fares','data_sources'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=tab::regclass AND conname=tab || '_mode_check' AND pg_get_constraintdef(oid) LIKE '%''kapal_feri''%' AND pg_get_constraintdef(oid) LIKE '%''bus_antarkota''%') THEN
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', tab, tab || '_mode_check');
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (mode IN (''krl'',''transjakarta'',''mrt'',''lrt'',''ka_lokal'',''mjt'',''krl_diy'',''ka_yia'',''trans_jogja'',''bus_bodetabek'',''whoosh'',''trans_cirebon'',''damri'',''tmb'',''trans_semarang'',''trans_jateng'',''batik_solo_trans'',''trans_banyumas'',''suroboyo_bus'',''trans_jatim'',''trans_metro_dewata'',''trans_sarbagita'',''kapal_feri'',''bus_antarkota''%s))', tab, tab || '_mode_check', CASE WHEN tab='data_sources' THEN ',''all''' ELSE '' END);
    END IF;
  END LOOP;
END $$;

INSERT INTO stops(external_id,name,mode,region_code,latitude,longitude,metadata,is_active) VALUES
('sby:ferry:10288593417','Pelabuhan Ketapang','kapal_feri','surabaya_raya',-8.1426415,114.4004500,'{"osm_node_id":10288593417,"source":"OpenStreetMap"}',TRUE),
('bali:ferry:1290144292','Pelabuhan Gilimanuk','kapal_feri','bali',-8.1616702,114.4362230,'{"osm_node_id":1290144292,"source":"OpenStreetMap"}',TRUE),
('bali:bus:247742937','Terminal Gilimanuk','bus_antarkota','bali',-8.1638410,114.4367122,'{"osm_way_id":247742937,"source":"OpenStreetMap","position":"way center"}',TRUE),
('bali:bus:10595428168','Terminal Mengwi','bus_antarkota','bali',-8.5600941,115.1681470,'{"osm_node_id":10595428168,"source":"OpenStreetMap"}',TRUE),
('bali:bus:10595428184','Terminal Ubung','bus_antarkota','bali',-8.6351607,115.2061173,'{"osm_node_id":10595428184,"source":"OpenStreetMap"}',TRUE)
ON CONFLICT(external_id) DO UPDATE SET name=EXCLUDED.name,mode=EXCLUDED.mode,region_code=EXCLUDED.region_code,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,metadata=EXCLUDED.metadata,is_active=TRUE,updated_at=NOW();

INSERT INTO routes(external_id,code,name,mode,region_code,color_hex,avg_headway_minutes,avg_stop_minutes,is_active) VALUES
('java-bali:ferry:ketapang-gilimanuk','FERI-KG','Feri Ketapang - Gilimanuk','kapal_feri','surabaya_raya','#145A73',60,60,TRUE),
('bali:bus:gilimanuk-ubung','BUS-GU','Bus Gilimanuk - Mengwi - Ubung','bus_antarkota','bali','#704519',60,30,TRUE)
ON CONFLICT(external_id) DO UPDATE SET code=EXCLUDED.code,name=EXCLUDED.name,mode=EXCLUDED.mode,region_code=EXCLUDED.region_code,color_hex=EXCLUDED.color_hex,avg_headway_minutes=EXCLUDED.avg_headway_minutes,avg_stop_minutes=EXCLUDED.avg_stop_minutes,is_active=TRUE,updated_at=NOW();

WITH ordered(route_ext,direction_id,stop_ext,seq,minutes) AS (VALUES
('java-bali:ferry:ketapang-gilimanuk',0,'sby:ferry:10288593417',1,0),
('java-bali:ferry:ketapang-gilimanuk',0,'bali:ferry:1290144292',2,60),
('java-bali:ferry:ketapang-gilimanuk',1,'bali:ferry:1290144292',1,0),
('java-bali:ferry:ketapang-gilimanuk',1,'sby:ferry:10288593417',2,60),
('bali:bus:gilimanuk-ubung',0,'bali:bus:247742937',1,0),
('bali:bus:gilimanuk-ubung',0,'bali:bus:10595428168',2,210),
('bali:bus:gilimanuk-ubung',0,'bali:bus:10595428184',3,30),
('bali:bus:gilimanuk-ubung',1,'bali:bus:10595428184',1,0),
('bali:bus:gilimanuk-ubung',1,'bali:bus:10595428168',2,30),
('bali:bus:gilimanuk-ubung',1,'bali:bus:247742937',3,210)
), points AS (
 SELECT r.id route_id,s.id stop_id,o.direction_id,o.seq,o.minutes,s.geom,
 LAG(s.geom) OVER(PARTITION BY r.id,o.direction_id ORDER BY o.seq) prev_geom
 FROM ordered o JOIN routes r ON r.external_id=o.route_ext JOIN stops s ON s.external_id=o.stop_ext
), distances AS (
 SELECT *,COALESCE(ROUND((ST_Distance(prev_geom,geom)/1000)::numeric,2),0) km FROM points
)
INSERT INTO route_stops(route_id,stop_id,direction_id,stop_sequence,distance_from_prev_km,cumulative_distance_km,est_minutes_from_prev)
SELECT route_id,stop_id,direction_id,seq,km,SUM(km) OVER(PARTITION BY route_id,direction_id ORDER BY seq),minutes FROM distances
ON CONFLICT(route_id,direction_id,stop_sequence) DO UPDATE SET stop_id=EXCLUDED.stop_id,distance_from_prev_km=EXCLUDED.distance_from_prev_km,cumulative_distance_km=EXCLUDED.cumulative_distance_km,est_minutes_from_prev=EXCLUDED.est_minutes_from_prev;

INSERT INTO route_service_windows(route_id,day_type,start_minute,end_minute,headway_minutes,is_assumed,source_name,source_url,verified_at,notes)
SELECT id,'all',0,1440,60,TRUE,'ASDP','https://www.asdp.id/',DATE '2026-12-10','Feri 24 jam; headway dan durasi perkiraan, WIB untuk rute jangkar Ketapang.' FROM routes WHERE external_id='java-bali:ferry:ketapang-gilimanuk'
UNION ALL
SELECT id,'all',300,1380,60,TRUE,'Sehati','https://www.bussehati.com/',DATE '2026-12-10','Jendela layanan dan headway perkiraan WITA; cek keberangkatan operator.' FROM routes WHERE external_id='bali:bus:gilimanuk-ubung'
ON CONFLICT(route_id,day_type,start_minute,end_minute) DO UPDATE SET headway_minutes=EXCLUDED.headway_minutes,is_assumed=EXCLUDED.is_assumed,notes=EXCLUDED.notes;

WITH pairs(a,b,limit_m) AS (VALUES
('sby:ka:PW15','sby:ferry:10288593417',450),
('bali:ferry:1290144292','bali:bus:247742937',450),
('bali:bus:10595428168','bali:tmd:10595428168',300),
('bali:bus:10595428184','bali:tmd:10595428184',300)
), verified AS (
 SELECT f.id from_id,t.id to_id,ST_Distance(f.geom,t.geom) d,f.name from_name,t.name to_name
 FROM pairs p JOIN stops f ON f.external_id=p.a JOIN stops t ON t.external_id=p.b
 WHERE ST_DWithin(f.geom,t.geom,p.limit_m)
)
INSERT INTO transfers(from_stop_id,to_stop_id,walk_distance_m,walk_minutes,is_bidirectional,notes)
SELECT from_id,to_id,ROUND(d)::int,ROUND(GREATEST(1,d/75)::numeric,1),TRUE,'Transfer '||from_name||' ke '||to_name||' (PostGIS)' FROM verified
ON CONFLICT(from_stop_id,to_stop_id) DO UPDATE SET walk_distance_m=EXCLUDED.walk_distance_m,walk_minutes=EXCLUDED.walk_minutes,is_bidirectional=TRUE;

INSERT INTO fares(code,mode,region_code,service_name,scheme,base_fare_idr,step_fare_idr,max_fare_idr,valid_from,is_active,notes) VALUES
('ASDP-KETAPANG-GILIMANUK','kapal_feri','surabaya_raya','ASDP pejalan kaki dewasa','flat',11100,0,11100,DATE '2024-11-01',TRUE,'Acuan ASDP 1 Nov 2024; estimasi, verifikasi harga aktual Ferizy. Diskon Nataru dapat berlaku.'),
('SEHATI-GILIMANUK-UBUNG','bus_antarkota','bali','Sehati Gilimanuk - Mengwi - Ubung','flat',55000,0,55000,DATE '2026-12-10',TRUE,'Harga promo terlihat 10 Des 2026; estimasi, harga dinamis. Harga sebelum promo Rp57.000.')
ON CONFLICT(code) DO UPDATE SET base_fare_idr=EXCLUDED.base_fare_idr,max_fare_idr=EXCLUDED.max_fare_idr,notes=EXCLUDED.notes,updated_at=NOW();

WITH ferry(direction_id,relation_id,wkt) AS (VALUES
(0,'15409002','LINESTRING(114.4014732 -8.1431216,114.4072135 -8.1468824,114.4311873 -8.1591616,114.4349095 -8.1610682,114.4362230 -8.1616702)'),
(1,'15409003','LINESTRING(114.4362230 -8.1616702,114.4349095 -8.1610682,114.4311873 -8.1591616,114.4072135 -8.1468824,114.4014732 -8.1431216)')
)
INSERT INTO route_shapes(route_id,direction_id,geom,source_type,source_ref,source_url,license,original_vertices,simplified_vertices,verified_at)
SELECT r.id,f.direction_id,ST_GeomFromText(f.wkt,4326),'osm_relation','relation/'||f.relation_id,'https://api.openstreetmap.org/api/0.6/relation/'||f.relation_id||'/full.json','ODbL 1.0',5,5,DATE '2026-12-10'
FROM ferry f JOIN routes r ON r.external_id='java-bali:ferry:ketapang-gilimanuk'
ON CONFLICT(route_id,direction_id) DO UPDATE SET geom=EXCLUDED.geom,source_ref=EXCLUDED.source_ref,source_url=EXCLUDED.source_url,verified_at=EXCLUDED.verified_at;

INSERT INTO data_sources(code,mode,region_code,service_label,source_name,source_url,license,verified_at,coverage_notes,doc_path,status) VALUES
('java-bali-ferry-osm','kapal_feri','surabaya_raya','Penyeberangan Ketapang - Gilimanuk','OpenStreetMap contributors','https://www.openstreetmap.org/relation/15409002','ODbL 1.0',DATE '2026-12-10','Dua arah rute feri dan titik pelabuhan OSM','data/java_bali_ferry_sources.md','verified'),
('java-bali-ferry-fare','kapal_feri','surabaya_raya','Tarif pejalan kaki ASDP','ASDP','https://www.asdp.id/siaran-pers/penyesuaian-tarif-di-22-lintasan-penyeberangan-dikelola-asdp-resmi-berlaku-mulai-1-november-2024',NULL,DATE '2026-12-10','Acuan Rp11.100 bertanggal 1 Nov 2024; tarif aplikasi aktual dapat berubah','data/java_bali_ferry_sources.md','partial'),
('java-bali-bus','bus_antarkota','bali','Bus Gilimanuk - Mengwi - Ubung','Sehati','https://www.bussehati.com/',NULL,DATE '2026-12-10','Pemberhentian terminal OSM; jam dan tarif acuan estimasi','data/java_bali_ferry_sources.md','partial')
ON CONFLICT(code) DO UPDATE SET coverage_notes=EXCLUDED.coverage_notes,verified_at=EXCLUDED.verified_at,updated_at=NOW();

COMMIT;
