import { EDGES, NODES, VEHICLES, type Edge, type Mode, type Node, type RouteResult, type Vehicle } from './network';
import { TRAFFIC_PENALTY, type TrafficStatus } from './useLiveTraffic';

const nodeById = new Map<string, Node>(NODES.map((n) => [n.id, n]));

// Adjacency list: nodeId -> [{ neighbourId, edge }]
const adjacency = new Map<string, { to: string; edge: Edge }[]>();
for (const edge of EDGES) {
  if (!adjacency.has(edge.a)) adjacency.set(edge.a, []);
  if (!adjacency.has(edge.b)) adjacency.set(edge.b, []);
  adjacency.get(edge.a)!.push({ to: edge.b, edge });
  adjacency.get(edge.b)!.push({ to: edge.a, edge });
}

/** Cost of traversing an edge, in the unit Dijkstra minimises for the given mode. */
function edgeCost(
  edge: Edge,
  mode: Mode,
  vehicle: Vehicle,
  liveStatus: TrafficStatus | undefined,
): number {
  if (mode === 'distance') {
    const liveFactor = liveStatus ? TRAFFIC_PENALTY[liveStatus] : 1;
    return edge.baseKm * liveFactor;
  }
  return edgeTravelMinutes(edge, mode, vehicle, liveStatus);
}

function edgeTravelMinutes(
  edge: Edge,
  mode: Mode,
  vehicle: Vehicle,
  liveStatus: TrafficStatus | undefined,
): number {
  const spec = VEHICLES[vehicle];
  const speed =
    mode === 'peak' ? spec.peak : mode === 'offpeak' ? spec.offpeak : spec.cityAvg;
  const minutes = (edge.baseKm / speed) * 60;
  const peakFactor = mode === 'peak' ? Math.pow(edge.trafficFactor, spec.congestionResist) : 1;
  const liveFactor = liveStatus ? TRAFFIC_PENALTY[liveStatus] : 1;
  return minutes * peakFactor * liveFactor;
}

export function routeDuration(
  path: string[],
  mode: Mode,
  vehicle: Vehicle,
  statusOf?: (edgeKey: string) => TrafficStatus | undefined,
): { distanceKm: number; durationMin: number } {
  let distanceKm = 0;
  let durationMin = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const link = adjacency.get(path[i])!.find((e) => e.to === path[i + 1]);
    if (link) {
      distanceKm += link.edge.baseKm;
      durationMin += edgeTravelMinutes(link.edge, mode, vehicle, statusOf?.(keyOf(link.edge)));
    }
  }
  return { distanceKm, durationMin };
}

/**
 * Dijkstra's shortest path over Bangalore's road graph.
 * The priority queue is a binary min-heap, keeping the classic O((V+E) log V) behaviour.
 */
export function findRoute(
  sourceId: string,
  destId: string,
  mode: Mode,
  vehicle: Vehicle,
  statusOf?: (edgeKey: string) => TrafficStatus | undefined,
): RouteResult | null {
  if (sourceId === destId) return null;

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  dist.set(sourceId, 0);

  // Min-heap of [cost, nodeId]
  const heap: [number, string][] = [[0, sourceId]];

  function push(item: [number, string]) {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  }

  function pop(): [number, string] | undefined {
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let smallest = i;
        if (l < heap.length && heap[l][0] < heap[smallest][0]) smallest = l;
        if (r < heap.length && heap[r][0] < heap[smallest][0]) smallest = r;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
        i = smallest;
      }
    }
    return top;
  }

  while (heap.length > 0) {
    const [d, u] = pop()!;
    if (visited.has(u)) continue;
    visited.add(u);
    if (u === destId) break;

    const neighbours = adjacency.get(u) ?? [];
    for (const { to, edge } of neighbours) {
      if (visited.has(to)) continue;
      const nd = d + edgeCost(edge, mode, vehicle, statusOf?.(keyOf(edge)));
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, u);
        push([nd, to]);
      }
    }
  }

  if (!visited.has(destId)) return null;

  const path: string[] = [];
  for (let cur: string | undefined = destId; cur; cur = prev.get(cur)) {
    path.unshift(cur);
    if (cur === sourceId) break;
  }

  const { distanceKm, durationMin } = routeDuration(path, mode, vehicle, statusOf);
  return { path, distanceKm, durationMin };
}

/** Alternatives: penalise roads around each intermediate node of the best path, re-run Dijkstra. */
export function findAlternativeRoutes(
  sourceId: string,
  destId: string,
  mode: Mode,
  vehicle: Vehicle,
  statusOf?: (edgeKey: string) => TrafficStatus | undefined,
  count = 2,
): RouteResult[] {
  const best = findRoute(sourceId, destId, mode, vehicle, statusOf);
  if (!best) return [];
  const results: RouteResult[] = [best];

  const candidates: RouteResult[] = [];
  for (const stop of best.path.slice(1, -1)) {
    const saved: { edge: Edge; km: number; tf: number }[] = [];
    for (const e of EDGES) {
      if (e.a === stop || e.b === stop) {
        saved.push({ edge: e, km: e.baseKm, tf: e.trafficFactor });
        e.baseKm *= 3;
        e.trafficFactor *= 3;
      }
    }
    const alt = findRoute(sourceId, destId, mode, vehicle, statusOf);
    for (const s of saved) {
      s.edge.baseKm = s.km;
      s.edge.trafficFactor = s.tf;
    }
    if (alt && alt.path.join('>') !== best.path.join('>')) candidates.push(alt);
  }

  candidates.sort((x, y) => x.durationMin - y.durationMin);
  for (const cand of candidates) {
    if (results.length >= count + 1) break;
    const key = cand.path.join('>');
    if (results.every((r) => r.path.join('>') !== key)) results.push(cand);
  }
  return results;
}

export function getNode(id: string): Node | undefined {
  return nodeById.get(id);
}

export interface RouteSegment {
  fromName: string;
  toName: string;
  km: number;
  status: TrafficStatus;
  minutes: number; // with live traffic applied
}

/** Break a route into road legs with live traffic status and per-leg minutes. */
export function routeSegments(
  path: string[],
  mode: Mode,
  vehicle: Vehicle,
  statusOf?: (edgeKey: string) => TrafficStatus | undefined,
): RouteSegment[] {
  const segments: RouteSegment[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const link = adjacency.get(path[i])!.find((e) => e.to === path[i + 1]);
    if (!link) continue;
    const status = statusOf?.(keyOf(link.edge)) ?? 'clear';
    segments.push({
      fromName: getNode(path[i])?.name ?? path[i],
      toName: getNode(path[i + 1])?.name ?? path[i + 1],
      km: link.edge.baseKm,
      status,
      minutes: edgeTravelMinutes(link.edge, mode, vehicle, status),
    });
  }
  return segments;
}

/** Total minutes the same route would take with every road clear — the live-delay baseline. */
export function routeMinutesWithoutLiveTraffic(
  path: string[],
  mode: Mode,
  vehicle: Vehicle,
): number {
  return routeDuration(path, mode, vehicle).durationMin;
}

export function keyOf(e: Edge): string {
  return e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
}

export function searchNodes(query: string, limit = 8): Node[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts = NODES.filter((n) => n.name.toLowerCase().startsWith(q));
  const contains = NODES.filter(
    (n) => !n.name.toLowerCase().startsWith(q) && n.name.toLowerCase().includes(q),
  );
  return [...starts, ...contains].slice(0, limit);
}

export const ALL_NODES = NODES;
