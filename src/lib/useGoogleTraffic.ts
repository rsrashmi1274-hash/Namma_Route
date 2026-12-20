import { useCallback, useEffect, useRef, useState } from 'react';
import type { TrafficStatus } from './useLiveTraffic';

export type GoogleTrafficState = 'off' | 'no-key' | 'loading' | 'on' | 'error';

/**
 * Live traffic from Google Maps (Routes API) for the roads of the active route.
 * Ratios of traffic-time vs no-traffic-time map to the app's status scale:
 *   < 1.15 clear · 1.15–1.6 moderate · > 1.6 heavy
 */
export function useGoogleTraffic(
  roads: { id: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }[],
  enabled: boolean,
  apiKey: string | null,
  refreshMs = 60000,
) {
  const [state, setState] = useState<GoogleTrafficState>(apiKey ? 'loading' : 'no-key');
  const [statuses, setStatuses] = useState<Map<string, TrafficStatus>>(new Map());
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const roadsKey = JSON.stringify(roads);
  const inFlight = useRef(false);

  const fetchTraffic = useCallback(async () => {
    if (!enabled || !apiKey || inFlight.current) return;
    let parsed: { id: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }[];
    try {
      parsed = JSON.parse(roadsKey);
    } catch {
      return;
    }
    if (parsed.length === 0) {
      setState('on');
      return;
    }

    inFlight.current = true;
    setState((s) => (s === 'on' ? 'loading' : 'loading'));
    try {
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-traffic`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ roads: parsed, googleApiKey: apiKey }),
      });
      const body = await resp.json().catch(() => null);
      if (!resp.ok || !body?.results) {
        throw new Error(body?.error ?? `Request failed (${resp.status})`);
      }
      const next = new Map<string, TrafficStatus>();
      for (const r of body.results as { id: string; durationWithTrafficMin: number | null; durationBaseMin: number | null }[]) {
        if (r.durationWithTrafficMin == null || r.durationBaseMin == null || r.durationBaseMin <= 0) continue;
        const ratio = r.durationWithTrafficMin / r.durationBaseMin;
        next.set(
          r.id,
          ratio > 1.6 ? 'heavy' : ratio >= 1.15 ? 'moderate' : 'clear',
        );
      }
      setStatuses(next);
      setLastUpdated(Date.now());
      setState('on');
      setErrorMsg(null);
    } catch (err) {
      setState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch Google traffic');
    } finally {
      inFlight.current = false;
    }
  }, [enabled, apiKey, roadsKey]);

  useEffect(() => {
    setState(apiKey ? 'loading' : 'no-key');
    if (!enabled || !apiKey) return;
    void fetchTraffic();
    const t = setInterval(() => void fetchTraffic(), refreshMs);
    return () => clearInterval(t);
  }, [enabled, apiKey, fetchTraffic, refreshMs]);

  return { state, statuses, lastUpdated, errorMsg, refresh: fetchTraffic };
}
