-- GAPEKA Jawa, KP-DJKA 116/2026. Effective 1 December 2026.
-- Passenger calls, fares, and OSM attribution: data/java_local_rail_2026_sources.md.
BEGIN;

CREATE TABLE IF NOT EXISTS route_trip_stops (
    route_id          BIGINT NOT NULL,
    direction_id     SMALLINT NOT NULL,
    trip_code        TEXT NOT NULL,
    stop_id          BIGINT NOT NULL,
    valid_from       DATE NOT NULL,
    arrival_minute   NUMERIC(6,2) NOT NULL CHECK (arrival_minute BETWEEN 0 AND 2879),
    departure_minute NUMERIC(6,2) NOT NULL CHECK (departure_minute BETWEEN arrival_minute AND 2879),
    time_estimated    BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (route_id, direction_id, trip_code, valid_from, stop_id),
    FOREIGN KEY (route_id, direction_id, stop_id)
        REFERENCES route_stops (route_id, direction_id, stop_id) ON DELETE CASCADE
);

ALTER TABLE fares ADD COLUMN IF NOT EXISTS pricing_details JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TEMP TABLE gapeka_stations (
    region_code TEXT, station_code TEXT, name TEXT NOT NULL,
    osm_node BIGINT NOT NULL, lat DOUBLE PRECISION NOT NULL, lon DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (region_code, station_code)
) ON COMMIT DROP;

INSERT INTO gapeka_stations VALUES
    ('diy_solo', 'YK', 'Yogyakarta', 12035065368, -7.7892387, 110.3634648),
    ('diy_solo', 'WT', 'Wates', 12148139290, -7.8594893, 110.1576295),
    ('diy_solo', 'WJ', 'Wojo', 1262692801, -7.8618109, 110.0404368),
    ('diy_solo', 'JN', 'Jenar', 1262692624, -7.8026595, 110.00135),
    ('diy_solo', 'KTA', 'Kutoarjo', 1259618910, -7.7260691, 109.9071767),
    ('diy_solo', 'KWN', 'Kutowinangun', 1259618968, -7.7160845, 109.7326313),
    ('diy_solo', 'KM', 'Kebumen', 1259619004, -7.681968, 109.6624674),
    ('diy_solo', 'PWS', 'Purwosari', 2341384902, -7.5614182, 110.7964303),
    ('diy_solo', 'STA', 'Solo Kota', 5333585226, -7.5756946, 110.8362617),
    ('diy_solo', 'SKH', 'Sukoharjo', 11883136901, -7.6797595, 110.8433721),
    ('diy_solo', 'PNT', 'Pasar Nguter', 1347212796, -7.7420605, 110.8796753),
    ('diy_solo', 'WNG', 'Wonogiri', 1347212801, -7.8160126, 110.9217632),
    ('diy_solo', 'SMO', 'Bandara Adi Soemarmo', 7109010878, -7.5134399, 110.7478647),
    ('diy_solo', 'KDO', 'Kadipiro', 7109010871, -7.5308563, 110.8178873),
    ('diy_solo', 'SLO', 'Solo Balapan', 7965312126, -7.5566323, 110.821487),
    ('diy_solo', 'SK', 'Solo Jebres', 3601562828, -7.5620047, 110.8395383),
    ('diy_solo', 'PL', 'Palur', 1347352069, -7.5681155, 110.8752865),
    ('diy_solo', 'SR', 'Sragen', 1347352075, -7.429436, 111.017835),
    ('diy_solo', 'WK', 'Walikukun', 1347355649, -7.3989084, 111.2244869),
    ('diy_solo', 'NGW', 'Ngawi', 1347453558, -7.4422788, 111.3869462),
    ('diy_solo', 'MAG', 'Magetan', 1347453555, -7.5627203, 111.4515125),
    ('diy_solo', 'MN', 'Madiun', 7965313597, -7.618593, 111.5248581),
    ('diy_solo', 'CRB', 'Caruban', 1347464502, -7.5511802, 111.6559475),
    ('semarang_raya', 'WLR', 'Weleri', 1258887383, -6.9707425, 110.0699257),
    ('semarang_raya', 'KBD', 'Kalibodri', 1258888308, -6.9737031, 110.1481776),
    ('semarang_raya', 'KLN', 'Kaliwungu', 1258887766, -6.9596163, 110.2549063),
    ('semarang_raya', 'MKG', 'Mangkang', 5592098258, -6.9708194, 110.3022267),
    ('semarang_raya', 'JRK', 'Jerakah', 1258963691, -6.9803682, 110.3624848),
    ('semarang_raya', 'SMC', 'Semarang Poncol', 12062883924, -6.9728706, 110.4146257),
    ('semarang_raya', 'SMT', 'Semarang Tawang', 12165656405, -6.9641258, 110.4277247),
    ('semarang_raya', 'ATA', 'Alastua', 5616486947, -6.9844964, 110.4759402),
    ('semarang_raya', 'BBG', 'Brumbung', 1258968821, -7.0254774, 110.5219125),
    ('semarang_raya', 'GUB', 'Gubug', 12189448986, -7.0610407, 110.669465),
    ('semarang_raya', 'KGT', 'Karangjati', 7893426487, -7.1014102, 110.7790478),
    ('semarang_raya', 'SDI', 'Sedadi', 7893436390, -7.1407939, 110.8487415),
    ('semarang_raya', 'NBO', 'Ngrombo', 1266240004, -7.1453819, 110.9005668),
    ('surabaya_raya', 'SB', 'Surabaya Kota', 4789333557, -7.2430228, 112.7421627),
    ('surabaya_raya', 'SGU', 'Surabaya Gubeng', 7991949185, -7.2653211, 112.7522142),
    ('surabaya_raya', 'WO', 'Wonokromo', 4794254291, -7.3020554, 112.7392222),
    ('surabaya_raya', 'SPJ', 'Sepanjang', 11783860991, -7.3469403, 112.6983661),
    ('surabaya_raya', 'BH', 'Boharan', 1361078000, -7.3879686, 112.6192723),
    ('surabaya_raya', 'KRN', 'Krian', 1361078004, -7.4097377, 112.5866604),
    ('surabaya_raya', 'KDN', 'Kedinding', 1361078003, -7.4376838, 112.5516808),
    ('surabaya_raya', 'TRK', 'Tarik', 8038686685, -7.4595051, 112.5196864),
    ('surabaya_raya', 'MR', 'Mojokerto', 5345152030, -7.4725529, 112.4341099),
    ('surabaya_raya', 'CRM', 'Curahmalang', 1361078001, -7.5071167, 112.3700361),
    ('surabaya_raya', 'SBO', 'Sumobito', 7967488887, -7.5193957, 112.3393558),
    ('surabaya_raya', 'PTR', 'Peterongan', 1361078006, -7.5417187, 112.279445),
    ('surabaya_raya', 'JG', 'Jombang', 3710351945, -7.5581754, 112.2334545),
    ('surabaya_raya', 'SMB', 'Sembung', 1361078007, -7.5825814, 112.1671585),
    ('surabaya_raya', 'KTS', 'Kertosono', 719069369, -7.5921805, 112.1006422),
    ('surabaya_raya', 'PWA', 'Purwoasri', 1347473862, -7.6474024, 112.1002279),
    ('surabaya_raya', 'PPR', 'Papar', 1347473861, -7.6976378, 112.0796715),
    ('surabaya_raya', 'KD', 'Kediri', 6400268691, -7.817345, 112.0156357),
    ('surabaya_raya', 'NDL', 'Ngadiluwih', 719068985, -7.8984826, 111.9878878),
    ('surabaya_raya', 'KRS', 'Kras', 1347886702, -7.9486794, 111.9603122),
    ('surabaya_raya', 'NJG', 'Ngujang', 1347886714, -8.0104875, 111.9269947),
    ('surabaya_raya', 'TA', 'Tulungagung', 1347886722, -8.0629684, 111.9046763),
    ('surabaya_raya', 'SBL', 'Sumbergempol', 1708038679, -8.0824759, 111.9446787),
    ('surabaya_raya', 'NT', 'Ngunut', 1347886717, -8.1028767, 112.012079),
    ('surabaya_raya', 'RJ', 'Rejotangan', 1731393308, -8.1209345, 112.0811804),
    ('surabaya_raya', 'BL', 'Blitar', 3669576142, -8.1014972, 112.162726),
    ('surabaya_raya', 'GRM', 'Garum', 6167792549, -8.0735881, 112.2169504),
    ('surabaya_raya', 'TAL', 'Talun', 1347934166, -8.0916077, 112.2885394),
    ('surabaya_raya', 'WG', 'Wlingi', 719061251, -8.0883522, 112.319974),
    ('surabaya_raya', 'KSB', 'Kesamben', 719055771, -8.1492736, 112.3634609),
    ('surabaya_raya', 'PGJ', 'Pogajih', 11778639768, -8.1571039, 112.4202271),
    ('surabaya_raya', 'SBP', 'Sumberpucung', 11778643372, -8.1583677, 112.4783853),
    ('surabaya_raya', 'NB', 'Ngebruk', 1347952472, -8.1519128, 112.5168449),
    ('surabaya_raya', 'KPN', 'Kepanjen', 719055328, -8.1320283, 112.5733309),
    ('surabaya_raya', 'PSI', 'Pakisaji', 8072002217, -8.069302, 112.5985712),
    ('surabaya_raya', 'MLK', 'Malang Kotalama', 8072001320, -7.9948406, 112.6325144),
    ('surabaya_raya', 'ML', 'Malang', 4271141287, -7.9777838, 112.6374042),
    ('surabaya_raya', 'WR', 'Waru', 534580247, -7.3526552, 112.7294182),
    ('surabaya_raya', 'GDG', 'Gedangan', 1359952188, -7.3889859, 112.7285913),
    ('surabaya_raya', 'SDA', 'Sidoarjo', 3710340362, -7.4567712, 112.7126786),
    ('surabaya_raya', 'TGA', 'Tanggulangin', 12312107836, -7.5068966, 112.708077),
    ('surabaya_raya', 'PR', 'Porong', 12312107837, -7.5383909, 112.7017616),
    ('surabaya_raya', 'BG', 'Bangil', 417277392, -7.5989884, 112.7782099),
    ('surabaya_raya', 'PS', 'Pasuruan', 1359918326, -7.6377552, 112.9101355),
    ('surabaya_raya', 'SBI', 'Surabaya Pasarturi', 4192774537, -7.2481011, 112.7309643),
    ('surabaya_raya', 'TES', 'Tandes', 316465606, -7.2588965, 112.6870227),
    ('surabaya_raya', 'KDA', 'Kandangan', 4794235110, -7.251077, 112.658348),
    ('surabaya_raya', 'BNW', 'Benowo', 4789333556, -7.2339099, 112.6152676),
    ('surabaya_raya', 'CME', 'Cerme', 5345257724, -7.2242503, 112.5707953),
    ('surabaya_raya', 'DD', 'Duduk', 1363190158, -7.1547186, 112.5204282),
    ('surabaya_raya', 'LMG', 'Lamongan', 1363190160, -7.1124365, 112.4202256),
    ('surabaya_raya', 'PC', 'Pucuk', 1363190161, -7.0976266, 112.2698043),
    ('surabaya_raya', 'BBT', 'Babat', 1363190155, -7.1063013, 112.1688743),
    ('surabaya_raya', 'BWO', 'Bowerno', 1363190156, -7.1311836, 112.0999028),
    ('surabaya_raya', 'SRJ', 'Sumberejo', 1363190162, -7.1777587, 112.0015718),
    ('surabaya_raya', 'KPS', 'Kapas', 1363190159, -7.1993256, 111.9333994),
    ('surabaya_raya', 'BJ', 'Bojonegoro', 5343336023, -7.164395, 111.8865812),
    ('surabaya_raya', 'CU', 'Cepu', 1362217419, -7.1545441, 111.5908695),
    ('surabaya_raya', 'JR', 'Jember', 1360725869, -8.1646972, 113.703457),
    ('surabaya_raya', 'KLT', 'Kalisat', 1360725876, -8.1268771, 113.8123498),
    ('surabaya_raya', 'KBR', 'Kalibaru', 1927103861, -8.2887276, 113.9842538),
    ('surabaya_raya', 'GLM', 'Glenmore', 1805734567, -8.2994737, 114.049493),
    ('surabaya_raya', 'SWD', 'Sumberwadung', 8251932156, -8.301699, 114.1053931),
    ('surabaya_raya', 'KSL', 'Kalisetail', 9831350426, -8.30277, 114.139772),
    ('surabaya_raya', 'TGR', 'Temuguruh', 1805529493, -8.3095269, 114.2018418),
    ('surabaya_raya', 'RGP', 'Rogojampi', 8072001123, -8.3047015, 114.2924358),
    ('surabaya_raya', 'BWI', 'Banyuwangi Kota', 1805529192, -8.2228722, 114.3406551),
    ('surabaya_raya', 'AGO', 'Argopuro', 1805529112, -8.1835002, 114.3692329),
    ('surabaya_raya', 'KTG', 'Ketapang', 274807794, -8.1411712, 114.3971314);

