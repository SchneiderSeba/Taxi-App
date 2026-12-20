import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Phone,
  MapPin,
  Search,
  Loader2,
  Send,
  Clock,
  CheckCircle,
  LogIn,
  Moon,
  Sun,
  UserCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Profile } from '../types';
import CustomerTripCard from './CustomerTripCard';
import { NewTripForm } from './NewTripForm';
import BackGround from './UI/BackGround';
import { serviceErrorMessage } from '../lib/serviceError';
import {
  cancelCustomerTrip,
  subscribeToCustomerTrip,
  getLastCustomerTrip,
  listAvailableDrivers,
  requestCustomerTrip,
  type CustomerTrip,
} from '../features/drivers/driver.service';
import { useAuth } from '../features/auth/useAuth';
import { getCustomerProfile, type CustomerProfile } from '../features/customer/customer-profile.service';
import { isActive } from '../features/trips/lifecycle';
import { getGuestCredential } from '../features/customer/guest-session';

export interface TripRequestForm {
  passengerName: string;
  pickup?: string;
  destination?: string;
  phone?: string;
  preferredTime?: string;
}

export type RequestStatusCard = CustomerTrip;

const initialFormState: TripRequestForm = {
  passengerName: '',
  pickup: '',
  destination: '',
  phone: '',
  preferredTime: '',
};


