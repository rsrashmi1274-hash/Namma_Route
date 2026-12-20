import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bike,
  Bus,
  Car,
  CheckCircle2,
  Gauge,
  History,
  Home,
  KeyRound,
  Loader2,
  LocateFixed,
  Navigation2,
  Pencil,
  PauseCircle,
  Play,
  RadioTower,
  RotateCcw,
  Route as RouteIcon,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import MapView from '@/components/MapView';
import LocationPicker from '@/components/LocationPicker';
import HomeEditor from '@/components/HomeEditor';
import { findAlternativeRoutes, getNode } from '@/lib/router';
import { EDGES, VEHICLES, VEHICLE_ORDER, type Mode, type RouteResult, type Vehicle } from '@/lib/network';
import { formatDistance, formatDuration, timeAgo } from '@/lib/utils';
import { useSearchHistory } from '@/lib/useSearchHistory';
import { useTripSimulator } from '@/lib/useTripSimulator';
import { useLiveTraffic } from '@/lib/useLiveTraffic';
import { useLiveTrips } from '@/lib/useLiveTrips';
import { useDeviceGps } from '@/lib/useDeviceGps';
import { useGpsDataset } from '@/lib/useGpsDataset';
import { useHomeLocation } from '@/lib/useHomeLocation';
import { useGoogleTraffic } from '@/lib/useGoogleTraffic';
import type { TrafficStatus } from '@/lib/useLiveTraffic';
import { latLngToXY, nearestNode, NODE_COORDS } from '@/lib/coords';
import { routeSegments } from '@/lib/router';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';

const MODES: { id: Mode; label: string; sub: string; icon: typeof Zap }[] = [
  { id: 'distance', label: 'Shortest', sub: 'min distance · live traffic', icon: RouteIcon },
  { id: 'offpeak', label: 'Off-peak', sub: 'fastest · free flow', icon: Zap },
  { id: 'peak', label: 'Peak hour', sub: 'fastest · traffic', icon: TrendingUp },
];

const PEAK_HINT =
  'Peak-hour estimates apply per-road congestion factors (Silk Board & ORR are weighted heaviest).';

const VEHICLE_ICONS: Record<Vehicle, typeof Car> = { car: Car, bike: Bike, bus: Bus };

