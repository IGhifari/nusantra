-- Sumbar rail and partial TMP; OSM ODbL 1.0 and KP-DJKA 118/2026.
-- No inter-region links or new walking transfers. See data/sumbar_riau_sources.md.
BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='stops'::regclass
    AND conname='stops_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_metro_pekanbaru''%') THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
ALTER TABLE stops ADD CONSTRAINT stops_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='routes'::regclass
    AND conname='routes_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_metro_pekanbaru''%') THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
ALTER TABLE routes ADD CONSTRAINT routes_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fares'::regclass
    AND conname='fares_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_metro_pekanbaru''%') THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
ALTER TABLE fares ADD CONSTRAINT fares_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='data_sources'::regclass
    AND conname='data_sources_mode_check' AND pg_get_constraintdef(oid) LIKE '%''trans_metro_pekanbaru''%') THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
ALTER TABLE data_sources ADD CONSTRAINT data_sources_mode_check CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'all'));
  END IF;
END $$;

INSERT INTO regions (code,name,island,timezone,center_lat,center_lng,default_zoom,status) VALUES
  ('sumbar','Sumatera Barat','Sumatra','Asia/Jakarta',-0.9417514,100.3738559,10,'active'),
  ('riau','Riau - Pekanbaru','Sumatra','Asia/Jakarta',0.5290927,101.4473373,11,'active')
ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name,timezone=EXCLUDED.timezone,status=EXCLUDED.status;

INSERT INTO stops (external_id,code,name,mode,region_code,latitude,longitude,metadata,is_active) VALUES
  ('sumbar:ka:IMA','IMA','Pauh Lima','ka_lokal','sumbar',-0.9378747,100.4349542,'{"osm_node_id": 5353920731, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:KAJ','KAJ','Kampung Juar','ka_lokal','sumbar',-0.9650444,100.4128965,'{"osm_node_id": 12492459509, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:PD','PD','Padang','ka_lokal','sumbar',-0.9417514,100.3738559,'{"osm_node_id": 12035877482, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:AI','AI','Alai','ka_lokal','sumbar',-0.9255979,100.3658354,'{"osm_node_id": 5353920732, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:ATR','ATR','Air Tawar','ka_lokal','sumbar',-0.9007054,100.3509734,'{"osm_node_id": 7722412068, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:TAB','TAB','Tabing','ka_lokal','sumbar',-0.8667953,100.3423786,'{"osm_node_id": 5353920733, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:LBY','LBY','Lubuk Buaya','ka_lokal','sumbar',-0.8337782,100.3277294,'{"osm_node_id": 5241997124, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:DUK','DUK','Duku','ka_lokal','sumbar',-0.7869796,100.3169233,'{"osm_node_id": 1626782518, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:PRU','PRU','Pasar Usang','ka_lokal','sumbar',-0.7364828,100.3104628,'{"osm_node_id": 5722676666, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:LA','LA','Lubuk Alung','ka_lokal','sumbar',-0.6785453,100.2892571,'{"osm_node_id": 5722676667, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:PAK','PAK','Pauh Kambar','ka_lokal','sumbar',-0.6513214,100.2195424,'{"osm_node_id": 5361877221, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:KI','KI','Kurai Taji','ka_lokal','sumbar',-0.6330752,100.1702041,'{"osm_node_id": 5361876623, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:CPH','CPH','Cimparuh','ka_lokal','sumbar',-0.6312751,100.1396077,'{"osm_node_id": 12495380436, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:PMN','PMN','Pariaman','ka_lokal','sumbar',-0.6267333,100.1164352,'{"osm_node_id": 6038591742, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:NRS','NRS','Naras','ka_lokal','sumbar',-0.5706613,100.0976973,'{"osm_node_id": 14265252519, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:PLA','PLA','Pulau Aie','ka_lokal','sumbar',-0.9606745,100.3660883,'{"osm_node_id": 7098231828, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:TDM','TDM','Tarandam','ka_lokal','sumbar',-0.9511501,100.3683082,'{"osm_node_id": 7913390985, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:BIM','BIM','Bandara Internasional Minangkabau','ka_lokal','sumbar',-0.7833205,100.286582,'{"osm_node_id": 7740106686, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:SCN','SCN','Sicincin','ka_lokal','sumbar',-0.5661026,100.277905,'{"osm_node_id": 5722701561, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('sumbar:ka:KTN','KTN','Kayu Tanam','ka_lokal','sumbar',-0.547947,100.3309864,'{"osm_node_id": 5722701562, "source": "OpenStreetMap API v0.6", "operator": "KAI"}',TRUE),
  ('riau:tmp:12799691487','12799691487','Pandau','trans_metro_pekanbaru','riau',0.4187265,101.463174,'{"osm_node_id": 12799691487, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:13058962990','13058962990','Blok B 2','trans_metro_pekanbaru','riau',0.4193568,101.4613907,'{"osm_node_id": 13058962990, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691489','12799691489','Masjid Raya Pandau 2','trans_metro_pekanbaru','riau',0.4206567,101.4581691,'{"osm_node_id": 12799691489, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691490','12799691490','Kopkar Raya','trans_metro_pekanbaru','riau',0.4228926,101.4576849,'{"osm_node_id": 12799691490, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691491','12799691491','Kantor Desa 2','trans_metro_pekanbaru','riau',0.4276559,101.4600179,'{"osm_node_id": 12799691491, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691492','12799691492','SPBU Pandau 2','trans_metro_pekanbaru','riau',0.4325224,101.4622577,'{"osm_node_id": 12799691492, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691493','12799691493','Duta Mas 2','trans_metro_pekanbaru','riau',0.4350156,101.4594026,'{"osm_node_id": 12799691493, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691494','12799691494','Pasar RS 2','trans_metro_pekanbaru','riau',0.4375563,101.4553937,'{"osm_node_id": 12799691494, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691495','12799691495','SD Pasir Putih 2','trans_metro_pekanbaru','riau',0.4406772,101.450041,'{"osm_node_id": 12799691495, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691496','12799691496','Simpang Kartama 2','trans_metro_pekanbaru','riau',0.4423394,101.4488603,'{"osm_node_id": 12799691496, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12799691497','12799691497','UIR 2','trans_metro_pekanbaru','riau',0.4486271,101.4514865,'{"osm_node_id": 12799691497, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230211','12813230211','Kelapa Sawit 2','trans_metro_pekanbaru','riau',0.4537301,101.4527449,'{"osm_node_id": 12813230211, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230212','12813230212','Aur Kuning 2','trans_metro_pekanbaru','riau',0.4561579,101.4525813,'{"osm_node_id": 12813230212, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230213','12813230213','Puskesmas Simpang Tiga 2','trans_metro_pekanbaru','riau',0.4633438,101.4532729,'{"osm_node_id": 12813230213, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230214','12813230214','Gelanggang Remaja','trans_metro_pekanbaru','riau',0.4749368,101.4538727,'{"osm_node_id": 12813230214, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230215','12813230215','Hotel Ratu Mayang Garden 2','trans_metro_pekanbaru','riau',0.4824052,101.4540669,'{"osm_node_id": 12813230215, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230216','12813230216','Kasah','trans_metro_pekanbaru','riau',0.4881142,101.4543673,'{"osm_node_id": 12813230216, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230217','12813230217','Pasar Dupa','trans_metro_pekanbaru','riau',0.4962273,101.4552514,'{"osm_node_id": 12813230217, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230218','12813230218','Simpang Harapan Raya 2','trans_metro_pekanbaru','riau',0.499215,101.4543093,'{"osm_node_id": 12813230218, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230219','12813230219','Bulog','trans_metro_pekanbaru','riau',0.5039321,101.4530214,'{"osm_node_id": 12813230219, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230220','12813230220','Cempedak','trans_metro_pekanbaru','riau',0.5062621,101.4510134,'{"osm_node_id": 12813230220, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:6041161853','6041161853','Halte Bus RS Tabrani','trans_metro_pekanbaru','riau',0.5085644,101.449912,'{"osm_node_id": 6041161853, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230221','12813230221','Patimura','trans_metro_pekanbaru','riau',0.5114029,101.4486398,'{"osm_node_id": 12813230221, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:4214846385','4214846385','MPP','trans_metro_pekanbaru','riau',0.5141301,101.4473116,'{"osm_node_id": 4214846385, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230222','12813230222','Bank Riau Kepri Syariah','trans_metro_pekanbaru','riau',0.5194202,101.4472908,'{"osm_node_id": 12813230222, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12813230223','12813230223','RRI','trans_metro_pekanbaru','riau',0.5223325,101.4473072,'{"osm_node_id": 12813230223, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE),
  ('riau:tmp:12372750877','12372750877','Ramayana STC','trans_metro_pekanbaru','riau',0.5290927,101.4473373,'{"osm_node_id": 12372750877, "osm_relation_id": 19442437, "operator": "Trans Metro Pekanbaru"}',TRUE)
ON CONFLICT (external_id) DO UPDATE SET code=EXCLUDED.code,name=EXCLUDED.name,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,metadata=EXCLUDED.metadata,is_active=TRUE;

INSERT INTO routes (external_id,code,name,mode,region_code,color_hex,avg_headway_minutes,avg_stop_minutes,is_active) VALUES
  ('sumbar:ka:pariaman','SB-P','Pariaman Ekspres (Pauh Lima - Naras)','ka_lokal','sumbar','#1D4ED8',1,1,TRUE),
  ('sumbar:ka:pariaman-padang','SB-P-PD','Pariaman Ekspres (Padang - Naras)','ka_lokal','sumbar','#1D4ED8',1,1,TRUE),
  ('sumbar:ka:minangkabau','SB-M','Minangkabau Ekspres (Pulau Aie - BIM)','ka_lokal','sumbar','#1D4ED8',1,1,TRUE),
  ('sumbar:ka:lembah-anai','SB-L','Lembah Anai (Padang - Kayutanam)','ka_lokal','sumbar','#1D4ED8',1,1,TRUE),
  ('riau:tmp:k1','TMP-1','TMP K1 (Pandau - Ramayana STC)','trans_metro_pekanbaru','riau','#326451',10,3,TRUE)
ON CONFLICT (external_id) DO UPDATE SET code=EXCLUDED.code,name=EXCLUDED.name,color_hex=EXCLUDED.color_hex,avg_headway_minutes=EXCLUDED.avg_headway_minutes,avg_stop_minutes=EXCLUDED.avg_stop_minutes,is_active=TRUE;

DELETE FROM route_stops WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'sumbar:ka:pariaman', 'sumbar:ka:pariaman-padang', 'sumbar:ka:minangkabau',
    'sumbar:ka:lembah-anai', 'riau:tmp:k1'
  )
);

