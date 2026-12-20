import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { EDGES, type Edge } from './network';

export type TrafficStatus = 'clear' | 'moderate' | 'heavy';

export interface RoadCondition {
  edge_key: string;
  status: TrafficStatus;
  updated_at: string;
}

export function edgeKeyOf(e: Edge): string {
  return e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
}

// Extra time multiplier per live status, applied on top of the mode/vehicle estimate
export const TRAFFIC_PENALTY: Record<TrafficStatus, number> = {
  clear: 1,
  moderate: 1.6,
  heavy: 2.8,
};

/**
 * Live traffic conditions shared across every open app instance.
 * Seeds the table on first load, then streams changes over Supabase Realtime.
 */
export function useLiveTraffic() {
  const [conditions, setConditions] = useState<Map<string, TrafficStatus>>(new Map());
  const [connected, setConnected] = useState(false);
  const seeded = useRef(false);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    async function init() {
      // Seed one row per road segment so the whole network is controllable
      if (!seeded.current) {
        seeded.current = true;
        const rows = EDGES.map((e) => ({ edge_key: edgeKeyOf(e), status: 'clear' as const }));
        // Ignore conflicts — rows may already exist
        await supabase.from('road_conditions').upsert(rows, { onConflict: 'edge_key', ignoreDuplicates: true });
      }

      const { data, error } = await supabase.from('road_conditions').select('edge_key, status');
      if (!cancelled && !error && data) {
        const map = new Map<string, TrafficStatus>();
        for (const row of data as RoadCondition[]) map.set(row.edge_key, row.status);
        setConditions(map);
      }

      channel = supabase
        .channel('road-conditions-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'road_conditions' },
          (payload) => {
            setConditions((prev) => {
              const next = new Map(prev);
              if (payload.eventType === 'DELETE' && (payload.old as { edge_key?: string }).edge_key) {
                next.delete((payload.old as { edge_key: string }).edge_key);
              } else if ((payload.new as { edge_key?: string })?.edge_key) {
                const row = payload.new as unknown as RoadCondition;
                next.set(row.edge_key, row.status);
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

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  const setEdgeStatus = async (key: string, status: TrafficStatus) => {
    setConditions((prev) => new Map(prev).set(key, status));
    const { error } = await supabase
      .from('road_conditions')
      .upsert({ edge_key: key, status, updated_at: new Date().toISOString() });
    if (error) {
      // Upsert can fail without an UPDATE grant on an existing row — fall back to update
      await supabase.from('road_conditions').update({ status, updated_at: new Date().toISOString() }).eq('edge_key', key);
    }
  };

  const cycleEdgeStatus = (e: Edge) => {
    const key = edgeKeyOf(e);
    const current = conditions.get(key) ?? 'clear';
    const next: TrafficStatus = current === 'clear' ? 'moderate' : current === 'moderate' ? 'heavy' : 'clear';
    void setEdgeStatus(key, next);
  };

  return { conditions, connected, cycleEdgeStatus };
}