-- Keep current station IDs when a region already has an active ka_lokal stop there.
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata)
SELECT 'java:ka:osm:' || osm_node, station_code, name, 'ka_lokal', region_code, lat, lon,
       jsonb_build_object('osm_type', 'node', 'osm_id', osm_node, 'source', 'OpenStreetMap',
                          'license', 'ODbL 1.0')
FROM gapeka_stations gs
WHERE NOT EXISTS (
    SELECT 1 FROM stops s
    WHERE s.region_code = gs.region_code AND s.mode = 'ka_lokal'
      AND s.is_active AND lower(s.name) = lower(gs.name)
)
ON CONFLICT (external_id) DO UPDATE SET
    code = EXCLUDED.code, name = EXCLUDED.name, latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude, metadata = EXCLUDED.metadata, is_active = TRUE;

CREATE TEMP TABLE gapeka_station_ids ON COMMIT DROP AS
SELECT gs.region_code, gs.station_code, s.id, s.code
FROM gapeka_stations gs
CROSS JOIN LATERAL (
    SELECT id, code FROM stops
    WHERE region_code = gs.region_code AND mode = 'ka_lokal' AND is_active
      AND lower(name) = lower(gs.name)
    ORDER BY id
    LIMIT 1
) s;

CREATE TEMP TABLE gapeka_routes (
    code TEXT PRIMARY KEY, slug TEXT NOT NULL, name TEXT NOT NULL, region_code TEXT NOT NULL,
    station_codes TEXT[] NOT NULL, fare_code TEXT NOT NULL, fare_scheme TEXT NOT NULL,
    base_fare_idr INTEGER NOT NULL, track_km NUMERIC[], notes TEXT NOT NULL, status TEXT NOT NULL
) ON COMMIT DROP;

INSERT INTO gapeka_routes VALUES
    ('PR', 'prameks', 'Commuter Line Prameks', 'diy_solo', ARRAY['YK', 'WT', 'WJ', 'JN', 'KTA', 'KWN', 'KM'], 'DIY-KA-PRAMEKS', 'flat', 8000, NULL, '7 stasiun penumpang. KA 521/522 melayani Kutowinangun dan Kebumen. Tarif terverifikasi untuk Yogyakarta–Kutoarjo dan Yogyakarta–Kebumen.', 'partial'),
    ('BK', 'batara-kresna', 'KA Batara Kresna', 'diy_solo', ARRAY['PWS', 'STA', 'SKH', 'PNT', 'WNG'], 'DIY-KA-BATARA-KRESNA', 'flat', 4000, NULL, 'Purwosari–Wonogiri, 5 stasiun dan 8 perjalanan harian. Tarif perintis Rp4.000.', 'verified'),
    ('BIAS', 'bias', 'KA Bandara Adi Soemarmo (BIAS)', 'diy_solo', ARRAY['SMO', 'KDO', 'SLO', 'SK', 'PL', 'SR', 'WK', 'NGW', 'MAG', 'MN', 'CRB'], 'DIY-KA-BIAS', 'distance', 7000, ARRAY[0, 9.7, 13.3, 15.6, 19.7, 42.6, 66.1, 84.7, 100.1, 110.6, 127], '11 stasiun penumpang dan 10 perjalanan harian. Empat perjalanan melayani Caruban. Tarif PSO berjenjang Rp7.000, Rp20.000, Rp40.000.', 'verified'),
    ('KS', 'kedung-sepur', 'KA Kedung Sepur', 'semarang_raya', ARRAY['WLR', 'KBD', 'KLN', 'MKG', 'JRK', 'SMC', 'SMT', 'ATA', 'BBG', 'GUB', 'KGT', 'SDI', 'NBO'], 'JTG-KA-KEDUNG-SEPUR', 'flat', 10000, NULL, 'Weleri–Ngrombo, 13 stasiun dan 4 perjalanan harian. Tarif Rp10.000.', 'verified'),
    ('DH', 'dhoho', 'Commuter Line Dhoho', 'surabaya_raya', ARRAY['SB', 'SGU', 'WO', 'SPJ', 'BH', 'KRN', 'KDN', 'TRK', 'MR', 'CRM', 'SBO', 'PTR', 'JG', 'SMB', 'KTS', 'PWA', 'PPR', 'KD', 'NDL', 'KRS', 'NJG', 'TA', 'SBL', 'NT', 'RJ', 'BL', 'GRM', 'TAL', 'WG', 'KSB', 'PGJ', 'SBP', 'NB', 'KPN', 'PSI', 'MLK', 'ML'], 'JTM-CL-DHOHO', 'distance', 10000, ARRAY[0, 3.3, 7.9, 14.7, 24.4, 28.8, 33.9, 38.5, 48.3, 56.5, 60, 67.2, 72.5, 80.3, 87.9, 95.2, 101.2, 116.7, 126.4, 132.6, 140.4, 146.9, 152, 159.8, 167.8, 181, 188.2, 196.4, 200.2, 209.4, 217, 225.7, 229.9, 236.9, 244.6, 253.8, 255.9], '37 stasiun pada koridor barat–selatan satu arah lewat Kertosono, Kediri, Tulungagung, Blitar, dan Malang. Arah balik via Kertosono dijadwalkan sebagai Penataran.', 'partial'),
    ('SP', 'supas', 'Commuter Line Supas', 'surabaya_raya', ARRAY['SB', 'SGU', 'WO', 'WR', 'GDG', 'SDA', 'TGA', 'PR', 'BG', 'PS'], 'JTM-CL-SUPAS', 'flat', 6000, NULL, '10 stasiun pada segmen Surabaya Kota–Pasuruan. Pola pemberhentian mengikuti tiap KA. Tarif Rp6.000 untuk segmen ini.', 'partial'),
    ('BS', 'blorasura', 'Commuter Line Blorasura', 'surabaya_raya', ARRAY['SBI', 'TES', 'KDA', 'BNW', 'CME', 'DD', 'LMG', 'PC', 'BBT', 'BWO', 'SRJ', 'KPS', 'BJ', 'CU'], 'JTM-CL-BLORASURA', 'flat', 13000, NULL, 'Surabaya Pasarturi–Cepu, 14 stasiun dan 4 perjalanan harian. Tarif PSO Rp13.000.', 'verified'),
    ('PDW', 'pandanwangi', 'KA Pandanwangi', 'surabaya_raya', ARRAY['JR', 'KLT', 'KBR', 'GLM', 'SWD', 'KSL', 'TGR', 'RGP', 'BWI', 'AGO', 'KTG'], 'JTM-KA-PANDANWANGI', 'flat', 8000, NULL, 'Jember–Ketapang, 11 stasiun dan 4 perjalanan harian. Tarif PSO Rp8.000.', 'verified');

CREATE TEMP TABLE gapeka_calls (
    route_code TEXT REFERENCES gapeka_routes(code), trip_code TEXT,
    direction_id SMALLINT NOT NULL, station_code TEXT,
    arrival TIME NOT NULL, departure TIME NOT NULL,
    time_estimated BOOLEAN NOT NULL,
    PRIMARY KEY (route_code, trip_code, station_code)
) ON COMMIT DROP;

