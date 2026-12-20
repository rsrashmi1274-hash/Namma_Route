/*
# Live vehicle positions table + Realtime streaming

1. New Tables
- `vehicle_positions`
  - `id` (text, primary key) - client-generated trip id (uuid)
  - `vehicle` (text, not null) - car | bike | bus
  - `from_name` (text, not null) - trip start locality
  - `to_name` (text, not null) - trip destination locality
  - `x` (numeric, not null) - current map X (0-100)
  - `y` (numeric, not null) - current map Y (0-100)
  - `progress` (numeric, not null) - 0..1 along the route
  - `finished` (boolean, not null, default false)
  - `updated_at` (timestamptz, not null, default now())
2. Security
- Enable RLS; policies target anon + authenticated (single-tenant, no sign-in).
- Grant SELECT, INSERT, UPDATE, DELETE so clients broadcast their trips and clean up afterwards.
3. Realtime
- Added to the `supabase_realtime` publication so viewers see every active trip move live.
*/

CREATE TABLE IF NOT EXISTS vehicle_positions (
  id text PRIMARY KEY,
  vehicle text NOT NULL CHECK (vehicle IN ('car', 'bike', 'bus')),
  from_name text NOT NULL,
  to_name text NOT NULL,
  x numeric NOT NULL,
  y numeric NOT NULL,
  progress numeric NOT NULL,
  finished boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE vehicle_positions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_positions TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read vehicle positions" ON vehicle_positions;
CREATE POLICY "Anyone can read vehicle positions" ON vehicle_positions
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can broadcast a trip" ON vehicle_positions;
CREATE POLICY "Anyone can broadcast a trip" ON vehicle_positions
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update their trip" ON vehicle_positions;
CREATE POLICY "Anyone can update their trip" ON vehicle_positions
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove their trip" ON vehicle_positions;
CREATE POLICY "Anyone can remove their trip" ON vehicle_positions
  FOR DELETE TO anon, authenticated USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'vehicle_positions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE vehicle_positions;
  END IF;
END $$;
