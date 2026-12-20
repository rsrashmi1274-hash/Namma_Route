import { ALL_NODES, getNode } from './router';

/** Approximate real-world coordinates (WGS84) for each locality in the network. */
export const NODE_COORDS: Record<string, { lat: number; lng: number }> = {
  majestic: { lat: 12.9767, lng: 77.5713 },
  'city-market': { lat: 12.9634, lng: 77.5769 },
  basavanagudi: { lat: 12.9427, lng: 77.5744 },
  jayanagar: { lat: 12.9299, lng: 77.5826 },
  'jp-nagar': { lat: 12.9063, lng: 77.5857 },
  banashankari: { lat: 12.9255, lng: 77.547 },
  uttarahalli: { lat: 12.899, lng: 77.547 },
  arekere: { lat: 12.8876, lng: 77.596 },
  bannerghatta: { lat: 12.84, lng: 77.58 },
  gottigere: { lat: 12.848, lng: 77.576 },
  btm: { lat: 12.9166, lng: 77.6101 },
  madiwala: { lat: 12.9226, lng: 77.619 },
  'silk-board': { lat: 12.9172, lng: 77.6229 },
  bommanahalli: { lat: 12.8992, lng: 77.618 },
  koramangala: { lat: 12.9352, lng: 77.6245 },
  ejipura: { lat: 12.944, lng: 77.629 },
  'mg-road': { lat: 12.9756, lng: 77.6068 },
  cubbon: { lat: 12.9763, lng: 77.5929 },
  shivajinagar: { lat: 12.9812, lng: 77.609 },
  cantonment: { lat: 12.99, lng: 77.599 },
  'frazer-town': { lat: 12.995, lng: 77.618 },
  indiranagar: { lat: 12.9784, lng: 77.6408 },
  domlur: { lat: 12.9608, lng: 77.638 },
  'old-airport': { lat: 12.9552, lng: 77.652 },
  murugeshpalya: { lat: 12.9478, lng: 77.659 },
  marathahalli: { lat: 12.9569, lng: 77.7011 },
  mahadevapura: { lat: 12.9698, lng: 77.688 },
  whitefield: { lat: 12.9698, lng: 77.7499 },
  kadugodi: { lat: 12.99, lng: 77.757 },
  innovation: { lat: 12.978, lng: 77.74 },
  bellandur: { lat: 12.926, lng: 77.6762 },
  hsr: { lat: 12.9116, lng: 77.6412 },
  agara: { lat: 12.918, lng: 77.663 },
  kadubeesanahalli: { lat: 12.94, lng: 77.694 },
  balagere: { lat: 12.94, lng: 77.71 },
  gunjur: { lat: 12.929, lng: 77.729 },
  varthur: { lat: 12.9287, lng: 77.74 },
  'sarjapur-road': { lat: 12.91, lng: 77.689 },
  singasandra: { lat: 12.887, lng: 77.657 },
  kudlu: { lat: 12.861, lng: 77.662 },
  huskur: { lat: 12.82, lng: 77.674 },
  'electronic-city': { lat: 12.8452, lng: 77.6602 },
  jnanabharati: { lat: 12.9419, lng: 77.5023 },
  yeshwanthpur: { lat: 13.0234, lng: 77.552 },
  rajajinagar: { lat: 12.991, lng: 77.554 },
  malleshwaram: { lat: 13.003, lng: 77.569 },
  sadashivanagar: { lat: 13.009, lng: 77.581 },
  peenya: { lat: 13.028, lng: 77.518 },
  bel: { lat: 13.044, lng: 77.52 },
  hebbal: { lat: 13.0358, lng: 77.597 },
  nagavara: { lat: 13.047, lng: 77.621 },
  rachenahalli: { lat: 13.044, lng: 77.606 },
  thanisandra: { lat: 13.05, lng: 77.634 },
  manyata: { lat: 13.045, lng: 77.62 },
  hennur: { lat: 13.048, lng: 77.643 },
  'kalyan-nagar': { lat: 13.027, lng: 77.654 },
  banaswadi: { lat: 13.02, lng: 77.656 },
  lingaraj: { lat: 13.018, lng: 77.642 },
  horamavu: { lat: 13.04, lng: 77.674 },
  'krg-hall': { lat: 13.01, lng: 77.696 },
  ramamurthy: { lat: 13.014, lng: 77.683 },
  budigere: { lat: 13.062, lng: 77.703 },
  yelahanka: { lat: 13.1007, lng: 77.596 },
  'sahakar-nagar': { lat: 13.072, lng: 77.58 },
  kogilu: { lat: 13.13, lng: 77.606 },
  airport: { lat: 13.1986, lng: 77.7066 },
  devanahalli: { lat: 13.243, lng: 77.712 },
  'nandi-hill': { lat: 13.17, lng: 77.68 },
};

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const p = Math.PI / 180;
  const dLat = (lat2 - lat1) * p;
  const dLng = (lng2 - lng1) * p;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Nearest network locality to a real-world coordinate, with its distance. */