-- Calls are in WIB. At each terminus the single published event is stored in both time columns.
-- Where a Dhoho run continues through Kertosono, the row keeps its arrival and onward departure.
INSERT INTO gapeka_calls VALUES
    ('PR', '515', 0, 'YK', '06:40:00', '06:40:00', FALSE),
    ('PR', '515', 0, 'WT', '07:06:00', '07:07:00', FALSE),
    ('PR', '515', 0, 'WJ', '07:19:00', '07:20:00', FALSE),
    ('PR', '515', 0, 'JN', '07:29:00', '07:30:00', FALSE),
    ('PR', '515', 0, 'KTA', '07:42:00', '07:42:00', FALSE),

    ('PR', '516', 1, 'KTA', '08:30:00', '08:30:00', FALSE),
    ('PR', '516', 1, 'JN', '08:42:00', '08:43:00', FALSE),
    ('PR', '516', 1, 'WJ', '08:51:00', '08:52:00', FALSE),
    ('PR', '516', 1, 'WT', '09:04:00', '09:05:00', FALSE),
    ('PR', '516', 1, 'YK', '09:30:00', '09:30:00', FALSE),

    ('PR', '517', 0, 'YK', '10:16:00', '10:16:00', FALSE),
    ('PR', '517', 0, 'WT', '10:41:00', '10:42:00', FALSE),
    ('PR', '517', 0, 'WJ', '10:54:00', '11:09:00', FALSE),
    ('PR', '517', 0, 'JN', '11:18:00', '11:19:00', FALSE),
    ('PR', '517', 0, 'KTA', '11:31:00', '11:31:00', FALSE),

    ('PR', '518', 1, 'KTA', '13:15:00', '13:15:00', FALSE),
    ('PR', '518', 1, 'JN', '13:27:00', '13:28:00', FALSE),
    ('PR', '518', 1, 'WJ', '13:36:00', '13:37:00', FALSE),
    ('PR', '518', 1, 'WT', '13:49:00', '13:50:00', FALSE),
    ('PR', '518', 1, 'YK', '14:15:00', '14:15:00', FALSE),

    ('PR', '519', 0, 'YK', '15:00:00', '15:00:00', FALSE),
    ('PR', '519', 0, 'WT', '15:24:00', '15:25:00', FALSE),
    ('PR', '519', 0, 'WJ', '15:37:00', '15:38:00', FALSE),
    ('PR', '519', 0, 'JN', '15:47:00', '15:48:00', FALSE),
    ('PR', '519', 0, 'KTA', '16:00:00', '16:00:00', FALSE),

    ('PR', '520', 1, 'KTA', '17:04:00', '17:04:00', FALSE),
    ('PR', '520', 1, 'JN', '17:16:00', '17:17:00', FALSE),
    ('PR', '520', 1, 'WJ', '17:25:00', '17:26:00', FALSE),
    ('PR', '520', 1, 'WT', '17:38:00', '17:40:00', FALSE),
    ('PR', '520', 1, 'YK', '18:05:00', '18:05:00', FALSE),

    ('PR', '521', 0, 'YK', '19:23:00', '19:23:00', FALSE),
    ('PR', '521', 0, 'WT', '19:48:00', '19:50:00', FALSE),
    ('PR', '521', 0, 'WJ', '20:02:00', '20:03:00', FALSE),
    ('PR', '521', 0, 'JN', '20:12:00', '20:13:00', FALSE),
    ('PR', '521', 0, 'KTA', '20:25:00', '20:32:00', FALSE),
    ('PR', '521', 0, 'KWN', '20:49:00', '20:51:00', FALSE),
    ('PR', '521', 0, 'KM', '21:00:00', '21:00:00', FALSE),

    ('PR', '522', 1, 'KM', '04:55:00', '04:55:00', FALSE),
    ('PR', '522', 1, 'KWN', '05:05:00', '05:07:00', FALSE),
    ('PR', '522', 1, 'KTA', '05:23:00', '05:28:00', FALSE),
    ('PR', '522', 1, 'JN', '05:40:00', '05:41:00', FALSE),
    ('PR', '522', 1, 'WJ', '05:49:00', '05:50:00', FALSE),
    ('PR', '522', 1, 'WT', '06:02:00', '06:03:00', FALSE),
    ('PR', '522', 1, 'YK', '06:28:00', '06:28:00', FALSE),

    ('PR', '523', 0, 'YK', '16:55:00', '16:55:00', FALSE),
    ('PR', '523', 0, 'WT', '17:21:00', '17:23:00', FALSE),
    ('PR', '523', 0, 'WJ', '17:35:00', '17:36:00', FALSE),
    ('PR', '523', 0, 'JN', '17:45:00', '17:46:00', FALSE),
    ('PR', '523', 0, 'KTA', '17:58:00', '17:58:00', FALSE),

    ('PR', '524', 1, 'KTA', '18:56:00', '18:56:00', FALSE),
    ('PR', '524', 1, 'JN', '19:08:00', '19:09:00', FALSE),
    ('PR', '524', 1, 'WJ', '19:17:00', '19:18:00', FALSE),
    ('PR', '524', 1, 'WT', '19:30:00', '19:31:00', FALSE),
    ('PR', '524', 1, 'YK', '19:56:00', '19:56:00', FALSE),

    ('BK', '527', 1, 'WNG', '07:30:00', '07:30:00', FALSE),
    ('BK', '527', 1, 'PNT', '07:41:00', '07:43:00', FALSE),
    ('BK', '527', 1, 'SKH', '07:53:00', '07:55:00', FALSE),
    ('BK', '527', 1, 'STA', '08:09:00', '08:11:00', FALSE),
    ('BK', '527', 1, 'PWS', '08:30:00', '08:30:00', FALSE),

    ('BK', '528', 0, 'PWS', '06:00:00', '06:00:00', FALSE),
    ('BK', '528', 0, 'STA', '06:18:00', '06:20:00', FALSE),
    ('BK', '528', 0, 'SKH', '06:34:00', '06:36:00', FALSE),
    ('BK', '528', 0, 'PNT', '06:46:00', '06:48:00', FALSE),
    ('BK', '528', 0, 'WNG', '07:00:00', '07:00:00', FALSE),

    ('BK', '529', 1, 'WNG', '10:30:00', '10:30:00', FALSE),
    ('BK', '529', 1, 'PNT', '10:41:00', '10:43:00', FALSE),
    ('BK', '529', 1, 'SKH', '10:53:00', '10:55:00', FALSE),
    ('BK', '529', 1, 'STA', '11:09:00', '11:11:00', FALSE),
    ('BK', '529', 1, 'PWS', '11:30:00', '11:30:00', FALSE),

    ('BK', '530', 0, 'PWS', '09:00:00', '09:00:00', FALSE),
    ('BK', '530', 0, 'STA', '09:18:00', '09:20:00', FALSE),
    ('BK', '530', 0, 'SKH', '09:34:00', '09:36:00', FALSE),
    ('BK', '530', 0, 'PNT', '09:46:00', '09:48:00', FALSE),
    ('BK', '530', 0, 'WNG', '10:00:00', '10:00:00', FALSE),

    ('BK', '531', 1, 'WNG', '15:00:00', '15:00:00', FALSE),
    ('BK', '531', 1, 'PNT', '15:11:00', '15:13:00', FALSE),
    ('BK', '531', 1, 'SKH', '15:23:00', '15:25:00', FALSE),
    ('BK', '531', 1, 'STA', '15:39:00', '15:41:00', FALSE),
    ('BK', '531', 1, 'PWS', '16:00:00', '16:00:00', FALSE),

    ('BK', '532', 0, 'PWS', '13:30:00', '13:30:00', FALSE),
    ('BK', '532', 0, 'STA', '13:48:00', '13:50:00', FALSE),
    ('BK', '532', 0, 'SKH', '14:04:00', '14:06:00', FALSE),
    ('BK', '532', 0, 'PNT', '14:16:00', '14:18:00', FALSE),
    ('BK', '532', 0, 'WNG', '14:30:00', '14:30:00', FALSE),

    ('BK', '533', 1, 'WNG', '18:00:00', '18:00:00', FALSE),
    ('BK', '533', 1, 'PNT', '18:11:00', '18:13:00', FALSE),
    ('BK', '533', 1, 'SKH', '18:23:00', '18:25:00', FALSE),
    ('BK', '533', 1, 'STA', '18:39:00', '18:41:00', FALSE),
    ('BK', '533', 1, 'PWS', '19:00:00', '19:00:00', FALSE),

    ('BK', '534', 0, 'PWS', '16:30:00', '16:30:00', FALSE),
    ('BK', '534', 0, 'STA', '16:48:00', '16:50:00', FALSE),
    ('BK', '534', 0, 'SKH', '17:04:00', '17:06:00', FALSE),
    ('BK', '534', 0, 'PNT', '17:16:00', '17:18:00', FALSE),
    ('BK', '534', 0, 'WNG', '17:30:00', '17:30:00', FALSE),

    ('BIAS', '595', 1, 'CRB', '05:30:00', '05:30:00', FALSE),
    ('BIAS', '595', 1, 'MN', '05:48:00', '05:52:00', FALSE),
    ('BIAS', '595', 1, 'MAG', '06:04:00', '06:06:00', FALSE),
    ('BIAS', '595', 1, 'NGW', '06:23:00', '06:25:00', FALSE),
    ('BIAS', '595', 1, 'WK', '06:45:00', '06:47:00', FALSE),
    ('BIAS', '595', 1, 'SR', '07:10:00', '07:12:00', FALSE),
    ('BIAS', '595', 1, 'PL', '07:34:00', '07:36:00', FALSE),
    ('BIAS', '595', 1, 'SK', '07:43:00', '07:45:00', FALSE),
    ('BIAS', '595', 1, 'SLO', '07:50:00', '07:55:00', FALSE),
    ('BIAS', '595', 1, 'KDO', '08:03:00', '08:04:00', FALSE),
    ('BIAS', '595', 1, 'SMO', '08:15:00', '08:15:00', FALSE),

    ('BIAS', '596', 0, 'SMO', '08:25:00', '08:25:00', FALSE),
    ('BIAS', '596', 0, 'KDO', '08:36:00', '08:37:00', FALSE),
    ('BIAS', '596', 0, 'SLO', '08:45:00', '08:50:00', FALSE),
    ('BIAS', '596', 0, 'SK', '08:54:00', '08:56:00', FALSE),
    ('BIAS', '596', 0, 'PL', '09:03:00', '09:05:00', FALSE),
    ('BIAS', '596', 0, 'SR', '09:28:00', '09:30:00', FALSE),
    ('BIAS', '596', 0, 'WK', '09:55:00', '09:57:00', FALSE),
    ('BIAS', '596', 0, 'NGW', '10:16:00', '10:18:00', FALSE),
    ('BIAS', '596', 0, 'MAG', '10:34:00', '10:36:00', FALSE),
    ('BIAS', '596', 0, 'MN', '10:48:00', '10:52:00', FALSE),
    ('BIAS', '596', 0, 'CRB', '11:10:00', '11:10:00', FALSE),

    ('BIAS', '597', 1, 'CRB', '11:20:00', '11:20:00', FALSE),
    ('BIAS', '597', 1, 'MN', '11:38:00', '11:42:00', FALSE),
    ('BIAS', '597', 1, 'MAG', '11:54:00', '11:56:00', FALSE),
    ('BIAS', '597', 1, 'NGW', '12:11:00', '12:13:00', FALSE),
    ('BIAS', '597', 1, 'WK', '12:54:00', '13:12:00', FALSE),
    ('BIAS', '597', 1, 'SR', '13:35:00', '13:37:00', FALSE),
    ('BIAS', '597', 1, 'PL', '14:00:00', '14:11:00', FALSE),
    ('BIAS', '597', 1, 'SK', '14:18:00', '14:20:00', FALSE),
    ('BIAS', '597', 1, 'SLO', '14:25:00', '14:30:00', FALSE),
    ('BIAS', '597', 1, 'KDO', '14:38:00', '14:39:00', FALSE),
    ('BIAS', '597', 1, 'SMO', '14:50:00', '14:50:00', FALSE),

    ('BIAS', '598', 0, 'SMO', '15:00:00', '15:00:00', FALSE),
    ('BIAS', '598', 0, 'KDO', '15:11:00', '15:12:00', FALSE),
    ('BIAS', '598', 0, 'SLO', '15:19:00', '15:24:00', FALSE),
    ('BIAS', '598', 0, 'SK', '15:28:00', '15:30:00', FALSE),
    ('BIAS', '598', 0, 'PL', '15:36:00', '15:38:00', FALSE),
    ('BIAS', '598', 0, 'SR', '16:01:00', '16:03:00', FALSE),
    ('BIAS', '598', 0, 'WK', '16:28:00', '16:30:00', FALSE),
    ('BIAS', '598', 0, 'NGW', '16:49:00', '16:51:00', FALSE),
    ('BIAS', '598', 0, 'MAG', '17:08:00', '17:10:00', FALSE),
    ('BIAS', '598', 0, 'MN', '17:22:00', '17:22:00', FALSE),

    ('BIAS', '599', 1, 'MN', '17:32:00', '17:32:00', FALSE),
    ('BIAS', '599', 1, 'MAG', '17:44:00', '17:46:00', FALSE),
    ('BIAS', '599', 1, 'NGW', '18:02:00', '18:04:00', FALSE),
    ('BIAS', '599', 1, 'WK', '18:24:00', '18:26:00', FALSE),
    ('BIAS', '599', 1, 'SR', '18:48:00', '18:50:00', FALSE),
    ('BIAS', '599', 1, 'PL', '19:12:00', '19:14:00', FALSE),
    ('BIAS', '599', 1, 'SK', '19:20:00', '19:33:00', FALSE),
    ('BIAS', '599', 1, 'SLO', '19:39:00', '19:44:00', FALSE),
    ('BIAS', '599', 1, 'KDO', '19:52:00', '19:53:00', FALSE),
    ('BIAS', '599', 1, 'SMO', '20:04:00', '20:04:00', FALSE),

    ('BIAS', '600', 0, 'SMO', '05:50:00', '05:50:00', FALSE),
    ('BIAS', '600', 0, 'KDO', '06:01:00', '06:02:00', FALSE),
    ('BIAS', '600', 0, 'SLO', '06:10:00', '06:15:00', FALSE),
    ('BIAS', '600', 0, 'SK', '06:20:00', '06:22:00', FALSE),
    ('BIAS', '600', 0, 'PL', '06:28:00', '06:30:00', FALSE),
    ('BIAS', '600', 0, 'SR', '06:53:00', '06:55:00', FALSE),
    ('BIAS', '600', 0, 'WK', '07:19:00', '07:21:00', FALSE),
    ('BIAS', '600', 0, 'NGW', '07:40:00', '07:42:00', FALSE),
    ('BIAS', '600', 0, 'MAG', '07:59:00', '08:01:00', FALSE),
    ('BIAS', '600', 0, 'MN', '08:13:00', '08:13:00', FALSE),

    ('BIAS', '601', 1, 'MN', '08:29:00', '08:29:00', FALSE),
    ('BIAS', '601', 1, 'MAG', '08:41:00', '08:43:00', FALSE),
    ('BIAS', '601', 1, 'NGW', '08:59:00', '09:15:00', FALSE),
    ('BIAS', '601', 1, 'WK', '09:35:00', '09:52:00', FALSE),
    ('BIAS', '601', 1, 'SR', '10:31:00', '10:33:00', FALSE),
    ('BIAS', '601', 1, 'PL', '10:55:00', '10:57:00', FALSE),
    ('BIAS', '601', 1, 'SK', '11:04:00', '11:06:00', FALSE),
    ('BIAS', '601', 1, 'SLO', '11:11:00', '11:19:00', FALSE),
    ('BIAS', '601', 1, 'KDO', '11:26:00', '11:27:00', FALSE),
    ('BIAS', '601', 1, 'SMO', '11:38:00', '11:38:00', FALSE),

    ('BIAS', '602', 0, 'SMO', '13:16:00', '13:16:00', FALSE),
    ('BIAS', '602', 0, 'KDO', '13:27:00', '13:28:00', FALSE),
    ('BIAS', '602', 0, 'SLO', '13:36:00', '13:41:00', FALSE),
    ('BIAS', '602', 0, 'SK', '13:45:00', '13:47:00', FALSE),
    ('BIAS', '602', 0, 'PL', '13:53:00', '13:55:00', FALSE),
    ('BIAS', '602', 0, 'SR', '14:19:00', '14:21:00', FALSE),
    ('BIAS', '602', 0, 'WK', '14:44:00', '14:46:00', FALSE),
    ('BIAS', '602', 0, 'NGW', '15:07:00', '15:24:00', FALSE),
    ('BIAS', '602', 0, 'MAG', '15:41:00', '15:43:00', FALSE),
    ('BIAS', '602', 0, 'MN', '15:55:00', '15:55:00', FALSE),

    ('BIAS', '603', 1, 'MN', '16:14:00', '16:14:00', FALSE),
    ('BIAS', '603', 1, 'MAG', '16:26:00', '16:28:00', FALSE),
    ('BIAS', '603', 1, 'NGW', '16:44:00', '16:46:00', FALSE),
    ('BIAS', '603', 1, 'WK', '17:05:00', '17:07:00', FALSE),
    ('BIAS', '603', 1, 'SR', '17:29:00', '17:31:00', FALSE),
    ('BIAS', '603', 1, 'PL', '17:53:00', '18:06:00', FALSE),
    ('BIAS', '603', 1, 'SK', '18:13:00', '18:15:00', FALSE),
    ('BIAS', '603', 1, 'SLO', '18:20:00', '18:25:00', FALSE),
    ('BIAS', '603', 1, 'KDO', '18:32:00', '18:33:00', FALSE),
    ('BIAS', '603', 1, 'SMO', '18:44:00', '18:44:00', FALSE),

    ('BIAS', '604', 0, 'SMO', '18:54:00', '18:54:00', FALSE),
    ('BIAS', '604', 0, 'KDO', '19:04:00', '19:05:00', FALSE),
    ('BIAS', '604', 0, 'SLO', '19:12:00', '19:17:00', FALSE),
    ('BIAS', '604', 0, 'SK', '19:22:00', '19:32:00', FALSE),
    ('BIAS', '604', 0, 'PL', '19:38:00', '19:40:00', FALSE),
    ('BIAS', '604', 0, 'SR', '20:03:00', '20:05:00', FALSE),
    ('BIAS', '604', 0, 'WK', '20:28:00', '20:48:00', FALSE),
    ('BIAS', '604', 0, 'NGW', '21:30:00', '21:32:00', FALSE),
    ('BIAS', '604', 0, 'MAG', '21:48:00', '21:50:00', FALSE),
    ('BIAS', '604', 0, 'MN', '22:02:00', '22:06:00', FALSE),
    ('BIAS', '604', 0, 'CRB', '22:24:00', '22:24:00', FALSE),

    ('KS', '511', 1, 'NBO', '10:40:00', '10:40:00', FALSE),
    ('KS', '511', 1, 'SDI', '10:48:00', '10:50:00', FALSE),
    ('KS', '511', 1, 'KGT', '11:00:00', '11:02:00', FALSE),
    ('KS', '511', 1, 'GUB', '11:15:00', '11:17:00', FALSE),
    ('KS', '511', 1, 'BBG', '11:34:00', '11:36:00', FALSE),
    ('KS', '511', 1, 'ATA', '11:44:00', '11:46:00', FALSE),
    ('KS', '511', 1, 'SMT', '11:57:00', '12:05:00', FALSE),
    ('KS', '511', 1, 'SMC', '12:12:00', '12:41:00', FALSE),
    ('KS', '511', 1, 'JRK', '12:50:00', '12:52:00', FALSE),
    ('KS', '511', 1, 'MKG', '13:01:00', '13:03:00', FALSE),
    ('KS', '511', 1, 'KLN', '13:10:00', '13:12:00', FALSE),
    ('KS', '511', 1, 'KBD', '13:24:00', '13:26:00', FALSE),
    ('KS', '511', 1, 'WLR', '13:38:00', '13:38:00', FALSE),

    ('KS', '512', 0, 'WLR', '06:00:00', '06:00:00', FALSE),
    ('KS', '512', 0, 'KBD', '06:10:00', '06:13:00', FALSE),
    ('KS', '512', 0, 'KLN', '06:25:00', '06:28:00', FALSE),
    ('KS', '512', 0, 'MKG', '06:35:00', '06:38:00', FALSE),
    ('KS', '512', 0, 'JRK', '06:47:00', '06:50:00', FALSE),
    ('KS', '512', 0, 'SMC', '06:59:00', '07:10:00', FALSE),
    ('KS', '512', 0, 'SMT', '07:16:00', '07:25:00', FALSE),
    ('KS', '512', 0, 'ATA', '07:36:00', '07:39:00', FALSE),
    ('KS', '512', 0, 'BBG', '07:48:00', '07:51:00', FALSE),
    ('KS', '512', 0, 'GUB', '08:09:00', '08:11:00', FALSE),
    ('KS', '512', 0, 'KGT', '08:25:00', '08:27:00', FALSE),
    ('KS', '512', 0, 'SDI', '08:38:00', '08:40:00', FALSE),
    ('KS', '512', 0, 'NBO', '08:50:00', '08:50:00', FALSE),

    ('KS', '513', 1, 'NBO', '19:20:00', '19:20:00', FALSE),
    ('KS', '513', 1, 'SDI', '19:28:00', '19:30:00', FALSE),
    ('KS', '513', 1, 'KGT', '19:40:00', '19:42:00', FALSE),
    ('KS', '513', 1, 'GUB', '19:55:00', '19:57:00', FALSE),
    ('KS', '513', 1, 'BBG', '20:13:00', '20:16:00', FALSE),
    ('KS', '513', 1, 'ATA', '20:23:00', '20:26:00', FALSE),
    ('KS', '513', 1, 'SMT', '20:37:00', '20:41:00', FALSE),
    ('KS', '513', 1, 'SMC', '20:47:00', '21:12:00', FALSE),
    ('KS', '513', 1, 'JRK', '21:21:00', '21:23:00', FALSE),
    ('KS', '513', 1, 'MKG', '21:31:00', '21:33:00', FALSE),
    ('KS', '513', 1, 'KLN', '21:39:00', '21:41:00', FALSE),
    ('KS', '513', 1, 'KBD', '21:53:00', '21:55:00', FALSE),
    ('KS', '513', 1, 'WLR', '22:06:00', '22:06:00', FALSE),

    ('KS', '514', 0, 'WLR', '14:55:00', '14:55:00', FALSE),
    ('KS', '514', 0, 'KBD', '15:05:00', '15:07:00', FALSE),
    ('KS', '514', 0, 'KLN', '15:18:00', '15:20:00', FALSE),
    ('KS', '514', 0, 'MKG', '15:26:00', '15:28:00', FALSE),
    ('KS', '514', 0, 'JRK', '15:35:00', '15:37:00', FALSE),
    ('KS', '514', 0, 'SMC', '15:45:00', '16:03:00', FALSE),
    ('KS', '514', 0, 'SMT', '16:10:00', '16:31:00', FALSE),
    ('KS', '514', 0, 'ATA', '16:41:00', '16:59:00', FALSE),
    ('KS', '514', 0, 'BBG', '17:08:00', '17:13:00', FALSE),
    ('KS', '514', 0, 'GUB', '17:32:00', '17:35:00', FALSE),
    ('KS', '514', 0, 'KGT', '17:49:00', '17:52:00', FALSE),
    ('KS', '514', 0, 'SDI', '18:04:00', '18:06:00', FALSE),
    ('KS', '514', 0, 'NBO', '18:16:00', '18:16:00', FALSE),

    ('DH', '435/436', 0, 'SB', '03:55:00', '03:55:00', FALSE),
    ('DH', '435/436', 0, 'SGU', '04:03:00', '04:06:00', FALSE),
    ('DH', '435/436', 0, 'WO', '04:12:00', '04:14:00', FALSE),
    ('DH', '435/436', 0, 'SPJ', '04:22:00', '04:24:00', FALSE),
    ('DH', '435/436', 0, 'BH', '04:34:00', '04:34:00', TRUE),
    ('DH', '435/436', 0, 'KRN', '04:40:00', '04:42:00', FALSE),
    ('DH', '435/436', 0, 'KDN', '04:49:00', '04:49:00', TRUE),
    ('DH', '435/436', 0, 'TRK', '04:56:00', '04:58:00', FALSE),
    ('DH', '435/436', 0, 'MR', '05:08:00', '05:10:00', FALSE),
    ('DH', '435/436', 0, 'CRM', '05:19:00', '05:19:00', TRUE),
    ('DH', '435/436', 0, 'SBO', '05:25:00', '05:27:00', FALSE),
    ('DH', '435/436', 0, 'PTR', '05:35:00', '05:35:00', TRUE),
    ('DH', '435/436', 0, 'JG', '05:42:00', '05:44:00', FALSE),
    ('DH', '435/436', 0, 'SMB', '05:53:00', '05:55:00', FALSE),
    ('DH', '435/436', 0, 'KTS', '06:04:00', '06:47:00', FALSE),
    ('DH', '435/436', 0, 'PWA', '06:55:00', '06:57:00', FALSE),
    ('DH', '435/436', 0, 'PPR', '07:05:00', '07:07:00', FALSE),
    ('DH', '435/436', 0, 'KD', '07:24:00', '07:45:00', FALSE),
    ('DH', '435/436', 0, 'NDL', '07:55:00', '07:57:00', FALSE),
    ('DH', '435/436', 0, 'KRS', '08:04:00', '08:06:00', FALSE),
    ('DH', '435/436', 0, 'NJG', '08:15:00', '08:17:00', FALSE),
    ('DH', '435/436', 0, 'TA', '08:25:00', '08:28:00', FALSE),
    ('DH', '435/436', 0, 'SBL', '08:35:00', '08:37:00', FALSE),
    ('DH', '435/436', 0, 'NT', '08:46:00', '08:48:00', FALSE),
    ('DH', '435/436', 0, 'RJ', '08:57:00', '08:59:00', FALSE),
    ('DH', '435/436', 0, 'BL', '09:13:00', '09:19:00', FALSE),
    ('DH', '435/436', 0, 'GRM', '09:28:00', '09:30:00', FALSE),
    ('DH', '435/436', 0, 'TAL', '09:40:00', '09:46:00', FALSE),
    ('DH', '435/436', 0, 'WG', '09:53:00', '09:55:00', FALSE),
    ('DH', '435/436', 0, 'KSB', '10:06:00', '10:13:00', FALSE),
    ('DH', '435/436', 0, 'PGJ', '10:23:00', '10:25:00', FALSE),
    ('DH', '435/436', 0, 'SBP', '10:37:00', '10:39:00', FALSE),
    ('DH', '435/436', 0, 'NB', '10:45:00', '10:47:00', FALSE),
    ('DH', '435/436', 0, 'KPN', '10:55:00', '10:58:00', FALSE),
    ('DH', '435/436', 0, 'PSI', '11:08:00', '11:18:00', FALSE),
    ('DH', '435/436', 0, 'MLK', '11:28:00', '11:32:00', FALSE),
    ('DH', '435/436', 0, 'ML', '11:39:00', '11:54:00', FALSE),

    ('DH', '437/438', 0, 'SB', '07:40:00', '07:40:00', FALSE),
    ('DH', '437/438', 0, 'SGU', '07:48:00', '07:51:00', FALSE),
    ('DH', '437/438', 0, 'WO', '07:58:00', '08:01:00', FALSE),
    ('DH', '437/438', 0, 'SPJ', '08:09:00', '08:12:00', FALSE),
    ('DH', '437/438', 0, 'BH', '08:23:00', '08:23:00', TRUE),
    ('DH', '437/438', 0, 'KRN', '08:29:00', '08:32:00', FALSE),
    ('DH', '437/438', 0, 'KDN', '08:39:00', '08:39:00', TRUE),
    ('DH', '437/438', 0, 'TRK', '08:46:00', '09:05:00', FALSE),
    ('DH', '437/438', 0, 'MR', '09:15:00', '09:18:00', FALSE),
    ('DH', '437/438', 0, 'CRM', '09:27:00', '09:27:00', TRUE),
    ('DH', '437/438', 0, 'SBO', '09:33:00', '09:52:00', FALSE),
    ('DH', '437/438', 0, 'PTR', '10:00:00', '10:00:00', TRUE),
    ('DH', '437/438', 0, 'JG', '10:06:00', '10:08:00', FALSE),
    ('DH', '437/438', 0, 'SMB', '10:17:00', '10:19:00', FALSE),
    ('DH', '437/438', 0, 'KTS', '10:28:00', '11:02:00', FALSE),
    ('DH', '437/438', 0, 'PWA', '11:10:00', '11:17:00', FALSE),
    ('DH', '437/438', 0, 'PPR', '11:25:00', '11:27:00', FALSE),
    ('DH', '437/438', 0, 'KD', '11:42:00', '12:02:00', FALSE),
    ('DH', '437/438', 0, 'NDL', '12:13:00', '12:15:00', FALSE),
    ('DH', '437/438', 0, 'KRS', '12:23:00', '12:26:00', FALSE),
    ('DH', '437/438', 0, 'NJG', '12:35:00', '12:37:00', FALSE),
    ('DH', '437/438', 0, 'TA', '12:46:00', '12:56:00', FALSE),
    ('DH', '437/438', 0, 'SBL', '13:02:00', '13:04:00', FALSE),
    ('DH', '437/438', 0, 'NT', '13:12:00', '13:14:00', FALSE),
    ('DH', '437/438', 0, 'RJ', '13:22:00', '13:28:00', FALSE),
    ('DH', '437/438', 0, 'BL', '13:41:00', '13:46:00', FALSE),
    ('DH', '437/438', 0, 'GRM', '13:56:00', '13:58:00', FALSE),
    ('DH', '437/438', 0, 'TAL', '14:08:00', '14:10:00', FALSE),
    ('DH', '437/438', 0, 'WG', '14:17:00', '14:20:00', FALSE),
    ('DH', '437/438', 0, 'KSB', '14:30:00', '14:33:00', FALSE),
    ('DH', '437/438', 0, 'PGJ', '14:43:00', '14:46:00', FALSE),
    ('DH', '437/438', 0, 'SBP', '14:58:00', '15:01:00', FALSE),
    ('DH', '437/438', 0, 'NB', '15:07:00', '15:10:00', FALSE),
    ('DH', '437/438', 0, 'KPN', '15:19:00', '15:28:00', FALSE),
    ('DH', '437/438', 0, 'PSI', '15:37:00', '15:39:00', FALSE),
    ('DH', '437/438', 0, 'MLK', '15:49:00', '15:51:00', FALSE),
    ('DH', '437/438', 0, 'ML', '15:57:00', '16:04:00', FALSE),

    ('DH', '439/440', 0, 'SB', '11:25:00', '11:25:00', FALSE),
    ('DH', '439/440', 0, 'SGU', '11:32:00', '11:36:00', FALSE),
    ('DH', '439/440', 0, 'WO', '11:43:00', '11:49:00', FALSE),
    ('DH', '439/440', 0, 'SPJ', '11:57:00', '12:00:00', FALSE),
    ('DH', '439/440', 0, 'BH', '12:11:00', '12:11:00', TRUE),
    ('DH', '439/440', 0, 'KRN', '12:17:00', '12:20:00', FALSE),
    ('DH', '439/440', 0, 'KDN', '12:27:00', '12:27:00', TRUE),
    ('DH', '439/440', 0, 'TRK', '12:34:00', '12:37:00', FALSE),
    ('DH', '439/440', 0, 'MR', '12:48:00', '12:51:00', FALSE),
    ('DH', '439/440', 0, 'CRM', '13:00:00', '13:00:00', TRUE),
    ('DH', '439/440', 0, 'SBO', '13:06:00', '13:08:00', FALSE),
    ('DH', '439/440', 0, 'PTR', '13:16:00', '13:16:00', TRUE),
    ('DH', '439/440', 0, 'JG', '13:24:00', '13:27:00', FALSE),
    ('DH', '439/440', 0, 'SMB', '13:36:00', '13:38:00', FALSE),
    ('DH', '439/440', 0, 'KTS', '13:47:00', '14:30:00', FALSE),
    ('DH', '439/440', 0, 'PWA', '14:39:00', '14:46:00', FALSE),
    ('DH', '439/440', 0, 'PPR', '14:53:00', '14:55:00', FALSE),
    ('DH', '439/440', 0, 'KD', '15:10:00', '15:19:00', FALSE),
    ('DH', '439/440', 0, 'NDL', '15:29:00', '15:31:00', FALSE),
    ('DH', '439/440', 0, 'KRS', '15:40:00', '15:56:00', FALSE),
    ('DH', '439/440', 0, 'NJG', '16:06:00', '16:09:00', FALSE),
    ('DH', '439/440', 0, 'TA', '16:18:00', '16:23:00', FALSE),
    ('DH', '439/440', 0, 'SBL', '16:31:00', '16:34:00', FALSE),
    ('DH', '439/440', 0, 'NT', '16:44:00', '17:11:00', FALSE),
    ('DH', '439/440', 0, 'RJ', '17:20:00', '17:22:00', FALSE),
    ('DH', '439/440', 0, 'BL', '17:35:00', '17:51:00', FALSE),
    ('DH', '439/440', 0, 'GRM', '18:01:00', '18:11:00', FALSE),
    ('DH', '439/440', 0, 'TAL', '18:21:00', '18:23:00', FALSE),
    ('DH', '439/440', 0, 'WG', '18:30:00', '18:32:00', FALSE),
    ('DH', '439/440', 0, 'KSB', '18:43:00', '18:49:00', FALSE),
    ('DH', '439/440', 0, 'PGJ', '19:01:00', '19:20:00', FALSE),
    ('DH', '439/440', 0, 'SBP', '19:31:00', '19:33:00', FALSE),
    ('DH', '439/440', 0, 'NB', '19:38:00', '19:40:00', FALSE),
    ('DH', '439/440', 0, 'KPN', '19:47:00', '19:51:00', FALSE),
    ('DH', '439/440', 0, 'PSI', '19:59:00', '20:01:00', FALSE),
    ('DH', '439/440', 0, 'MLK', '20:11:00', '20:17:00', FALSE),
    ('DH', '439/440', 0, 'ML', '20:23:00', '20:28:00', FALSE),

    ('DH', '441/442', 0, 'SB', '15:00:00', '15:00:00', FALSE),
    ('DH', '441/442', 0, 'SGU', '15:08:00', '15:13:00', FALSE),
    ('DH', '441/442', 0, 'WO', '15:20:00', '15:23:00', FALSE),
    ('DH', '441/442', 0, 'SPJ', '15:31:00', '15:33:00', FALSE),
    ('DH', '441/442', 0, 'BH', '15:44:00', '15:44:00', TRUE),
    ('DH', '441/442', 0, 'KRN', '15:50:00', '15:52:00', FALSE),
    ('DH', '441/442', 0, 'KDN', '15:59:00', '15:59:00', TRUE),
    ('DH', '441/442', 0, 'TRK', '16:06:00', '16:08:00', FALSE),
    ('DH', '441/442', 0, 'MR', '16:18:00', '16:20:00', FALSE),
    ('DH', '441/442', 0, 'CRM', '16:29:00', '16:29:00', TRUE),
    ('DH', '441/442', 0, 'SBO', '16:35:00', '16:37:00', FALSE),
    ('DH', '441/442', 0, 'PTR', '16:45:00', '16:45:00', TRUE),
    ('DH', '441/442', 0, 'JG', '16:52:00', '16:54:00', FALSE),
    ('DH', '441/442', 0, 'SMB', '17:03:00', '17:05:00', FALSE),
    ('DH', '441/442', 0, 'KTS', '17:14:00', '17:50:00', FALSE),
    ('DH', '441/442', 0, 'PWA', '17:58:00', '18:04:00', FALSE),
    ('DH', '441/442', 0, 'PPR', '18:11:00', '18:13:00', FALSE),
    ('DH', '441/442', 0, 'KD', '18:27:00', '18:29:00', FALSE),
    ('DH', '441/442', 0, 'NDL', '18:38:00', '18:44:00', FALSE),
    ('DH', '441/442', 0, 'KRS', '18:52:00', '18:58:00', FALSE),
    ('DH', '441/442', 0, 'NJG', '19:06:00', '19:08:00', FALSE),
    ('DH', '441/442', 0, 'TA', '19:15:00', '19:17:00', FALSE),
    ('DH', '441/442', 0, 'SBL', '19:23:00', '19:25:00', FALSE),
    ('DH', '441/442', 0, 'NT', '19:33:00', '19:39:00', FALSE),
    ('DH', '441/442', 0, 'RJ', '19:47:00', '19:53:00', FALSE),
    ('DH', '441/442', 0, 'BL', '20:06:00', '20:11:00', FALSE),
    ('DH', '441/442', 0, 'GRM', '20:20:00', '20:22:00', FALSE),
    ('DH', '441/442', 0, 'TAL', '20:31:00', '20:37:00', FALSE),
    ('DH', '441/442', 0, 'WG', '20:44:00', '20:46:00', FALSE),
    ('DH', '441/442', 0, 'KSB', '20:56:00', '20:58:00', FALSE),
    ('DH', '441/442', 0, 'PGJ', '21:08:00', '21:14:00', FALSE),
    ('DH', '441/442', 0, 'SBP', '21:25:00', '21:27:00', FALSE),
    ('DH', '441/442', 0, 'NB', '21:33:00', '21:35:00', FALSE),
    ('DH', '441/442', 0, 'KPN', '21:43:00', '21:45:00', FALSE),
    ('DH', '441/442', 0, 'PSI', '21:53:00', '21:55:00', FALSE),
    ('DH', '441/442', 0, 'MLK', '22:05:00', '22:07:00', FALSE),
    ('DH', '441/442', 0, 'ML', '22:13:00', '22:13:00', FALSE),

    ('DH', '443/444', 0, 'SB', '17:30:00', '17:30:00', FALSE),
    ('DH', '443/444', 0, 'SGU', '17:38:00', '17:41:00', FALSE),
    ('DH', '443/444', 0, 'WO', '17:48:00', '17:51:00', FALSE),
    ('DH', '443/444', 0, 'SPJ', '18:00:00', '18:20:00', FALSE),
    ('DH', '443/444', 0, 'BH', '18:31:00', '18:31:00', TRUE),
    ('DH', '443/444', 0, 'KRN', '18:37:00', '18:39:00', FALSE),
    ('DH', '443/444', 0, 'KDN', '18:46:00', '18:46:00', TRUE),
    ('DH', '443/444', 0, 'TRK', '18:53:00', '18:55:00', FALSE),
    ('DH', '443/444', 0, 'MR', '19:05:00', '19:08:00', FALSE),
    ('DH', '443/444', 0, 'CRM', '19:17:00', '19:17:00', TRUE),
    ('DH', '443/444', 0, 'SBO', '19:23:00', '19:25:00', FALSE),
    ('DH', '443/444', 0, 'PTR', '19:33:00', '19:33:00', TRUE),
    ('DH', '443/444', 0, 'JG', '19:40:00', '19:42:00', FALSE),
    ('DH', '443/444', 0, 'SMB', '19:50:00', '19:52:00', FALSE),
    ('DH', '443/444', 0, 'KTS', '20:02:00', '20:48:00', FALSE),
    ('DH', '443/444', 0, 'PWA', '20:56:00', '21:04:00', FALSE),
    ('DH', '443/444', 0, 'PPR', '21:11:00', '21:17:00', FALSE),
    ('DH', '443/444', 0, 'KD', '21:32:00', '21:34:00', FALSE),
    ('DH', '443/444', 0, 'NDL', '21:44:00', '21:50:00', FALSE),
    ('DH', '443/444', 0, 'KRS', '21:57:00', '21:59:00', FALSE),
    ('DH', '443/444', 0, 'NJG', '22:07:00', '22:09:00', FALSE),
    ('DH', '443/444', 0, 'TA', '22:16:00', '22:24:00', FALSE),
    ('DH', '443/444', 0, 'SBL', '22:31:00', '22:33:00', FALSE),
    ('DH', '443/444', 0, 'NT', '22:41:00', '22:43:00', FALSE),
    ('DH', '443/444', 0, 'RJ', '22:52:00', '22:54:00', FALSE),
    ('DH', '443/444', 0, 'BL', '23:07:00', '23:07:00', FALSE),

    ('DH', '445', 0, 'SB', '20:15:00', '20:15:00', FALSE),
    ('DH', '445', 0, 'SGU', '20:23:00', '20:25:00', FALSE),
    ('DH', '445', 0, 'WO', '20:31:00', '20:33:00', FALSE),
    ('DH', '445', 0, 'SPJ', '20:41:00', '20:43:00', FALSE),
    ('DH', '445', 0, 'BH', '20:53:00', '20:53:00', TRUE),
    ('DH', '445', 0, 'KRN', '20:59:00', '21:01:00', FALSE),
    ('DH', '445', 0, 'KDN', '21:08:00', '21:08:00', TRUE),
    ('DH', '445', 0, 'TRK', '21:14:00', '21:31:00', FALSE),
    ('DH', '445', 0, 'MR', '21:42:00', '21:45:00', FALSE),
    ('DH', '445', 0, 'CRM', '21:54:00', '21:54:00', TRUE),
    ('DH', '445', 0, 'SBO', '22:00:00', '22:02:00', FALSE),
    ('DH', '445', 0, 'PTR', '22:10:00', '22:10:00', TRUE),
    ('DH', '445', 0, 'JG', '22:16:00', '22:18:00', FALSE),
    ('DH', '445', 0, 'SMB', '22:27:00', '22:29:00', FALSE),
    ('DH', '445', 0, 'KTS', '22:38:00', '22:38:00', FALSE),

    ('DH', '448', 0, 'BL', '03:40:00', '03:40:00', FALSE),
    ('DH', '448', 0, 'GRM', '03:49:00', '03:51:00', FALSE),
    ('DH', '448', 0, 'TAL', '04:01:00', '04:03:00', FALSE),
    ('DH', '448', 0, 'WG', '04:10:00', '04:12:00', FALSE),
    ('DH', '448', 0, 'KSB', '04:23:00', '04:25:00', FALSE),
    ('DH', '448', 0, 'PGJ', '04:36:00', '04:45:00', FALSE),
    ('DH', '448', 0, 'SBP', '04:56:00', '04:58:00', FALSE),
    ('DH', '448', 0, 'NB', '05:03:00', '05:05:00', FALSE),
    ('DH', '448', 0, 'KPN', '05:13:00', '05:15:00', FALSE),
    ('DH', '448', 0, 'PSI', '05:24:00', '05:30:00', FALSE),
    ('DH', '448', 0, 'MLK', '05:40:00', '05:43:00', FALSE),
    ('DH', '448', 0, 'ML', '05:50:00', '06:04:00', FALSE),

    ('SP', '475', 0, 'SB', '02:18:00', '02:18:00', FALSE),
    ('SP', '475', 0, 'SGU', '02:26:00', '02:28:00', FALSE),
    ('SP', '475', 0, 'WR', '02:40:00', '02:42:00', FALSE),
    ('SP', '475', 0, 'SDA', '02:55:00', '02:57:00', FALSE),
    ('SP', '475', 0, 'BG', '03:18:00', '03:20:00', FALSE),
    ('SP', '475', 0, 'PS', '03:35:00', '03:37:00', FALSE),

    ('SP', '476', 1, 'PS', '05:18:00', '05:21:00', FALSE),
    ('SP', '476', 1, 'BG', '05:36:00', '05:48:00', FALSE),
    ('SP', '476', 1, 'PR', '06:02:00', '06:09:00', FALSE),
    ('SP', '476', 1, 'TGA', '06:14:00', '06:16:00', FALSE),
    ('SP', '476', 1, 'SDA', '06:23:00', '06:25:00', FALSE),
    ('SP', '476', 1, 'GDG', '06:34:00', '06:36:00', FALSE),
    ('SP', '476', 1, 'WR', '06:42:00', '06:48:00', FALSE),
    ('SP', '476', 1, 'WO', '06:56:00', '06:58:00', FALSE),
    ('SP', '476', 1, 'SGU', '07:04:00', '07:07:00', FALSE),
    ('SP', '476', 1, 'SB', '07:15:00', '07:15:00', FALSE),

    ('SP', '477', 0, 'SB', '08:27:00', '08:27:00', FALSE),
    ('SP', '477', 0, 'SGU', '08:35:00', '08:38:00', FALSE),
    ('SP', '477', 0, 'WO', '08:45:00', '08:51:00', FALSE),
    ('SP', '477', 0, 'WR', '08:58:00', '09:04:00', FALSE),
    ('SP', '477', 0, 'GDG', '09:10:00', '09:16:00', FALSE),
    ('SP', '477', 0, 'SDA', '09:25:00', '09:27:00', FALSE),
    ('SP', '477', 0, 'TGA', '09:34:00', '09:36:00', FALSE),
    ('SP', '477', 0, 'PR', '09:42:00', '09:44:00', FALSE),
    ('SP', '477', 0, 'BG', '09:57:00', '10:08:00', FALSE),
    ('SP', '477', 0, 'PS', '10:23:00', '10:23:00', FALSE),

    ('SP', '478', 1, 'PS', '11:00:00', '11:00:00', FALSE),
    ('SP', '478', 1, 'BG', '11:15:00', '11:17:00', FALSE),
    ('SP', '478', 1, 'PR', '11:30:00', '11:32:00', FALSE),
    ('SP', '478', 1, 'TGA', '11:37:00', '11:39:00', FALSE),
    ('SP', '478', 1, 'SDA', '11:46:00', '11:48:00', FALSE),
    ('SP', '478', 1, 'GDG', '11:58:00', '12:00:00', FALSE),
    ('SP', '478', 1, 'WR', '12:06:00', '12:08:00', FALSE),
    ('SP', '478', 1, 'WO', '12:15:00', '12:17:00', FALSE),
    ('SP', '478', 1, 'SGU', '12:23:00', '12:25:00', FALSE),
    ('SP', '478', 1, 'SB', '12:33:00', '12:33:00', FALSE),

    ('SP', '479', 0, 'SB', '13:05:00', '13:05:00', FALSE),
    ('SP', '479', 0, 'SGU', '13:13:00', '13:15:00', FALSE),
    ('SP', '479', 0, 'WO', '13:22:00', '13:25:00', FALSE),
    ('SP', '479', 0, 'WR', '13:33:00', '13:35:00', FALSE),
    ('SP', '479', 0, 'GDG', '13:42:00', '13:44:00', FALSE),
    ('SP', '479', 0, 'SDA', '13:55:00', '13:59:00', FALSE),
    ('SP', '479', 0, 'TGA', '14:07:00', '14:09:00', FALSE),
    ('SP', '479', 0, 'PR', '14:15:00', '14:17:00', FALSE),
    ('SP', '479', 0, 'BG', '14:30:00', '14:36:00', FALSE),
    ('SP', '479', 0, 'PS', '14:51:00', '14:51:00', FALSE),

    ('SP', '480', 1, 'PS', '16:05:00', '16:05:00', FALSE),
    ('SP', '480', 1, 'BG', '16:20:00', '16:22:00', FALSE),
    ('SP', '480', 1, 'PR', '16:36:00', '16:38:00', FALSE),
    ('SP', '480', 1, 'TGA', '16:44:00', '16:46:00', FALSE),
    ('SP', '480', 1, 'SDA', '16:54:00', '16:56:00', FALSE),
    ('SP', '480', 1, 'GDG', '17:05:00', '17:11:00', FALSE),
    ('SP', '480', 1, 'WR', '17:18:00', '17:20:00', FALSE),
    ('SP', '480', 1, 'WO', '17:28:00', '17:40:00', FALSE),
    ('SP', '480', 1, 'SGU', '17:47:00', '17:53:00', FALSE),
    ('SP', '480', 1, 'SB', '18:00:00', '18:00:00', FALSE),

    ('SP', '481', 0, 'SB', '18:40:00', '18:40:00', FALSE),
    ('SP', '481', 0, 'SGU', '18:48:00', '18:51:00', FALSE),
    ('SP', '481', 0, 'WO', '18:58:00', '19:05:00', FALSE),
    ('SP', '481', 0, 'WR', '19:12:00', '19:14:00', FALSE),
    ('SP', '481', 0, 'GDG', '19:20:00', '19:22:00', FALSE),
    ('SP', '481', 0, 'SDA', '19:31:00', '19:33:00', FALSE),
    ('SP', '481', 0, 'TGA', '19:40:00', '19:42:00', FALSE),
    ('SP', '481', 0, 'PR', '19:47:00', '19:53:00', FALSE),
    ('SP', '481', 0, 'BG', '20:06:00', '20:08:00', FALSE),
    ('SP', '481', 0, 'PS', '20:23:00', '20:29:00', FALSE),

    ('SP', '482', 1, 'PS', '21:58:00', '22:00:00', FALSE),
    ('SP', '482', 1, 'BG', '22:15:00', '22:17:00', FALSE),
    ('SP', '482', 1, 'SDA', '22:37:00', '22:39:00', FALSE),
    ('SP', '482', 1, 'WR', '22:51:00', '22:53:00', FALSE),
    ('SP', '482', 1, 'WO', '23:00:00', '23:02:00', FALSE),
    ('SP', '482', 1, 'SGU', '23:08:00', '23:10:00', FALSE),
    ('SP', '482', 1, 'SB', '23:18:00', '23:18:00', FALSE),

    ('BS', '462', 1, 'CU', '04:30:00', '04:30:00', FALSE),
    ('BS', '462', 1, 'BJ', '05:01:00', '05:03:00', FALSE),
    ('BS', '462', 1, 'KPS', '05:11:00', '05:13:00', FALSE),
    ('BS', '462', 1, 'SRJ', '05:22:00', '05:24:00', FALSE),
    ('BS', '462', 1, 'BWO', '05:36:00', '05:38:00', FALSE),
    ('BS', '462', 1, 'BBT', '05:48:00', '05:50:00', FALSE),
    ('BS', '462', 1, 'PC', '06:02:00', '06:04:00', FALSE),
    ('BS', '462', 1, 'LMG', '06:19:00', '06:21:00', FALSE),
    ('BS', '462', 1, 'DD', '06:33:00', '06:35:00', FALSE),
    ('BS', '462', 1, 'CME', '06:45:00', '06:47:00', FALSE),
    ('BS', '462', 1, 'BNW', '06:53:00', '06:55:00', FALSE),
    ('BS', '462', 1, 'KDA', '07:01:00', '07:13:00', FALSE),
    ('BS', '462', 1, 'TES', '07:19:00', '07:21:00', FALSE),
    ('BS', '462', 1, 'SBI', '07:29:00', '07:29:00', FALSE),

    ('BS', '463', 0, 'SBI', '08:32:00', '08:32:00', FALSE),
    ('BS', '463', 0, 'TES', '08:39:00', '08:41:00', FALSE),
    ('BS', '463', 0, 'KDA', '08:46:00', '08:48:00', FALSE),
    ('BS', '463', 0, 'BNW', '08:55:00', '08:57:00', FALSE),
    ('BS', '463', 0, 'CME', '09:04:00', '09:06:00', FALSE),
    ('BS', '463', 0, 'DD', '09:16:00', '09:18:00', FALSE),
    ('BS', '463', 0, 'LMG', '09:30:00', '09:32:00', FALSE),
    ('BS', '463', 0, 'PC', '09:48:00', '09:50:00', FALSE),
    ('BS', '463', 0, 'BBT', '10:02:00', '10:04:00', FALSE),
    ('BS', '463', 0, 'BWO', '10:14:00', '10:16:00', FALSE),
    ('BS', '463', 0, 'SRJ', '10:28:00', '10:30:00', FALSE),
    ('BS', '463', 0, 'KPS', '10:39:00', '10:41:00', FALSE),
    ('BS', '463', 0, 'BJ', '10:48:00', '10:50:00', FALSE),
    ('BS', '463', 0, 'CU', '11:20:00', '11:20:00', FALSE),

    ('BS', '464', 1, 'CU', '12:05:00', '12:05:00', FALSE),
    ('BS', '464', 1, 'BJ', '12:36:00', '12:38:00', FALSE),
    ('BS', '464', 1, 'KPS', '12:46:00', '12:48:00', FALSE),
    ('BS', '464', 1, 'SRJ', '12:57:00', '13:03:00', FALSE),
    ('BS', '464', 1, 'BWO', '13:15:00', '13:17:00', FALSE),
    ('BS', '464', 1, 'BBT', '13:27:00', '13:29:00', FALSE),
    ('BS', '464', 1, 'PC', '13:41:00', '13:43:00', FALSE),
    ('BS', '464', 1, 'LMG', '13:59:00', '14:01:00', FALSE),
    ('BS', '464', 1, 'DD', '14:13:00', '14:15:00', FALSE),
    ('BS', '464', 1, 'CME', '14:25:00', '14:27:00', FALSE),
    ('BS', '464', 1, 'BNW', '14:33:00', '14:35:00', FALSE),
    ('BS', '464', 1, 'KDA', '14:42:00', '14:44:00', FALSE),
    ('BS', '464', 1, 'TES', '14:49:00', '14:51:00', FALSE),
    ('BS', '464', 1, 'SBI', '14:58:00', '14:58:00', FALSE),

    ('BS', '465', 0, 'SBI', '19:00:00', '19:00:00', FALSE),
    ('BS', '465', 0, 'TES', '19:08:00', '19:11:00', FALSE),
    ('BS', '465', 0, 'KDA', '19:17:00', '19:20:00', FALSE),
    ('BS', '465', 0, 'BNW', '19:27:00', '19:29:00', FALSE),
    ('BS', '465', 0, 'CME', '19:37:00', '19:39:00', FALSE),
    ('BS', '465', 0, 'DD', '19:49:00', '19:51:00', FALSE),
    ('BS', '465', 0, 'LMG', '20:03:00', '20:24:00', FALSE),
    ('BS', '465', 0, 'PC', '20:40:00', '20:42:00', FALSE),
    ('BS', '465', 0, 'BBT', '20:54:00', '20:56:00', FALSE),
    ('BS', '465', 0, 'BWO', '21:06:00', '21:29:00', FALSE),
    ('BS', '465', 0, 'SRJ', '21:41:00', '21:43:00', FALSE),
    ('BS', '465', 0, 'KPS', '21:52:00', '21:54:00', FALSE),
    ('BS', '465', 0, 'BJ', '22:01:00', '22:03:00', FALSE),
    ('BS', '465', 0, 'CU', '22:33:00', '22:33:00', FALSE),

    ('PDW', '507', 0, 'JR', '05:05:00', '05:05:00', FALSE),
    ('PDW', '507', 0, 'KLT', '05:25:00', '05:27:00', FALSE),
    ('PDW', '507', 0, 'KBR', '06:10:00', '06:19:00', FALSE),
    ('PDW', '507', 0, 'GLM', '06:29:00', '06:32:00', FALSE),
    ('PDW', '507', 0, 'SWD', '06:40:00', '06:43:00', FALSE),
    ('PDW', '507', 0, 'KSL', '06:50:00', '06:53:00', FALSE),
    ('PDW', '507', 0, 'TGR', '07:03:00', '07:13:00', FALSE),
    ('PDW', '507', 0, 'RGP', '07:25:00', '07:33:00', FALSE),
    ('PDW', '507', 0, 'BWI', '07:45:00', '07:47:00', FALSE),
    ('PDW', '507', 0, 'AGO', '07:54:00', '07:56:00', FALSE),
    ('PDW', '507', 0, 'KTG', '08:04:00', '08:04:00', FALSE),

    ('PDW', '508', 1, 'KTG', '09:50:00', '09:50:00', FALSE),
    ('PDW', '508', 1, 'AGO', '09:59:00', '10:01:00', FALSE),
    ('PDW', '508', 1, 'BWI', '10:08:00', '10:10:00', FALSE),
    ('PDW', '508', 1, 'RGP', '10:22:00', '10:24:00', FALSE),
    ('PDW', '508', 1, 'TGR', '10:36:00', '10:38:00', FALSE),
    ('PDW', '508', 1, 'KSL', '10:49:00', '10:56:00', FALSE),
    ('PDW', '508', 1, 'SWD', '11:03:00', '11:05:00', FALSE),
    ('PDW', '508', 1, 'GLM', '11:12:00', '11:14:00', FALSE),
    ('PDW', '508', 1, 'KBR', '11:23:00', '11:25:00', FALSE),
    ('PDW', '508', 1, 'KLT', '12:08:00', '12:10:00', FALSE),
    ('PDW', '508', 1, 'JR', '12:26:00', '12:26:00', FALSE),

    ('PDW', '509', 0, 'JR', '14:10:00', '14:10:00', FALSE),
    ('PDW', '509', 0, 'KLT', '14:29:00', '14:31:00', FALSE),
    ('PDW', '509', 0, 'KBR', '15:15:00', '15:17:00', FALSE),
    ('PDW', '509', 0, 'GLM', '15:26:00', '15:28:00', FALSE),
    ('PDW', '509', 0, 'SWD', '15:35:00', '15:37:00', FALSE),
    ('PDW', '509', 0, 'KSL', '15:44:00', '15:53:00', FALSE),
    ('PDW', '509', 0, 'TGR', '16:03:00', '16:05:00', FALSE),
    ('PDW', '509', 0, 'RGP', '16:16:00', '16:24:00', FALSE),
    ('PDW', '509', 0, 'BWI', '16:36:00', '16:38:00', FALSE),
    ('PDW', '509', 0, 'AGO', '16:45:00', '16:47:00', FALSE),
    ('PDW', '509', 0, 'KTG', '16:55:00', '16:55:00', FALSE),

    ('PDW', '510', 1, 'KTG', '18:15:00', '18:15:00', FALSE),
    ('PDW', '510', 1, 'AGO', '18:24:00', '18:26:00', FALSE),
    ('PDW', '510', 1, 'BWI', '18:33:00', '18:35:00', FALSE),
    ('PDW', '510', 1, 'RGP', '18:47:00', '18:49:00', FALSE),
    ('PDW', '510', 1, 'TGR', '19:01:00', '19:11:00', FALSE),
    ('PDW', '510', 1, 'KSL', '19:22:00', '19:25:00', FALSE),
    ('PDW', '510', 1, 'SWD', '19:32:00', '19:35:00', FALSE),
    ('PDW', '510', 1, 'GLM', '19:44:00', '19:47:00', FALSE),
    ('PDW', '510', 1, 'KBR', '19:58:00', '20:08:00', FALSE),
    ('PDW', '510', 1, 'KLT', '20:52:00', '20:54:00', FALSE),
    ('PDW', '510', 1, 'JR', '21:14:00', '21:14:00', FALSE);