export default function App() {
  const [sourceId, setSourceId] = useState('majestic');
  const [destId, setDestId] = useState('whitefield');
  const [mode, setMode] = useState<Mode>('peak');
  const [vehicle, setVehicle] = useState<Vehicle>('car');
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [selfTripId] = useState(() => crypto.randomUUID());
  const [editingHome, setEditingHome] = useState(false);
  const [googleKey, setGoogleKey] = useState<string | null>(() => localStorage.getItem('namma-route-gkey'));
  const [editingKey, setEditingKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [routesVersion, setRoutesVersion] = useState(0);

  const { history, save, clear, ready } = useSearchHistory();
  const { conditions, connected: trafficLive, cycleEdgeStatus } = useLiveTraffic();
  const { others, connected: tripsLive, broadcast, clearSelf } = useLiveTrips(selfTripId);
  const gps = useDeviceGps();
  const { pings, count: pingCount, record: recordPing } = useGpsDataset(selfTripId);
  const { home, setHomeFromFix, saveHome, clearHome } = useHomeLocation();

  // Map position of the user's live GPS fix (for the "You" marker)
  const userMapPos = gps.position ? latLngToXY(gps.position.lat, gps.position.lng) : null;
  const nearest = gps.position ? nearestNode(gps.position.lat, gps.position.lng) : null;

  // Feed each confirmed GPS fix into the shared live dataset
  const lastRecordedRef = useRef<number | null>(null);
  if (gps.position && gps.moving) {
    const ts = gps.position.timestamp;
    if (lastRecordedRef.current !== ts) {
      lastRecordedRef.current = ts;
      recordPing(gps.position.lat, gps.position.lng, gps.position.speedKmh, vehicle);
    }
  }

  // Google traffic results are read through a ref so hook order never matters:
  // routes/segments below can safely consult the latest Google statuses.
  const googleStatusesRef = useRef<Map<string, TrafficStatus>>(new Map());
  const conditionsRef = useRef(conditions);
  conditionsRef.current = conditions;

  const statusOf = useCallback(
    (key: string) => googleStatusesRef.current.get(key) ?? conditionsRef.current.get(key),
    [],
  );

  const routes = useMemo(
    () =>
      sourceId && destId && sourceId !== destId
        ? findAlternativeRoutes(sourceId, destId, mode, vehicle, statusOf, 2)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceId, destId, mode, vehicle, conditions, routesVersion],
  );

  const active: RouteResult | undefined = routes[selectedRouteIdx] ?? routes[0];

  // Ask Google Maps for live, traffic-aware times on this route's roads
  const googleRoads = useMemo(() => {
    if (!active) return [];
    const out: { id: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }[] = [];
    for (let i = 0; i < active.path.length - 1; i++) {
      const a = getNode(active.path[i]);
      const b = getNode(active.path[i + 1]);
      const ca = a ? NODE_COORDS[a.id] : undefined;
      const cb = b ? NODE_COORDS[b.id] : undefined;
      if (!ca || !cb) continue;
      out.push({
        id: active.path[i] < active.path[i + 1] ? `${active.path[i]}|${active.path[i + 1]}` : `${active.path[i + 1]}|${active.path[i]}`,
        from: ca,
        to: cb,
      });
    }
    return out;
  }, [active]);

  const google = useGoogleTraffic(googleRoads, true, googleKey, 60000);
  googleStatusesRef.current = google.statuses;
  const mapConditions = useMemo(() => {
    const merged = new Map(conditions);
    for (const [edgeKey, status] of google.statuses) merged.set(edgeKey, status);
    return merged;
  }, [conditions, google.statuses]);

  // Routes recompute when Google's live statuses arrive or change
  const googleSig = [...google.statuses.entries()].map(([k, v]) => `${k}:${v}`).join(',');
  useEffect(() => {
    setRoutesVersion((v) => v + 1);
  }, [googleSig]);

  // Mirror Google congestion into the shared Supabase dataset so the live
  // overlay and other open app instances receive the same real-time statuses.
  useEffect(() => {
    if (google.statuses.size === 0) return;
    const rows = [...google.statuses.entries()].map(([edge_key, status]) => ({
      edge_key,
      status,
      updated_at: new Date().toISOString(),
    }));
    void supabase
      .from('road_conditions')
      .upsert(rows, { onConflict: 'edge_key' })
      .then(({ error }) => {
        if (error) console.warn('Could not publish Google traffic to the live dataset:', error.message);
      });
  }, [googleSig]);

  // Per-road traffic breakdown for the active route
  const segments = useMemo(
    () => (active ? routeSegments(active.path, mode, vehicle, statusOf) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, mode, vehicle, conditions],
  );
  const heavyCount = segments.filter((s) => s.status === 'heavy').length;
  const moderateCount = segments.filter((s) => s.status === 'moderate').length;

  const { progress, start: startTrip, reset: resetTrip } = useTripSimulator(
    active?.path ?? null,
    mode,
    vehicle,
    gps.moving,
    gps.distanceKm,
    gps.position?.speedKmh ?? 0,
    (pos) => {
      broadcast({
        vehicle,
        from_name: getNode(sourceId)?.name ?? sourceId,
        to_name: getNode(destId)?.name ?? destId,
        x: pos.x,
        y: pos.y,
        progress: pos.progress,
        finished: pos.finished,
      });
      if (pos.finished) setTimeout(() => clearSelf(), 3000);
    },
  );

  function handleEdgeClick(edgeIndex: number) {
    cycleEdgeStatus(EDGES[edgeIndex]);
  }

  function pickNodeFromMap(id: string) {
    if (!sourceId || sourceId === id) {
      setSourceId(id);
    } else if (!destId || destId === id) {
      setDestId(id);
    } else {
      setDestId(id);
    }
  }

  async function saveSearch() {
    if (!active) return;
    setSaving(true);
    await save({
      source: getNode(sourceId)?.name ?? sourceId,
      destination: getNode(destId)?.name ?? destId,
      mode,
      distance_km: active.distanceKm,
      duration_min: active.durationMin,
    });
    setSaving(false);
  }

  function swap() {
    setSourceId(destId);
    setDestId(sourceId);
    setSelectedRouteIdx(0);
  }

  function startNavigation() {
    resetTrip();
    startTrip();
    if (gps.state !== 'watching') gps.start();
  }

  const srcName = getNode(sourceId)?.name ?? '';
  const dstName = getNode(destId)?.name ?? '';

  return (
    <div className="flex h-screen flex-col bg-[#fafaf8] text-neutral-900">
      {/* Header */}
      <header className="z-20 flex items-center justify-between border-b border-neutral-200 bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 shadow-sm">
            <RouteIcon className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-[15px] font-bold leading-tight">Namma Route</h1>
            <p className="text-[11px] text-neutral-500">Smart route finder for Bengaluru · Dijkstra</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div
            className={cn(
              'flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium',
              trafficLive && tripsLive ? 'bg-green-50 text-green-700' : 'bg-neutral-100 text-neutral-500',
            )}
            title={trafficLive && tripsLive ? 'Streaming live traffic and trips' : 'Connecting to live feed…'}
          >
            <span className="relative flex h-2 w-2">
              {trafficLive && tripsLive && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
              )}
              <span
                className={cn(
                  'relative inline-flex h-2 w-2 rounded-full',
                  trafficLive && tripsLive ? 'bg-green-500' : 'bg-neutral-400',
                )}
              />
            </span>
            {trafficLive && tripsLive ? `LIVE · ${others.length + (progress.running ? 1 : 0)} vehicle${others.length + (progress.running ? 1 : 0) === 1 ? '' : 's'} on map` : 'Connecting…'}
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 sm:flex">
            {routes.length > 0 ? `${routes.length} route${routes.length > 1 ? 's' : ''}` : 'Ready'}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-b border-neutral-200 bg-white p-5 lg:w-[400px] lg:border-b-0 lg:border-r">
          {/* Pickers */}
          <div className="relative space-y-3">
            <LocationPicker
              label="From"
              icon="from"
              value={sourceId}
              onChange={(v) => { setSourceId(v); setSelectedRouteIdx(0); }}
            />
            <button
              type="button"
              onClick={swap}
              title="Swap"
              className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-neutral-200 bg-white p-2 text-neutral-500 shadow-sm transition hover:border-blue-300 hover:text-blue-600"
              style={{ marginTop: '-18px' }}
            >
              <ArrowUpDown size={14} />
            </button>
            <LocationPicker
              label="To"
              icon="to"
              value={destId}
              onChange={(v) => { setDestId(v); setSelectedRouteIdx(0); }}
            />
          </div>

          {/* Home + quick actions */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              <Home size={12} /> Home
            </p>
            {home ? (
              <>
                <button
                  type="button"
                  onClick={() => { setSourceId(home.nodeId); setSelectedRouteIdx(0); }}
                  className="mt-2.5 flex w-full items-center gap-2.5 rounded-xl border border-neutral-200 px-3.5 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                >
                  <Home size={15} className="shrink-0 text-blue-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-neutral-900">
                      {home.houseName || 'Start from home'}
                    </span>
                    <span className="block truncate text-[11px] text-neutral-500">
                      {home.landmark ? `${home.landmark} · ` : ''}{home.locality}
                    </span>
                  </span>
                  <Play size={13} className="shrink-0 text-blue-600" />
                </button>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => gps.position && setHomeFromFix(gps.position.lat, gps.position.lng, nearestNode(gps.position.lat, gps.position.lng)!.id, home.houseName, home.landmark)}
                    disabled={!gps.position}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 px-2 py-1.5 text-[11px] font-semibold text-neutral-600 transition hover:bg-neutral-50 disabled:opacity-40"
                    title={gps.position ? 'Move the home pin to where you are now' : 'Start location tracking to update the pin'}
                  >
                    <LocateFixed size={11} /> Update pin
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingHome(true)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 transition hover:border-blue-200 hover:text-blue-600"
                  >
                    <Pencil size={11} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={clearHome}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 transition hover:border-red-200 hover:text-red-600"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-[11px] text-neutral-400">
                  Save your home — house name, landmark and location — to start every route from it in one tap.
                </p>
                <button
                  type="button"
                  onClick={() => setEditingHome(true)}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
                >
                  <Home size={15} /> Set up my home
                </button>
              </>
            )}
          </div>

          {/* Vehicle selector */}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">Vehicle</p>
            <div className="grid grid-cols-3 gap-2">
              {VEHICLE_ORDER.map((v) => {
                const Icon = VEHICLE_ICONS[v];
                const selected = vehicle === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => { setVehicle(v); setSelectedRouteIdx(0); }}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 transition-all',
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50',
                    )}
                  >
                    <Icon size={16} />
                    <span className="text-xs font-semibold">{VEHICLES[v].label}</span>
                    <span className="text-[10px] leading-tight text-neutral-400">{VEHICLES[v].peak}–{VEHICLES[v].offpeak} km/h</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode selector */}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">Optimise for</p>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((m) => {
                const Icon = m.icon;
                const selected = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { setMode(m.id); setSelectedRouteIdx(0); }}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-all',
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50',
                    )}
                  >
                    <Icon size={16} />
                    <span className="text-xs font-semibold">{m.label}</span>
                    <span className="text-[10px] leading-tight text-neutral-400">{m.sub}</span>
                  </button>
                );
              })}
            </div>
            {mode === 'peak' && (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-amber-700">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                {PEAK_HINT}
              </p>
            )}
          </div>

          {/* Google Maps live traffic */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                <KeyRound size={12} /> Google live traffic
              </p>
              {google.state === 'on' && (
                <span className="flex items-center gap-1.5 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
                  </span>
                  GOOGLE LIVE
                </span>
              )}
              {google.state === 'loading' && (
                <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                  <Loader2 size={10} className="animate-spin" /> FETCHING
                </span>
              )}
              {google.state === 'no-key' && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
                  KEY NEEDED
                </span>
              )}
              {google.state === 'error' && (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                  ERROR
                </span>
              )}
            </div>

            {google.state === 'on' ? (
              <p className="mt-2 text-[11px] leading-snug text-neutral-500">
                Real-time congestion from Google Maps on {googleRoads.length} roads of your route
                {google.lastUpdated ? ` · updated ${timeAgo(new Date(google.lastUpdated).toISOString())}` : ''}.
                Slow and jammed roads are re-routed automatically.
              </p>
            ) : (
              <>
                <p className="mt-1.5 text-[11px] leading-snug text-neutral-400">
                  {google.state === 'error'
                    ? google.errorMsg ?? 'Google request failed.'
                    : 'Paste a Google Maps API key (Routes API enabled) to overlay real-time Google congestion on your route. The key is stored only on this device and used via a secure proxy.'}
                </p>
                {editingKey ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      autoFocus
                      value={keyDraft}
                      onChange={(e) => setKeyDraft(e.target.value)}
                      placeholder="AIza…"
                      className="min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const k = keyDraft.trim();
                        if (k) {
                          setGoogleKey(k);
                          localStorage.setItem('namma-route-gkey', k);
                        }
                        setKeyDraft('');
                        setEditingKey(false);
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingKey(true)}
                    className="mt-2.5 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
                  >
                    {googleKey ? 'Replace key' : 'Add Google Maps key'}
                  </button>
                )}
                {googleKey && google.state !== 'loading' && (
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleKey(null);
                      localStorage.removeItem('namma-route-gkey');
                    }}
                    className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-[11px] font-semibold text-neutral-500 transition hover:border-red-200 hover:text-red-600"
                  >
                    Remove key and use manual traffic
                  </button>
                )}
              </>
            )}
          </div>

          {/* Results */}
          {active ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-neutral-200 bg-gradient-to-b from-blue-50/60 to-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Best route</p>
                  <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {MODES.find((m) => m.id === mode)?.label}
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight">
                  {formatDuration(active.durationMin)}
                  <span className="ml-2 text-sm font-medium text-neutral-500">{formatDistance(active.distanceKm)}</span>
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  via {active.path.slice(1, -1).length} localities · {active.path.length} stops
                </p>

                {/* Traffic indication strip */}
                {segments.length > 0 && (
                  <div className="mt-3">
                    <div className="flex h-2 gap-px overflow-hidden rounded-full">
                      {segments.map((s, i) => (
                        <span
                          key={i}
                          title={`${s.fromName} → ${s.toName}: ${s.status === 'clear' ? 'clear' : s.status === 'moderate' ? 'slow' : 'jammed'}`}
                          style={{
                            flexGrow: Math.max(s.km, 0.1),
                            backgroundColor: s.status === 'clear' ? '#22c55e' : s.status === 'moderate' ? '#f59e0b' : '#dc2626',
                          }}
                        />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-neutral-500">
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-green-500" /> {segments.length - heavyCount - moderateCount} clear</span>
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> {moderateCount} slow</span>
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-600" /> {heavyCount} jammed</span>
                    </div>
                    {(heavyCount > 0 || moderateCount > 0) && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                        <AlertTriangle size={11} className="shrink-0" />
                        Live traffic on your route — tap a red road on the map to clear it
                      </p>
                    )}
                  </div>
                )}
              </div>

              {routes.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Alternatives</p>
                  {routes.map((r, i) => (
                    <button
                      key={r.path.join('>')}
                      type="button"
                      onClick={() => setSelectedRouteIdx(i)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all',
                        i === selectedRouteIdx
                          ? 'border-blue-500 bg-blue-50/50'
                          : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50',
                      )}
                    >
                      <div className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                        i === selectedRouteIdx ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-neutral-500',
                      )}>
                        {i + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-neutral-800">
                          {getNode(r.path[1])?.name} → {getNode(r.path[r.path.length - 2])?.name}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {formatDuration(r.durationMin)} · {formatDistance(r.distanceKm)}
                        </p>
                      </div>
                      {i === 0 && (
                        <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700">
                          BEST
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* GPS tracking + live dataset */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    <LocateFixed size={12} /> Device tracking
                  </p>
                  {gps.state === 'watching' && (
                    <span className="flex items-center gap-1.5 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
                      </span>
                      {gps.moving ? 'DEVICE MOVING' : 'STATIONARY'}
                    </span>
                  )}
                </div>

                {gps.state === 'watching' ? (
                  <>
                    {gps.position && (
                      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">Latitude</p>
                          <p className="text-sm font-bold text-neutral-900">{gps.position.lat.toFixed(4)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">Longitude</p>
                          <p className="text-sm font-bold text-neutral-900">{gps.position.lng.toFixed(4)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">GPS speed</p>
                          <p className="text-sm font-bold text-neutral-900">{gps.position.speedKmh.toFixed(0)} km/h</p>
                        </div>
                      </div>
                    )}
                    {nearest && (
                      <p className="mt-2 text-center text-[11px] text-neutral-500">
                        Nearest locality:{' '}
                        <button
                          type="button"
                          className="font-semibold text-blue-700 underline-offset-2 hover:underline"
                          onClick={() => { setSourceId(nearest.id); setSelectedRouteIdx(0); }}
                        >
                          {getNode(nearest.id)?.name}
                        </button>{' '}
                        ({(nearest.distanceM / 1000).toFixed(1)} km away)
                      </p>
                    )}
                    <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
                      <RadioTower size={11} className="text-blue-600" />
                      {pingCount} live pings streamed to the dataset · {pings.length} in feed
                    </p>
                    <button
                      type="button"
                      onClick={gps.stop}
                      className="mt-3 w-full rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
                    >
                      Stop tracking
                    </button>
                  </>
                ) : (
                  <>
                    {gps.error && (
                      <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{gps.error}</p>
                    )}
                    <p className="mt-2 text-center text-xs text-neutral-400">
                      Start navigation to track your device. The vehicle moves when GPS detects movement.
                    </p>
                    <button
                      type="button"
                      onClick={gps.start}
                      disabled={gps.state === 'unsupported'}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
                    >
                      <Navigation2 size={15} />
                      Track my location
                    </button>
                  </>
                )}

                {pings.length > 0 && (
                  <div className="mt-3 border-t border-neutral-100 pt-3">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                      Live GPS feed (all devices)
                    </p>
                    <ul className="max-h-28 space-y-1 overflow-y-auto">
                      {pings.slice(0, 8).map((p) => (
                        <li key={p.id} className="flex items-center justify-between text-[11px] text-neutral-600">
                          <span className="flex items-center gap-1.5">
                            <span className={cn('inline-block h-1.5 w-1.5 rounded-full', p.trip_id === selfTripId ? 'bg-blue-600' : 'bg-neutral-300')} />
                            {p.lat.toFixed(3)}, {p.lng.toFixed(3)}
                          </span>
                          <span className="text-neutral-400">
                            {p.speed_kmh != null ? `${Number(p.speed_kmh).toFixed(0)} km/h` : '—'} · {timeAgo(p.created_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Turn-by-turn list */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">STOP BY STOP</p>
                <ol className="max-h-56 space-y-0 overflow-y-auto pr-1">
                  {active.path.map((id, i) => {
                    const n = getNode(id);
                    if (!n) return null;
                    return (
                      <li key={id} className="relative flex gap-3 pb-3 last:pb-0">
                        {i < active.path.length - 1 && (
                          <span className="absolute left-[7px] top-4 h-full w-0.5 bg-blue-100" />
                        )}
                        <span
                          className={cn(
                            'relative z-10 mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                            i === 0
                              ? 'border-blue-600 bg-blue-600'
                              : i === active.path.length - 1
                                ? 'border-green-600 bg-green-600'
                                : 'border-blue-300 bg-white',
                          )}
                        />
                        <span className={cn('text-sm leading-snug', i === 0 || i === active.path.length - 1 ? 'font-semibold text-neutral-900' : 'text-neutral-600')}>
                          {n.name}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Trip simulation */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Live trip</p>
                  {progress.running && gps.moving && (
                    <span className="flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blue-500" />
                      </span>
                      MOVING
                    </span>
                  )}
                  {progress.running && !gps.moving && (
                    <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      <PauseCircle size={11} /> WAITING FOR MOVEMENT
                    </span>
                  )}
                  {progress.finished && !progress.running && (
                    <span className="flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700">
                      <CheckCircle2 size={11} /> ARRIVED
                    </span>
                  )}
                </div>

                {progress.running || progress.finished ? (
                  <>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-150 ease-linear"
                        style={{ width: `${Math.min(100, progress.routeProgress * 100)}%` }}
                      />
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">Speed</p>
                        <p className="text-sm font-bold text-neutral-900">{progress.speedKmh} km/h</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">Elapsed</p>
                        <p className="text-sm font-bold text-neutral-900">{Math.floor(progress.elapsedMin)}m</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">ETA</p>
                        <p className="text-sm font-bold text-neutral-900">{Math.ceil(progress.etaMin)}m</p>
                      </div>
                    </div>
                    <p className="mt-2 text-center text-xs text-neutral-600">
                      {progress.finished ? (
                        <span className="font-semibold text-green-700">Arrived at {getNode(active.path[active.path.length - 1])?.name}</span>
                      ) : (
                        <>
                          {VEHICLES[progress.vehicle].label} heading to <span className="font-semibold text-blue-700">{progress.nextStop}</span>
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-center text-xs text-neutral-400">
                    The {VEHICLES[vehicle].label.toLowerCase()} moves only when your device moves — track your location to drive it.
                  </p>
                )}

                <div className="mt-3 flex gap-2">
                  {!progress.running ? (
                    <button
                      type="button"
                      onClick={startNavigation}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      <Navigation2 size={15} />
                      {progress.finished ? 'Restart navigation' : 'Start navigation'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resetTrip}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
                    >
                      <RotateCcw size={15} /> Stop & reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={saveSearch}
                    disabled={saving}
                    className="flex items-center justify-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-60"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <History size={15} />}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-300 p-4 text-center text-sm text-neutral-500">
              Pick two different localities to compute a route.
            </div>
          )}

          {/* History */}
          <div className="mt-auto pt-2">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                <History size={12} /> Recent searches
              </p>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={clear}
                  className="flex items-center gap-1 text-[11px] text-neutral-400 transition hover:text-red-600"
                >
                  <Trash2 size={11} /> Clear
                </button>
              )}
            </div>
            {!ready ? (
              <p className="flex items-center gap-2 text-xs text-neutral-400">
                <Loader2 size={12} className="animate-spin" /> Loading…
              </p>
            ) : history.length === 0 ? (
              <p className="text-xs text-neutral-400">Nothing yet — your saved searches appear here.</p>
            ) : (
              <ul className="space-y-1.5">
                {history.slice(0, 5).map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => {
                        const s = getNode(h.source);
                        const d = getNode(h.destination);
                        if (s) setSourceId(s.id);
                        if (d) setDestId(d.id);
                        setSelectedRouteIdx(0);
                      }}
                      className="w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-neutral-50"
                    >
                      <p className="truncate text-xs font-medium text-neutral-700">
                        {h.source} → {h.destination}
                      </p>
                      <p className="text-[10px] text-neutral-400">
                        {formatDuration(h.duration_min)} · {formatDistance(h.distance_km)} · {timeAgo(h.created_at)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Map */}
        <main className="relative min-h-[45vh] flex-1 p-3 lg:min-h-0 lg:p-4">
          <MapView
            route={active ?? null}
            sourceId={sourceId}
            destId={destId}
            onNodeClick={pickNodeFromMap}
            onEdgeClick={handleEdgeClick}
            trip={progress}
            vehicle={vehicle}
            conditions={mapConditions}
            otherTrips={others}
            userPos={userMapPos}
            deviceTracking={gps.state === 'watching'}
            deviceMoving={gps.moving}
          />
          {active && (
            <div className="pointer-events-none absolute right-6 top-6 rounded-xl bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:right-7 lg:top-7">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                <Gauge size={11} /> Trip summary
              </p>
              <p className="mt-1 text-lg font-bold leading-tight">
                {formatDistance(active.distanceKm)} · {formatDuration(active.durationMin)}
              </p>
              <p className="text-[11px] text-neutral-500">
                {srcName} → {dstName}
              </p>
            </div>
          )}
        </main>
      </div>

      <HomeEditor
        open={editingHome}
        existing={home}
        onClose={() => setEditingHome(false)}
        onSave={saveHome}
      />
    </div>
  );
}
