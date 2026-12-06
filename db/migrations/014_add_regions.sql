-- Migration 014: Multi-region foundation (regions table + region_code on core entities)
-- Idempotent: safe to run multiple times on both fresh and existing databases.

BEGIN;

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

-- Add region_code columns idempotently
ALTER TABLE stops
    ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek';

ALTER TABLE routes
    ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek';

ALTER TABLE fares
    ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek';

ALTER TABLE data_sources
    ADD COLUMN IF NOT EXISTS region_code TEXT NOT NULL DEFAULT 'jabodetabek';

-- Add FK constraints to regions(code) idempotently (avoid duplicates even if created inline by schema.sql)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'stops'::regclass
          AND contype = 'f'
          AND confrelid = 'regions'::regclass
    ) THEN
        ALTER TABLE stops
            ADD CONSTRAINT stops_region_code_fkey
            FOREIGN KEY (region_code) REFERENCES regions(code);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'routes'::regclass
          AND contype = 'f'
          AND confrelid = 'regions'::regclass
    ) THEN
        ALTER TABLE routes
            ADD CONSTRAINT routes_region_code_fkey
            FOREIGN KEY (region_code) REFERENCES regions(code);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'fares'::regclass
          AND contype = 'f'
          AND confrelid = 'regions'::regclass
    ) THEN
        ALTER TABLE fares
            ADD CONSTRAINT fares_region_code_fkey
            FOREIGN KEY (region_code) REFERENCES regions(code);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'data_sources'::regclass
          AND contype = 'f'
          AND confrelid = 'regions'::regclass
    ) THEN
        ALTER TABLE data_sources
            ADD CONSTRAINT data_sources_region_code_fkey
            FOREIGN KEY (region_code) REFERENCES regions(code);
    END IF;
END $$;

-- Region-scoped composite indexes
CREATE INDEX IF NOT EXISTS idx_stops_region_mode ON stops (region_code, mode);
CREATE INDEX IF NOT EXISTS idx_routes_region_mode ON routes (region_code, mode);
CREATE INDEX IF NOT EXISTS idx_fares_region_mode ON fares (region_code, mode);
CREATE INDEX IF NOT EXISTS idx_data_sources_region_mode ON data_sources (region_code, mode, code);

COMMIT;