CREATE TEMP TABLE gapeka_route_stats ON COMMIT DROP AS
WITH runs AS (
    SELECT route_code, trip_code, direction_id, MIN(departure) AS first_departure,
           MAX(arrival) AS last_arrival, COUNT(*) - 1 AS segments
    FROM gapeka_calls
    GROUP BY route_code, trip_code, direction_id
), run_gaps AS (
    SELECT *, first_departure - LAG(first_departure) OVER (
        PARTITION BY route_code, direction_id ORDER BY first_departure
    ) AS gap
    FROM runs
)
SELECT route_code,
       (EXTRACT(EPOCH FROM MIN(first_departure)) / 60)::SMALLINT AS starts,
       CEIL(EXTRACT(EPOCH FROM MAX(last_arrival)) / 60)::SMALLINT AS ends,
       ROUND(COALESCE(EXTRACT(EPOCH FROM AVG(gap)) / 60, 60), 2) AS headway,
       ROUND(EXTRACT(EPOCH FROM SUM(last_arrival - first_departure)) / 60 / SUM(segments), 2) AS stop_minutes
FROM run_gaps
GROUP BY route_code;

INSERT INTO routes (
    external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes
)
SELECT 'java:gapeka-2026:' || g.slug, g.code, g.name, 'ka_lokal', g.region_code,
       '#1D4ED8', s.headway, s.stop_minutes
