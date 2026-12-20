import { useCallback, useState } from 'react';
import { getNode } from './router';

export interface HomeLocation {
  lat: number;
  lng: number;
  nodeId: string;
  locality: string;
  houseName: string; // house/flat name or number, e.g. "Flat 302, Sri Sai Residency"
  landmark: string; // nearby landmark, e.g. "Opposite HSR Club"
}

const KEY = 'namma-route-home';

function load(): HomeLocation | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeLocation;
    if (!parsed?.nodeId || !getNode(parsed.nodeId)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * The user's saved home: house name/number, a nearby landmark and the GPS-pinned
 * locality. Persisted on this device; every visit can route "from home" in one tap.
 */
export function useHomeLocation() {
  const [home, setHome] = useState<HomeLocation | null>(load);

  const saveHome = useCallback((next: HomeLocation) => {
    setHome(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage unavailable (private mode) — home just won't persist
    }
  }, []);

  const setHomeFromFix = useCallback(
    (lat: number, lng: number, nodeId: string, houseName = '', landmark = '') => {
      saveHome({
        lat,
        lng,
        nodeId,
        locality: getNode(nodeId)?.name ?? nodeId,
        houseName,
        landmark,
      });
    },
    [saveHome],
  );

  const clearHome = useCallback(() => {
    setHome(null);
    try {
      localStorage.removeItem(KEY);
    } catch {
      // ignore
    }
  }, []);

  return { home, setHomeFromFix, saveHome, clearHome };
}
