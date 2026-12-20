/// <reference types="@types/google.maps" />
import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPinOff } from 'lucide-react';
import { loadMapsLibrary, loadRoutesLibrary } from '../../lib/GoogleMapsServices';

type GoogleMainMapProps = { startAddress: string; destinationAddress: string; startRef?: string | null; destinationRef?: string | null };

export default function GoogleMainMap({ startAddress, destinationAddress, startRef, destinationRef }: GoogleMainMapProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [leg, setLeg] = useState<google.maps.DirectionsLeg | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  const instance = useRef<{
    service: google.maps.DirectionsService;
    renderer: google.maps.DirectionsRenderer;
    map: google.maps.Map;
    last?: { key: string; result: Promise<google.maps.DirectionsResult> };
  } | null>(null);
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([loadMapsLibrary(), loadRoutesLibrary()]).then(([
      { Map }, { DirectionsService, DirectionsRenderer },
    ]) => {
      if (!active || !mapRef.current) return;
      const map = new Map(mapRef.current, {
        center: { lat: -34.6037, lng: -58.3816 },
        zoom: 12, mapTypeControl: false, streetViewControl: false,
      });
      instance.current = { map, service: new DirectionsService(), renderer: new DirectionsRenderer({ map }) };
      setReady(true);
    }).catch(() => {
      if (active) {
        setMapError('No pudimos cargar Google Maps. Revisá la configuración o la conexión.');
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
      instance.current?.renderer.setMap(null);
      instance.current = null;
    };
  }, []);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    let active = true;
    const origin = startRef ? { placeId: startRef } : startAddress.trim();
    const destination = destinationRef ? { placeId: destinationRef } : destinationAddress.trim();
    const key = JSON.stringify([origin, destination]);
    setLeg(null); setMapError(null); setIsLoading(true);
    current.renderer.setMap(null);
    if (current.last?.key !== key) {
      const travelMode = google.maps.TravelMode.DRIVING;
      const result = current.service.route({ origin, destination, travelMode }).catch(error => {
        if (!active || !(startRef || destinationRef)) throw error;
        return current.service.route({ origin: startAddress.trim(), destination: destinationAddress.trim(), travelMode });
      });
      current.last = { key, result };
    }
    void current.last.result.then(result => {
      if (!active) return;
      current.renderer.setDirections(result);
      current.renderer.setMap(current.map);
      setLeg(result.routes[0]?.legs[0] ?? null);
    }).catch(() => {
      if (current.last?.key === key) current.last = undefined;
      if (active) setMapError('No pudimos calcular esta ruta. Revisá las direcciones e intentá nuevamente.');
    }).finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [ready, startAddress, destinationAddress, startRef, destinationRef, retry]);

  return (
    <div className="overflow-hidden rounded-2xl border border-white/60 bg-white/50 shadow-sm dark:border-white/10 dark:bg-slate-900/60">
      {leg ? (
        <div className="flex flex-wrap items-center justify-center gap-4 border-b border-slate-200/70 px-4 py-3 text-sm dark:border-white/10">
          <p><strong>Distancia:</strong> {leg.distance?.text ?? 'N/D'}</p>
          <p><strong>Duración estimada:</strong> {leg.duration?.text ?? 'N/D'}</p>
        </div>
      ) : null}
      <div className="relative h-[30vh] min-h-64 w-full">
        <div ref={mapRef} className="h-full w-full" aria-label="Mapa de la ruta solicitada" />
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-emerald-700 backdrop-blur-sm dark:bg-slate-950/80 dark:text-emerald-300">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando ruta…
          </div>
        ) : null}
        {mapError ? (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 p-6 text-center text-slate-700 backdrop-blur-sm dark:bg-slate-950/90 dark:text-slate-200">
            <MapPinOff className="mb-3 h-8 w-8 text-amber-500" />
            <p className="max-w-md text-sm font-semibold">{mapError}</p>
            {ready && <button className="mt-2 rounded border px-3 py-2" onClick={() => setRetry(value => value + 1)}>Reintentar ruta</button>}
          </div>
        ) : null}
      </div>
    </div>
  );
}
