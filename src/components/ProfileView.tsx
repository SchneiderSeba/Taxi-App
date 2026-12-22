import { Settings, TrendingUp, Fuel, FileText, Shield, User2, History } from 'lucide-react';
import { useEffect, useState } from 'react';
import ExpenseTracker from './ExpenseTracker';
import EarningsReport from './EarningsReport';
import ProfileCard from './ProfileCard';
import { Expense, Profile, Trip, UserSettings, ProfileEditableField } from '../types';
import ProfileDashboard from './ProfileDashboard';
import { useAuth } from '../features/auth/useAuth';
import { getDriverProfile, updateDriverProfile } from '../features/profile/profile.service';
import { ModalDialog } from '../shared/ui/ModalDialog';
import type { DriverTripFilter } from '../features/trips/driver-search.service';
import { useToast } from '../shared/ui/useToast';

type ActiveTab = 'settings' | 'earnings' | 'profile' | 'history';
type EditableProfileField = ProfileEditableField;

interface ProfileViewProps {
  settings: UserSettings | null;
  settingsSource: 'server' | 'cache' | null;
  settingsWritable: boolean;
  retryFinances: () => void;
  onUpdateSettings: (settings: UserSettings) => Promise<void>;
  expenses: Expense[] | null;
  onAddExpense: (expense: Omit<Expense, 'id' | 'date' | 'owner_id'>) => Promise<void>;
  trips: Trip[];
  history: { filter: DriverTripFilter; query: string };
  onHistoryChange: (filter: DriverTripFilter, query: string) => void;
}

