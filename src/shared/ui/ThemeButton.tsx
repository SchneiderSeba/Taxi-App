import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { applyTheme, currentTheme, subscribeTheme } from './theme';

export function ThemeButton() {
  const dark = useSyncExternalStore(subscribeTheme, currentTheme) === 'dark';
  const label = dark ? 'Usar modo claro' : 'Usar modo oscuro';
  return <button type="button" className="ui-icon" aria-label={label} title={label}
    onClick={() => applyTheme(dark ? 'light' : 'dark', true)}>
    {dark ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
  </button>;
}