const CustomerView = () => {
  const { accountType, isAuthenticated, isInitializing, user } = useAuth();
  const [drivers, setDrivers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<Profile | null>(null);
  const [form, setForm] = useState<TripRequestForm>(initialFormState);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [scopedRequest, setScopedRequest] = useState<{ scope: string; trip: RequestStatusCard } | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  
  const [guestCredential, setGuestCredential] = useState<string | null>(null);
  useEffect(() => {
    if (!isInitializing && !user && !guestCredential) setGuestCredential(getGuestCredential());
  }, [guestCredential, isInitializing, user]);
  const customerId = isInitializing ? null : user ? (accountType === 'customer' ? user.id : null) : guestCredential;
  const lastRequestId = useRef<number | undefined>(undefined);
  const cancelKey = useRef<{ tripId: number; status: string; key: string } | undefined>(undefined);
  const lastRequest = customerId && scopedRequest?.scope === customerId ? scopedRequest.trip : null;

  useEffect(() => {
    if (!user || accountType !== 'customer') {
      setCustomerProfile(null);
      return;
    }
    let active = true;
    void getCustomerProfile(user.id)
      .then((profile) => { if (active) setCustomerProfile(profile); })
      .catch(() => { if (active) setCustomerProfile(null); });
    return () => { active = false; };
  }, [accountType, user]);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      setDrivers(await listAvailableDrivers());
    } catch (error) {
      setListError(serviceErrorMessage(
        error instanceof Error ? error : null,
        'No pudimos cargar la lista de conductores. Intenta nuevamente en unos segundos.'
      ));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const refresh = () => { if (!document.hidden && navigator.onLine) void loadDrivers(); };
    refresh();
    const interval = window.setInterval(refresh, 90_000);
    window.addEventListener('online', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('online', refresh); };
  }, [loadDrivers]);

  const record = useCallback((scope: string, trip: CustomerTrip | null) => {
    if (!trip) return;
    setScopedRequest(current => {
      if (current?.scope === scope && (current.trip.tripId > trip.tripId ||
        (current.trip.tripId === trip.tripId && (current.trip.updatedAt ?? '') > (trip.updatedAt ?? '')))) return current;
      return { scope, trip };
    });
  }, []);

  useEffect(() => {
    if (!customerId) return;
    const scope = customerId;
    let valid = true;
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void getLastCustomerTrip(scope)
        .then(trip => { if (valid) record(scope, trip); }).catch(() => {});
    };
    refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { valid = false; window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [customerId, record]);

  const activeTripId = lastRequest && isActive(lastRequest.status) ? lastRequest.tripId : undefined;
  const expiresAt = lastRequest?.status === 'requested' ? lastRequest.expiresAt : undefined;
  const canSubscribe = isAuthenticated && accountType === 'customer';
  useEffect(() => {
    if (!customerId || !activeTripId) return;
    const scope = customerId;
    const id = activeTripId;
    let valid = true;
    let connected = false;
    let running = false;
    let queued = false;
    let failures = 0;
    let timer: number | undefined;
    const canRead = () => valid && navigator.onLine && !document.hidden;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!canRead() || (connected && failures === 0)) return;
      timer = window.setTimeout(() => { void refresh(); }, Math.min(60_000, 10_000 * 2 ** failures));
    };
    const refresh = async () => {
      if (!canRead()) return;
      if (running) { queued = true; return; }
      running = true;
      window.clearTimeout(timer);
      try {
        const trip = await getLastCustomerTrip(scope, id);
        if (valid) record(scope, trip);
        failures = 0;
      } catch { failures = Math.min(3, failures + 1); }
      finally {
        running = false;
        if (queued) { queued = false; void refresh(); }
        else schedule();
      }
    };
    const onResume = () => { if (canRead()) void refresh(); else window.clearTimeout(timer); };
    const stop = canSubscribe ? subscribeToCustomerTrip(id, onResume, ready => {
      connected = ready;
      if (ready) onResume(); else schedule();
    }) : undefined;
    // The initial identity snapshot already supplied the state; reconcile after subscribing
    // or when a local submission supplied only an optimistic snapshot.
    if (!expiresAt && lastRequestId.current === id) onResume(); else schedule();
    const expiry = expiresAt ? window.setTimeout(onResume, Math.max(100, Date.parse(expiresAt) - Date.now() + 100)) : undefined;
    window.addEventListener('online', onResume);
    window.addEventListener('offline', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      valid = false; stop?.(); window.clearTimeout(timer); window.clearTimeout(expiry);
      window.removeEventListener('online', onResume); window.removeEventListener('offline', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [customerId, activeTripId, expiresAt, canSubscribe, record]);

  async function cancelTrip() {
    if (!customerId || !lastRequest) return;
    if (cancelKey.current?.tripId !== lastRequest.tripId || cancelKey.current?.status !== lastRequest.status) {
      cancelKey.current = { tripId: lastRequest.tripId, status: lastRequest.status, key: crypto.randomUUID() };
    }
    try { await cancelCustomerTrip(customerId, lastRequest, cancelKey.current.key); }
    finally { record(customerId, await getLastCustomerTrip(customerId, lastRequest.tripId).catch(() => null)); }
  }

  const filteredDrivers = useMemo(() => {
    if (!search.trim()) return drivers;
    const term = search.toLowerCase();
    return drivers.filter(driver => {
      const fields = [driver.username, driver.carModel, driver.carPlate, driver.phone, driver.displayName, driver.available?.toString()].filter(
        (value): value is string => Boolean(value)
      );
      return fields.some(field => field.toLowerCase().includes(term));
    });
  }, [drivers, search]);

  const handleOpenRequest = (driver: Profile) => {
    setSelectedDriver(driver);
    setForm({
      ...initialFormState,
      passengerName: customerProfile?.full_name ?? '',
      phone: customerProfile?.phone ?? '',
    });
    setConfirmation(null);
    setFormError(null);
  };

  const handleChange = (field: keyof TripRequestForm, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedDriver) return;
    if (!customerId) {
      setFormError('No pudimos inicializar tu solicitud. Recarga la página e intenta nuevamente.');
      return;
    }

    const { passengerName, pickup, destination, phone, preferredTime } = form;

    if (!passengerName?.trim() || !pickup?.trim() || !destination?.trim()) {
      setFormError('Nombre, punto de partida y destino son obligatorios.');
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      const data = await requestCustomerTrip({
        customerId,
        ownerId: selectedDriver.owner_id,
        passengerName,
        pickup,
        destination,
        phone,
        preferredTime,
      });
      lastRequestId.current = data.trip_id;
      setConfirmation('Tu solicitud fue enviada. Espera la confirmación del conductor.');
      setScopedRequest({ scope: customerId, trip: {
        tripId: data.trip_id,
        driverName: selectedDriver.username ?? 'Conductor',
        pickup,
        destination,
        preferredTime: undefined,
        createdAt: data.created_at,
        status: 'requested',
      } });
      setSelectedDriver(null);
      setForm(initialFormState);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : serviceErrorMessage(null));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    
    <div className={darkMode ? 'dark' : ''}>
      <div className="fixed top-0 left-0 w-full h-full z-0 dark:bg-gray-900">
            <BackGround
              colorStops={["#059669", "#14b8a6", "#047857"]}
              blend={0.8}
              amplitude={0.8}
              speed={0.8}
            />
          </div>
      
      <div className="relative min-h-screen bg-transparent">
        
        <div className="flex justify-end gap-2 px-3 sm:px-6 pt-4 sm:pt-6">
          {isAuthenticated ? (
            <Link
              to={accountType === 'driver' ? '/driver' : '/customer/profile'}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/60 bg-white/60 px-4 py-2 text-xs font-bold text-slate-800 shadow-sm backdrop-blur hover:bg-white/80 sm:text-sm"
            >
              <UserCircle className="h-4 w-4" /> {accountType === 'driver' ? 'Panel conductor' : 'Mi perfil'}
            </Link>
          ) : (
            <Link to="/customer/login" className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 sm:text-sm">
              <LogIn className="h-4 w-4" /> Ingresar
            </Link>
          )}
          
          <button
            type="button"
            onClick={() => setDarkMode(prev => !prev)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full border border-gray-200 dark:border-gray-700 bg-white/25 dark:bg-gray-800 text-gray-700 dark:text-gray-100 text-xs sm:text-sm font-semibold shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors min-h-[40px]"
          >
            {darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            <span className="hidden xs:inline">{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>
          </button>
        </div>

        <section className="px-4 sm:px-6 pt-8 sm:pt-16 pb-6 sm:pb-10 text-center max-w-4xl mx-auto">
          <span className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full bg-emerald-100 text-emerald-700 text-xs sm:text-sm font-semibold mb-3 sm:mb-4">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            {isAuthenticated && accountType === 'customer' ? 'Tu cuenta está sincronizada' : 'Solicita tu viaje sin registrarte'}
          </span>
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-white mb-3 sm:mb-4 leading-tight">
            Encuentra conductores de confianza en segundos
          </h1>
          <p className="text-sm sm:text-base lg:text-lg text-gray-600 dark:text-gray-300 leading-relaxed">
            Explora la flota disponible, conoce a cada conductor y envía una solicitud de viaje. Tu pedido queda en estado
            "pendiente" hasta que el conductor lo apruebe.
          </p>
          {!isAuthenticated && (
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              Puedes reservar como invitado y consultar el estado desde este navegador durante 24 horas.
              Si quieres pagar en línea, inicia sesión antes de solicitar el viaje.
            </p>
          )}
          {confirmation && (
            <div className="mt-4 sm:mt-6 inline-flex items-center gap-2 bg-emerald-100 text-emerald-800 px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-semibold">
              <CheckCircle className="w-4 h-4 shrink-0" />
              {confirmation}
            </div>
          )}
        </section>

        {lastRequest && (
          <CustomerTripCard key={lastRequest.tripId} lastRequest={lastRequest} canPay={accountType === 'customer'} onCancel={cancelTrip} />
        )}

        <section className="px-4 sm:px-6 pb-12 sm:pb-20 max-w-6xl mx-auto">
          <div className="bg-white/25 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl sm:rounded-2xl shadow-xl p-4 sm:p-6 mb-6 sm:mb-8">
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-start sm:items-center">
              <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                  <Car className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-700" />
                </div>
                <div className="text-left">
                  <p className="text-xs sm:text-sm text-gray-500">Conductores verificados</p>
                  <p className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">{drivers.length} disponibles</p>
                </div>
              </div>

              <div className="flex-1 w-full">
                <label className="sr-only" htmlFor="driver-search">
                  Buscar conductor
                </label>
                <div className="relative">
                  <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-gray-400 shrink-0" size={18} />
                  <input
                    id="driver-search"
                    type="text"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="Buscar por nombre, auto, patente o teléfono"
                    className="w-full pl-10 sm:pl-12 pr-3 sm:pr-4 py-2.5 sm:py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-sm sm:text-base min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          </div>

          {loading && (
            <div className="flex justify-center py-12 sm:py-16">
              <Loader2 className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-500 animate-spin" />
            </div>
          )}

          {!loading && listError && (
            <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-800 rounded-xl p-4 sm:p-6 text-center text-sm sm:text-base">
              <p>{listError}</p>
              <button type="button" onClick={() => { void loadDrivers(); }} className="mt-4 rounded-xl bg-red-700 px-4 py-2 font-bold text-white hover:bg-red-800">
                Reintentar
              </button>
            </div>
          )}

          {!loading && !listError && filteredDrivers.length === 0 && (
            <div className="bg-white dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-700 rounded-xl sm:rounded-2xl p-6 sm:p-10 text-center">
              <p className="text-base sm:text-lg text-gray-600 dark:text-gray-300">No encontramos conductores con ese criterio.</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-2">Prueba con otro nombre o revisa más tarde.</p>
            </div>
          )}

          {!loading && !listError && filteredDrivers.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {filteredDrivers.map(driver => (
                <article
                  key={driver.id}
                  className={`bg-white/25 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-lg flex flex-col ${
                    !driver.available ? 'opacity-40' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 sm:gap-4 mb-3 sm:mb-4">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold uppercase shrink-0">
                      {driver.pictureUrl ? (
                        <img src={driver.pictureUrl} alt={driver.username ?? 'Conductor'} className="w-full h-full rounded-full object-cover" />
                      ) : (
                        <span className="text-sm sm:text-base">{driver.username?.slice(0, 2) || 'DR'}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-xl font-semibold text-gray-900 dark:text-white truncate">{driver.displayName || driver.username}</h3>
                      <p className="text-xs sm:text-sm text-gray-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span className="truncate">{driver.available ? 'Disponible hoy' : 'No disponible'}</span>
                        <span className={`inline-block w-2 h-2 sm:w-3 sm:h-3 rounded-full ml-1 shrink-0 ${
                          driver.available ? 'bg-green-500' : 'bg-red-500'
                        }`} />
                      </p>
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3 sm:p-4 mb-3 sm:mb-4 flex-1">
                    <p className="text-[10px] sm:text-sm text-gray-500 uppercase tracking-wide">Vehículo</p>
                    <p className="text-sm sm:text-lg font-semibold text-gray-900 dark:text-white mt-0.5 sm:mt-1 truncate">{driver.carModel || 'Modelo no informado'}</p>
                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 truncate">Patente: {driver.carPlate || 'N/D'}</p>
                  </div>

                  <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300 mb-3 sm:mb-4 text-xs sm:text-sm">
                    <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="truncate">{driver.phone || 'Sin teléfono'}</span>
                  </div>

                  <button
                    onClick={() => handleOpenRequest(driver)}
                    disabled={!driver.available}
                    className={`mt-auto inline-flex items-center justify-center gap-1.5 sm:gap-2 w-full py-2.5 sm:py-3 rounded-xl font-semibold focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors text-sm sm:text-base min-h-[44px] ${
                      driver.available
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                        : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    {driver.available ? 'Solicitar viaje' : 'No disponible'}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {selectedDriver && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto"
          onClick={(e) => {
            // Cerrar si se hace clic en el fondo
            if (e.target === e.currentTarget) {
              setSelectedDriver(null);
            }
          }}
        >
          <div className="bg-white/25 dark:bg-gray-900 rounded-xl sm:rounded-2xl shadow-2xl max-w-lg w-full my-4 sm:my-8">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-800">
              <div>
                <p className="text-xs sm:text-sm text-gray-500">Solicitar viaje con</p>
                <h3 className="text-base sm:text-xl font-semibold text-gray-900 dark:text-white truncate">{selectedDriver.displayName || selectedDriver.username}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDriver(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl sm:text-3xl leading-none w-8 h-8 flex items-center justify-center shrink-0 min-h-[44px] min-w-[44px]"
              >
                ×
              </button>
            </div>

            <NewTripForm
              handleSubmitRequest={handleSubmitRequest}
              handleChange={handleChange}
              passengerName={form.passengerName}
              pickup={form.pickup || ''}
              destination={form.destination || ''}
              phone={form.phone || ''}
              preferredTime={form.preferredTime || ''}
              formError={formError}
              setSelectedDriver={setSelectedDriver}
              submitting={submitting}
            />

          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default CustomerView;
