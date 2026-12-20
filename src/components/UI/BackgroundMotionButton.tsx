import { Waves } from 'lucide-react';
import { setBackgroundMotion, useBackgroundMotion } from './useBackgroundMotion';

export function BackgroundMotionButton() {
  const enabled = useBackgroundMotion();
  return <button type="button" title="Fondo animado" aria-label="Fondo animado" aria-pressed={enabled}
    onClick={() => setBackgroundMotion(!enabled)}
    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-current/20 px-2 text-slate-600 aria-pressed:text-emerald-700 dark:text-slate-300 dark:aria-pressed:text-emerald-300">
    <Waves aria-hidden className="h-4 w-4" />
  </button>;
}
