import { useEffect, useState } from 'react';
import { Crosshair, Home, Landmark, Loader2, MapPin, X } from 'lucide-react';
import { nearestNode } from '@/lib/coords';
import type { HomeLocation } from '@/lib/useHomeLocation';
import { getNode } from '@/lib/router';

interface HomeEditorProps {
  open: boolean;
  existing: HomeLocation | null;
  onClose: () => void;
  onSave: (home: HomeLocation) => void;
}

export default function HomeEditor({ open, existing, onClose, onSave }: HomeEditorProps) {
  const [houseName, setHouseName] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number; nodeId: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setHouseName(existing?.houseName ?? '');
    setLandmark(existing?.landmark ?? '');
    setPin(existing ? { lat: existing.lat, lng: existing.lng, nodeId: existing.nodeId } : null);
    setError(null);
  }, [open, existing]);

  if (!open) return null;

  function captureGps() {
    if (!('geolocation' in navigator)) {
      setError('Location is not supported on this device.');
      return;
    }
    setLocating(true);
    setError(null);
    // Watch until an accurate fix arrives; the first fix is often cached and wrong
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if ((pos.coords.accuracy ?? Infinity) > 40) return; // keep waiting for precision
        navigator.geolocation.clearWatch(watchId);
        setLocating(false);
        const near = nearestNode(pos.coords.latitude, pos.coords.longitude);
        if (near) setPin({ lat: pos.coords.latitude, lng: pos.coords.longitude, nodeId: near.id });
      },
      (err) => {
        navigator.geolocation.clearWatch(watchId);
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied — allow access and try again.'
            : 'Could not get your position. Try again.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  function save() {
    if (!pin) {
      setError('Capture your location first so routes can start from home.');
      return;
    }
    onSave({
      lat: pin.lat,
      lng: pin.lng,
      nodeId: pin.nodeId,
      locality: getNode(pin.nodeId)?.name ?? pin.nodeId,
      houseName: houseName.trim(),
      landmark: landmark.trim(),
    });
    onClose();
  }

  const canSave = pin !== null && houseName.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-900/40 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-neutral-900">
            <Home size={17} className="text-blue-600" /> My home
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-600"
          >
            <X size={16} />
          </button>
        </div>

        <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-neutral-500">
          House / flat name or number
        </label>
        <input
          autoFocus
          value={houseName}
          onChange={(e) => setHouseName(e.target.value)}
          placeholder="e.g. Flat 302, Sri Sai Residency or House No. 42"
          className="mt-1.5 w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
        />

        <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Nearby landmark
        </label>
        <div className="relative mt-1.5">
          <Landmark size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="e.g. Opposite HSR Club, next to Lakshmi Temple"
            className="w-full rounded-xl border border-neutral-200 py-2.5 pl-9 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
          />
        </div>

        <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Location pin
        </label>
        <button
          type="button"
          onClick={captureGps}
          disabled={locating}
          className="mt-1.5 flex w-full items-center gap-2.5 rounded-xl border border-neutral-200 px-3.5 py-2.5 text-left text-sm transition hover:border-blue-300 hover:bg-blue-50/40 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 size={15} className="animate-spin text-blue-600" />
          ) : (
            <Crosshair size={15} className="text-blue-600" />
          )}
          <span className="min-w-0 flex-1">
            {pin ? (
              <>
                <span className="block font-semibold text-neutral-900">{getNode(pin.nodeId)?.name}</span>
                <span className="block text-[11px] text-neutral-500">
                  {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)} — tap to re-capture
                </span>
              </>
            ) : (
              <span className="font-semibold text-blue-700">Capture my current location</span>
            )}
          </span>
          <MapPin size={13} className="shrink-0 text-neutral-400" />
        </button>

        {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}

        <button
          type="button"
          onClick={save}
          disabled={!canSave}
          className="mt-4 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-40"
        >
          Save home
        </button>
      </div>
    </div>
  );
}
