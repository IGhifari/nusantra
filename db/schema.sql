-- Transit Companion (KRL, TransJakarta, MRT, LRT) - Database Schema
-- Target: PostgreSQL 15+ with PostGIS
-- Covers PRD v0.2 core tables: stops, routes, route_stops, transfers, fares,
-- devices, reports, report_votes.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 0. regions (metropolitan / regional transit areas)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS regions (
    code          TEXT PRIMARY KEY CHECK (code ~ '^[a-z0-9_]+$'),
    name          TEXT NOT NULL,
    island        TEXT NOT NULL,
    timezone      TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    center_lat    DOUBLE PRECISION NOT NULL CHECK (center_lat BETWEEN -90 AND 90),
    center_lng    DOUBLE PRECISION NOT NULL CHECK (center_lng BETWEEN -180 AND 180),
    default_zoom  INTEGER NOT NULL DEFAULT 11 CHECK (default_zoom BETWEEN 1 AND 22),
    status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'beta', 'coming_soon')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('jabodetabek', 'Jabodetabek', 'Jawa', 'Asia/Jakarta', -6.26, 106.82, 11, 'active')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 1. stops (KRL, MRT, LRT stations & TransJakarta shelters/bus stops)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stops (
    id              BIGSERIAL PRIMARY KEY,
    external_id     TEXT NOT NULL UNIQUE,           -- e.g. 'krl:B01', 'tj:<gtfs_stop_id>', 'mrt:M01', 'lrt:JB01'
    code            TEXT,                           -- e.g. 'B01'
    name            TEXT NOT NULL,
    mode            TEXT NOT NULL CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu')),
    region_code     TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code),
    latitude        DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    geom            GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
                        ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                    ) STORED,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE stops ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code);
CREATE INDEX IF NOT EXISTS idx_stops_geom ON stops USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_stops_mode ON stops (mode) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_stops_region_mode ON stops (region_code, mode);
CREATE INDEX IF NOT EXISTS idx_stops_name_lower ON stops (LOWER(name));

-- ---------------------------------------------------------------------------
-- 2. routes (KRL, MRT, LRT lines & TransJakarta corridors)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS routes (
    id                  BIGSERIAL PRIMARY KEY,
    external_id         TEXT NOT NULL UNIQUE,       -- e.g. 'krl:bogor-line', 'tj:<gtfs_route_id>', 'mrt:north-south'
    code                TEXT,                       -- e.g. 'B', '1', 'M', 'CB'
    name                TEXT NOT NULL,
    mode                TEXT NOT NULL CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu')),
    region_code         TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code),
    color_hex           TEXT,                       -- e.g. '#D62828'
    avg_headway_minutes NUMERIC(5,2) NOT NULL DEFAULT 10.0 CHECK (avg_headway_minutes > 0),
    avg_stop_minutes    NUMERIC(5,2) NOT NULL DEFAULT 3.0 CHECK (avg_stop_minutes > 0),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE routes ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code);
CREATE INDEX IF NOT EXISTS idx_routes_mode ON routes (mode) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_routes_region_mode ON routes (region_code, mode);

-- ---------------------------------------------------------------------------
-- 2b. route_service_windows (operating hours in each region's local timezone)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_service_windows (
    id                BIGSERIAL PRIMARY KEY,
    route_id          BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    day_type          TEXT NOT NULL CHECK (day_type IN ('all', 'weekday', 'weekend')),
    start_minute      SMALLINT NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
    end_minute        SMALLINT NOT NULL CHECK (end_minute BETWEEN 1 AND 2880 AND end_minute > start_minute),
    headway_minutes   NUMERIC(5,2) NOT NULL CHECK (headway_minutes > 0),
    is_assumed        BOOLEAN NOT NULL DEFAULT FALSE,
    source_name       TEXT NOT NULL,
    source_url        TEXT,
    verified_at       DATE NOT NULL,
    notes             TEXT,
    UNIQUE (route_id, day_type, start_minute, end_minute)
);

CREATE INDEX IF NOT EXISTS idx_route_service_windows_route
    ON route_service_windows (route_id, day_type, start_minute);

-- ---------------------------------------------------------------------------
-- 2c. data_sources (source attribution & verification metadata for /tentang)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_sources (
    id              BIGSERIAL PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE,
    mode            TEXT NOT NULL CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu', 'all')),
    region_code     TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code),
    service_label   TEXT NOT NULL,
    source_name     TEXT NOT NULL,
    source_url      TEXT,
    license         TEXT,
    verified_at     DATE NOT NULL,
    coverage_notes  TEXT,
    doc_path        TEXT,
    status          TEXT NOT NULL DEFAULT 'partial' CHECK (status IN ('verified', 'partial', 'assumed')),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE data_sources ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code);
CREATE INDEX IF NOT EXISTS idx_data_sources_mode ON data_sources (mode, code);
CREATE INDEX IF NOT EXISTS idx_data_sources_region_mode ON data_sources (region_code, mode, code);

