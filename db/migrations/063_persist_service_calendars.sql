-- Complete the existing scheduled-trip calendar interface. Legacy trips stay daily.
BEGIN;
DO $$
DECLARE
  trip_table text;
BEGIN
  FOREACH trip_table IN ARRAY ARRAY['route_trip_stops', 'route_trip_calls'] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS service_days smallint NOT NULL DEFAULT 127', trip_table);
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS valid_until date', trip_table);
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = trip_table::regclass AND conname = trip_table || '_calendar_check') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (service_days BETWEEN 0 AND 127 AND (valid_until IS NULL OR valid_until >= valid_from))', trip_table, trip_table || '_calendar_check');
    END IF;
  END LOOP;
END $$;
COMMIT;
