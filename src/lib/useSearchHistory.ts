import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Mode } from './network';

export interface SearchRecord {
  id: string;
  source: string;
  destination: string;
  mode: Mode;
  distance_km: number;
  duration_min: number;
  created_at: string;
}

export function useSearchHistory() {
  const [history, setHistory] = useState<SearchRecord[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from('search_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(12);
    if (!error && data) setHistory(data as SearchRecord[]);
    setReady(true);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = useCallback(
    async (record: Omit<SearchRecord, 'id' | 'created_at'>) => {
      await supabase.from('search_history').insert(record);
      void refresh();
    },
    [refresh],
  );

  const clear = useCallback(async () => {
    await supabase.from('search_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    void refresh();
  }, [refresh]);

  return { history, ready, save, clear };
}