-- ---------------------------------------------------------------------------
-- 3. route_stops (ordered stop sequence per route & direction)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_stops (
    id                      BIGSERIAL PRIMARY KEY,
    route_id                BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    stop_id                 BIGINT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
    direction_id            SMALLINT NOT NULL DEFAULT 0 CHECK (direction_id IN (0, 1)),
    stop_sequence           INTEGER NOT NULL CHECK (stop_sequence >= 1),
    distance_from_prev_km   NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (distance_from_prev_km >= 0),
    cumulative_distance_km  NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (cumulative_distance_km >= 0),
    est_minutes_from_prev   NUMERIC(5,2) CHECK (est_minutes_from_prev >= 0),
    UNIQUE (route_id, direction_id, stop_sequence),
    UNIQUE (route_id, direction_id, stop_id)
);

CREATE INDEX IF NOT EXISTS idx_route_stops_stop_id ON route_stops (stop_id);
CREATE INDEX IF NOT EXISTS idx_route_stops_route_dir ON route_stops (route_id, direction_id, stop_sequence);

-- Physical rail/road alignment by route and travel direction (OSM ODbL).
CREATE TABLE IF NOT EXISTS route_shapes (
    route_id              BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    direction_id          SMALLINT NOT NULL CHECK (direction_id IN (0, 1)),
    geom                  geometry(LineString, 4326) NOT NULL,
    source_type           TEXT NOT NULL,
    source_ref            TEXT NOT NULL,
    source_url            TEXT NOT NULL,
    license               TEXT NOT NULL,
    original_vertices     INTEGER NOT NULL,
    simplified_vertices   INTEGER NOT NULL,
    verified_at           DATE NOT NULL,
    PRIMARY KEY (route_id, direction_id),
    CHECK (ST_IsValid(geom) AND ST_NPoints(geom) >= 2)
);
CREATE INDEX IF NOT EXISTS idx_route_shapes_geom ON route_shapes USING GIST (geom);