FROM gapeka_routes g JOIN gapeka_route_stats s ON s.route_code = g.code
ON CONFLICT (external_id) DO UPDATE SET
    name = EXCLUDED.name, is_active = TRUE, color_hex = EXCLUDED.color_hex,
    avg_stop_minutes = EXCLUDED.avg_stop_minutes, avg_headway_minutes = EXCLUDED.avg_headway_minutes;

CREATE TEMP TABLE gapeka_route_ids ON COMMIT DROP AS
SELECT g.code, g.region_code, r.id
FROM gapeka_routes g JOIN routes r ON r.external_id = 'java:gapeka-2026:' || g.slug;

WITH ordered AS (
    SELECT ri.id AS route_id, si.id AS stop_id, d.direction_id,
           CASE d.direction_id WHEN 0 THEN u.pos ELSE cardinality(g.station_codes) + 1 - u.pos END AS seq
    FROM gapeka_routes g
    JOIN gapeka_route_ids ri ON ri.code = g.code
    CROSS JOIN unnest(g.station_codes) WITH ORDINALITY AS u(station_code, pos)
    JOIN gapeka_station_ids si ON si.region_code = g.region_code AND si.station_code = u.station_code
    CROSS JOIN (VALUES (0), (1)) AS d(direction_id)
    WHERE g.code <> 'DH' OR d.direction_id = 0
), previous AS (
    SELECT o.*, s.latitude, s.longitude,
           LAG(s.latitude) OVER w AS prev_lat, LAG(s.longitude) OVER w AS prev_lon
    FROM ordered o JOIN stops s ON s.id = o.stop_id
    WINDOW w AS (PARTITION BY o.route_id, o.direction_id ORDER BY o.seq)
), distances AS (
    SELECT *, CASE WHEN prev_lat IS NULL THEN 0 ELSE ROUND((2 * 6371 * asin(LEAST(1, sqrt(
               sin(radians(latitude - prev_lat) / 2)^2
               + cos(radians(prev_lat)) * cos(radians(latitude)) * sin(radians(longitude - prev_lon) / 2)^2
           ))))::numeric, 2) END AS km
    FROM previous
)
INSERT INTO route_stops (
    route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km
)
SELECT route_id, stop_id, direction_id, seq, km,
       SUM(km) OVER (PARTITION BY route_id, direction_id ORDER BY seq)
