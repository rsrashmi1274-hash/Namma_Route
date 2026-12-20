/*
# Live GPS trace dataset (real-time breadcrumb feed)

1. New Tables
- `gps_tracks`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `trip_id` (text, not null) - identifies which trip/device sent the ping
  - `vehicle` (text, not null) - car | bike | bus
  - `lat` (double precision, not null) - device latitude from GPS
  - `lng` (double precision, not null) - device longitude from GPS
  - `speed_kmh` (numeric, nullable) - device-reported speed
  - `created_at` (timestamptz, not null, default now())
2. Security
- Enable RLS; single-tenant no-sign-in app, so policies target anon + authenticated.
- Grant SELECT, INSERT (the feed is append-only).
3. Realtime
- Added to the `supabase_realtime` publication so every client receives new GPS
  pings the instant any device reports movement — this is the app's live dataset.
*/

CREATE TABLE IF NOT EXISTS gps_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id text NOT NULL,
  vehicle text NOT NULL CHECK (vehicle IN ('car', 'bike', 'bus')),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed_kmh numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE gps_tracks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON gps_tracks TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read GPS traces" ON gps_tracks;
CREATE POLICY "Anyone can read GPS traces" ON gps_tracks
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add GPS pings" ON gps_tracks;
CREATE POLICY "Anyone can add GPS pings" ON gps_tracks
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'gps_tracks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE gps_tracks;
  END IF;
END $$;