-- Passenger timetable in the route region's local timezone (WIB for Java).
CREATE TABLE IF NOT EXISTS route_trip_stops (
    route_id          BIGINT NOT NULL,
    direction_id     SMALLINT NOT NULL,
    trip_code        TEXT NOT NULL,
    stop_id          BIGINT NOT NULL,
    valid_from       DATE NOT NULL,
    service_days     SMALLINT NOT NULL DEFAULT 127,
    valid_until      DATE,
    arrival_minute   NUMERIC(6,2) NOT NULL CHECK (arrival_minute BETWEEN 0 AND 2879),
    departure_minute NUMERIC(6,2) NOT NULL CHECK (departure_minute BETWEEN arrival_minute AND 2879),
    time_estimated    BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT route_trip_stops_calendar_check CHECK (service_days BETWEEN 0 AND 127 AND (valid_until IS NULL OR valid_until >= valid_from)),
    PRIMARY KEY (route_id, direction_id, trip_code, valid_from, stop_id),
    FOREIGN KEY (route_id, direction_id, stop_id)
        REFERENCES route_stops (route_id, direction_id, stop_id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Ordered long-distance calls can revisit the same physical station on one run.
CREATE TABLE IF NOT EXISTS route_trip_calls (
    route_id          BIGINT NOT NULL,
    direction_id      SMALLINT NOT NULL,
    trip_code         TEXT NOT NULL,
    call_sequence     SMALLINT NOT NULL CHECK (call_sequence > 0),
    stop_id           BIGINT NOT NULL,
    valid_from        DATE NOT NULL,
    service_days      SMALLINT NOT NULL DEFAULT 127,
    valid_until       DATE,
    arrival_minute    NUMERIC(6,2) NOT NULL CHECK (arrival_minute BETWEEN 0 AND 2879),
    departure_minute  NUMERIC(6,2) NOT NULL CHECK (departure_minute BETWEEN arrival_minute AND 2879),
    cumulative_km     NUMERIC(6,2) NOT NULL CHECK (cumulative_km >= 0),
    fare_km           NUMERIC(7,3) CHECK (fare_km >= 0),
    CONSTRAINT route_trip_calls_calendar_check CHECK (service_days BETWEEN 0 AND 127 AND (valid_until IS NULL OR valid_until >= valid_from)),
    PRIMARY KEY (route_id, direction_id, trip_code, valid_from, call_sequence),
    FOREIGN KEY (route_id, direction_id, stop_id)
        REFERENCES route_stops (route_id, direction_id, stop_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_route_trip_calls_stop ON route_trip_calls (stop_id, route_id);

-- ---------------------------------------------------------------------------
-- 4. transfers (manually mapped intermodal / walking transfer edges)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transfers (
    id               BIGSERIAL PRIMARY KEY,
    from_stop_id     BIGINT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
    to_stop_id       BIGINT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
    walk_distance_m  INTEGER CHECK (walk_distance_m >= 0),
    walk_minutes     NUMERIC(4,1) NOT NULL CHECK (walk_minutes >= 0),
    is_bidirectional BOOLEAN NOT NULL DEFAULT TRUE,
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (from_stop_id, to_stop_id),
    CHECK (from_stop_id <> to_stop_id)
);

CREATE INDEX IF NOT EXISTS idx_transfers_from ON transfers (from_stop_id);
CREATE INDEX IF NOT EXISTS idx_transfers_to ON transfers (to_stop_id);

-- ---------------------------------------------------------------------------
-- 5. fares (versioned fare rules with effective date range)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fares (
    id                BIGSERIAL PRIMARY KEY,
    code              TEXT NOT NULL UNIQUE,         -- e.g. 'KRL-REG', 'TJ-REG', 'MRT-REG', 'LRT-JKT'
    mode              TEXT NOT NULL CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'damri', 'tmb', 'trans_semarang', 'trans_jateng', 'batik_solo_trans', 'trans_banyumas', 'suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu')),
    region_code       TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code),
    service_name      TEXT NOT NULL,
    scheme            TEXT NOT NULL CHECK (scheme IN ('distance', 'flat')),
    base_fare_idr     INTEGER NOT NULL CHECK (base_fare_idr >= 0),
    base_distance_km  NUMERIC(6,2) CHECK (base_distance_km >= 0),
    step_fare_idr     INTEGER NOT NULL DEFAULT 0 CHECK (step_fare_idr >= 0),
    step_distance_km  NUMERIC(6,2) CHECK (step_distance_km > 0),
    max_fare_idr      INTEGER CHECK (max_fare_idr >= 0),
    pricing_details   JSONB NOT NULL DEFAULT '{}'::jsonb,
    active_hours      TEXT NOT NULL DEFAULT '00:00-24:00',
    valid_from        DATE NOT NULL,
    valid_to          DATE,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    notes             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);

ALTER TABLE fares ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek' REFERENCES regions(code);
CREATE INDEX IF NOT EXISTS idx_fares_mode_valid ON fares (mode, valid_from, valid_to) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_fares_region_mode ON fares (region_code, mode);

-- ---------------------------------------------------------------------------
-- 6. devices (anonymous guest identities for MVP, no login required - FR-16)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS devices (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint_hash TEXT UNIQUE,
    is_blocked       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 7. reports (crowdsourced crowding & disruption reports - FR-9..FR-14, FR-17)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
    id                BIGSERIAL PRIMARY KEY,
    stop_id           BIGINT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
    device_id         UUID NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    category          TEXT NOT NULL CHECK (category IN ('crowding', 'disruption')),
    severity          TEXT NOT NULL,
    note              VARCHAR(140),
    upvote_count      INTEGER NOT NULL DEFAULT 0 CHECK (upvote_count >= 0),
    abuse_flag_count  INTEGER NOT NULL DEFAULT 0 CHECK (abuse_flag_count >= 0),
    resolve_count     INTEGER NOT NULL DEFAULT 0 CHECK (resolve_count >= 0),
    is_hidden           BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_reason       TEXT,
    needs_review        BOOLEAN NOT NULL DEFAULT FALSE,
    needs_review_reason TEXT,
    resolved_at         TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at        TIMESTAMPTZ NOT NULL,
    CHECK (
        (category = 'crowding'   AND severity IN ('lengang', 'ramai', 'penuh_sesak')) OR
        (category = 'disruption' AND severity IN ('keterlambatan', 'jalur_terganggu', 'lainnya'))
    ),
    CHECK (expires_at > created_at)
);

-- Fast feed & station status summary (FR-11, FR-13)
CREATE INDEX IF NOT EXISTS idx_reports_stop_active
    ON reports (stop_id, expires_at DESC, created_at DESC)
    WHERE NOT is_hidden;

-- Fast rate-limit check: max 5 reports/device/hour (FR-14)
CREATE INDEX IF NOT EXISTS idx_reports_device_recent
    ON reports (device_id, created_at DESC);

-- Ensure columns added in migrations 010-011 exist when re-applying schema.sql onto an older database
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolve_count INTEGER NOT NULL DEFAULT 0 CHECK (resolve_count >= 0);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS needs_review_reason TEXT;

-- ---------------------------------------------------------------------------
-- 8. report_votes (1 upvote & 1 abuse flag per device per report - FR-12, FR-17)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_votes (
    report_id   BIGINT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    device_id   UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    vote_type   TEXT NOT NULL DEFAULT 'upvote' CHECK (vote_type IN ('upvote', 'abuse_flag', 'resolve')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (report_id, device_id, vote_type)
);

CREATE INDEX IF NOT EXISTS idx_report_votes_report ON report_votes (report_id, vote_type);

-- ---------------------------------------------------------------------------
-- View: active_reports (hides expired, resolved, and moderated reports)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW active_reports AS
SELECT
    r.id,
    r.stop_id,
    r.device_id,
    r.category,
    r.severity,
    r.note,
    r.upvote_count,
    r.abuse_flag_count,
    r.created_at,
    r.expires_at,
    r.resolve_count,
    r.resolved_at
FROM reports r
WHERE r.is_hidden = FALSE
  AND r.expires_at > NOW()
  AND r.resolved_at IS NULL;
