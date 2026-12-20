import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import type { Vehicle } from './network';

export interface GpsPing {
  id: string;
  trip_id: string;
  vehicle: Vehicle;
  lat: number;
  lng: number;
  speed_kmh: number | null;
  created_at: string;
}

const PING_MIN_INTERVAL_MS = 3000; // at most one row every 3s per device
const PING_MIN_MOVE_M = 5; // and only when displaced ≥ 5m

function distanceM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dx = (bLng - aLng) * Math.cos(((aLat + bLat) / 2) * (Math.PI / 180)) * 111320;
  const dy = (bLat - aLat) * 110540;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * The app's live dataset: every moving device streams GPS pings into `gps_tracks`,
 * and all clients receive them instantly via Supabase Realtime.
 */
export function useGpsDataset(selfTripId: string) {
  const [pings, setPings] = useState<GpsPing[]>([]);
  const [count, setCount] = useState(0);
  const lastSent = useRef<{ at: number; lat: number; lng: number } | null>(null);

  // Initial load + realtime subscription
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    async function init() {
      const { data } = await supabase
        .from('gps_tracks')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!cancelled && data) setPings(data as GpsPing[]);

      channel = supabase
        .channel('gps-tracks-live')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'gps_tracks' },
          (payload) => {
            const row = payload.new as unknown as GpsPing;
            if (!row?.id) return;
            setPings((prev) => [row, ...prev].slice(0, 50));
            setCount((c) => c + 1);
          },
        )
        .subscribe();
    }

    void init();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  // Record a ping when this device reports a new position
  const record = (lat: number, lng: number, speedKmh: number | null, vehicle: Vehicle) => {
    const now = Date.now();
    const last = lastSent.current;
    if (last && now - last.at < PING_MIN_INTERVAL_MS) return;
    if (last && distanceM(last.lat, last.lng, lat, lng) < PING_MIN_MOVE_M) return;
    lastSent.current = { at: now, lat, lng };

    void supabase.from('gps_tracks').insert({
      trip_id: selfTripId,
      vehicle,
      lat,
      lng,
      speed_kmh: speedKmh,
    });
  };

  return { pings, count, record };
}