export function nearestNode(lat: number, lng: number): { id: string; distanceM: number } | null {
  let best: { id: string; distanceM: number } | null = null;
  for (const n of ALL_NODES) {
    const c = NODE_COORDS[n.id];
    if (!c) continue;
    const d = haversineM(lat, lng, c.lat, c.lng);
    if (!best || d < best.distanceM) best = { id: n.id, distanceM: d };
  }
  return best;
}

// Projection from real-world lat/lng onto the hand-placed map (x, y).
// Uses three well-spread anchor points and a local linear fit — much more
// accurate than a single global fit because the hand-placed map is only
// roughly proportional. Anchors: Majestic (west-centre), KR Puram (north-east),
// Electronic City (south).
const ANCHORS = [
  { lng: 77.5713, lat: 12.9767, x: 47, y: 47 }, // majestic
  { lng: 77.696, lat: 13.01, x: 80, y: 33 }, // krg-hall
  { lng: 77.6602, lat: 12.8452, x: 62, y: 93 }, // electronic-city
  { lng: 77.7499, lat: 12.9698, x: 92, y: 50 }, // whitefield
  { lng: 77.518, lat: 13.028, x: 26, y: 32 }, // peenya
];

function fitProjection() {
  const A = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const bx = [0, 0, 0];
  const by = [0, 0, 0];
  for (const p of ANCHORS) {
    const row = [1, p.lng, p.lat];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i * 3 + j] += row[i] * row[j];
      bx[i] += row[i] * p.x;
      by[i] += row[i] * p.y;
    }
  }
  // Gaussian elimination for the two 3x3 systems
  function solve3(M: number[], v: number[]): [number, number, number] {
    const m = [...M];
    const r = [...v];
    for (let i = 0; i < 3; i++) {
      let piv = i;
      for (let k = i + 1; k < 3; k++) if (Math.abs(m[k * 3 + i]) > Math.abs(m[piv * 3 + i])) piv = k;
      [m[i], m[piv]] = [m[piv], m[i]];
      [r[i], r[piv]] = [r[piv], r[i]];
      for (let k = i + 1; k < 3; k++) {
        const f = m[k * 3 + i] / m[i * 3 + i];
        for (let j = i; j < 3; j++) m[k * 3 + j] -= f * m[i * 3 + j];
        r[k] -= f * r[i];
      }
    }
    const out: number[] = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      let s = r[i];
      for (let j = i + 1; j < 3; j++) s -= m[i * 3 + j] * out[j];
      out[i] = s / m[i * 3 + i];
    }
    return out as [number, number, number];
  }
  return { cx: solve3(A, bx), cy: solve3(A, by) };
}

const proj = fitProjection();

/** Convert a real-world coordinate to the map's (x, y) space. */
export function latLngToXY(lat: number, lng: number): { x: number; y: number } {
  const x = proj.cx[0] + proj.cx[1] * lng + proj.cx[2] * lat;
  const y = proj.cy[0] + proj.cy[1] * lng + proj.cy[2] * lat;
  return { x: Math.max(-5, Math.min(105, x)), y: Math.max(-5, Math.min(105, y)) };
}

export { haversineM, getNode };