FROM distances
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
    distance_from_prev_km = EXCLUDED.distance_from_prev_km,
    cumulative_distance_km = EXCLUDED.cumulative_distance_km;

INSERT INTO route_trip_stops (
    route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated
)
SELECT ri.id, c.direction_id, c.trip_code, si.id, DATE '2026-12-01',
       EXTRACT(EPOCH FROM c.arrival) / 60, EXTRACT(EPOCH FROM c.departure) / 60, c.time_estimated
FROM gapeka_calls c
JOIN gapeka_route_ids ri ON ri.code = c.route_code
JOIN gapeka_station_ids si ON si.region_code = ri.region_code AND si.station_code = c.station_code
ON CONFLICT (route_id, direction_id, trip_code, valid_from, stop_id) DO UPDATE SET
    arrival_minute = EXCLUDED.arrival_minute, departure_minute = EXCLUDED.departure_minute,
    time_estimated = EXCLUDED.time_estimated;

INSERT INTO route_service_windows (
    route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed,
    source_name, source_url, verified_at, notes
)
SELECT ri.id, 'all', s.starts, s.ends, s.headway, FALSE,
       'DJKA KP-DJKA 116/2026, Lampiran Daftar Waktu',
       'https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf',
       DATE '2026-12-08', 'Ringkasan WIB dari jadwal per KA. Perencana memakai pemberhentian dan jam tiap KA.'
