import { useCallback, useEffect, useRef, useState } from 'react';

export interface DevicePosition {
  lat: number;
  lng: number;
  accuracy: number;
  speedKmh: number;
  timestamp: number;
}

type GpsState = 'unsupported' | 'idle' | 'watching' | 'denied';

const ACCURACY_LIMIT_M = 250; // keep usable mobile fixes for live map tracking
const MAX_FIX_AGE_MS = 10000; // ignore fixes older than 10s (cached positions)

/** True once we have a fix we can trust for "current location" purposes. */
export function isReliableFix(p: DevicePosition | null): boolean {
  return !!p && p.accuracy <= ACCURACY_LIMIT_M && Date.now() - p.timestamp < MAX_FIX_AGE_MS;
}

/**
 * Watches the device's real GPS position, discarding inaccurate or cached fixes.
 * Motion and accumulated distance are filtered against GPS accuracy to reduce jitter.
 */
export function useDeviceGps(moveThresholdM = 8) {
  const [state, setState] = useState<GpsState>('idle');
  const [position, setPosition] = useState<DevicePosition | null>(null);
  const [moving, setMoving] = useState(false);
  const [distanceKm, setDistanceKm] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const lastFix = useRef<DevicePosition | null>(null);
  const movementAnchor = useRef<DevicePosition | null>(null);
  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (watchId.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchId.current);
    }
    watchId.current = null;
    lastFix.current = null;
    movementAnchor.current = null;
    if (moveTimer.current) clearTimeout(moveTimer.current);
    setMoving(false);
    setState('idle');
  }, []);

  const start = useCallback(() => {
    if (watchId.current !== null) return;
    if (!('geolocation' in navigator)) {
      setState('unsupported');
      setError('This device or browser does not support location tracking.');
      return;
    }
    lastFix.current = null;
    movementAnchor.current = null;
    setMoving(false);
    setState('watching');
    setError(null);

    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = pos.coords.accuracy ?? Infinity;
        const age = Date.now() - pos.timestamp;

        // Skip cached or too-imprecise fixes — these caused wrong "current location" results
        if (accuracy > ACCURACY_LIMIT_M || age > MAX_FIX_AGE_MS) return;

        const fix: DevicePosition = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy,
          speedKmh: pos.coords.speed != null ? Math.max(0, pos.coords.speed * 3.6) : 0,
          timestamp: pos.timestamp,
        };

        const prev = lastFix.current;
        const anchor = movementAnchor.current ?? prev;
        let isMoving = false;
        let traveledM = 0;
        if (prev) {
          const elapsedSec = Math.max(0, (fix.timestamp - prev.timestamp) / 1000);
          const speedDistanceM = fix.speedKmh > 0.5 ? (fix.speedKmh / 3.6) * elapsedSec : 0;
          const anchorDx = anchor
            ? (fix.lng - anchor.lng) *
              Math.cos(((fix.lat + anchor.lat) / 2) * (Math.PI / 180)) *
              111320
            : 0;
          const anchorDy = anchor ? (fix.lat - anchor.lat) * 110540 : 0;
          const anchorDistanceM = Math.sqrt(anchorDx * anchorDx + anchorDy * anchorDy);
          const accuracyThresholdM = anchor
            ? Math.max(moveThresholdM, Math.min((anchor.accuracy + fix.accuracy) / 2, 20))
            : moveThresholdM;

          if (fix.speedKmh > 0.5) {
            isMoving = true;
            traveledM = speedDistanceM;
            if (traveledM > 0) movementAnchor.current = fix;
          } else if (anchorDistanceM > accuracyThresholdM) {
            traveledM = anchorDistanceM;
            isMoving = true;
            movementAnchor.current = fix;
          }
          if (traveledM > 0 && fix.speedKmh === 0 && anchor) {
            const anchorElapsedSec = (fix.timestamp - anchor.timestamp) / 1000;
            if (anchorElapsedSec > 0) fix.speedKmh = (traveledM / anchorElapsedSec) * 3.6;
          }
        }
        if (!movementAnchor.current) movementAnchor.current = fix;
        lastFix.current = fix;
        setPosition(fix);
        setMoving(isMoving);
        if (traveledM > 0) setDistanceKm((distance) => distance + traveledM / 1000);

        // "Moving" flips back to false if no genuinely new fix arrives within 10s
        if (moveTimer.current) clearTimeout(moveTimer.current);
        moveTimer.current = setTimeout(() => setMoving(false), 10000);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setState('denied');
          setError('Location permission was denied. Allow location access to use live tracking.');
        } else {
          setError(err.message);
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }, [moveThresholdM]);

  useEffect(() => () => stop(), [stop]);

  return { state, position, moving, distanceKm, error, start, stop };
}
