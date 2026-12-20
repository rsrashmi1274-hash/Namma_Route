import { useMemo, useState } from 'react';
import { Bike, Bus, Car } from 'lucide-react';
import { ALL_NODES, getNode } from '@/lib/router';
import { EDGES, type RouteResult, type Vehicle } from '@/lib/network';
import type { TripProgress } from '@/lib/useTripSimulator';
import type { LiveTrip } from '@/lib/useLiveTrips';
import type { TrafficStatus } from '@/lib/useLiveTraffic';
import { edgeKeyOf } from '@/lib/useLiveTraffic';

interface MapViewProps {
  route: RouteResult | null;
  sourceId: string | null;
  destId: string | null;
  onNodeClick: (id: string) => void;
  onEdgeClick: (edgeIndex: number) => void;
  trip: TripProgress;
  vehicle: Vehicle;
  conditions: Map<string, TrafficStatus>;
  otherTrips: LiveTrip[];
  userPos?: { x: number; y: number } | null;
  deviceTracking: boolean;
  deviceMoving: boolean;
}

const TRAFFIC_COLOR: Record<TrafficStatus, string> = {
  clear: '#d6d3cd',
  moderate: '#f59e0b',
  heavy: '#dc2626',
};

const VEHICLE_ICONS: Record<Vehicle, typeof Car> = { car: Car, bike: Bike, bus: Bus };
function VehicleGlyph({ vehicle, size }: { vehicle: Vehicle; size: number }) {
  const Icon = VEHICLE_ICONS[vehicle];
  return <Icon size={size} strokeWidth={2.25} />;
}

