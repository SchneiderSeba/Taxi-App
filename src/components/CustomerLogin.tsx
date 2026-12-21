import { ThemeButton } from '../shared/ui/ThemeButton';
import { useState } from 'react';
import { Car, LogIn, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signInWithPassword, signUpCustomer } from '../features/auth/auth.service';
import { serviceErrorMessage } from '../lib/serviceError';

export default function CustomerLogin() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || password.length < 8 || (mode === 'register' && !fullName.trim())) {
      setError('Completa los datos requeridos. La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithPassword(email.trim(), password);
      } else {
        const result = await signUpCustomer(email.trim(), password, { fullName, phone });
        if (result.requiresEmailConfirmation) {
          setMessage('Cuenta creada. Revisa tu correo para confirmar el acceso.');
        }
      }
    } catch (requestError) {
      setError(serviceErrorMessage(requestError instanceof Error ? requestError : null, 'No pudimos completar el acceso.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="ui-page passenger-login relative isolate flex min-h-screen items-center justify-center p-4">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-slate-950 dark:to-emerald-950">
        <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-white/[.65] to-white/90 dark:from-slate-950/25 dark:via-slate-950/60 dark:to-slate-950/90" />
      </div>
      <section className="ui-panel w-full max-w-md p-6 sm:p-8">
        <div className="mb-4 flex items-center justify-between gap-2"><Link to="/customer" className="ui-button">
          <Car className="h-5 w-5" /> Volver a conductores
        </Link><ThemeButton /></div>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Cuenta de pasajero</p>
        <h1 className="mt-2 text-3xl font-black">{mode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}</h1>
        <p className="mt-2 text-sm ui-muted">Guardá tus datos y consultá tus solicitudes desde otros dispositivos.</p>

        <div className="ui-toolbar mt-4 grid grid-cols-2 gap-1">
          <button type="button" onClick={() => setMode('login')} className="ui-tab" aria-pressed={mode === 'login'}>Ingresar</button>
          <button type="button" onClick={() => setMode('register')} className="ui-tab" aria-pressed={mode === 'register'}>Registrarme</button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' ? (
            <>
              <label className="block text-sm font-bold ui-muted">Nombre completo
                <input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" className="mt-1 ui-field w-full" required />
              </label>
              <label className="block text-sm font-bold ui-muted">Teléfono
                <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" className="mt-1 ui-field w-full" />
              </label>
            </>
          ) : null}
          <label className="block text-sm font-bold ui-muted">Correo electrónico
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" className="mt-1 ui-field w-full" required />
          </label>
          <label className="block text-sm font-bold ui-muted">Contraseña
            <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} className="mt-1 ui-field w-full" required />
          </label>
          {error ? <p role="alert" className="ui-notice" data-tone="danger">{error}</p> : null}
          {message ? <p role="status" className="ui-notice" data-tone="success">{message}</p> : null}
          <button disabled={isSubmitting} className="ui-button ui-primary w-full">
            {mode === 'login' ? <LogIn className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
            {isSubmitting ? 'Procesando…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
          </button>
        </form>
        <p className="mt-6 text-center text-xs ui-muted">¿Eres conductor? <Link to="/login" className="font-bold ui-link">Accede al panel profesional</Link></p>
      </section>
    </main>
  );
}
