type Theme = 'light' | 'dark';
const changed = 'taxitrack-theme-changed';
export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}
export function applyTheme(theme: Theme, save = false) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  if (save) {
    try { localStorage.setItem('theme', theme); } catch { /* Still usable for this visit. */ }
  }
  window.dispatchEvent(new Event(changed));
}
export function initTheme() {
  let saved: string | null = null;
  try { saved = localStorage.getItem('theme'); } catch { /* Use the system default. */ }
  applyTheme(saved === 'light' || saved === 'dark' ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
export function subscribeTheme(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}
