import { useCallback, useEffect, useRef, useState } from 'react';
import { getNode } from './router';
import { EDGES, VEHICLES, type Mode, type Vehicle } from './network';

export interface TripProgress {
  vehicle: Vehicle;
  running: boolean;
  finished: boolean;
  routePath: string[] | null;
  legIndex: number;
  legFraction: number;
  routeProgress: number;
  elapsedMin: number;
  etaMin: number;
  nextStop: string;
  speedKmh: number;
}

const EMPTY: TripProgress = {
  vehicle: 'car',
  running: false,
  finished: false,
  routePath: null,
  legIndex: 0,
  legFraction: 0,
  routeProgress: 0,
  elapsedMin: 0,
  etaMin: 0,
  nextStop: '',
  speedKmh: 0,
};

export function useTripSimulator(
  path: string[] | null,
  mode: Mode,
  vehicle: Vehicle,
  deviceMoving: boolean,
  deviceDistanceKm: number,
  deviceSpeedKmh: number,
  onPosition?: (pos: { x: number; y: number; progress: number; finished: boolean }) => void,
) {
  const [progress, setProgress] = useState<TripProgress>(EMPTY);
  const rafRef = useRef<number>(0);
  const posRef = useRef(onPosition);
  posRef.current = onPosition;
  const movingRef = useRef(deviceMoving);
  movingRef.current = deviceMoving;
  const distanceRef = useRef(deviceDistanceKm);
  distanceRef.current = deviceDistanceKm;
  const speedRef = useRef(deviceSpeedKmh);
  speedRef.current = deviceSpeedKmh;
  const lastDistanceRef = useRef(deviceDistanceKm);
  const runningRef = useRef(false);
  const pathSignature = path?.join('>') ?? null;

  const stop = useCallback(() => {
    runningRef.current = false;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const reset = useCallback(() => {
    stop();
    lastDistanceRef.current = distanceRef.current;
    setProgress(EMPTY);
  }, [stop]);

  const start = useCallback(() => {
    if (!path || path.length < 2) return;
    stop();
    const routePath = [...path];

    const legDistances = path.slice(0, -1).map((from, index) => {
      const to = path[index + 1];
      const edge = EDGES.find(
        (candidate) =>
          (candidate.a === from && candidate.b === to) ||
          (candidate.a === to && candidate.b === from),
      );
      return edge?.baseKm ?? 0.2;
    });
    const cumulativeDistance = [0];
    for (const distance of legDistances) {
      cumulativeDistance.push(cumulativeDistance[cumulativeDistance.length - 1] + distance);
    }
    const totalDistanceKm = cumulativeDistance[cumulativeDistance.length - 1];
    const nominalSpeedKmh =
      mode === 'peak'
        ? VEHICLES[vehicle].peak
        : mode === 'offpeak'
          ? VEHICLES[vehicle].offpeak
          : VEHICLES[vehicle].cityAvg;

    lastDistanceRef.current = distanceRef.current;
    runningRef.current = true;
    let edgeIndex = 0;
    let edgeKm = 0;
    let speedDistanceKm = 0;
    let appliedDistanceKm = 0;
    let elapsedMin = 0;

    setProgress({
      ...EMPTY,
      vehicle,
      running: true,
      routePath,
      nextStop: getNode(path[1])?.name ?? '',
    });

    let last = performance.now();

    const tick = (now: number) => {
      if (!runningRef.current) return;
      const rawDt = Math.max(0, (now - last) / 1000);
      last = now;
      elapsedMin += rawDt / 60;

      if (movingRef.current && speedRef.current > 0) {
        speedDistanceKm += (speedRef.current * rawDt) / 3600;
      }
      const gpsDistanceKm = Math.max(0, distanceRef.current - lastDistanceRef.current);
      const traveledSinceStartKm = Math.max(gpsDistanceKm, speedDistanceKm);
      edgeKm += Math.max(0, traveledSinceStartKm - appliedDistanceKm);
      appliedDistanceKm = traveledSinceStartKm;
      while (edgeIndex < legDistances.length && edgeKm >= legDistances[edgeIndex]) {
        edgeKm -= legDistances[edgeIndex];
        edgeIndex += 1;
      }

      const finished = edgeIndex >= legDistances.length;
      const currentLegIndex = finished ? legDistances.length - 1 : edgeIndex;
      const currentLegKm = legDistances[currentLegIndex] ?? 0.2;
      if (finished) edgeKm = currentLegKm;
      const legFraction = finished ? 1 : Math.min(1, edgeKm / currentLegKm);
      const traveledKm = finished
        ? totalDistanceKm
        : (cumulativeDistance[currentLegIndex] ?? 0) + edgeKm;
      const routeProgress = totalDistanceKm > 0 ? traveledKm / totalDistanceKm : 1;
      const from = getNode(path[currentLegIndex]);
      const to = getNode(path[currentLegIndex + 1]);
      if (!from || !to) {
        runningRef.current = false;
        setProgress((current) => ({ ...current, running: false, finished: true }));
        return;
      }

      const speedKmh = movingRef.current ? speedRef.current : 0;
      const etaSpeedKmh = speedKmh > 2 ? speedKmh : nominalSpeedKmh;
      const nextStop = finished
        ? getNode(path[path.length - 1])?.name ?? ''
        : getNode(path[currentLegIndex + 1])?.name ?? '';

      setProgress({
        vehicle,
        running: !finished,
        finished,
        routePath,
        legIndex: currentLegIndex,
        legFraction,
        routeProgress,
        elapsedMin,
        etaMin: ((totalDistanceKm - traveledKm) / etaSpeedKmh) * 60,
        nextStop,
        speedKmh,
      });

      posRef.current?.({
        x: from.x + (to.x - from.x) * legFraction,
        y: from.y + (to.y - from.y) * legFraction,
        progress: routeProgress,
        finished,
      });

      if (finished) {
        runningRef.current = false;
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [path, mode, vehicle, stop]);

  useEffect(() => {
    if (!runningRef.current) reset();
  }, [pathSignature, reset]);

  useEffect(() => () => stop(), [stop]);

  return { progress, start, reset };
}