WITH ordered(ext,dir,stop_ext,seq) AS (VALUES
('sumbar:ka:pariaman',0,'sumbar:ka:IMA',1),
('sumbar:ka:pariaman',0,'sumbar:ka:KAJ',2),
('sumbar:ka:pariaman',0,'sumbar:ka:PD',3),
('sumbar:ka:pariaman',0,'sumbar:ka:AI',4),
('sumbar:ka:pariaman',0,'sumbar:ka:ATR',5),
('sumbar:ka:pariaman',0,'sumbar:ka:TAB',6),
('sumbar:ka:pariaman',0,'sumbar:ka:LBY',7),
('sumbar:ka:pariaman',0,'sumbar:ka:DUK',8),
('sumbar:ka:pariaman',0,'sumbar:ka:PRU',9),
('sumbar:ka:pariaman',0,'sumbar:ka:LA',10),
('sumbar:ka:pariaman',0,'sumbar:ka:PAK',11),
('sumbar:ka:pariaman',0,'sumbar:ka:KI',12),
('sumbar:ka:pariaman',0,'sumbar:ka:CPH',13),
('sumbar:ka:pariaman',0,'sumbar:ka:PMN',14),
('sumbar:ka:pariaman',0,'sumbar:ka:NRS',15),
('sumbar:ka:pariaman',1,'sumbar:ka:NRS',1),
('sumbar:ka:pariaman',1,'sumbar:ka:PMN',2),
('sumbar:ka:pariaman',1,'sumbar:ka:CPH',3),
('sumbar:ka:pariaman',1,'sumbar:ka:KI',4),
('sumbar:ka:pariaman',1,'sumbar:ka:PAK',5),
('sumbar:ka:pariaman',1,'sumbar:ka:LA',6),
('sumbar:ka:pariaman',1,'sumbar:ka:PRU',7),
('sumbar:ka:pariaman',1,'sumbar:ka:DUK',8),
('sumbar:ka:pariaman',1,'sumbar:ka:LBY',9),
('sumbar:ka:pariaman',1,'sumbar:ka:TAB',10),
('sumbar:ka:pariaman',1,'sumbar:ka:ATR',11),
('sumbar:ka:pariaman',1,'sumbar:ka:AI',12),
('sumbar:ka:pariaman',1,'sumbar:ka:PD',13),
('sumbar:ka:pariaman',1,'sumbar:ka:KAJ',14),
('sumbar:ka:pariaman',1,'sumbar:ka:IMA',15),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:PD',1),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:AI',2),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:ATR',3),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:TAB',4),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:LBY',5),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:DUK',6),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:PRU',7),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:LA',8),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:PAK',9),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:KI',10),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:CPH',11),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:PMN',12),
('sumbar:ka:pariaman-padang',0,'sumbar:ka:NRS',13),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:NRS',1),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:PMN',2),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:CPH',3),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:KI',4),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:PAK',5),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:LA',6),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:PRU',7),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:DUK',8),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:LBY',9),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:TAB',10),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:ATR',11),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:AI',12),
('sumbar:ka:pariaman-padang',1,'sumbar:ka:PD',13),
('sumbar:ka:minangkabau',0,'sumbar:ka:PLA',1),
('sumbar:ka:minangkabau',0,'sumbar:ka:TDM',2),
('sumbar:ka:minangkabau',0,'sumbar:ka:PD',3),
('sumbar:ka:minangkabau',0,'sumbar:ka:AI',4),
('sumbar:ka:minangkabau',0,'sumbar:ka:ATR',5),
('sumbar:ka:minangkabau',0,'sumbar:ka:TAB',6),
('sumbar:ka:minangkabau',0,'sumbar:ka:DUK',7),
('sumbar:ka:minangkabau',0,'sumbar:ka:BIM',8),
('sumbar:ka:minangkabau',1,'sumbar:ka:BIM',1),
('sumbar:ka:minangkabau',1,'sumbar:ka:DUK',2),
('sumbar:ka:minangkabau',1,'sumbar:ka:TAB',3),
('sumbar:ka:minangkabau',1,'sumbar:ka:ATR',4),
('sumbar:ka:minangkabau',1,'sumbar:ka:AI',5),
('sumbar:ka:minangkabau',1,'sumbar:ka:PD',6),
('sumbar:ka:minangkabau',1,'sumbar:ka:TDM',7),
('sumbar:ka:minangkabau',1,'sumbar:ka:PLA',8),
('sumbar:ka:lembah-anai',0,'sumbar:ka:PD',1),
('sumbar:ka:lembah-anai',0,'sumbar:ka:AI',2),
('sumbar:ka:lembah-anai',0,'sumbar:ka:ATR',3),
('sumbar:ka:lembah-anai',0,'sumbar:ka:TAB',4),
('sumbar:ka:lembah-anai',0,'sumbar:ka:LBY',5),
('sumbar:ka:lembah-anai',0,'sumbar:ka:DUK',6),
('sumbar:ka:lembah-anai',0,'sumbar:ka:PRU',7),
('sumbar:ka:lembah-anai',0,'sumbar:ka:LA',8),
('sumbar:ka:lembah-anai',0,'sumbar:ka:SCN',9),
('sumbar:ka:lembah-anai',0,'sumbar:ka:KTN',10),
('sumbar:ka:lembah-anai',1,'sumbar:ka:KTN',1),
('sumbar:ka:lembah-anai',1,'sumbar:ka:SCN',2),
('sumbar:ka:lembah-anai',1,'sumbar:ka:LA',3),
('sumbar:ka:lembah-anai',1,'sumbar:ka:PRU',4),
('sumbar:ka:lembah-anai',1,'sumbar:ka:DUK',5),
('sumbar:ka:lembah-anai',1,'sumbar:ka:LBY',6),
('sumbar:ka:lembah-anai',1,'sumbar:ka:TAB',7),
('sumbar:ka:lembah-anai',1,'sumbar:ka:ATR',8),
('sumbar:ka:lembah-anai',1,'sumbar:ka:AI',9),
('sumbar:ka:lembah-anai',1,'sumbar:ka:PD',10),
('riau:tmp:k1',0,'riau:tmp:12799691487',1),
('riau:tmp:k1',0,'riau:tmp:13058962990',2),
('riau:tmp:k1',0,'riau:tmp:12799691489',3),
('riau:tmp:k1',0,'riau:tmp:12799691490',4),
('riau:tmp:k1',0,'riau:tmp:12799691491',5),
('riau:tmp:k1',0,'riau:tmp:12799691492',6),
('riau:tmp:k1',0,'riau:tmp:12799691493',7),
('riau:tmp:k1',0,'riau:tmp:12799691494',8),
('riau:tmp:k1',0,'riau:tmp:12799691495',9),
('riau:tmp:k1',0,'riau:tmp:12799691496',10),
('riau:tmp:k1',0,'riau:tmp:12799691497',11),
('riau:tmp:k1',0,'riau:tmp:12813230211',12),
('riau:tmp:k1',0,'riau:tmp:12813230212',13),
('riau:tmp:k1',0,'riau:tmp:12813230213',14),
('riau:tmp:k1',0,'riau:tmp:12813230214',15),
('riau:tmp:k1',0,'riau:tmp:12813230215',16),
('riau:tmp:k1',0,'riau:tmp:12813230216',17),
('riau:tmp:k1',0,'riau:tmp:12813230217',18),
('riau:tmp:k1',0,'riau:tmp:12813230218',19),
('riau:tmp:k1',0,'riau:tmp:12813230219',20),
('riau:tmp:k1',0,'riau:tmp:12813230220',21),
('riau:tmp:k1',0,'riau:tmp:6041161853',22),
('riau:tmp:k1',0,'riau:tmp:12813230221',23),
('riau:tmp:k1',0,'riau:tmp:4214846385',24),
('riau:tmp:k1',0,'riau:tmp:12813230222',25),
('riau:tmp:k1',0,'riau:tmp:12813230223',26),
('riau:tmp:k1',0,'riau:tmp:12372750877',27)
), points AS (
 SELECT r.id route_id,s.id stop_id,o.dir,o.seq,s.geom,
 LAG(s.geom) OVER(PARTITION BY r.id,o.dir ORDER BY o.seq) prev
 FROM ordered o JOIN routes r ON r.external_id=o.ext JOIN stops s ON s.external_id=o.stop_ext
), distances AS (
 SELECT *,COALESCE(round((ST_Distance(geom,prev)/1000)::numeric,3),0) km FROM points
)
INSERT INTO route_stops(route_id,stop_id,direction_id,stop_sequence,distance_from_prev_km,cumulative_distance_km)
SELECT route_id,stop_id,dir,seq,km,sum(km)OVER(PARTITION BY route_id,dir ORDER BY seq) FROM distances;