FROM gapeka_route_ids ri JOIN gapeka_route_stats s ON s.route_code = ri.code
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
    headway_minutes = EXCLUDED.headway_minutes, notes = EXCLUDED.notes;

WITH track_positions AS (
    SELECT g.code, jsonb_object_agg(upper(si.code), g.track_km[u.pos]) AS km
    FROM gapeka_routes g
    CROSS JOIN unnest(g.station_codes) WITH ORDINALITY AS u(station_code, pos)
    JOIN gapeka_station_ids si ON si.region_code = g.region_code AND si.station_code = u.station_code
    WHERE g.track_km IS NOT NULL
    GROUP BY g.code
), prameks_pairs AS (
    SELECT jsonb_agg(jsonb_build_array(upper(a.code), upper(b.code), p.amount) ORDER BY p.amount) AS pairs
    FROM (VALUES ('KTA', 8000), ('KM', 10000)) AS p(destination, amount)
    JOIN gapeka_station_ids a ON a.region_code = 'diy_solo' AND a.station_code = 'YK'
    JOIN gapeka_station_ids b ON b.region_code = 'diy_solo' AND b.station_code = p.destination
)
INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, pricing_details, valid_from, notes)
SELECT g.fare_code, 'ka_lokal', g.region_code, g.name, g.fare_scheme, g.base_fare_idr,
       CASE g.code
           WHEN 'PR' THEN jsonb_build_object('pairs', p.pairs)
           WHEN 'BIAS' THEN jsonb_build_object('track_km', tp.km, 'bands', '[[15,7000],[50,20000],[null,40000]]'::jsonb)
           WHEN 'DH' THEN jsonb_build_object('track_km', tp.km, 'bands',
               '[[55,10000],[99,12000],[185,15000],[240,18000],[285,24000],[null,30000]]'::jsonb)
           ELSE '{}'::jsonb
       END, DATE '2026-12-01', g.notes
