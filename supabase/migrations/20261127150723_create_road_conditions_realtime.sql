/*
# Live road conditions table + Realtime streaming

1. New Tables
- `road_conditions`
  - `edge_key` (text, primary key) - identifier of a road segment, formatted "nodeA|nodeB" (sorted)
  - `status` (text, not null, default 'clear') - live congestion: clear | moderate | heavy
  - `updated_at` (timestamptz, not null, default now()) - last update time
2. Security
- Enable RLS on `road_conditions`.
- Single-tenant app with no sign-in: policies target anon + authenticated.
- Grant SELECT, INSERT, UPDATE to anon + authenticated (clients seed rows and push live updates).
- USING (true) / WITH CHECK (true) are intentional: shared live traffic data, not user-owned.
3. Realtime
- Add the table to the `supabase_realtime` publication so every client receives
  instant change notifications (postgres_changes) without polling.
*/

CREATE TABLE IF NOT EXISTS road_conditions (
  edge_key text PRIMARY KEY,
  status text NOT NULL DEFAULT 'clear' CHECK (status IN ('clear', 'moderate', 'heavy')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE road_conditions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON road_conditions TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read road conditions" ON road_conditions;
CREATE POLICY "Anyone can read road conditions" ON road_conditions
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can report road conditions" ON road_conditions;
CREATE POLICY "Anyone can report road conditions" ON road_conditions
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can refresh road conditions" ON road_conditions;
CREATE POLICY "Anyone can refresh road conditions" ON road_conditions
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'road_conditions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE road_conditions;
  END IF;
END $$;
