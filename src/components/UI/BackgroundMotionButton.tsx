import { Waves } from 'lucide-react';
import { setBackgroundMotion, useBackgroundMotion } from './useBackgroundMotion';

export function BackgroundMotionButton() {
  const enabled = useBackgroundMotion();
  return <button type="button" title="Fondo animado" aria-label="Fondo animado" aria-pressed={enabled}
    onClick={() => setBackgroundMotion(!enabled)}
    className="ui-icon">
    <Waves aria-hidden className="h-4 w-4" />
  </button>;
}