INSERT INTO fares (code,mode,region_code,service_name,scheme,base_fare_idr,step_fare_idr,max_fare_idr,valid_from,is_active,notes) VALUES
  ('SUMBAR-PARIAMAN','ka_lokal','sumbar','Pariaman Ekspres','flat',5000,0,5000,'2026-12-01',TRUE,'Pasangan KA dibatasi fare.service.js; tidak terintegrasi JakLingko.'),
  ('SUMBAR-MINANGKABAU','ka_lokal','sumbar','Minangkabau Pulau Aie - BIM','flat',10000,0,10000,'2026-12-01',TRUE,'Pasangan KA dibatasi fare.service.js; tidak terintegrasi JakLingko.'),
  ('SUMBAR-LEMBAH-FULL','ka_lokal','sumbar','Lembah Anai Kayutanam - Padang','flat',5000,0,5000,'2026-12-01',TRUE,'Pasangan KA dibatasi fare.service.js; tidak terintegrasi JakLingko.'),
  ('SUMBAR-LEMBAH-SHORT','ka_lokal','sumbar','Lembah Anai Kayutanam - Duku / Padang - Duku','flat',3000,0,3000,'2026-12-01',TRUE,'Pasangan KA dibatasi fare.service.js; tidak terintegrasi JakLingko.'),
  ('RIAU-TMP','trans_metro_pekanbaru','riau','TMP K1 umum','flat',4000,0,4000,'2026-12-01',TRUE,'Pasangan KA dibatasi fare.service.js; tidak terintegrasi JakLingko.')
ON CONFLICT (code) DO UPDATE SET base_fare_idr=EXCLUDED.base_fare_idr,max_fare_idr=EXCLUDED.max_fare_idr,notes=EXCLUDED.notes,is_active=TRUE;

INSERT INTO data_sources (code,mode,region_code,service_label,source_name,source_url,license,status,coverage_notes,verified_at,doc_path) VALUES
  ('sumbar-gapeka-2026','ka_lokal','sumbar','KAI Divre II GAPEKA 2026','DJKA KP-DJKA 118 Tahun 2026','https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20118%20TAHUN%202026%20GAPEKA%20SUMBAGBAR.pdf','Dokumen pemerintah','verified','28 perjalanan per hari; varian pendek Pariaman dipisahkan.','2026-12-10','data/sumbar_riau_sources.md'),
  ('sumbar-osm','ka_lokal','sumbar','Stasiun dan rel Sumbar','OpenStreetMap contributors','https://www.openstreetmap.org/copyright','ODbL 1.0','verified','20 lokasi unik; urutan pemberhentian mengikuti GAPEKA, bukan anggota stop OSM semata.','2026-12-10','data/sumbar_riau_sources.md'),
  ('riau-tmp-k1','trans_metro_pekanbaru','riau','TMP K1 Pandau - Ramayana STC','OpenStreetMap / Pemerintah Kota Pekanbaru','https://www.openstreetmap.org/relation/19442437','ODbL 1.0','partial','27 halte, hanya satu arah. Tarif umum Rp4.000; jadwal/headway belum terverifikasi.','2026-12-10','data/sumbar_riau_sources.md'),
  ('sumbar-trans-padang-gap','all','sumbar','Trans Padang: coverage gap','Dinas Perhubungan Kota Padang','https://dishub.padang.go.id/data-halte',NULL,'partial','Tarif umum Rp3.500; urutan koridor OSM belum terverifikasi. Tidak membuat transfer Tabing.','2026-12-10','data/sumbar_riau_sources.md')
ON CONFLICT (code) DO UPDATE SET coverage_notes=EXCLUDED.coverage_notes,status=EXCLUDED.status,verified_at=EXCLUDED.verified_at;

