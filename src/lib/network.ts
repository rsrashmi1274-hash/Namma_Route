export type Mode = 'distance' | 'offpeak' | 'peak';

export type Vehicle = 'car' | 'bike' | 'bus';

export interface VehicleSpec {
  label: string;
  offpeak: number; // km/h, free flow
  cityAvg: number; // km/h, used for the distance mode's time estimate
  peak: number; // km/h, base peak-hour speed
  congestionResist: number; // multiplier on congestion penalty (bikes weave, buses crawl)
}

export const VEHICLES: Record<Vehicle, VehicleSpec> = {
  car: { label: 'Car', offpeak: 40, cityAvg: 28, peak: 16, congestionResist: 1 },
  bike: { label: 'Bike', offpeak: 45, cityAvg: 30, peak: 20, congestionResist: 0.7 },
  bus: { label: 'Bus', offpeak: 30, cityAvg: 22, peak: 12, congestionResist: 1.25 },
};

export const VEHICLE_ORDER: Vehicle[] = ['car', 'bike', 'bus'];

export interface Node {
  id: string;
  name: string;
  x: number; // 0-100, map coordinate
  y: number; // 0-100, map coordinate
  kind: 'major' | 'regular' | 'tech';
}

export interface Edge {
  a: string; // node id
  b: string; // node id
  baseKm: number; // road length in km
  trafficFactor: number; // congestion multiplier during peak hours (higher = worse)
}

export interface RouteResult {
  path: string[];
  distanceKm: number;
  durationMin: number;
}



