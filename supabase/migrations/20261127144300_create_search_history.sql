/*
# Create search_history table for the Bangalore route finder

1. New Tables
- `search_history`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `source` (text, not null) - starting locality name
  - `destination` (text, not null) - destination locality name
  - `mode` (text, not null) - routing mode used: distance | offpeak | peak
  - `distance_km` (numeric, not null) - total route length found
  - `duration_min` (numeric, not null) - total estimated travel time found
  - `created_at` (timestamptz, default now())
2. Security
- Enable RLS on `search_history`.
- This is a single-tenant app with no sign-in, so policies target anon + authenticated.
- Grant SELECT, INSERT, DELETE to anon + authenticated (the app lists, saves and clears searches).
- USING (true) / WITH CHECK (true) are intentional here: search history is shared device-level data, not user-owned.
*/

CREATE TABLE IF NOT EXISTS search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  destination text NOT NULL,
  mode text NOT NULL,
  distance_km numeric NOT NULL,
  duration_min numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE search_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON search_history TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read search history" ON search_history;
CREATE POLICY "Anyone can read search history" ON search_history
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can save a search" ON search_history;
CREATE POLICY "Anyone can save a search" ON search_history
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete a search" ON search_history
;
CREATE POLICY "Anyone can delete a search" ON search_history
  FOR DELETE TO anon, authenticated USING (true);
