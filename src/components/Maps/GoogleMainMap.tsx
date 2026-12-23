/// <reference types="@types/google.maps" />
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [bootstrapRevision, setBootstrapRevision] = useState(0);

  const retryBootstrap = useCallback(() => {
    setMapError(null);
    setIsLoading(true);
    setBootstrapRevision(value => value + 1);
  }, []);

  useEffect(() => {
    if (ready || !mapError) return;
    window.addEventListener('online', retryBootstrap);
    return () => window.removeEventListener('online', retryBootstrap);
  }, [ready, mapError, retryBootstrap]);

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
  }, [bootstrapRevision]);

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
    <div className="ui-card overflow-hidden">
      {leg ? (
        <div className="flex flex-wrap items-center justify-center gap-4 border-b [border-color:var(--border)] px-4 py-3 text-sm">
          <p><strong>Distancia:</strong> {leg.distance?.text ?? 'N/D'}</p>
          <p><strong>Duración estimada:</strong> {leg.duration?.text ?? 'N/D'}</p>
        </div>
      ) : null}
      <div className="relative h-[30vh] min-h-64 w-full">
        <div ref={mapRef} className="h-full w-full" aria-label="Mapa de la ruta solicitada" />
        {isLoading ? (
          <div role="status" className="ui-muted absolute inset-0 flex items-center justify-center bg-[var(--surface)]">
            <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" /> Cargando ruta…
          </div>
        ) : null}
        {mapError ? (
          <div role="alert" className="ui-muted absolute inset-0 flex flex-col items-center justify-center bg-[var(--surface)] p-6 text-center">
            <MapPinOff className="mb-3 h-8 w-8 text-amber-500" />
            <p className="max-w-md text-sm font-semibold">{mapError}</p>
            <button type="button" className="mt-2 ui-button"
              onClick={ready ? () => setRetry(value => value + 1) : retryBootstrap}>
              {ready ? 'Reintentar ruta' : 'Reintentar mapa'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