FROM gapeka_routes g LEFT JOIN track_positions tp ON tp.code = g.code CROSS JOIN prameks_pairs p
ON CONFLICT (code) DO UPDATE SET
    base_fare_idr = EXCLUDED.base_fare_idr, pricing_details = EXCLUDED.pricing_details,
    notes = EXCLUDED.notes, valid_from = EXCLUDED.valid_from, is_active = TRUE;

-- Check the unrounded geography distance before storing rounded metres.
WITH nearby AS (
    SELECT DISTINCT LEAST(s.id, other.id) AS a, GREATEST(s.id, other.id) AS b,
           ST_Distance(s.geom, other.geom) AS metres
    FROM gapeka_station_ids si
    JOIN stops s ON s.id = si.id
    JOIN stops other ON other.id <> s.id AND other.is_active
      AND other.region_code IN ('bandung_raya', 'diy_solo', 'jabodetabek', 'semarang_raya', 'surabaya_raya')
      AND other.mode IN ('ka_lokal', 'krl_diy', 'ka_yia', 'batik_solo_trans', 'trans_jogja',
                         'trans_semarang', 'trans_jateng', 'suroboyo_bus', 'trans_jatim')
      AND ST_DWithin(s.geom, other.geom, 450)
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT n.a, n.b, ROUND(n.metres)::INTEGER, GREATEST(3, CEIL(n.metres / 75)),
       TRUE, 'GAPEKA 2026 / 036: jarak antartitik PostGIS, maksimal 450 m'
FROM nearby n
WHERE NOT EXISTS (
    SELECT 1 FROM transfers t
    WHERE (t.from_stop_id = n.a AND t.to_stop_id = n.b) OR (t.from_stop_id = n.b AND t.to_stop_id = n.a)
)
ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING;

INSERT INTO data_sources (
    code, mode, region_code, service_label, source_name, source_url, license, verified_at,
    coverage_notes, doc_path, status
)
SELECT 'gapeka-2026-' || slug, 'ka_lokal', region_code, name,
       'DJKA / PT KAI / KAI Commuter (GAPEKA 2026 dan tarif), OpenStreetMap contributors',
       'https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf',
       'ODbL 1.0 (OpenStreetMap)', DATE '2026-12-08',
       notes, 'data/java_local_rail_2026_sources.md', status
FROM gapeka_routes
ON CONFLICT (code) DO UPDATE SET
    source_name = EXCLUDED.source_name, source_url = EXCLUDED.source_url, license = EXCLUDED.license,
    verified_at = EXCLUDED.verified_at, coverage_notes = EXCLUDED.coverage_notes,
    doc_path = EXCLUDED.doc_path, status = EXCLUDED.status;

COMMIT;