export default function ProfileView({ settings, settingsSource, settingsWritable, retryFinances, onUpdateSettings, expenses, onAddExpense, trips, history, onHistoryChange }: ProfileViewProps) {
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
    if (!tempSettings || !settingsWritable) return;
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
      <section className="ui-panel space-y-2 p-4 sm:p-6">
        <p className="ui-badge" data-tone="success">Centro del conductor</p>
        <h1 className="ui-title">Tu perfil</h1>
        <p className="ui-muted max-w-2xl text-sm">Consultá tus viajes y cobros, registrá gastos y actualizá tus datos.</p>
        {user?.email && <p className="ui-muted text-sm">{user.email}</p>}
      </section>
      <section className="ui-panel" aria-label="Perfil del conductor">
        <nav aria-label="Secciones del perfil" className="grid grid-cols-2 gap-1 border-b p-2 [border-color:var(--border)] sm:grid-cols-4">
          {([
            ['history', History, 'Historial'], ['earnings', TrendingUp, 'Ganancias'],
            ['settings', Settings, 'Configuración'], ['profile', User2, 'Datos'],
          ] as const).map(([id, Icon, label]) => <button key={id} type="button" className="ui-tab"
            onClick={() => setActiveTab(id)} aria-pressed={activeTab === id}>
            <Icon size={16} aria-hidden /> {label}
          </button>)}
        </nav>

        <div className="p-4 sm:p-7">
          {(activeTab === 'settings' || activeTab === 'earnings') && <div className="mb-4 space-y-2">
            {settingsSource === 'cache' && <p role="status" className="ui-notice">Sin conexión al servicio. Configuración de tu cuenta guardada en este dispositivo; solo lectura.</p>}
            {!settings && <p className="ui-muted">Configuración no disponible.</p>}
            {!expenses && <p className="ui-muted">Historial de gastos no disponible.</p>}
            {(!settings || !expenses || !settingsWritable) && <button className="ui-button" onClick={retryFinances}>Reintentar finanzas</button>}
          </div>}
          {activeTab === 'settings' && settings && (
            <div className="space-y-4 sm:space-y-6">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Costos Fijos Mensuales</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="ui-card p-4">
                    <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                      <div className="ui-badge flex h-9 w-9 shrink-0 justify-center" data-tone="success">
                        <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <label htmlFor="insurance" className="font-semibold text-sm sm:text-base">
                        Seguro (mensual)
                      </label>
                    </div>
                    {editMode && settingsWritable && tempSettings ? (
                      <div className="relative">
                        <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 ui-muted font-medium text-sm sm:text-base">$</span>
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
                          className="ui-field w-full ui-field-prefixed"
                          step="0.01"
                          min="0"
                        />
                      </div>
                    ) : (
                      <p className="text-xl sm:text-2xl font-bold">${settings.insuranceMonthly.toFixed(2)}</p>
                    )}
                  </div>

                  <div className="ui-card p-4">
                    <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                      <div className="ui-badge flex h-9 w-9 shrink-0 justify-center" data-tone="success">
                        <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <label htmlFor="registration" className="font-semibold text-sm sm:text-base">
                        Patente (mensual)
                      </label>
                    </div>
                    {editMode && settingsWritable && tempSettings ? (
                      <div className="relative">
                        <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 ui-muted font-medium text-sm sm:text-base">$</span>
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
                          className="ui-field w-full ui-field-prefixed"
                          step="0.01"
                          min="0"
                        />
                      </div>
                    ) : (
                      <p className="text-xl sm:text-2xl font-bold">${settings.registrationMonthly.toFixed(2)}</p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Costo por Unidad</h2>
                <div className="ui-card p-4">
                  <div className="flex items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                    <div className="ui-badge flex h-9 w-9 shrink-0 justify-center" data-tone="success">
                      <Fuel className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <label htmlFor="gas" className="font-semibold text-sm sm:text-base">
                      Gas (por carga)
                    </label>
                  </div>
                  {editMode && settingsWritable && tempSettings ? (
                    <div className="relative">
                      <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 ui-muted font-medium text-sm sm:text-base">$</span>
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
                        className="ui-field w-full ui-field-prefixed"
                        step="0.01"
                        min="0"
                      />
                    </div>
                  ) : (
                    <p className="text-xl sm:text-2xl font-bold">${settings.gasUnitCost.toFixed(2)}</p>
                  )}
                  <p className="text-xs sm:text-sm ui-muted mt-2">Costo de cada carga de combustible</p>
                </div>
              </div>

              <div className="flex gap-2 sm:gap-3 pt-4">
                {editMode && settingsWritable && tempSettings ? (
                  <>
                    <button
                      onClick={handleCancelSettings}
                      className="ui-button flex-1"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleSaveSettings}
                      disabled={isSavingSettings}
                      className="ui-button ui-primary flex-1"
                    >
                      {isSavingSettings ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                  </>
                ) : (
                  <button
                    disabled={!settingsWritable}
                    onClick={() => setEditMode(true)}
                    className="ui-button ui-primary w-full"
                  >
                    Editar Configuración
                  </button>
                )}
              </div>

              {expenses && <ExpenseTracker expenses={expenses} onAddExpense={onAddExpense} gasUnitCost={settings.gasUnitCost} writable={settingsWritable} />}
            </div>
          )}

          {activeTab === 'history' && <ProfileDashboard trips={trips} {...history} onChange={onHistoryChange} />}

          {activeTab === 'earnings' && expenses && settings && <EarningsReport expenses={expenses} settings={settings} />}

          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div>
                {userProfile ? (
                  <ProfileCard profile={userProfile} onEditField={openEditModal} />
                ) : (
                  <p className="ui-muted text-sm">No encontramos información de perfil todavía.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {isModalOpen && modalField && modalConfig && (
        <ModalDialog titleId="edit-driver-data" onClose={handleModalClose} className="max-w-md p-4 sm:p-6">
            <h3 id="edit-driver-data" className="ui-subtitle mb-4">
              Editar {modalConfig.title}
            </h3>
            
            {modalField === 'available' ? (
              <div className="space-y-2 sm:space-y-3">
                <div className="flex gap-2 sm:gap-3">
                  <button
                    data-initial-focus aria-pressed={modalValue === 'Sí'} onClick={() => setModalValue('Sí')}
                    className="ui-tab flex-1"
                  >
                    ✓ Disponible
                  </button>
                  <button
                    aria-pressed={modalValue === 'No'} onClick={() => setModalValue('No')}
                    className="ui-tab flex-1"
                  >
                    × No disponible
                  </button>
                </div>
                {modalConfig.helper && (
                  <p className="text-xs sm:text-sm ui-muted dark:text-gray-400">{modalConfig.helper}</p>
                )}
              </div>
            ) : (
              <>
                <input
                  data-initial-focus aria-label={`Editar ${modalConfig.title}`} value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                  className="ui-field w-full"
                  placeholder={modalConfig.placeholder}
                />
                {modalField === 'pictureUrl' && modalValue.trim() && (
                  <div className="mt-3 sm:mt-4">
                    <p className="text-xs sm:text-sm ui-muted dark:text-gray-400 mb-2">Vista previa:</p>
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
                  <p className="text-xs sm:text-sm ui-muted dark:text-gray-400 mt-2 sm:mt-3">{modalConfig.helper}</p>
                )}
              </>
            )}
            
            <div className="flex justify-end gap-2 sm:gap-3 mt-4 sm:mt-6">
              <button
                onClick={handleModalClose}
                className="ui-button"
                disabled={isSavingField}
              >
                Cancelar
              </button>
              <button
                onClick={handleModalSubmit}
                className="ui-button ui-primary"
                disabled={isSavingField}
              >
                {isSavingField ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
        </ModalDialog>
      )}
    </div>
  );
}
