import { ThemeButton } from '../shared/ui/ThemeButton';
import { Link } from 'react-router-dom';
import { Chrome } from 'lucide-react';
import { useState } from 'react';
import BackGround from './UI/BackGround';
import { serviceErrorMessage } from '../lib/serviceError';
import { sendMagicLink, signInWithGoogle, signInWithPassword } from '../features/auth/auth.service';


export default function Login() {
  const [registerEmail, setRegisterEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registerError, setRegisterError] = useState('');
  const [registerSuccess, setRegisterSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError('');
    setRegisterSuccess('');
    if (!registerEmail || !password) {
      setRegisterError('Completa todos los campos.');
      return;
    }
    setIsSubmitting(true);
    try {
      await signInWithPassword(registerEmail.trim(), password);
    } catch (error) {
      setRegisterError(serviceErrorMessage(error instanceof Error ? error : null));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMagicLink = async () => {
    setRegisterError('');
    setRegisterSuccess('');
    if (!registerEmail.trim()) {
      setRegisterError('Ingresa tu correo para recibir el enlace.');
      return;
    }
    setIsSubmitting(true);
    try {
      await sendMagicLink(registerEmail.trim());
      setRegisterSuccess('Revisa tu correo para continuar.');
    } catch (error) {
      setRegisterError(serviceErrorMessage(error instanceof Error ? error : null));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterByGoogle = async () => {
    setRegisterError('');
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setRegisterError(serviceErrorMessage(error instanceof Error ? error : null));
      setIsSubmitting(false);
    }
  };

  return (
    <>
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
      <BackGround
        colorStops={["#059669", "#14b8a6", "#047857"]}
        blend={0.8}
        amplitude={0.8}
        speed={0.8}
      />
    </div>
    
      <div className="driver-login relative z-10 flex min-h-screen items-center justify-center p-3 sm:p-4">
        
        <div className="w-full max-w-md">
          <div className="mb-3 flex items-center justify-between"><Link to="/customer" className="ui-button">Buscar conductor</Link><ThemeButton /></div>

          
          <div className="text-center mb-6 sm:mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-emerald-600 dark:bg-emerald-800 rounded-xl mb-3 sm:mb-4">
              <svg className="w-8 h-8 sm:w-10 sm:h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h1 className="mb-2 text-3xl font-bold sm:text-4xl">TaxiTrack</h1>
            <p className="text-sm sm:text-base ui-muted dark:text-gray-300">Gestiona tus viajes y ganancias</p>
          </div>

          <div className="ui-panel p-5 sm:p-8">
            <h2 className="ui-subtitle mb-4">Iniciar sesión</h2>

            <button
              onClick={handleRegisterByGoogle}
              disabled={isSubmitting}
              className="ui-button w-full"
            >
              <Chrome className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              Continuar con Google
            </button>

            {/* Sección de registro con email */}
            <div className="my-6 sm:my-8 flex items-center gap-2">
              <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
              <span className="ui-muted text-xs sm:text-sm whitespace-nowrap">o acceder con credenciales</span>
              <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
            </div>
            <form onSubmit={handlePasswordLogin} className="space-y-3 sm:space-y-4">
              <input
                type="email"
                className="ui-field w-full"
                aria-label="Correo electrónico" placeholder="Correo electrónico"
                value={registerEmail}
                onChange={e => setRegisterEmail(e.target.value)}
                autoComplete="email"
              />
              <input
                type="password"
                className="ui-field w-full"
                aria-label="Contraseña" placeholder="Contraseña"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              {registerError && <p role="alert" className="ui-notice" data-tone="danger">{registerError}</p>}
              {registerSuccess && <p role="status" className="ui-notice" data-tone="success">{registerSuccess}</p>}
              <button
                type="submit"
                disabled={isSubmitting}
                className="ui-button ui-primary w-full"
              >
                {isSubmitting ? 'Procesando...' : 'Ingresar al panel'}
              </button>
              <button type="button" onClick={handleMagicLink} disabled={isSubmitting} className="ui-button w-full">
                Enviarme un enlace de acceso
              </button>
            </form>

            <p className="text-xs sm:text-sm ui-muted dark:text-gray-400 text-center mt-4 sm:mt-6">
              Al iniciar sesión, aceptas nuestros términos y condiciones
            </p>
          </div>

          <div className="mt-6 sm:mt-8 text-center">
            <p className="text-xs sm:text-sm ui-muted dark:text-gray-300">
              Acceso exclusivo para conductores registrados
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
