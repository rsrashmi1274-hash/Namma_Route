import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export interface LiveTrip {
  id: string;
  vehicle: 'car' | 'bike' | 'bus';
  from_name: string;
  to_name: string;
  x: number;
  y: number;
  progress: number;
  finished: boolean;
  updated_at: string;
}

const STALE_MS = 15000; // hide trips with no update for 15s

/**
 * Shares moving vehicle positions across all open app instances over Supabase Realtime.
 * Call `broadcast` from the trip simulator loop; other clients receive every move instantly.
 */
export function useLiveTrips(selfTripId: string) {
  const [trips, setTrips] = useState<LiveTrip[]>([]);
  const [connected, setConnected] = useState(false);
  const lastSelf = useRef(0);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    async function init() {
      const { data, error } = await supabase.from('vehicle_positions').select('*');
      if (!cancelled && !error && data) setTrips(data as LiveTrip[]);

      channel = supabase
        .channel('vehicle-positions-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'vehicle_positions' },
          (payload) => {
            setTrips((prev) => {
              let next: LiveTrip[];
              if (payload.eventType === 'DELETE') {
                next = prev.filter((t) => t.id !== (payload.old as { id?: string }).id);
              } else if (payload.new?.id) {
                const row = payload.new as unknown as LiveTrip;
                next = prev.filter((t) => t.id !== row.id);
                next.push(row);
              } else {
                next = prev;
              }
              return next;
            });
          },
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') setConnected(true);
        });
    }

    void init();

    const prune = setInterval(() => {
      setTrips((prev) => prev.filter((t) => t.id === selfTripId || Date.now() - new Date(t.updated_at).getTime() < STALE_MS));
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(prune);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [selfTripId]);

  // Throttled to ~4 updates/sec to stay well within realtime quotas
  const broadcast = useCallback(
    (trip: Omit<LiveTrip, 'id' | 'updated_at'>) => {
      const now = Date.now();
      if (now - lastSelf.current < 250) return;
      lastSelf.current = now;
      void supabase
        .from('vehicle_positions')
        .upsert({ ...trip, id: selfTripId, updated_at: new Date().toISOString() });
    },
    [selfTripId],
  );

  const clearSelf = useCallback(() => {
    void supabase.from('vehicle_positions').delete().eq('id', selfTripId);
  }, [selfTripId]);

  const others = trips.filter((t) => t.id !== selfTripId && !t.finished);

  return { others, connected, broadcast, clearSelf };
}