export const NODES: Node[] = [
  { id: 'majestic', name: 'Majestic / Kempegowda', x: 47, y: 47, kind: 'major' },
  { id: 'city-market', name: 'City Market', x: 42, y: 52, kind: 'regular' },
  { id: 'basavanagudi', name: 'Basavanagudi', x: 44, y: 57, kind: 'regular' },
  { id: 'jayanagar', name: 'Jayanagar', x: 40, y: 62, kind: 'regular' },
  { id: 'jp-nagar', name: 'JP Nagar', x: 33, y: 70, kind: 'regular' },
  { id: 'banashankari', name: 'Banashankari', x: 35, y: 78, kind: 'regular' },
  { id: 'uttarahalli', name: 'Uttarahalli', x: 38, y: 74, kind: 'regular' },
  { id: 'arekere', name: 'Arekere', x: 47, y: 74, kind: 'regular' },
  { id: 'bannerghatta', name: 'Bannerghatta Road', x: 40, y: 86, kind: 'regular' },
  { id: 'gottigere', name: 'Gottigere', x: 42, y: 91, kind: 'regular' },
  { id: 'btm', name: 'BTM Layout', x: 55, y: 65, kind: 'regular' },
  { id: 'madiwala', name: 'Madiwala', x: 58, y: 70, kind: 'regular' },
  { id: 'silk-board', name: 'Silk Board Junction', x: 57, y: 75, kind: 'major' },
  { id: 'bommanahalli', name: 'Bommanahalli', x: 55, y: 81, kind: 'regular' },
  { id: 'koramangala', name: 'Koramangala', x: 56, y: 58, kind: 'tech' },
  { id: 'ejipura', name: 'Ejipura', x: 64, y: 56, kind: 'regular' },
  { id: 'mg-road', name: 'MG Road / Trinity', x: 55, y: 41, kind: 'major' },
  { id: 'cubbon', name: 'Cubbon Park', x: 51, y: 43, kind: 'regular' },
  { id: 'shivajinagar', name: 'Shivajinagar', x: 59, y: 38, kind: 'regular' },
  { id: 'cantonment', name: 'Cantonment', x: 62, y: 33, kind: 'regular' },
  { id: 'frazer-town', name: 'Frazer Town', x: 64, y: 30, kind: 'regular' },
  { id: 'indiranagar', name: 'Indiranagar', x: 63, y: 40, kind: 'regular' },
  { id: 'domlur', name: 'Domlur', x: 66, y: 43, kind: 'regular' },
  { id: 'old-airport', name: 'Old Airport Road', x: 70, y: 48, kind: 'regular' },
  { id: 'murugeshpalya', name: 'Murugeshpalya', x: 71, y: 53, kind: 'regular' },
  { id: 'marathahalli', name: 'Marathahalli', x: 78, y: 54, kind: 'tech' },
  { id: 'mahadevapura', name: 'Mahadevapura', x: 85, y: 47, kind: 'regular' },
  { id: 'whitefield', name: 'Whitefield', x: 92, y: 50, kind: 'tech' },
  { id: 'kadugodi', name: 'Kadugodi', x: 96, y: 45, kind: 'regular' },
  { id: 'innovation', name: 'Innovation Township', x: 90, y: 44, kind: 'regular' },
  { id: 'bellandur', name: 'Bellandur', x: 70, y: 64, kind: 'tech' },
  { id: 'hsr', name: 'HSR Layout', x: 63, y: 70, kind: 'tech' },
  { id: 'agara', name: 'Agara', x: 66, y: 67, kind: 'regular' },
  { id: 'kadubeesanahalli', name: 'Kadubeesanahalli', x: 76, y: 64, kind: 'tech' },
  { id: 'balagere', name: 'Balagere', x: 82, y: 60, kind: 'regular' },
  { id: 'gunjur', name: 'Gunjur', x: 88, y: 60, kind: 'regular' },
  { id: 'varthur', name: 'Varthur', x: 90, y: 56, kind: 'regular' },
  { id: 'sarjapur-road', name: 'Sarjapur Road', x: 76, y: 76, kind: 'tech' },
  { id: 'singasandra', name: 'Singasandra', x: 63, y: 80, kind: 'regular' },
  { id: 'kudlu', name: 'Kudlu Gate', x: 66, y: 86, kind: 'regular' },
  { id: 'huskur', name: 'Huskur', x: 70, y: 90, kind: 'regular' },
  { id: 'electronic-city', name: 'Electronic City', x: 62, y: 93, kind: 'major' },
  { id: 'jnanabharati', name: 'Jnanabharati', x: 21, y: 61, kind: 'regular' },
  { id: 'yeshwanthpur', name: 'Yeshwanthpur', x: 40, y: 30, kind: 'regular' },
  { id: 'rajajinagar', name: 'Rajajinagar', x: 37, y: 42, kind: 'regular' },
  { id: 'malleshwaram', name: 'Malleshwaram', x: 43, y: 37, kind: 'regular' },
  { id: 'sadashivanagar', name: 'Sadashivanagar', x: 45, y: 28, kind: 'regular' },
  { id: 'peenya', name: 'Peenya', x: 26, y: 32, kind: 'regular' },
  { id: 'bel', name: 'BEL / Jalahalli', x: 28, y: 24, kind: 'regular' },
  { id: 'hebbal', name: 'Hebbal', x: 52, y: 16, kind: 'major' },
  { id: 'nagavara', name: 'Nagavara', x: 60, y: 20, kind: 'regular' },
  { id: 'rachenahalli', name: 'Rachenahalli', x: 58, y: 24, kind: 'regular' },
  { id: 'thanisandra', name: 'Thanisandra', x: 65, y: 22, kind: 'regular' },
  { id: 'manyata', name: 'Manyata Tech Park', x: 61, y: 16, kind: 'tech' },
  { id: 'hennur', name: 'Hennur', x: 70, y: 18, kind: 'regular' },
  { id: 'kalyan-nagar', name: 'Kalyan Nagar', x: 70, y: 26, kind: 'regular' },
  { id: 'banaswadi', name: 'Banaswadi', x: 72, y: 30, kind: 'regular' },
  { id: 'lingaraj', name: 'Lingarajapuram', x: 68, y: 30, kind: 'regular' },
  { id: 'horamavu', name: 'Horamavu', x: 76, y: 28, kind: 'regular' },
  { id: 'krg-hall', name: 'K.R. Puram', x: 80, y: 33, kind: 'regular' },
  { id: 'ramamurthy', name: 'Ramamurthy Nagar', x: 82, y: 40, kind: 'regular' },
  { id: 'budigere', name: 'Budigere Cross', x: 86, y: 20, kind: 'regular' },
  { id: 'yelahanka', name: 'Yelahanka', x: 58, y: 8, kind: 'major' },
  { id: 'sahakar-nagar', name: 'Sahakar Nagar', x: 55, y: 12, kind: 'regular' },
  { id: 'kogilu', name: 'Kogilu Cross', x: 60, y: 3, kind: 'regular' },
  { id: 'airport', name: 'Kempegowda Airport', x: 66, y: 2, kind: 'major' },
  { id: 'devanahalli', name: 'Devanahalli', x: 78, y: 6, kind: 'regular' },
  { id: 'nandi-hill', name: 'Nandi Hills Road', x: 74, y: 10, kind: 'regular' },
];

