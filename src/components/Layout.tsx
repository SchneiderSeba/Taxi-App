import { Home, User, LogOut, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeButton } from '../shared/ui/ThemeButton';
import { BackgroundMotionButton } from './UI/BackgroundMotionButton';
import BackGround from './UI/BackGround';

const backgroundColors = ['#059669', '#14b8a6', '#047857'];
interface LayoutProps {
  children: ReactNode;
  currentView: string;
  onNavigate: (view: string) => void;
  onLogout: () => void;
  userName: string;
}

export default function Layout({ children, currentView, onNavigate, onLogout, userName }: LayoutProps) {
  return <div className="driver-shell relative min-h-screen overflow-x-hidden bg-slate-100 text-slate-950 dark:bg-slate-950 dark:text-slate-100">
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
      <BackGround colorStops={backgroundColors} blend={0.72} amplitude={0.75} speed={0.65} />
      <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-white/70 to-slate-50/95 dark:from-slate-950/30 dark:via-slate-950/75 dark:to-slate-950/95" />
    </div>
    <a className="sr-only z-[60] focus:not-sr-only focus:absolute focus:left-3 focus:top-2 ui-button" href="#driver-main">Ir al contenido</a>
    <header className="sticky top-0 z-50 border-b border-white/50 bg-white/70 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/75">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-1 px-3 py-1.5 sm:px-5 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-900/20 sm:h-10 sm:w-10"><Zap size={18} aria-hidden /></span>
          <div><span className="block font-extrabold tracking-tight sm:text-xl">TaxiTrack</span><span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300 sm:block">Conductor</span></div>
        </div>
        <div className="flex items-center gap-1">
          <span className="ui-muted mr-2 hidden max-w-28 truncate text-xs lg:inline">{userName}</span>
          <ThemeButton />
          <BackgroundMotionButton />
          <button type="button" className="ui-icon" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={16} aria-hidden /></button>
        </div>
      </div>
      <nav className="mx-auto flex max-w-7xl gap-2 px-3 pb-1.5 sm:px-5 lg:px-8" aria-label="Navegación del conductor">
        <button type="button" className="ui-tab" onClick={() => onNavigate('trips')} aria-current={currentView === 'trips' ? 'page' : undefined}>
          <Home size={17} aria-hidden /> Mis viajes
        </button>
        <button type="button" className="ui-tab" onClick={() => onNavigate('profile')} aria-current={currentView === 'profile' ? 'page' : undefined}>
          <User size={17} aria-hidden /> Perfil
        </button>
      </nav>
    </header>
    <main id="driver-main" tabIndex={-1} className="relative z-10 mx-auto max-w-7xl px-3 py-4 sm:px-5 sm:py-7 lg:px-8">
      {children}
    </main>
  </div>;
}
