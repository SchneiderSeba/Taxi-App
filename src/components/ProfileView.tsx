import { Settings, TrendingUp, Fuel, FileText, Shield, User2, History } from 'lucide-react';
import { useEffect, useState } from 'react';
import ExpenseTracker from './ExpenseTracker';
import EarningsReport from './EarningsReport';
import ProfileCard from './ProfileCard';
import { Expense, Profile, Trip, UserSettings, ProfileEditableField } from '../types';
import ProfileDashboard from './ProfileDashboard';
import { useAuth } from '../features/auth/useAuth';
import { getDriverProfile, updateDriverProfile } from '../features/profile/profile.service';
import { useToast } from '../shared/ui/useToast';

type ActiveTab = 'settings' | 'earnings' | 'profile' | 'history';
type EditableProfileField = ProfileEditableField;

interface ProfileViewProps {
  settings: UserSettings;
  onUpdateSettings: (settings: UserSettings) => Promise<void>;
  expenses: Expense[];
  onAddExpense: (expense: Omit<Expense, 'id' | 'date' | 'owner_id'>) => Promise<void>;
  trips: Trip[];
}

export default function ProfileView({ settings, onUpdateSettings, expenses, onAddExpense, trips }: ProfileViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [activeTab, setActiveTab] = useState<ActiveTab>('history');
  const [editMode, setEditMode] = useState(false);
  const [tempSettings, setTempSettings] = useState(settings);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalField, setModalField] = useState<EditableProfileField | null>(null);
  const [modalValue, setModalValue] = useState('');
  const [isSavingField, setIsSavingField] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const fieldMeta: Record<EditableProfileField, { title: string; placeholder: string; helper?: string }> = {
    carModel: {
      title: 'modelo del auto',
      placeholder: 'Ej: Toyota Corolla',
    },
    carPlate: {
      title: 'patente',
      placeholder: 'Ej: ABC123',
    },
    pictureUrl: {
      title: 'foto de perfil',
      placeholder: 'Pega la URL de tu imagen',
      helper: 'Puedes dejar vacío para volver al avatar por defecto.',
    },
    available: {
      title: 'disponibilidad',
      placeholder: 'Escribe Sí o No',
      helper: 'Indica si estás disponible para recibir viajes (Sí o No).',
    },
  };

  useEffect(() => {
    setTempSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void getDriverProfile(user.id)
      .then((profile) => { if (active) setUserProfile(profile); })
      .catch(() => { if (active) notify('No pudimos cargar tu perfil.', 'error'); });
    return () => { active = false; };
  }, [notify, user]);

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    try {
      await onUpdateSettings(tempSettings);
      setEditMode(false);
    } catch {
      // App muestra el error mediante el sistema global de notificaciones.
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleCancelSettings = () => {
    setTempSettings(settings);
    setEditMode(false);
  };

  const openEditModal = (field: EditableProfileField) => {
    if (!userProfile) return;
    setModalField(field);
    
    // Para el campo 'available', convertir booleano a string "Sí"/"No"
    if (field === 'available') {
      setModalValue(userProfile[field] ? 'Sí' : 'No');
    } else {
      setModalValue(userProfile[field] ?? '');
    }
    
    setIsModalOpen(true);
  };

  const handleModalClose = () => {
    if (isSavingField) return;
    setIsModalOpen(false);
    setModalField(null);
    setModalValue('');
  };

  const handleModalSubmit = async () => {
    if (!user || !modalField) return;
    setIsSavingField(true);

    let updatedValue: string | boolean | null;
    
    // Manejar campo booleano 'available'
    if (modalField === 'available') {
      const normalized = modalValue.trim().toLowerCase();
      updatedValue = normalized === 'sí' || normalized === 'si' || normalized === 'yes' || normalized === 'true';
    } else {
      updatedValue = modalValue.trim() || null;
    }

    try {
      const profile = await updateDriverProfile(user.id, modalField, updatedValue);
      setUserProfile(profile);
      setIsModalOpen(false);
      setModalField(null);
      setModalValue('');
      notify('Perfil actualizado.', 'success');
    } catch {
      notify('No pudimos actualizar el perfil.', 'error');
    } finally {
      setIsSavingField(false);
    }
  };

  const modalConfig = modalField ? fieldMeta[modalField] : null;

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-5 shadow-2xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/65 sm:p-8">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal-400/20 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-100/90 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">
            <User2 className="h-3.5 w-3.5" /> Centro del conductor
          </span>
          <h1 className="truncate text-3xl font-black tracking-tight text-slate-950 dark:text-white sm:text-5xl">Tu operación, bajo control</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">Configura tus costos, consulta ganancias y mantén al día los datos que verán tus pasajeros.</p>
          {user?.email && <p className="mt-4 text-xs font-semibold text-emerald-800 dark:text-emerald-200">{user.email}</p>}
        </div>
      </section>

      <div className="overflow-hidden rounded-3xl border border-white/60 bg-white/60 shadow-2xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/65">
        <div aria-label="Secciones del perfil" className="grid grid-cols-2 gap-2 border-b border-slate-200/70 p-2 dark:border-white/10 sm:grid-cols-4">
          <button
            onClick={() => setActiveTab('settings')} aria-pressed={activeTab === 'settings'}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 sm:gap-2 sm:px-6 sm:text-base ${
              activeTab === 'settings'
                ? 'bg-slate-950 text-white shadow-md dark:bg-white dark:text-slate-950'
                : 'text-slate-500 hover:bg-white/70 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="hidden sm:inline">Configuración</span>
            <span className="sm:hidden">Config</span>
          </button>
          <button
            onClick={() => setActiveTab('earnings')} aria-pressed={activeTab === 'earnings'}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 sm:gap-2 sm:px-6 sm:text-base ${
              activeTab === 'earnings'
                ? 'bg-slate-950 text-white shadow-md dark:bg-white dark:text-slate-950'
                : 'text-slate-500 hover:bg-white/70 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            Ganancias
          </button>
          <button
            onClick={() => setActiveTab('profile')} aria-pressed={activeTab === 'profile'}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 sm:gap-2 sm:px-6 sm:text-base ${
              activeTab === 'profile'
                ? 'bg-slate-950 text-white shadow-md dark:bg-white dark:text-slate-950'
                : 'text-slate-500 hover:bg-white/70 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
          >
            <User2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            Datos
          </button>
          <button type="button" onClick={() => setActiveTab('history')} aria-pressed={activeTab === 'history'}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-bold sm:text-base ${activeTab === 'history'
              ? 'bg-slate-950 text-white shadow-md dark:bg-white dark:text-slate-950'
              : 'text-slate-500 hover:bg-white/70 dark:text-slate-400 dark:hover:bg-white/10'}`}>
            <History aria-hidden className="h-4 w-4 shrink-0" /> Historial
          </button>
        </div>

        <div className="p-4 sm:p-7">
          {activeTab === 'settings' && (
            <div className="space-y-4 sm:space-y-6">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-3 sm:mb-4">Costos Fijos Mensuales</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 to-blue-100/60 p-4 shadow-sm sm:p-5">
                    <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-blue-600 rounded-lg flex items-center justify-center shrink-0">
                        <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                      <label htmlFor="insurance" className="font-semibold text-gray-900 text-sm sm:text-base">
                        Seguro (mensual)
                      </label>
                    </div>
                    {editMode ? (
                      <div className="relative">
                        <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base">$</span>
                        <input
                          type="number"
                          id="insurance"
                          value={tempSettings.insuranceMonthly}
                          onChange={(e) =>
                            setTempSettings({
                              ...tempSettings,
                              insuranceMonthly: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full pl-7 sm:pl-8 pr-3 sm:pr-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none bg-white text-sm sm:text-base min-h-[44px]"
                          step="0.01"
                          min="0"
                        />
                      </div>
                    ) : (
                      <p className="text-xl sm:text-2xl font-bold text-gray-900">${settings.insuranceMonthly.toFixed(2)}</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-purple-200/80 bg-gradient-to-br from-purple-50/90 to-purple-100/60 p-4 shadow-sm sm:p-5">
                    <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-purple-600 rounded-lg flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                      <label htmlFor="registration" className="font-semibold text-gray-900 text-sm sm:text-base">
                        Patente (mensual)
                      </label>
                    </div>
                    {editMode ? (
                      <div className="relative">
                        <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base">$</span>
                        <input
                          type="number"
                          id="registration"
                          value={tempSettings.registrationMonthly}
                          onChange={(e) =>
                            setTempSettings({
                              ...tempSettings,
                              registrationMonthly: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full pl-7 sm:pl-8 pr-3 sm:pr-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none bg-white text-sm sm:text-base min-h-[44px]"
                          step="0.01"
                          min="0"
                        />
                      </div>
                    ) : (
                      <p className="text-xl sm:text-2xl font-bold text-gray-900">${settings.registrationMonthly.toFixed(2)}</p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-3 sm:mb-4">Costo por Unidad</h2>
                <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-emerald-100/60 p-4 shadow-sm sm:p-5">
                  <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 bg-emerald-600 rounded-lg flex items-center justify-center shrink-0">
                      <Fuel className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </div>
                    <label htmlFor="gas" className="font-semibold text-gray-900 text-sm sm:text-base">
                      Gas (por carga)
                    </label>
                  </div>
                  {editMode ? (
                    <div className="relative">
                      <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base">$</span>
                      <input
                        type="number"
                        id="gas"
                        value={tempSettings.gasUnitCost}
                        onChange={(e) =>
                          setTempSettings({
                            ...tempSettings,
                            gasUnitCost: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-full pl-7 sm:pl-8 pr-3 sm:pr-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none bg-white text-sm sm:text-base min-h-[44px]"
                        step="0.01"
                        min="0"
                      />
                    </div>
                  ) : (
                    <p className="text-xl sm:text-2xl font-bold text-gray-900">${settings.gasUnitCost.toFixed(2)}</p>
                  )}
                  <p className="text-xs sm:text-sm text-gray-600 mt-2">Costo de cada carga de combustible</p>
                </div>
              </div>

              <div className="flex gap-2 sm:gap-3 pt-4">
                {editMode ? (
                  <>
                    <button
                      onClick={handleCancelSettings}
                      className="flex-1 px-4 sm:px-5 py-2.5 sm:py-3 border-2 border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-all duration-200 text-sm sm:text-base min-h-[44px]"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={isSavingSettings}
                      className="flex-1 px-4 sm:px-5 py-2.5 sm:py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-all duration-200 shadow-md hover:shadow-lg text-sm sm:text-base min-h-[44px]"
                    >
                      {isSavingSettings ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setEditMode(true)}
                    className="w-full px-4 sm:px-5 py-2.5 sm:py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-all duration-200 shadow-md hover:shadow-lg text-sm sm:text-base min-h-[44px]"
                  >
                    Editar Configuración
                  </button>
                )}
              </div>

              <ExpenseTracker expenses={expenses} onAddExpense={onAddExpense} gasUnitCost={settings.gasUnitCost} />
            </div>
          )}

          {activeTab === 'history' && <ProfileDashboard trips={trips} />}

          {activeTab === 'earnings' && <EarningsReport expenses={expenses} settings={settings} />}

          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div>
                {userProfile ? (
                  <ProfileCard profile={userProfile} onEditField={openEditModal} />
                ) : (
                  <p className="text-gray-500 text-sm">No encontramos información de perfil todavía.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && modalField && modalConfig && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm z-50 px-4">
          <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white mb-3 sm:mb-4">
              Editar {modalConfig.title}
            </h3>
            
            {modalField === 'available' ? (
              <div className="space-y-2 sm:space-y-3">
                <div className="flex gap-2 sm:gap-3">
                  <button
                    onClick={() => setModalValue('Sí')}
                    className={`flex-1 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg border-2 font-medium transition-all text-sm sm:text-base min-h-[44px] ${
                      modalValue === 'Sí'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400'
                    }`}
                  >
                    ✓ Disponible
                  </button>
                  <button
                    onClick={() => setModalValue('No')}
                    className={`flex-1 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg border-2 font-medium transition-all text-sm sm:text-base min-h-[44px] ${
                      modalValue === 'No'
                        ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                        : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-red-400'
                    }`}
                  >
                    × No disponible
                  </button>
                </div>
                {modalConfig.helper && (
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">{modalConfig.helper}</p>
                )}
              </div>
            ) : (
              <>
                <input
                  value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm sm:text-base min-h-[44px]"
                  placeholder={modalConfig.placeholder}
                />
                {modalField === 'pictureUrl' && modalValue.trim() && (
                  <div className="mt-3 sm:mt-4">
                    <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-2">Vista previa:</p>
                    <img
                      src={modalValue}
                      alt="Vista previa de perfil"
                      className="w-24 h-24 sm:w-32 sm:h-32 object-cover rounded-full border border-gray-200 dark:border-gray-700"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}
                {modalConfig.helper && (
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-2 sm:mt-3">{modalConfig.helper}</p>
                )}
              </>
            )}
            
            <div className="flex justify-end gap-2 sm:gap-3 mt-4 sm:mt-6">
              <button
                onClick={handleModalClose}
                className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg border border-gray-300 text-gray-700 dark:text-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-sm sm:text-base min-h-[44px]"
                disabled={isSavingField}
              >
                Cancelar
              </button>
              <button
                onClick={handleModalSubmit}
                className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-60 text-sm sm:text-base min-h-[44px]"
                disabled={isSavingField}
              >
                {isSavingField ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
