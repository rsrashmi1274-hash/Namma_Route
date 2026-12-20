import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Navigation, Search } from 'lucide-react';
import { getNode, searchNodes } from '@/lib/router';
import { nearestNode } from '@/lib/coords';
import { cn } from '@/lib/utils';

const MAX_LOCATION_ACCURACY_M = 250;
const MAX_FALLBACK_ACCURACY_M = 5000;

interface LocationPickerProps {
  label: string;
  value: string;
  onChange: (id: string) => void;
  icon: 'from' | 'to';
  placeholder?: string;
}

export default function LocationPicker({
  label,
  value,
  onChange,
  icon,
  placeholder,
}: LocationPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const locationRequestId = useRef(0);
  const locationTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locationWatchId = useRef<number | null>(null);

  const selected = value ? getNode(value) : undefined;
  const results = searchNodes(query);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as globalThis.Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      locationRequestId.current += 1;
      if (locationTimeout.current) clearTimeout(locationTimeout.current);
      if (locationWatchId.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(locationWatchId.current);
      }
    };
  }, []);

  function pick(id: string) {
    onChange(id);
    setQuery('');
    setOpen(false);
  }

  function captureLocation() {
    setLocating(true);
    setLocError(null);
    if (!('geolocation' in navigator)) {
      setLocating(false);
      setLocError('Location is not supported on this device.');
      return;
    }
    const requestId = ++locationRequestId.current;
    const finishRequest = () => {
      if (locationRequestId.current !== requestId) return false;
      if (locationTimeout.current) clearTimeout(locationTimeout.current);
      locationTimeout.current = null;
      if (locationWatchId.current !== null) {
        navigator.geolocation.clearWatch(locationWatchId.current);
        locationWatchId.current = null;
      }
      setLocating(false);
      return true;
    };
    let bestFix: GeolocationPosition | null = null;
    const usePosition = (pos: GeolocationPosition) => {
      if (!finishRequest()) return;
      const near = nearestNode(pos.coords.latitude, pos.coords.longitude);
      if (near) pick(near.id);
      else setLocError('Could not match your position to a locality. Try searching instead.');
    };

    locationTimeout.current = setTimeout(() => {
      if (!finishRequest()) return;
      if (bestFix && bestFix.coords.accuracy <= MAX_FALLBACK_ACCURACY_M) {
        const near = nearestNode(bestFix.coords.latitude, bestFix.coords.longitude);
        if (near) pick(near.id);
        else setLocError('Could not match your position to a locality. Try searching instead.');
      } else {
        setLocError('GPS accuracy is too low. Try again somewhere with a clearer GPS signal.');
      }
    }, 25000);

    locationWatchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (!bestFix || pos.coords.accuracy < bestFix.coords.accuracy) {
          bestFix = pos;
        }
        if (pos.coords.accuracy <= MAX_LOCATION_ACCURACY_M) usePosition(pos);
      },
      (err) => {
        if (bestFix && bestFix.coords.accuracy <= MAX_FALLBACK_ACCURACY_M) {
          usePosition(bestFix);
          return;
        }
        if (!finishRequest()) return;
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied — allow access and try again.'
            : err.code === err.TIMEOUT
              ? 'Location request timed out. Check location access and try again.'
            : 'Could not get your position. Try again.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );
  }

  const Icon = icon === 'from' ? Navigation : MapPin;

  return (
    <div ref={boxRef} className="relative">
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-neutral-500">
        {label}
      </label>
      <div
        className={cn(
          'flex items-center gap-2.5 rounded-xl border bg-white px-3.5 py-3 transition-all',
          open ? 'border-blue-500 ring-4 ring-blue-100' : 'border-neutral-200 hover:border-neutral-300',
        )}
      >
        <Icon className={cn('shrink-0', icon === 'from' ? 'text-blue-600' : 'text-green-600')} size={18} />
        <input
          className="w-full bg-transparent text-sm font-medium text-neutral-900 outline-none placeholder:font-normal placeholder:text-neutral-400"
          placeholder={placeholder ?? 'Search a locality…'}
          value={open ? query : selected?.name ?? ''}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlight(0);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setHighlight((h) => Math.min(h + 1, results.length));
            if (e.key === 'ArrowUp') setHighlight((h) => Math.max(h - 1, 0));
            if (e.key === 'Enter') {
              if (highlight === results.length) captureLocation();
              else if (results[highlight]) pick(results[highlight].id);
            }
            if (e.key === 'Escape') setOpen(false);
          }}
        />
        {!open && selected && <Search className="h-4 w-4 shrink-0 text-neutral-300" />}
      </div>

      {open && (
        <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl shadow-neutral-900/5">
          <button
            type="button"
            onClick={captureLocation}
            disabled={locating}
            className="flex w-full items-center gap-2.5 border-b border-neutral-100 bg-blue-50/50 px-4 py-3 text-left text-sm font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-60"
          >
            {locating ? <Loader2 size={15} className="animate-spin" /> : <Crosshair size={15} />}
            {locating ? 'Finding your position…' : 'Use my current location'}
          </button>
          {locError && <p className="border-b border-neutral-100 bg-red-50 px-4 py-2 text-[11px] text-red-700">{locError}</p>}
          {results.length === 0 ? (
            query && <p className="px-4 py-3 text-sm text-neutral-400">No matching locality</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto py-1">
              {results.map((n, i) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors',
                      i === highlight ? 'bg-blue-50 text-blue-900' : 'text-neutral-700 hover:bg-neutral-50',
                    )}
                    onMouseEnter={() => setHighlight(i)}
                    onClick={() => pick(n.id)}
                  >
                    <MapPin size={14} className="shrink-0 text-neutral-400" />
                    {n.name}
                    {n.kind === 'tech' && (
                      <span className="ml-auto rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                        tech hub
                      </span>
                    )}
                    {n.kind === 'major' && (
                      <span className="ml-auto rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        major
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
