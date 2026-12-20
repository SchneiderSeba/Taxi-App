import { ThemeButton } from '../shared/ui/ThemeButton';
import { useEffect, useState } from 'react';
import { ArrowLeft, LogOut, Save, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/useAuth';
import { getCustomerProfile, updateCustomerProfile } from '../features/customer/customer-profile.service';
import { useToast } from '../shared/ui/useToast';

export default function CustomerProfile() {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void getCustomerProfile(user.id)
      .then((profile) => {
        if (!active || !profile) return;
        setFullName(profile.full_name);
        setPhone(profile.phone ?? '');
      })
      .catch(() => { if (active) notify('No pudimos cargar tus datos.', 'error'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [notify, user]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !fullName.trim()) return;
    setIsSaving(true);
    try {
      await updateCustomerProfile(user.id, { fullName, phone });
      notify('Tus datos fueron actualizados.', 'success');
    } catch {
      notify('No pudimos guardar tus datos.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/customer');
  };

  return (
    <main className="ui-page min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link to="/customer" className="ui-button"><ArrowLeft className="h-4 w-4" /> Conductores</Link>
          <div className="flex gap-1"><ThemeButton /><button type="button" onClick={handleLogout} className="ui-button ui-danger"><LogOut className="h-4 w-4" /> Salir</button></div>
        </div>
        <section className="ui-panel p-4 sm:p-8">
          <div className="flex items-center gap-4">
            <div className="ui-badge h-12 w-12 justify-center" data-tone="success"><UserRound className="h-7 w-7" /></div>
            <div><p className="ui-badge" data-tone="success">Perfil del pasajero</p><h1 className="ui-title">Tus datos</h1></div>
          </div>
          {isLoading ? <p className="mt-8 text-sm font-medium ui-muted">Cargando información…</p> : (
            <form onSubmit={handleSave} className="mt-8 space-y-5">
              <label className="block text-sm font-bold ui-muted">Correo electrónico
                <input value={user?.email ?? ''} disabled className="mt-1 ui-field w-full" />
              </label>
              <label className="block text-sm font-bold ui-muted">Nombre completo
                <input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" required maxLength={120} className="mt-1 ui-field w-full" />
              </label>
              <label className="block text-sm font-bold ui-muted">Teléfono
                <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" maxLength={30} className="mt-1 ui-field w-full" />
              </label>
              <button disabled={isSaving} className="inline-ui-button ui-primary w-full"><Save className="h-5 w-5" /> {isSaving ? 'Guardando…' : 'Guardar cambios'}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