export default function MapView({
  route,
  sourceId,
  destId,
  onNodeClick,
  onEdgeClick,
  trip,
  vehicle,
  conditions,
  otherTrips,
  userPos,
  deviceTracking,
  deviceMoving,
}: MapViewProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const displayPath = trip.routePath ?? route?.path ?? null;

  const routeEdges = useMemo(() => {
    if (!displayPath) return new Set<string>();
    const set = new Set<string>();
    for (let i = 0; i < displayPath.length - 1; i++) {
      set.add(edgeKey(displayPath[i], displayPath[i + 1]));
    }
    return set;
  }, [displayPath]);

  const routeNodes = useMemo(() => new Set(displayPath ?? []), [displayPath]);

  const coveredRouteSegments = useMemo(() => {
    const segments = new Map<string, { x1: number; y1: number; x2: number; y2: number }>();
    if (!displayPath || (!trip.running && !trip.finished)) return segments;
    for (let i = 0; i < displayPath.length - 1; i++) {
      const fraction = i < trip.legIndex ? 1 : i === trip.legIndex ? trip.legFraction : 0;
      if (fraction <= 0) continue;
      const from = getNode(displayPath[i]);
      const to = getNode(displayPath[i + 1]);
      if (!from || !to) continue;
      segments.set(edgeKey(displayPath[i], displayPath[i + 1]), {
        x1: from.x,
        y1: from.y,
        x2: from.x + (to.x - from.x) * fraction,
        y2: from.y + (to.y - from.y) * fraction,
      });
    }
    return segments;
  }, [displayPath, trip.finished, trip.legFraction, trip.legIndex, trip.running]);

  // Position of your own moving vehicle
  const routeVehiclePos = useMemo(() => {
    if (!displayPath || !trip.running) return null;
    const path = displayPath;
    const i = Math.min(trip.legIndex, path.length - 2);
    const from = getNode(path[i]);
    const to = getNode(path[i + 1]);
    if (!from || !to) return null;
    const t = trip.legFraction;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }, [displayPath, trip]);
  const gpsVehiclePos = trip.running && deviceTracking && deviceMoving ? userPos : null;
  const showGpsVehicle = gpsVehiclePos != null;

  const parkedNode = route && !trip.running
    ? getNode(trip.finished ? destId ?? '' : sourceId ?? '')
    : undefined;
  const parkedVehiclePos = parkedNode ? { x: parkedNode.x, y: parkedNode.y } : null;
  const vehiclePos = routeVehiclePos ?? gpsVehiclePos ?? parkedVehiclePos;
  const displayVehicle = trip.running ? trip.vehicle : vehicle;

  function edgeKey(a: string, b: string) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-neutral-200 bg-[#f7f6f2]">
      <div
        className="absolute inset-0"
      >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
        {/* Lakes for flavour */}
        <ellipse cx="68" cy="72" rx="4" ry="2.5" fill="#dbeafe" />
        <ellipse cx="66" cy="58" rx="2.5" ry="1.8" fill="#dbeafe" />
        <ellipse cx="47" cy="20" rx="3" ry="1.6" fill="#dbeafe" />

        {/* All roads, colored by live traffic; click to cycle the status */}
        {EDGES.map((e, i) => {
          const na = getNode(e.a);
          const nb = getNode(e.b);
          if (!na || !nb) return null;
          const key = edgeKeyOf(e);
          const status = conditions.get(key) ?? 'clear';
          const onRoute = routeEdges.has(key);
          const live = status !== 'clear';
          const stroke = live ? TRAFFIC_COLOR[status] : onRoute ? '#2563eb' : TRAFFIC_COLOR.clear;
          const covered = coveredRouteSegments.get(key);
          return (
            <g key={i} className={live ? 'cursor-pointer' : undefined} onClick={() => onEdgeClick(i)}>
              {covered && (
                <line
                  x1={covered.x1}
                  y1={covered.y1}
                  x2={covered.x2}
                  y2={covered.y2}
                  stroke="#16a34a"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                />
              )}
              {onRoute && live && (
                <line
                  x1={na.x}
                  y1={na.y}
                  x2={nb.x}
                  y2={nb.y}
                  stroke="#2563eb"
                  strokeWidth={1.15}
                  strokeLinecap="round"
                />
              )}
              <line
                x1={na.x}
                y1={na.y}
                x2={nb.x}
                y2={nb.y}
                stroke={stroke}
                strokeWidth={onRoute ? (live ? 0.65 : 0.9) : live ? 0.7 : 0.45}
                strokeLinecap="round"
              >
                {status === 'heavy' && (
                  <animate
                    attributeName="stroke-opacity"
                    values="1;0.45;1"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                )}
              </line>
            </g>
          );
        })}

        {/* Nodes */}
        {ALL_NODES.map((n) => {
          const isSource = n.id === sourceId;
          const isDest = n.id === destId;
          const onRoute = routeNodes.has(n.id);
          const r = n.kind === 'major' ? 1.6 : n.kind === 'tech' ? 1.2 : 0.9;
          return (
            <g key={n.id}>
              {(isSource || isDest) && (
                <circle cx={n.x} cy={n.y} r={2.6} fill="#2563eb" opacity={0.15}>
                  <animate
                    attributeName="r"
                    values="2;3.2;2"
                    dur="2s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
              <circle
                cx={n.x}
                cy={n.y}
                r={r}
                fill={isSource ? '#2563eb' : isDest ? '#16a34a' : onRoute ? '#3b82f6' : n.kind === 'major' ? '#57534e' : '#78716c'}
                stroke="white"
                strokeWidth={0.3}
                className="cursor-pointer"
                onClick={() => onNodeClick(n.id)}
                onMouseEnter={() => setHovered(n.id)}
                onMouseLeave={() => setHovered(null)}
              />
              {(n.kind === 'major' || hovered === n.id || onRoute || isSource || isDest) && (
                <text
                  x={n.x}
                  y={n.y - r - 0.8}
                  fontSize={hovered === n.id ? 2 : 1.8}
                  textAnchor="middle"
                  fill={onRoute || isSource || isDest ? '#1d4ed8' : '#57534e'}
                  fontWeight={isSource || isDest ? 700 : 500}
                  className="pointer-events-none select-none"
                >
                  {n.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Your live GPS position */}
      {userPos && !showGpsVehicle && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${userPos.x}%`, top: `${userPos.y}%` }}
        >
          <div className="relative flex h-8 w-8 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-40" />
            <span className="relative h-3.5 w-3.5 rounded-full bg-green-500 ring-2 ring-white shadow" />
          </div>
          <span className="absolute left-1/2 top-full -translate-x-1/2 rounded-full bg-green-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
            YOU
          </span>
        </div>
      )}

      {/* Other people's live vehicles */}
      {otherTrips.map((t) => (
        <div
          key={t.id}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${t.x}%`, top: `${t.y}%` }}
        >
          <div className="relative flex h-6 w-6 items-center justify-center">
            <span className="relative flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] opacity-90 shadow ring-1 ring-neutral-300">
              <VehicleGlyph vehicle={t.vehicle} size={12} />
            </span>
          </div>
        </div>
      ))}

      {/* Your own moving vehicle */}
      {vehiclePos && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${vehiclePos.x}%`,
            top: `${vehiclePos.y}%`,
          }}
        >
          <div className="relative flex h-9 w-9 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-25" />
            {trip.running && trip.speedKmh > 0 && (
              <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-neutral-900 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                {Math.round(trip.speedKmh)} km/h
              </span>
            )}
            <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-white text-blue-700 shadow-md ring-2 ring-blue-500">
              <VehicleGlyph vehicle={displayVehicle} size={18} />
            </span>
          </div>
          {showGpsVehicle && (
            <span className="absolute left-1/2 top-full -translate-x-1/2 rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
              YOU
            </span>
          )}
        </div>
      )}

      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      >
        {ALL_NODES.filter((n) => n.id === sourceId || n.id === destId).map((n) => {
          const isSource = n.id === sourceId;
          const r = n.kind === 'major' ? 1.6 : n.kind === 'tech' ? 1.2 : 0.9;
          return (
            <g key={n.id}>
              <circle
                cx={n.x}
                cy={n.y}
                r={r}
                fill={isSource ? '#2563eb' : '#16a34a'}
                stroke="white"
                strokeWidth={0.3}
              />
              <text
                x={n.x}
                y={n.y - r - 0.8}
                fontSize={1.8}
                textAnchor="middle"
                fill="#1d4ed8"
                fontWeight={700}
                className="select-none"
              >
                {n.name}
              </text>
            </g>
          );
        })}
      </svg>
      </div>

      {route && (
        <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-neutral-700 shadow-sm backdrop-blur">
          <span className="inline-block h-2 w-2 rounded-full bg-blue-600" />
          Start
          <span className="mx-1 h-px w-4 bg-neutral-300" />
          <span className="inline-block h-2 w-2 rounded-full bg-green-600" />
          Destination
          <span className="mx-1 h-px w-4 bg-neutral-300" />
          <span className="inline-block h-0.5 w-4 rounded bg-blue-600" />
          Route
          {(trip.running || trip.finished) && (
            <>
              <span className="mx-1 h-px w-4 bg-neutral-300" />
              <span className="inline-block h-0.5 w-4 rounded bg-green-600" />
              Covered
            </>
          )}
          <span className="mx-1 h-px w-4 bg-neutral-300" />
          <span className="inline-block h-0.5 w-4 rounded bg-amber-500" />
          Slow
          <span className="ml-1 inline-block h-0.5 w-4 rounded bg-red-600" />
          Jammed
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-white/60 to-transparent" />
    </div>
  );
}