WITH calls(ext,dir,trip,stop_ext,valid_from,arrival,departure,estimated) AS (VALUES
('sumbar:ka:pariaman',1,'B1','sumbar:ka:NRS','2026-12-01',345,345,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:PMN','2026-12-01',355,361,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:CPH','2026-12-01',370.5,370.5,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:KI','2026-12-01',380.0,380.0,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:PAK','2026-12-01',389.5,389.5,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:LA','2026-12-01',399,406,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:PRU','2026-12-01',416.0,416.0,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:DUK','2026-12-01',426,428,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:LBY','2026-12-01',436.0,436.0,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:TAB','2026-12-01',444,446,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:ATR','2026-12-01',452.33,452.33,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:AI','2026-12-01',458.67,458.67,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:PD','2026-12-01',465,468,FALSE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:KAJ','2026-12-01',484.0,484.0,TRUE),
('sumbar:ka:pariaman',1,'B1','sumbar:ka:IMA','2026-12-01',491,491,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:PD','2026-12-01',340,340,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:AI','2026-12-01',346.33,346.33,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:ATR','2026-12-01',352.67,352.67,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:TAB','2026-12-01',359,361,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:LBY','2026-12-01',369.0,369.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:DUK','2026-12-01',377,383,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:PRU','2026-12-01',393.5,393.5,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:LA','2026-12-01',404,408,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:PAK','2026-12-01',417.0,417.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:KI','2026-12-01',426.0,426.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:CPH','2026-12-01',435.0,435.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:PMN','2026-12-01',444,450,FALSE),
('sumbar:ka:pariaman-padang',0,'B2','sumbar:ka:NRS','2026-12-01',460,460,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:NRS','2026-12-01',505,505,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:PMN','2026-12-01',515,521,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:CPH','2026-12-01',530.5,530.5,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:KI','2026-12-01',540.0,540.0,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:PAK','2026-12-01',549.5,549.5,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:LA','2026-12-01',559,563,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:PRU','2026-12-01',573.5,573.5,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:DUK','2026-12-01',584,590,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:LBY','2026-12-01',598.0,598.0,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:TAB','2026-12-01',606,608,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:ATR','2026-12-01',614.33,614.33,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:AI','2026-12-01',620.67,620.67,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:PD','2026-12-01',627,630,FALSE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:KAJ','2026-12-01',647.0,647.0,TRUE),
('sumbar:ka:pariaman',1,'B3','sumbar:ka:IMA','2026-12-01',655,655,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:IMA','2026-12-01',520,520,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:KAJ','2026-12-01',527.5,527.5,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:PD','2026-12-01',545,549,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:AI','2026-12-01',555.33,555.33,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:ATR','2026-12-01',561.67,561.67,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:TAB','2026-12-01',568,570,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:LBY','2026-12-01',579.0,579.0,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:DUK','2026-12-01',588,592,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:PRU','2026-12-01',603.0,603.0,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:LA','2026-12-01',614,616,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:PAK','2026-12-01',625.25,625.25,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:KI','2026-12-01',634.5,634.5,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:CPH','2026-12-01',643.75,643.75,TRUE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:PMN','2026-12-01',653,659,FALSE),
('sumbar:ka:pariaman',0,'B4','sumbar:ka:NRS','2026-12-01',669,669,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:NRS','2026-12-01',725,725,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:PMN','2026-12-01',735,741,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:CPH','2026-12-01',750.0,750.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:KI','2026-12-01',759.0,759.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:PAK','2026-12-01',768.0,768.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:LA','2026-12-01',777,783,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:PRU','2026-12-01',794.0,794.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:DUK','2026-12-01',805,807,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:LBY','2026-12-01',815.0,815.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:TAB','2026-12-01',823,825,FALSE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:ATR','2026-12-01',831.33,831.33,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:AI','2026-12-01',837.67,837.67,TRUE),
('sumbar:ka:pariaman-padang',1,'B5','sumbar:ka:PD','2026-12-01',844,844,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:IMA','2026-12-01',685,685,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:KAJ','2026-12-01',692.5,692.5,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:PD','2026-12-01',709,713,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:AI','2026-12-01',719.33,719.33,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:ATR','2026-12-01',725.67,725.67,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:TAB','2026-12-01',732,738,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:LBY','2026-12-01',747.0,747.0,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:DUK','2026-12-01',756,760,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:PRU','2026-12-01',770.5,770.5,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:LA','2026-12-01',781,785,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:PAK','2026-12-01',794.0,794.0,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:KI','2026-12-01',803.0,803.0,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:CPH','2026-12-01',812.0,812.0,TRUE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:PMN','2026-12-01',821,827,FALSE),
('sumbar:ka:pariaman',0,'B6','sumbar:ka:NRS','2026-12-01',837,837,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:NRS','2026-12-01',865,865,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:PMN','2026-12-01',875,881,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:CPH','2026-12-01',889.5,889.5,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:KI','2026-12-01',898.0,898.0,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:PAK','2026-12-01',906.5,906.5,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:LA','2026-12-01',915,917,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:PRU','2026-12-01',927.0,927.0,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:DUK','2026-12-01',937,943,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:LBY','2026-12-01',951.0,951.0,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:TAB','2026-12-01',959,961,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:ATR','2026-12-01',967.33,967.33,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:AI','2026-12-01',973.67,973.67,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:PD','2026-12-01',980,983,FALSE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:KAJ','2026-12-01',999.0,999.0,TRUE),
('sumbar:ka:pariaman',1,'B7','sumbar:ka:IMA','2026-12-01',1006,1006,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:PD','2026-12-01',900,900,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:AI','2026-12-01',906.33,906.33,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:ATR','2026-12-01',912.67,912.67,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:TAB','2026-12-01',919,925,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:LBY','2026-12-01',933.0,933.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:DUK','2026-12-01',941,945,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:PRU','2026-12-01',956.5,956.5,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:LA','2026-12-01',968,972,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:PAK','2026-12-01',981.0,981.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:KI','2026-12-01',990.0,990.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:CPH','2026-12-01',999.0,999.0,TRUE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:PMN','2026-12-01',1008,1014,FALSE),
('sumbar:ka:pariaman-padang',0,'B8','sumbar:ka:NRS','2026-12-01',1024,1024,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:NRS','2026-12-01',1065,1065,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:PMN','2026-12-01',1075,1081,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:CPH','2026-12-01',1090.75,1090.75,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:KI','2026-12-01',1100.5,1100.5,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:PAK','2026-12-01',1110.25,1110.25,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:LA','2026-12-01',1120,1127,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:PRU','2026-12-01',1137.5,1137.5,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:DUK','2026-12-01',1148,1152,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:LBY','2026-12-01',1160.0,1160.0,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:TAB','2026-12-01',1168,1172,FALSE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:ATR','2026-12-01',1178.33,1178.33,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:AI','2026-12-01',1184.67,1184.67,TRUE),
('sumbar:ka:pariaman-padang',1,'B9','sumbar:ka:PD','2026-12-01',1191,1191,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:IMA','2026-12-01',1035,1035,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:KAJ','2026-12-01',1042.0,1042.0,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:PD','2026-12-01',1058,1063,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:AI','2026-12-01',1069.33,1069.33,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:ATR','2026-12-01',1075.67,1075.67,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:TAB','2026-12-01',1082,1086,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:LBY','2026-12-01',1094.0,1094.0,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:DUK','2026-12-01',1102,1104,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:PRU','2026-12-01',1114.5,1114.5,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:LA','2026-12-01',1125,1129,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:PAK','2026-12-01',1138.0,1138.0,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:KI','2026-12-01',1147.0,1147.0,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:CPH','2026-12-01',1156.0,1156.0,TRUE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:PMN','2026-12-01',1165,1171,FALSE),
('sumbar:ka:pariaman',0,'B10','sumbar:ka:NRS','2026-12-01',1181,1181,FALSE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:KTN','2026-12-01',330,330,FALSE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:SCN','2026-12-01',344.0,344.0,TRUE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:LA','2026-12-01',358,360,FALSE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:PRU','2026-12-01',370.5,370.5,TRUE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:DUK','2026-12-01',381,385,FALSE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:LBY','2026-12-01',393.0,393.0,TRUE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:TAB','2026-12-01',401,405,FALSE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:ATR','2026-12-01',411.33,411.33,TRUE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:AI','2026-12-01',417.67,417.67,TRUE),
('sumbar:ka:lembah-anai',1,'B41','sumbar:ka:PD','2026-12-01',424,424,FALSE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:PD','2026-12-01',495,495,FALSE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:AI','2026-12-01',501.33,501.33,TRUE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:ATR','2026-12-01',507.67,507.67,TRUE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:TAB','2026-12-01',514,516,FALSE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:LBY','2026-12-01',524.0,524.0,TRUE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:DUK','2026-12-01',532,534,FALSE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:PRU','2026-12-01',544.5,544.5,TRUE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:LA','2026-12-01',555,561,FALSE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:SCN','2026-12-01',576.0,576.0,TRUE),
('sumbar:ka:lembah-anai',0,'B42','sumbar:ka:KTN','2026-12-01',591,591,FALSE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:KTN','2026-12-01',655,655,FALSE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:SCN','2026-12-01',671.0,671.0,TRUE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:LA','2026-12-01',687,689,FALSE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:PRU','2026-12-01',700.5,700.5,TRUE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:DUK','2026-12-01',712,719,FALSE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:LBY','2026-12-01',727.5,727.5,TRUE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:TAB','2026-12-01',736,740,FALSE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:ATR','2026-12-01',746.33,746.33,TRUE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:AI','2026-12-01',752.67,752.67,TRUE),
('sumbar:ka:lembah-anai',1,'B43','sumbar:ka:PD','2026-12-01',759,759,FALSE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:PD','2026-12-01',800,800,FALSE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:AI','2026-12-01',806.33,806.33,TRUE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:ATR','2026-12-01',812.67,812.67,TRUE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:TAB','2026-12-01',819,827,FALSE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:LBY','2026-12-01',835.0,835.0,TRUE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:DUK','2026-12-01',843,845,FALSE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:PRU','2026-12-01',855.5,855.5,TRUE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:LA','2026-12-01',866,868,FALSE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:SCN','2026-12-01',883.5,883.5,TRUE),
('sumbar:ka:lembah-anai',0,'B44','sumbar:ka:KTN','2026-12-01',899,899,FALSE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:KTN','2026-12-01',935,935,FALSE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:SCN','2026-12-01',949.5,949.5,TRUE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:LA','2026-12-01',964,970,FALSE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:PRU','2026-12-01',981.0,981.0,TRUE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:DUK','2026-12-01',992,994,FALSE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:LBY','2026-12-01',1003.0,1003.0,TRUE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:TAB','2026-12-01',1012,1018,FALSE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:ATR','2026-12-01',1024.33,1024.33,TRUE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:AI','2026-12-01',1030.67,1030.67,TRUE),
('sumbar:ka:lembah-anai',1,'B45','sumbar:ka:PD','2026-12-01',1037,1037,FALSE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:PD','2026-12-01',1105,1105,FALSE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:AI','2026-12-01',1111.33,1111.33,TRUE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:ATR','2026-12-01',1117.67,1117.67,TRUE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:TAB','2026-12-01',1124,1126,FALSE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:LBY','2026-12-01',1134.5,1134.5,TRUE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:DUK','2026-12-01',1143,1150,FALSE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:PRU','2026-12-01',1160.5,1160.5,TRUE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:LA','2026-12-01',1171,1173,FALSE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:SCN','2026-12-01',1188.0,1188.0,TRUE),
('sumbar:ka:lembah-anai',0,'B46','sumbar:ka:KTN','2026-12-01',1203,1203,FALSE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:PLA','2026-12-01',365,365,FALSE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:TDM','2026-12-01',370.0,370.0,TRUE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:PD','2026-12-01',375,378,FALSE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:AI','2026-12-01',384.33,384.33,TRUE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:ATR','2026-12-01',390.67,390.67,TRUE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:TAB','2026-12-01',397,403,FALSE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:DUK','2026-12-01',417,419,FALSE),
('sumbar:ka:minangkabau',0,'B20','sumbar:ka:BIM','2026-12-01',426,426,FALSE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:BIM','2026-12-01',445,445,FALSE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:DUK','2026-12-01',452,454,FALSE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:TAB','2026-12-01',468,470,FALSE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:ATR','2026-12-01',476.33,476.33,TRUE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:AI','2026-12-01',482.67,482.67,TRUE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:PD','2026-12-01',489,491,FALSE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:TDM','2026-12-01',496.0,496.0,TRUE),
('sumbar:ka:minangkabau',1,'B21','sumbar:ka:PLA','2026-12-01',501,501,FALSE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:PLA','2026-12-01',510,510,FALSE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:TDM','2026-12-01',515.0,515.0,TRUE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:PD','2026-12-01',520,522,FALSE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:AI','2026-12-01',528.33,528.33,TRUE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:ATR','2026-12-01',534.67,534.67,TRUE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:TAB','2026-12-01',541,543,FALSE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:DUK','2026-12-01',557,559,FALSE),
('sumbar:ka:minangkabau',0,'B22','sumbar:ka:BIM','2026-12-01',566,566,FALSE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:BIM','2026-12-01',605,605,FALSE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:DUK','2026-12-01',612,614,FALSE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:TAB','2026-12-01',629,631,FALSE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:ATR','2026-12-01',637.33,637.33,TRUE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:AI','2026-12-01',643.67,643.67,TRUE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:PD','2026-12-01',650,652,FALSE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:TDM','2026-12-01',657.0,657.0,TRUE),
('sumbar:ka:minangkabau',1,'B23','sumbar:ka:PLA','2026-12-01',662,662,FALSE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:PLA','2026-12-01',670,670,FALSE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:TDM','2026-12-01',675.0,675.0,TRUE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:PD','2026-12-01',680,682,FALSE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:AI','2026-12-01',688.33,688.33,TRUE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:ATR','2026-12-01',694.67,694.67,TRUE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:TAB','2026-12-01',701,703,FALSE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:DUK','2026-12-01',717,721,FALSE),
('sumbar:ka:minangkabau',0,'B24','sumbar:ka:BIM','2026-12-01',728,728,FALSE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:BIM','2026-12-01',745,745,FALSE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:DUK','2026-12-01',752,758,FALSE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:TAB','2026-12-01',772,774,FALSE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:ATR','2026-12-01',780.33,780.33,TRUE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:AI','2026-12-01',786.67,786.67,TRUE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:PD','2026-12-01',793,795,FALSE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:TDM','2026-12-01',800.0,800.0,TRUE),
('sumbar:ka:minangkabau',1,'B25','sumbar:ka:PLA','2026-12-01',805,805,FALSE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:PLA','2026-12-01',830,830,FALSE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:TDM','2026-12-01',835.0,835.0,TRUE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:PD','2026-12-01',840,846,FALSE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:AI','2026-12-01',852.33,852.33,TRUE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:ATR','2026-12-01',858.67,858.67,TRUE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:TAB','2026-12-01',865,867,FALSE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:DUK','2026-12-01',881,883,FALSE),
('sumbar:ka:minangkabau',0,'B26','sumbar:ka:BIM','2026-12-01',890,890,FALSE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:BIM','2026-12-01',900,900,FALSE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:DUK','2026-12-01',907,909,FALSE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:TAB','2026-12-01',923,927,FALSE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:ATR','2026-12-01',933.33,933.33,TRUE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:AI','2026-12-01',939.67,939.67,TRUE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:PD','2026-12-01',946,948,FALSE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:TDM','2026-12-01',953.0,953.0,TRUE),
('sumbar:ka:minangkabau',1,'B27','sumbar:ka:PLA','2026-12-01',958,958,FALSE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:PLA','2026-12-01',985,985,FALSE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:TDM','2026-12-01',990.0,990.0,TRUE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:PD','2026-12-01',995,997,FALSE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:AI','2026-12-01',1003.33,1003.33,TRUE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:ATR','2026-12-01',1009.67,1009.67,TRUE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:TAB','2026-12-01',1016,1020,FALSE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:DUK','2026-12-01',1034,1036,FALSE),
('sumbar:ka:minangkabau',0,'B28','sumbar:ka:BIM','2026-12-01',1043,1043,FALSE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:BIM','2026-12-01',1055,1055,FALSE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:DUK','2026-12-01',1062,1064,FALSE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:TAB','2026-12-01',1078,1084,FALSE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:ATR','2026-12-01',1090.33,1090.33,TRUE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:AI','2026-12-01',1096.67,1096.67,TRUE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:PD','2026-12-01',1103,1107,FALSE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:TDM','2026-12-01',1112.0,1112.0,TRUE),
('sumbar:ka:minangkabau',1,'B29','sumbar:ka:PLA','2026-12-01',1117,1117,FALSE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:PLA','2026-12-01',1130,1130,FALSE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:TDM','2026-12-01',1135.0,1135.0,TRUE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:PD','2026-12-01',1140,1144,FALSE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:AI','2026-12-01',1150.67,1150.67,TRUE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:ATR','2026-12-01',1157.33,1157.33,TRUE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:TAB','2026-12-01',1164,1170,FALSE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:DUK','2026-12-01',1184,1186,FALSE),
('sumbar:ka:minangkabau',0,'B30','sumbar:ka:BIM','2026-12-01',1193,1193,FALSE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:BIM','2026-12-01',1205,1205,FALSE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:DUK','2026-12-01',1212,1214,FALSE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:TAB','2026-12-01',1228,1230,FALSE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:ATR','2026-12-01',1236.33,1236.33,TRUE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:AI','2026-12-01',1242.67,1242.67,TRUE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:PD','2026-12-01',1249,1251,FALSE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:TDM','2026-12-01',1256.0,1256.0,TRUE),
('sumbar:ka:minangkabau',1,'B31','sumbar:ka:PLA','2026-12-01',1261,1261,FALSE)
)
INSERT INTO route_trip_stops(route_id,direction_id,trip_code,stop_id,valid_from,arrival_minute,departure_minute,time_estimated)
SELECT r.id,c.dir,c.trip,s.id,c.valid_from::date,c.arrival,c.departure,c.estimated
FROM calls c JOIN routes r ON r.external_id=c.ext JOIN stops s ON s.external_id=c.stop_ext;

-- Descriptive average of published origin departures, never used instead of trips.
WITH origins AS (
  SELECT t.route_id,t.direction_id,t.trip_code,min(t.departure_minute) departure
  FROM route_trip_stops t JOIN routes r ON r.id=t.route_id
  WHERE r.region_code='sumbar' AND r.mode='ka_lokal' GROUP BY t.route_id,t.direction_id,t.trip_code
), gaps AS (
  SELECT route_id,departure-lag(departure) OVER(PARTITION BY route_id,direction_id ORDER BY departure) gap
  FROM origins
), averages AS (SELECT route_id,round(avg(gap),2) headway FROM gaps GROUP BY route_id)
UPDATE routes r SET avg_headway_minutes=a.headway FROM averages a WHERE r.id=a.route_id;

-- Route-trip stops above are authoritative; no rail service-window headways.
-- Batch 7: OSM API v0.6 route relation ways, ODbL 1.0. Generated by db/scripts/import_route_shapes.py.
-- Only connected OSM ways are accepted; 8 m Douglas-Peucker simplification.
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(100.4350934 -0.9383218,100.4363685 -0.9434259,100.4364272 -0.9441992,100.4362905 -0.9449988,100.4357855 -0.9461067,100.4331590 -0.9493651,100.4323748 -0.9516793,100.4317035 -0.9526317,100.4306533 -0.9532113,100.4271341 -0.9539857,100.4264855 -0.9542228,100.4222339 -0.9571381,100.4217579 -0.9576274,100.4213595 -0.9584419,100.4210524 -0.9605245,100.4207963 -0.9614452,100.4203218 -0.9621514,100.4197247 -0.9626342,100.4187653 -0.9629661,100.4156793 -0.9634095,100.4147492 -0.9636888,100.4140849 -0.9640851,100.4072201 -0.9694644,100.4061444 -0.9698511,100.4030474 -0.9703895,100.4019908 -0.9709423,100.3982132 -0.9750589,100.3939192 -0.9786952,100.3911863 -0.9815465,100.3896460 -0.9828499,100.3887753 -0.9832784,100.3877427 -0.9833890,100.3872019 -0.9832171,100.3866645 -0.9827509,100.3862122 -0.9815424,100.3838695 -0.9637105,100.3829515 -0.9607017,100.3668369 -0.9273282,100.3584560 -0.9127738,100.3511658 -0.9013305,100.3509835 -0.9007100,100.3509912 -0.9000463,100.3525048 -0.8956460,100.3525693 -0.8945335,100.3522565 -0.8906108,100.3516900 -0.8872623,100.3509940 -0.8845187,100.3499706 -0.8815678,100.3483566 -0.8777022,100.3466930 -0.8740970,100.3448619 -0.8709471,100.3441265 -0.8699843,100.3433164 -0.8686460,100.3415215 -0.8652142,100.3406524 -0.8639090,100.3390150 -0.8606822,100.3386842 -0.8587347,100.3376161 -0.8563402,100.3343085 -0.8504956,100.3327876 -0.8471672,100.3280973 -0.8383283,100.3278800 -0.8370554,100.3276830 -0.8326849,100.3273712 -0.8298011,100.3275196 -0.8290644,100.3282477 -0.8276445,100.3283204 -0.8270128,100.3281723 -0.8264044,100.3272987 -0.8252414,100.3248788 -0.8205049,100.3226643 -0.8169145,100.3199347 -0.8136037,100.3165581 -0.8102035,100.3157929 -0.8087794,100.3157256 -0.8080846,100.3165169 -0.8032161,100.3164162 -0.7991817,100.3171953 -0.7808321,100.3168526 -0.7789076,100.3155977 -0.7750792,100.3154026 -0.7739458,100.3153622 -0.7726053,100.3158433 -0.7659417,100.3164572 -0.7641026,100.3165134 -0.7633329,100.3148033 -0.7512916,100.3145236 -0.7507255,100.3138547 -0.7499457,100.3135744 -0.7492650,100.3134207 -0.7463481,100.3132517 -0.7457418,100.3128168 -0.7451096,100.3115406 -0.7438120,100.3111812 -0.7432247,100.3110211 -0.7427028,100.3098956 -0.7299380,100.3103272 -0.7242759,100.3102372 -0.7231058,100.3099133 -0.7221200,100.3083054 -0.7193822,100.3076599 -0.7185800,100.3064812 -0.7177139,100.3053919 -0.7173431,100.3022011 -0.7169974,100.3007256 -0.7166664,100.2951867 -0.7144573,100.2947215 -0.7141356,100.2941895 -0.7134111,100.2940144 -0.7128890,100.2939293 -0.7109930,100.2936929 -0.7103157,100.2910834 -0.7069077,100.2906838 -0.7053844,100.2892085 -0.6973166,100.2890771 -0.6956973,100.2891843 -0.6943383,100.2909000 -0.6859110,100.2909380 -0.6837787,100.2905095 -0.6816915,100.2884963 -0.6766460,100.2878890 -0.6756998,100.2871619 -0.6750939,100.2862554 -0.6747409,100.2743717 -0.6720748,100.2184931 -0.6509617,100.2123439 -0.6476394,100.2111940 -0.6471460,100.2096390 -0.6469944,100.2033972 -0.6478460,100.2024932 -0.6478358,100.1893590 -0.6445452,100.1883757 -0.6440434,100.1755450 -0.6351928,100.1749294 -0.6349311,100.1726744 -0.6345635,100.1719897 -0.6343281,100.1691574 -0.6323518,100.1681885 -0.6319499,100.1422063 -0.6309673,100.1224969 -0.6335290,100.1220563 -0.6335119,100.1215089 -0.6333250,100.1210697 -0.6329990,100.1177555 -0.6295773,100.1168533 -0.6285162,100.1165586 -0.6278800,100.1163881 -0.6265722,100.1163640 -0.6251235,100.1165978 -0.6245763,100.1171644 -0.6240565,100.1189226 -0.6230815,100.1194587 -0.6224069,100.1203259 -0.6185903,100.1202697 -0.6180632,100.1198960 -0.6168888,100.1120296 -0.6001867,100.1104627 -0.5926806,100.0999419 -0.5751875,100.0976973 -0.5706613)', 4326), 'osm_relation', 'relation/21520606',
       'https://api.openstreetmap.org/api/0.6/relation/21520606/full.json', 'ODbL 1.0', 872, 159, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:pariaman'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 1, ST_GeomFromText('LINESTRING(100.0980837 -0.5714930,100.0999419 -0.5751875,100.1104627 -0.5926806,100.1120296 -0.6001867,100.1198960 -0.6168888,100.1202697 -0.6180632,100.1203259 -0.6185903,100.1194587 -0.6224069,100.1189226 -0.6230815,100.1171644 -0.6240565,100.1165978 -0.6245763,100.1163640 -0.6251235,100.1163881 -0.6265722,100.1165586 -0.6278800,100.1168533 -0.6285162,100.1177555 -0.6295773,100.1210697 -0.6329990,100.1215089 -0.6333250,100.1220563 -0.6335119,100.1224969 -0.6335290,100.1422063 -0.6309673,100.1681885 -0.6319499,100.1691574 -0.6323518,100.1719897 -0.6343281,100.1726744 -0.6345635,100.1749294 -0.6349311,100.1755450 -0.6351928,100.1883757 -0.6440434,100.1893590 -0.6445452,100.2024932 -0.6478358,100.2033972 -0.6478460,100.2096390 -0.6469944,100.2111940 -0.6471460,100.2123439 -0.6476394,100.2184931 -0.6509617,100.2743717 -0.6720748,100.2862554 -0.6747409,100.2871619 -0.6750939,100.2878890 -0.6756998,100.2884963 -0.6766460,100.2905095 -0.6816915,100.2909380 -0.6837787,100.2909000 -0.6859110,100.2891843 -0.6943383,100.2890771 -0.6956973,100.2892085 -0.6973166,100.2906838 -0.7053844,100.2910834 -0.7069077,100.2936929 -0.7103157,100.2939293 -0.7109930,100.2940144 -0.7128890,100.2941895 -0.7134111,100.2947215 -0.7141356,100.2951867 -0.7144573,100.3007256 -0.7166664,100.3022011 -0.7169974,100.3053919 -0.7173431,100.3064812 -0.7177139,100.3076599 -0.7185800,100.3083054 -0.7193822,100.3099133 -0.7221200,100.3102372 -0.7231058,100.3103272 -0.7242759,100.3098956 -0.7299380,100.3110211 -0.7427028,100.3111812 -0.7432247,100.3115406 -0.7438120,100.3128168 -0.7451096,100.3132517 -0.7457418,100.3134207 -0.7463481,100.3135744 -0.7492650,100.3138547 -0.7499457,100.3145236 -0.7507255,100.3148033 -0.7512916,100.3165134 -0.7633329,100.3164572 -0.7641026,100.3158433 -0.7659417,100.3153622 -0.7726053,100.3154026 -0.7739458,100.3155977 -0.7750792,100.3168526 -0.7789076,100.3171953 -0.7808321,100.3164162 -0.7991817,100.3165169 -0.8032161,100.3157256 -0.8080846,100.3157929 -0.8087794,100.3165581 -0.8102035,100.3199347 -0.8136037,100.3226643 -0.8169145,100.3248788 -0.8205049,100.3272987 -0.8252414,100.3281723 -0.8264044,100.3283204 -0.8270128,100.3282477 -0.8276445,100.3275196 -0.8290644,100.3273712 -0.8298011,100.3276830 -0.8326849,100.3278800 -0.8370554,100.3280973 -0.8383283,100.3327876 -0.8471672,100.3343085 -0.8504956,100.3376161 -0.8563402,100.3386842 -0.8587347,100.3390150 -0.8606822,100.3406524 -0.8639090,100.3415215 -0.8652142,100.3433164 -0.8686460,100.3441265 -0.8699843,100.3448619 -0.8709471,100.3470888 -0.8748858,100.3494884 -0.8803064,100.3509940 -0.8845187,100.3516900 -0.8872623,100.3521700 -0.8899264,100.3525693 -0.8945335,100.3525048 -0.8956460,100.3510396 -0.8998123,100.3509652 -0.9004778,100.3511167 -0.9012137,100.3584560 -0.9127738,100.3668369 -0.9273282,100.3829515 -0.9607017,100.3838695 -0.9637105,100.3862122 -0.9815424,100.3864543 -0.9823855,100.3868402 -0.9829399,100.3873879 -0.9833050,100.3882373 -0.9833759,100.3890723 -0.9831740,100.3899701 -0.9825966,100.3911863 -0.9815465,100.3939192 -0.9786952,100.3982132 -0.9750589,100.4017330 -0.9711622,100.4024462 -0.9706500,100.4034132 -0.9702892,100.4065004 -0.9697674,100.4072201 -0.9694644,100.4140849 -0.9640851,100.4147492 -0.9636888,100.4156793 -0.9634095,100.4191465 -0.9628844,100.4199237 -0.9625028,100.4204857 -0.9619606,100.4209200 -0.9611361,100.4213595 -0.9584419,100.4217579 -0.9576274,100.4223609 -0.9570368,100.4259876 -0.9545128,100.4271341 -0.9539857,100.4306533 -0.9532113,100.4317035 -0.9526317,100.4323748 -0.9516793,100.4331590 -0.9493651,100.4357855 -0.9461067,100.4362034 -0.9453026,100.4363514 -0.9447319,100.4363685 -0.9434259,100.4348641 -0.9374711)', 4326), 'osm_relation', 'relation/21520607',
       'https://api.openstreetmap.org/api/0.6/relation/21520607/full.json', 'ODbL 1.0', 872, 159, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:pariaman'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(100.3738049 -0.9417760,100.3667066 -0.9270871,100.3584560 -0.9127738,100.3511658 -0.9013305,100.3509835 -0.9007100,100.3509912 -0.9000463,100.3525048 -0.8956460,100.3525693 -0.8945335,100.3522565 -0.8906108,100.3516900 -0.8872623,100.3509940 -0.8845187,100.3499706 -0.8815678,100.3483566 -0.8777022,100.3466930 -0.8740970,100.3448619 -0.8709471,100.3441265 -0.8699843,100.3433164 -0.8686460,100.3415215 -0.8652142,100.3406524 -0.8639090,100.3390150 -0.8606822,100.3386842 -0.8587347,100.3376161 -0.8563402,100.3343085 -0.8504956,100.3327876 -0.8471672,100.3280973 -0.8383283,100.3278800 -0.8370554,100.3276830 -0.8326849,100.3273712 -0.8298011,100.3275196 -0.8290644,100.3282477 -0.8276445,100.3283204 -0.8270128,100.3281723 -0.8264044,100.3272987 -0.8252414,100.3248788 -0.8205049,100.3226643 -0.8169145,100.3199347 -0.8136037,100.3165581 -0.8102035,100.3157929 -0.8087794,100.3157256 -0.8080846,100.3165169 -0.8032161,100.3164162 -0.7991817,100.3171953 -0.7808321,100.3168526 -0.7789076,100.3155977 -0.7750792,100.3154026 -0.7739458,100.3153622 -0.7726053,100.3158433 -0.7659417,100.3164572 -0.7641026,100.3165134 -0.7633329,100.3148033 -0.7512916,100.3145236 -0.7507255,100.3138547 -0.7499457,100.3135744 -0.7492650,100.3134207 -0.7463481,100.3132517 -0.7457418,100.3128168 -0.7451096,100.3115406 -0.7438120,100.3111812 -0.7432247,100.3110211 -0.7427028,100.3098956 -0.7299380,100.3103272 -0.7242759,100.3102372 -0.7231058,100.3099133 -0.7221200,100.3083054 -0.7193822,100.3076599 -0.7185800,100.3064812 -0.7177139,100.3053919 -0.7173431,100.3022011 -0.7169974,100.3007256 -0.7166664,100.2951867 -0.7144573,100.2947215 -0.7141356,100.2941895 -0.7134111,100.2940144 -0.7128890,100.2939293 -0.7109930,100.2936929 -0.7103157,100.2910834 -0.7069077,100.2906838 -0.7053844,100.2892085 -0.6973166,100.2890771 -0.6956973,100.2891843 -0.6943383,100.2909000 -0.6859110,100.2909853 -0.6842542,100.2908464 -0.6830178,100.2905095 -0.6816915,100.2884963 -0.6766460,100.2880308 -0.6758720,100.2872864 -0.6751709,100.2862554 -0.6747409,100.2743717 -0.6720748,100.2184931 -0.6509617,100.2123439 -0.6476394,100.2111940 -0.6471460,100.2096390 -0.6469944,100.2033972 -0.6478460,100.2024932 -0.6478358,100.1893590 -0.6445452,100.1883757 -0.6440434,100.1755450 -0.6351928,100.1749294 -0.6349311,100.1726744 -0.6345635,100.1719897 -0.6343281,100.1691574 -0.6323518,100.1681885 -0.6319499,100.1422063 -0.6309673,100.1224969 -0.6335290,100.1220563 -0.6335119,100.1215089 -0.6333250,100.1210697 -0.6329990,100.1177555 -0.6295773,100.1168533 -0.6285162,100.1165586 -0.6278800,100.1163881 -0.6265722,100.1163640 -0.6251235,100.1165978 -0.6245763,100.1171644 -0.6240565,100.1189226 -0.6230815,100.1194587 -0.6224069,100.1203259 -0.6185903,100.1202697 -0.6180632,100.1198960 -0.6168888,100.1120296 -0.6001867,100.1104627 -0.5926806,100.0999419 -0.5751875,100.0976973 -0.5706613)', 4326), 'osm_relation', 'relation/21520606',
       'https://api.openstreetmap.org/api/0.6/relation/21520606/full.json', 'ODbL 1.0', 692, 124, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:pariaman-padang'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 1, ST_GeomFromText('LINESTRING(100.0980837 -0.5714930,100.0999419 -0.5751875,100.1104627 -0.5926806,100.1120296 -0.6001867,100.1198960 -0.6168888,100.1202697 -0.6180632,100.1203259 -0.6185903,100.1194587 -0.6224069,100.1189226 -0.6230815,100.1171644 -0.6240565,100.1165978 -0.6245763,100.1163640 -0.6251235,100.1163881 -0.6265722,100.1165586 -0.6278800,100.1168533 -0.6285162,100.1177555 -0.6295773,100.1210697 -0.6329990,100.1215089 -0.6333250,100.1220563 -0.6335119,100.1224969 -0.6335290,100.1422063 -0.6309673,100.1681885 -0.6319499,100.1691574 -0.6323518,100.1719897 -0.6343281,100.1726744 -0.6345635,100.1749294 -0.6349311,100.1755450 -0.6351928,100.1883757 -0.6440434,100.1893590 -0.6445452,100.2024932 -0.6478358,100.2033972 -0.6478460,100.2096390 -0.6469944,100.2111940 -0.6471460,100.2123439 -0.6476394,100.2184931 -0.6509617,100.2743717 -0.6720748,100.2862554 -0.6747409,100.2872864 -0.6751709,100.2880308 -0.6758720,100.2884963 -0.6766460,100.2905095 -0.6816915,100.2908464 -0.6830178,100.2909853 -0.6842542,100.2909000 -0.6859110,100.2891843 -0.6943383,100.2890771 -0.6956973,100.2892085 -0.6973166,100.2906838 -0.7053844,100.2910834 -0.7069077,100.2936929 -0.7103157,100.2939293 -0.7109930,100.2940144 -0.7128890,100.2941895 -0.7134111,100.2947215 -0.7141356,100.2951867 -0.7144573,100.3007256 -0.7166664,100.3022011 -0.7169974,100.3053919 -0.7173431,100.3064812 -0.7177139,100.3076599 -0.7185800,100.3083054 -0.7193822,100.3099133 -0.7221200,100.3102372 -0.7231058,100.3103272 -0.7242759,100.3098956 -0.7299380,100.3110211 -0.7427028,100.3111812 -0.7432247,100.3115406 -0.7438120,100.3128168 -0.7451096,100.3132517 -0.7457418,100.3134207 -0.7463481,100.3135744 -0.7492650,100.3138547 -0.7499457,100.3145236 -0.7507255,100.3148033 -0.7512916,100.3165134 -0.7633329,100.3164572 -0.7641026,100.3158433 -0.7659417,100.3153622 -0.7726053,100.3154026 -0.7739458,100.3155977 -0.7750792,100.3168526 -0.7789076,100.3171953 -0.7808321,100.3164162 -0.7991817,100.3165169 -0.8032161,100.3157256 -0.8080846,100.3157929 -0.8087794,100.3165581 -0.8102035,100.3199347 -0.8136037,100.3226643 -0.8169145,100.3248788 -0.8205049,100.3272987 -0.8252414,100.3281723 -0.8264044,100.3283204 -0.8270128,100.3282477 -0.8276445,100.3275196 -0.8290644,100.3273712 -0.8298011,100.3276830 -0.8326849,100.3278800 -0.8370554,100.3280973 -0.8383283,100.3327876 -0.8471672,100.3343085 -0.8504956,100.3376161 -0.8563402,100.3386842 -0.8587347,100.3390150 -0.8606822,100.3406524 -0.8639090,100.3415215 -0.8652142,100.3433164 -0.8686460,100.3441265 -0.8699843,100.3448619 -0.8709471,100.3466930 -0.8740970,100.3483566 -0.8777022,100.3499706 -0.8815678,100.3509940 -0.8845187,100.3516900 -0.8872623,100.3522565 -0.8906108,100.3525693 -0.8945335,100.3525048 -0.8956460,100.3509912 -0.9000463,100.3509835 -0.9007100,100.3511658 -0.9013305,100.3584560 -0.9127738,100.3667066 -0.9270871,100.3738049 -0.9417760)', 4326), 'osm_relation', 'relation/21520607',
       'https://api.openstreetmap.org/api/0.6/relation/21520607/full.json', 'ODbL 1.0', 691, 124, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:pariaman-padang'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(100.3736320 -0.9413242,100.3667066 -0.9270871,100.3584560 -0.9127738,100.3511658 -0.9013305,100.3509835 -0.9007100,100.3509912 -0.9000463,100.3525048 -0.8956460,100.3525693 -0.8945335,100.3522565 -0.8906108,100.3516900 -0.8872623,100.3509940 -0.8845187,100.3499706 -0.8815678,100.3483566 -0.8777022,100.3466930 -0.8740970,100.3448619 -0.8709471,100.3441265 -0.8699843,100.3433164 -0.8686460,100.3415215 -0.8652142,100.3406524 -0.8639090,100.3390150 -0.8606822,100.3386842 -0.8587347,100.3376161 -0.8563402,100.3343085 -0.8504956,100.3327876 -0.8471672,100.3280973 -0.8383283,100.3278800 -0.8370554,100.3276830 -0.8326849,100.3273712 -0.8298011,100.3275196 -0.8290644,100.3282477 -0.8276445,100.3283204 -0.8270128,100.3281723 -0.8264044,100.3272987 -0.8252414,100.3248788 -0.8205049,100.3226643 -0.8169145,100.3199347 -0.8136037,100.3165581 -0.8102035,100.3157929 -0.8087794,100.3157256 -0.8080846,100.3165169 -0.8032161,100.3164162 -0.7991817,100.3171953 -0.7808321,100.3168526 -0.7789076,100.3155977 -0.7750792,100.3154026 -0.7739458,100.3153622 -0.7726053,100.3158433 -0.7659417,100.3164572 -0.7641026,100.3165134 -0.7633329,100.3148033 -0.7512916,100.3145236 -0.7507255,100.3138547 -0.7499457,100.3135744 -0.7492650,100.3134207 -0.7463481,100.3132517 -0.7457418,100.3128168 -0.7451096,100.3115406 -0.7438120,100.3111812 -0.7432247,100.3110211 -0.7427028,100.3098956 -0.7299380,100.3103272 -0.7242759,100.3101822 -0.7228604,100.3097588 -0.7218264,100.3080865 -0.7190712,100.3072904 -0.7182428,100.3064812 -0.7177139,100.3053919 -0.7173431,100.3022011 -0.7169974,100.3007256 -0.7166664,100.2951867 -0.7144573,100.2947215 -0.7141356,100.2941895 -0.7134111,100.2940144 -0.7128890,100.2939293 -0.7109930,100.2936929 -0.7103157,100.2910834 -0.7069077,100.2906838 -0.7053844,100.2892085 -0.6973166,100.2890771 -0.6956973,100.2891843 -0.6943383,100.2909392 -0.6855952,100.2909939 -0.6845250,100.2908892 -0.6833152,100.2905095 -0.6816915,100.2823874 -0.6610962,100.2736446 -0.6455716,100.2732056 -0.6445630,100.2712599 -0.6387535,100.2705376 -0.6373946,100.2690201 -0.6352449,100.2685635 -0.6342209,100.2682706 -0.6329647,100.2683079 -0.6313445,100.2687925 -0.6296620,100.2793467 -0.6078132,100.2797605 -0.6064030,100.2797276 -0.6052659,100.2795260 -0.6044227,100.2779257 -0.6007563,100.2778177 -0.6003030,100.2778694 -0.5996201,100.2786323 -0.5981882,100.2789941 -0.5968893,100.2794544 -0.5875285,100.2760292 -0.5699380,100.2761088 -0.5686108,100.2764120 -0.5678055,100.2767406 -0.5672914,100.2798024 -0.5641578,100.2820856 -0.5624419,100.2907364 -0.5534703,100.2910202 -0.5531224,100.2918344 -0.5515203,100.2921362 -0.5511617,100.2925737 -0.5508306,100.2932096 -0.5505637,100.3021005 -0.5485475,100.3034641 -0.5485785,100.3047444 -0.5491518,100.3056431 -0.5493357,100.3065645 -0.5491785,100.3088868 -0.5482894,100.3097242 -0.5482450,100.3106911 -0.5483146,100.3114792 -0.5486024,100.3146151 -0.5507870,100.3160276 -0.5511607,100.3174181 -0.5512076,100.3240754 -0.5507211,100.3250913 -0.5504857,100.3269453 -0.5497320,100.3291199 -0.5497578,100.3297681 -0.5493918,100.3312069 -0.5478380)', 4326), 'osm_relation', 'relation/21522278',
       'https://api.openstreetmap.org/api/0.6/relation/21522278/full.json', 'ODbL 1.0', 664, 134, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:lembah-anai'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 1, ST_GeomFromText('LINESTRING(100.3308822 -0.5481925,100.3297681 -0.5493918,100.3291199 -0.5497578,100.3269453 -0.5497320,100.3250913 -0.5504857,100.3240754 -0.5507211,100.3174181 -0.5512076,100.3160276 -0.5511607,100.3146151 -0.5507870,100.3114792 -0.5486024,100.3106911 -0.5483146,100.3097242 -0.5482450,100.3088868 -0.5482894,100.3065645 -0.5491785,100.3056431 -0.5493357,100.3047444 -0.5491518,100.3034641 -0.5485785,100.3021005 -0.5485475,100.2932096 -0.5505637,100.2925737 -0.5508306,100.2921362 -0.5511617,100.2918344 -0.5515203,100.2910202 -0.5531224,100.2907364 -0.5534703,100.2820856 -0.5624419,100.2798024 -0.5641578,100.2767406 -0.5672914,100.2764120 -0.5678055,100.2761088 -0.5686108,100.2760292 -0.5699380,100.2794544 -0.5875285,100.2789941 -0.5968893,100.2786323 -0.5981882,100.2778694 -0.5996201,100.2778177 -0.6003030,100.2779257 -0.6007563,100.2795260 -0.6044227,100.2797276 -0.6052659,100.2797605 -0.6064030,100.2793467 -0.6078132,100.2687925 -0.6296620,100.2683079 -0.6313445,100.2682706 -0.6329647,100.2685635 -0.6342209,100.2690201 -0.6352449,100.2705376 -0.6373946,100.2712599 -0.6387535,100.2732056 -0.6445630,100.2736446 -0.6455716,100.2823874 -0.6610962,100.2905095 -0.6816915,100.2908892 -0.6833152,100.2909939 -0.6845250,100.2909392 -0.6855952,100.2891843 -0.6943383,100.2890771 -0.6956973,100.2892085 -0.6973166,100.2906838 -0.7053844,100.2910834 -0.7069077,100.2936929 -0.7103157,100.2939293 -0.7109930,100.2940144 -0.7128890,100.2941895 -0.7134111,100.2947215 -0.7141356,100.2951867 -0.7144573,100.3007256 -0.7166664,100.3022011 -0.7169974,100.3053919 -0.7173431,100.3064812 -0.7177139,100.3072904 -0.7182428,100.3080865 -0.7190712,100.3097588 -0.7218264,100.3101822 -0.7228604,100.3103272 -0.7242759,100.3098956 -0.7299380,100.3110211 -0.7427028,100.3111812 -0.7432247,100.3115406 -0.7438120,100.3128168 -0.7451096,100.3132517 -0.7457418,100.3134207 -0.7463481,100.3135744 -0.7492650,100.3138547 -0.7499457,100.3145236 -0.7507255,100.3148033 -0.7512916,100.3165134 -0.7633329,100.3164572 -0.7641026,100.3158433 -0.7659417,100.3153622 -0.7726053,100.3154026 -0.7739458,100.3155977 -0.7750792,100.3168526 -0.7789076,100.3171953 -0.7808321,100.3164162 -0.7991817,100.3165169 -0.8032161,100.3157256 -0.8080846,100.3157929 -0.8087794,100.3165581 -0.8102035,100.3199347 -0.8136037,100.3226643 -0.8169145,100.3248788 -0.8205049,100.3272987 -0.8252414,100.3281723 -0.8264044,100.3283204 -0.8270128,100.3282477 -0.8276445,100.3275196 -0.8290644,100.3273712 -0.8298011,100.3276830 -0.8326849,100.3278800 -0.8370554,100.3280973 -0.8383283,100.3327876 -0.8471672,100.3343085 -0.8504956,100.3376161 -0.8563402,100.3386842 -0.8587347,100.3390150 -0.8606822,100.3406524 -0.8639090,100.3415215 -0.8652142,100.3433164 -0.8686460,100.3441265 -0.8699843,100.3448619 -0.8709471,100.3466930 -0.8740970,100.3483566 -0.8777022,100.3499706 -0.8815678,100.3509940 -0.8845187,100.3516900 -0.8872623,100.3522565 -0.8906108,100.3525693 -0.8945335,100.3525048 -0.8956460,100.3509912 -0.9000463,100.3509835 -0.9007100,100.3511658 -0.9013305,100.3584560 -0.9127738,100.3667066 -0.9270871,100.3740544 -0.9421841)', 4326), 'osm_relation', 'relation/21522279',
       'https://api.openstreetmap.org/api/0.6/relation/21522279/full.json', 'ODbL 1.0', 664, 134, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:lembah-anai'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(100.3663099 -0.9604666,100.3668189 -0.9599634,100.3670325 -0.9594109,100.3670197 -0.9588968,100.3665214 -0.9567160,100.3665482 -0.9561041,100.3672417 -0.9545468,100.3687363 -0.9497327,100.3690482 -0.9490196,100.3697122 -0.9480847,100.3706660 -0.9473080,100.3714150 -0.9469505,100.3737762 -0.9462062,100.3743246 -0.9458511,100.3747956 -0.9451029,100.3748394 -0.9441197,100.3667066 -0.9270871,100.3584560 -0.9127738,100.3511658 -0.9013305,100.3509835 -0.9007100,100.3509912 -0.9000463,100.3525048 -0.8956460,100.3525693 -0.8945335,100.3522565 -0.8906108,100.3516900 -0.8872623,100.3509940 -0.8845187,100.3499706 -0.8815678,100.3483566 -0.8777022,100.3466930 -0.8740970,100.3448619 -0.8709471,100.3441265 -0.8699843,100.3433164 -0.8686460,100.3415215 -0.8652142,100.3406524 -0.8639090,100.3390150 -0.8606822,100.3386842 -0.8587347,100.3376161 -0.8563402,100.3343085 -0.8504956,100.3327876 -0.8471672,100.3280973 -0.8383283,100.3278800 -0.8370554,100.3276830 -0.8326849,100.3273712 -0.8298011,100.3275196 -0.8290644,100.3282477 -0.8276445,100.3283204 -0.8270128,100.3281723 -0.8264044,100.3272987 -0.8252414,100.3248788 -0.8205049,100.3226643 -0.8169145,100.3199347 -0.8136037,100.3165581 -0.8102035,100.3157929 -0.8087794,100.3157256 -0.8080846,100.3165169 -0.8032161,100.3164162 -0.7991817,100.3169977 -0.7846104,100.3167788 -0.7835280,100.3164254 -0.7829471,100.3159339 -0.7824608,100.3154668 -0.7821662,100.3148247 -0.7819551,100.3108241 -0.7818481,100.3005050 -0.7818399,100.2995576 -0.7817189,100.2953287 -0.7806302,100.2943663 -0.7805095,100.2930200 -0.7806345,100.2914225 -0.7810391,100.2870046 -0.7831349)', 4326), 'osm_relation', 'relation/21522496',
       'https://api.openstreetmap.org/api/0.6/relation/21522496/full.json', 'ODbL 1.0', 401, 70, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:minangkabau'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 1, ST_GeomFromText('LINESTRING(100.2870046 -0.7831349,100.2914225 -0.7810391,100.2930200 -0.7806345,100.2943663 -0.7805095,100.2953287 -0.7806302,100.2995576 -0.7817189,100.3005050 -0.7818399,100.3108241 -0.7818481,100.3148247 -0.7819551,100.3154668 -0.7821662,100.3159339 -0.7824608,100.3164254 -0.7829471,100.3167788 -0.7835280,100.3169977 -0.7846104,100.3164162 -0.7991817,100.3165169 -0.8032161,100.3157256 -0.8080846,100.3157929 -0.8087794,100.3165581 -0.8102035,100.3199347 -0.8136037,100.3226643 -0.8169145,100.3248788 -0.8205049,100.3272987 -0.8252414,100.3281723 -0.8264044,100.3283204 -0.8270128,100.3282477 -0.8276445,100.3275196 -0.8290644,100.3273712 -0.8298011,100.3276830 -0.8326849,100.3278800 -0.8370554,100.3280973 -0.8383283,100.3327876 -0.8471672,100.3343085 -0.8504956,100.3376161 -0.8563402,100.3386842 -0.8587347,100.3390150 -0.8606822,100.3406524 -0.8639090,100.3415215 -0.8652142,100.3433164 -0.8686460,100.3441265 -0.8699843,100.3448619 -0.8709471,100.3466930 -0.8740970,100.3483566 -0.8777022,100.3499706 -0.8815678,100.3509940 -0.8845187,100.3516900 -0.8872623,100.3522565 -0.8906108,100.3525693 -0.8945335,100.3525048 -0.8956460,100.3509912 -0.9000463,100.3509835 -0.9007100,100.3511658 -0.9013305,100.3584560 -0.9127738,100.3667066 -0.9270871,100.3748394 -0.9441197,100.3747956 -0.9451029,100.3743246 -0.9458511,100.3737762 -0.9462062,100.3714150 -0.9469505,100.3706660 -0.9473080,100.3697122 -0.9480847,100.3690482 -0.9490196,100.3687363 -0.9497327,100.3672417 -0.9545468,100.3665482 -0.9561041,100.3665214 -0.9567160,100.3670197 -0.9588968,100.3669806 -0.9596284,100.3666191 -0.9601910,100.3656549 -0.9610146)', 4326), 'osm_relation', 'relation/21522497',
       'https://api.openstreetmap.org/api/0.6/relation/21522497/full.json', 'ODbL 1.0', 402, 70, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'sumbar:ka:minangkabau'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO route_shapes (route_id, direction_id, geom, source_type, source_ref, source_url, license, original_vertices, simplified_vertices, verified_at)
SELECT r.id, 0, ST_GeomFromText('LINESTRING(101.4631891 0.4187669,101.4635673 0.4185487,101.4570208 0.4211388,101.4587667 0.4255158,101.4602066 0.4278843,101.4625661 0.4331339,101.4607758 0.4338120,101.4592791 0.4352067,101.4584787 0.4358051,101.4536572 0.4385249,101.4529676 0.4390539,101.4486304 0.4415779,101.4527670 0.4518103,101.4527801 0.4542931,101.4525920 0.4566764,101.4523042 0.4595620,101.4519078 0.4610871,101.4543584 0.4650902,101.4542367 0.4694394,101.4541248 0.4703368,101.4538515 0.4707777,101.4540598 0.4715217,101.4539564 0.4759955,101.4541221 0.4819725,101.4547491 0.4938824,101.4549543 0.4950664,101.4554867 0.4969063,101.4552510 0.4979311,101.4548095 0.4987162,101.4543183 0.4992447,101.4530211 0.5002753,101.4530193 0.5007531,101.4539162 0.5027339,101.4538952 0.5031266,101.4535091 0.5035875,101.4520465 0.5048179,101.4513875 0.5056035,101.4487475 0.5112583,101.4481651 0.5124075,101.4477551 0.5129204,101.4473972 0.5141055,101.4473433 0.5173148,101.4472254 0.5176725,101.4473603 0.5180517,101.4474500 0.5298498)', 4326), 'osm_relation', 'relation/19442437',
       'https://api.openstreetmap.org/api/0.6/relation/19442437/full.json', 'ODbL 1.0', 445, 45, DATE '2026-12-10'
FROM routes r WHERE r.external_id = 'riau:tmp:k1'
ON CONFLICT (route_id, direction_id) DO UPDATE SET
  geom = EXCLUDED.geom, source_type = EXCLUDED.source_type, source_ref = EXCLUDED.source_ref,
  source_url = EXCLUDED.source_url, license = EXCLUDED.license,
  original_vertices = EXCLUDED.original_vertices, simplified_vertices = EXCLUDED.simplified_vertices,
  verified_at = EXCLUDED.verified_at;
INSERT INTO data_sources (code, mode, region_code, service_label, source_name, source_url, license, verified_at, coverage_notes, doc_path, status)
VALUES ('osm-route-shapes-batch7', 'all', 'jabodetabek', 'Geometri jalur peta Batch 7',
        'OpenStreetMap contributors / OSM API v0.6', 'https://www.openstreetmap.org/copyright',
        'ODbL 1.0', DATE '2026-12-10', '9 arah pada 5 rute; varian pendek Pariaman dipotong pada proyeksi stasiun; relasi way terhubung dan disederhanakan 8 m.',
        'data/route_shapes_sources.md', 'verified')
ON CONFLICT (code) DO UPDATE SET coverage_notes = EXCLUDED.coverage_notes,
    doc_path = EXCLUDED.doc_path, verified_at = EXCLUDED.verified_at;
COMMIT;
