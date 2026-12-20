import { Loader2 } from 'lucide-react';

export function RequestFeedback({ loading, error, loadingText = 'Cargando…', onRetry }: {
  loading?: boolean; error?: string | null; loadingText?: string; onRetry?: () => void;
}) {
  if (loading) return <p role="status" className="flex items-center justify-center gap-2 py-4 ui-muted">
    <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" /> {loadingText}
  </p>;
  if (!error) return null;
  return <div className="ui-notice" data-tone="danger">
    <p role="alert">{error}</p>
    {onRetry && <button type="button" onClick={onRetry} className="mt-2 ui-button">Reintentar</button>}
  </div>;
}
