import { useSyncExternalStore } from 'react';

const key = 'taxi-background-motion';
const reduced = '(prefers-reduced-motion: reduce)';
const changeEvent = 'taxi-background-motion-change';
let override: boolean | undefined;
function query() { return window.matchMedia(reduced); }
function subscribe(handler: () => void) {
  const media = query();
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) { override = undefined; handler(); }
  };
  media.addEventListener('change', handler);
  window.addEventListener('storage', onStorage);
  window.addEventListener(changeEvent, handler);
  return () => {
    media.removeEventListener('change', handler);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changeEvent, handler);
  };
}
function read() {
  if (override !== undefined) return override;
  try {
    const stored = localStorage.getItem(key);
    if (stored === 'off' || stored === 'on') return stored === 'on';
  } catch { /* preference is still usable in this tab */ }
  return !query().matches;
}
export function useBackgroundMotion() {
  return useSyncExternalStore(subscribe, read, () => false);
}
export function setBackgroundMotion(enabled: boolean) {
  override = enabled;
  try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* tab-only fallback */ }
  window.dispatchEvent(new Event(changeEvent));
}
