import { Loader2 } from 'lucide-react';

export function RequestFeedback({ loading, error, loadingText = 'Cargando…', onRetry }: {
  loading?: boolean; error?: string | null; loadingText?: string; onRetry?: () => void;
}) {
  if (loading) return <p role="status" className="flex items-center justify-center gap-2 py-4 text-emerald-700 dark:text-emerald-300">
    <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" /> {loadingText}
  </p>;
  if (!error) return null;
  return <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
    <p role="alert">{error}</p>
    {onRetry && <button type="button" onClick={onRetry} className="mt-1 min-h-11 rounded-lg border border-current px-3 font-semibold">Reintentar</button>}
  </div>;
}