export const EDGES: Edge[] = [
  // Core / south-west
  { a: 'majestic', b: 'city-market', baseKm: 3, trafficFactor: 1.6 },
  { a: 'majestic', b: 'cubbon', baseKm: 3.5, trafficFactor: 1.3 },
  { a: 'majestic', b: 'mg-road', baseKm: 4, trafficFactor: 1.4 },
  { a: 'majestic', b: 'rajajinagar', baseKm: 4.5, trafficFactor: 1.6 },
  { a: 'majestic', b: 'malleshwaram', baseKm: 4, trafficFactor: 1.5 },
  { a: 'city-market', b: 'basavanagudi', baseKm: 3.5, trafficFactor: 1.5 },
  { a: 'basavanagudi', b: 'jayanagar', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'jayanagar', b: 'jp-nagar', baseKm: 3, trafficFactor: 1.4 },
  { a: 'jayanagar', b: 'banashankari', baseKm: 4.5, trafficFactor: 1.4 },
  { a: 'jp-nagar', b: 'banashankari', baseKm: 3, trafficFactor: 1.3 },
  { a: 'jp-nagar', b: 'uttarahalli', baseKm: 3.5, trafficFactor: 1.3 },
  { a: 'banashankari', b: 'gottigere', baseKm: 6, trafficFactor: 1.2 },
  { a: 'uttarahalli', b: 'arekere', baseKm: 4, trafficFactor: 1.3 },
  { a: 'gottigere', b: 'bannerghatta', baseKm: 3, trafficFactor: 1.2 },
  { a: 'bannerghatta', b: 'arekere', baseKm: 5, trafficFactor: 1.3 },
  { a: 'arekere', b: 'bommanahalli', baseKm: 3.5, trafficFactor: 1.3 },
  { a: 'arekere', b: 'btm', baseKm: 3, trafficFactor: 1.4 },

  // South / Silk Board corridor
  { a: 'btm', b: 'koramangala', baseKm: 3, trafficFactor: 1.7 },
  { a: 'btm', b: 'madiwala', baseKm: 2, trafficFactor: 1.6 },
  { a: 'madiwala', b: 'silk-board', baseKm: 2, trafficFactor: 2.2 },
  { a: 'btm', b: 'silk-board', baseKm: 3.5, trafficFactor: 2.2 },
  { a: 'silk-board', b: 'hsr', baseKm: 2.5, trafficFactor: 2.0 },
  { a: 'silk-board', b: 'bommanahalli', baseKm: 2.5, trafficFactor: 2.1 },
  { a: 'silk-board', b: 'singasandra', baseKm: 3.5, trafficFactor: 2.0 },
  { a: 'bommanahalli', b: 'singasandra', baseKm: 3, trafficFactor: 1.8 },
  { a: 'hsr', b: 'singasandra', baseKm: 3, trafficFactor: 1.6 },
  { a: 'hsr', b: 'agara', baseKm: 2, trafficFactor: 1.5 },
  { a: 'hsr', b: 'bellandur', baseKm: 3, trafficFactor: 1.7 },
  { a: 'agara', b: 'bellandur', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'singasandra', b: 'kudlu', baseKm: 3, trafficFactor: 1.8 },
  { a: 'kudlu', b: 'electronic-city', baseKm: 4, trafficFactor: 1.9 },
  { a: 'kudlu', b: 'huskur', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'electronic-city', b: 'huskur', baseKm: 3.5, trafficFactor: 1.4 },
  { a: 'hsr', b: 'sarjapur-road', baseKm: 5, trafficFactor: 1.8 },

  // Central east
  { a: 'koramangala', b: 'ejipura', baseKm: 2.5, trafficFactor: 1.5 },
  { a: 'koramangala', b: 'mg-road', baseKm: 5, trafficFactor: 1.5 },
  { a: 'koramangala', b: 'cubbon', baseKm: 4, trafficFactor: 1.4 },
  { a: 'ejipura', b: 'old-airport', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'ejipura', b: 'domlur', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'old-airport', b: 'murugeshpalya', baseKm: 2, trafficFactor: 1.5 },
  { a: 'old-airport', b: 'domlur', baseKm: 2, trafficFactor: 1.4 },
  { a: 'murugeshpalya', b: 'marathahalli', baseKm: 3, trafficFactor: 1.7 },
  { a: 'murugeshpalya', b: 'bellandur', baseKm: 2.5, trafficFactor: 1.6 },
  { a: 'bellandur', b: 'marathahalli', baseKm: 3, trafficFactor: 1.8 },
  { a: 'bellandur', b: 'kadubeesanahalli', baseKm: 3, trafficFactor: 1.8 },
  { a: 'bellandur', b: 'sarjapur-road', baseKm: 5, trafficFactor: 1.8 },
  { a: 'kadubeesanahalli', b: 'marathahalli', baseKm: 2.5, trafficFactor: 1.5 },
  { a: 'kadubeesanahalli', b: 'balagere', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'kadubeesanahalli', b: 'gunjur', baseKm: 3.5, trafficFactor: 1.5 },
  { a: 'balagere', b: 'gunjur', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'balagere', b: 'varthur', baseKm: 3, trafficFactor: 1.4 },
  { a: 'gunjur', b: 'varthur', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'gunjur', b: 'sarjapur-road', baseKm: 4.5, trafficFactor: 1.6 },
  { a: 'varthur', b: 'whitefield', baseKm: 4, trafficFactor: 1.6 },
  { a: 'gunjur', b: 'whitefield', baseKm: 6, trafficFactor: 1.5 },
  { a: 'marathahalli', b: 'domlur', baseKm: 4, trafficFactor: 1.7 },
  { a: 'marathahalli', b: 'mahadevapura', baseKm: 3, trafficFactor: 1.7 },
  { a: 'mahadevapura', b: 'whitefield', baseKm: 4, trafficFactor: 1.6 },
  { a: 'mahadevapura', b: 'innovation', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'innovation', b: 'whitefield', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'innovation', b: 'kadugodi', baseKm: 2, trafficFactor: 1.3 },
  { a: 'whitefield', b: 'kadugodi', baseKm: 3, trafficFactor: 1.4 },
  { a: 'mg-road', b: 'cubbon', baseKm: 1.5, trafficFactor: 1.2 },
  { a: 'mg-road', b: 'shivajinagar', baseKm: 2, trafficFactor: 1.4 },
  { a: 'mg-road', b: 'indiranagar', baseKm: 3, trafficFactor: 1.4 },
  { a: 'cubbon', b: 'shivajinagar', baseKm: 2, trafficFactor: 1.3 },
  { a: 'shivajinagar', b: 'cantonment', baseKm: 2, trafficFactor: 1.3 },
  { a: 'shivajinagar', b: 'indiranagar', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'indiranagar', b: 'domlur', baseKm: 2, trafficFactor: 1.4 },
  { a: 'cantonment', b: 'frazer-town', baseKm: 2, trafficFactor: 1.3 },
  { a: 'frazer-town', b: 'banaswadi', baseKm: 4, trafficFactor: 1.4 },
  { a: 'frazer-town', b: 'ramamurthy', baseKm: 5, trafficFactor: 1.5 },

  // North-west
  { a: 'jnanabharati', b: 'rajajinagar', baseKm: 8, trafficFactor: 1.5 },
  { a: 'jnanabharati', b: 'city-market', baseKm: 8, trafficFactor: 1.5 },
  { a: 'jnanabharati', b: 'uttarahalli', baseKm: 6, trafficFactor: 1.4 },
  { a: 'yeshwanthpur', b: 'malleshwaram', baseKm: 2, trafficFactor: 1.4 },
  { a: 'yeshwanthpur', b: 'sadashivanagar', baseKm: 2.5, trafficFactor: 1.2 },
  { a: 'rajajinagar', b: 'malleshwaram', baseKm: 2.5, trafficFactor: 1.4 },
  { a: 'rajajinagar', b: 'peenya', baseKm: 4, trafficFactor: 1.6 },
  { a: 'yeshwanthpur', b: 'bel', baseKm: 4, trafficFactor: 1.4 },
  { a: 'bel', b: 'peenya', baseKm: 3.5, trafficFactor: 1.4 },
  { a: 'bel', b: 'hebbal', baseKm: 7, trafficFactor: 1.4 },
  { a: 'sadashivanagar', b: 'hebbal', baseKm: 4, trafficFactor: 1.3 },
  { a: 'yeshwanthpur', b: 'hebbal', baseKm: 6, trafficFactor: 1.4 },

  // North / airport corridor
  { a: 'hebbal', b: 'nagavara', baseKm: 3, trafficFactor: 1.5 },
  { a: 'hebbal', b: 'sahakar-nagar', baseKm: 2, trafficFactor: 1.2 },
  { a: 'hebbal', b: 'yelahanka', baseKm: 5, trafficFactor: 1.3 },
  { a: 'rachenahalli', b: 'nagavara', baseKm: 2, trafficFactor: 1.3 },
  { a: 'rachenahalli', b: 'thanisandra', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'thanisandra', b: 'hennur', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'thanisandra', b: 'manyata', baseKm: 2, trafficFactor: 1.4 },
  { a: 'manyata', b: 'nagavara', baseKm: 2, trafficFactor: 1.4 },
  { a: 'manyata', b: 'rachenahalli', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'manyata', b: 'yelahanka', baseKm: 4, trafficFactor: 1.3 },
  { a: 'hennur', b: 'kalyan-nagar', baseKm: 2, trafficFactor: 1.4 },
  { a: 'hennur', b: 'horamavu', baseKm: 3, trafficFactor: 1.4 },
  { a: 'kalyan-nagar', b: 'banaswadi', baseKm: 2, trafficFactor: 1.4 },
  { a: 'kalyan-nagar', b: 'lingaraj', baseKm: 2, trafficFactor: 1.4 },
  { a: 'lingaraj', b: 'banaswadi', baseKm: 1.5, trafficFactor: 1.3 },
  { a: 'lingaraj', b: 'cantonment', baseKm: 3.5, trafficFactor: 1.4 },
  { a: 'banaswadi', b: 'krg-hall', baseKm: 3.5, trafficFactor: 1.5 },
  { a: 'banaswadi', b: 'ramamurthy', baseKm: 3, trafficFactor: 1.5 },
  { a: 'krg-hall', b: 'ramamurthy', baseKm: 3, trafficFactor: 1.5 },
  { a: 'krg-hall', b: 'budigere', baseKm: 5, trafficFactor: 1.4 },
  { a: 'krg-hall', b: 'mahadevapura', baseKm: 6, trafficFactor: 1.5 },
  { a: 'ramamurthy', b: 'mahadevapura', baseKm: 5, trafficFactor: 1.5 },
  { a: 'horamavu', b: 'ramamurthy', baseKm: 3, trafficFactor: 1.4 },
  { a: 'horamavu', b: 'krg-hall', baseKm: 3, trafficFactor: 1.4 },
  { a: 'nagavara', b: 'thanisandra', baseKm: 2.5, trafficFactor: 1.3 },
  { a: 'nagavara', b: 'hennur', baseKm: 3, trafficFactor: 1.4 },
  { a: 'nagavara', b: 'budigere', baseKm: 7, trafficFactor: 1.3 },
  { a: 'yelahanka', b: 'kogilu', baseKm: 3, trafficFactor: 1.2 },
  { a: 'yelahanka', b: 'nandi-hill', baseKm: 8, trafficFactor: 1.2 },
  { a: 'kogilu', b: 'airport', baseKm: 5, trafficFactor: 1.2 },
  { a: 'kogilu', b: 'devanahalli', baseKm: 8, trafficFactor: 1.2 },
  { a: 'nandi-hill', b: 'airport', baseKm: 7, trafficFactor: 1.1 },
  { a: 'nandi-hill', b: 'devanahalli', baseKm: 5, trafficFactor: 1.1 },
  { a: 'airport', b: 'devanahalli', baseKm: 6, trafficFactor: 1.1 },
  { a: 'sahakar-nagar', b: 'manyata', baseKm: 3, trafficFactor: 1.2 },
];
