import { Loader2 } from 'lucide-react';

export function FullPageLoader({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center ui-page" role="status">
      <div className="flex items-center gap-3 ui-panel px-5 py-3 backdrop-blur">
        <Loader2 className="h-5 w-5 motion-safe:animate-spin ui-muted" />
        <span className="font-semibold">{label}</span>
      </div>
    </div>
  );
}
