import { ThemeButton } from '../shared/ui/ThemeButton';
import { useMemo, useState } from 'react';
import { Car, Phone, MapPin, Search, Send, Clock, CheckCircle, LogIn, UserCircle, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Profile } from '../types';
import CustomerTripCard from './CustomerTripCard';
import { TripRequestDialog } from './TripRequestDialog';
import BackGround from './UI/BackGround';
import { BackgroundMotionButton } from './UI/BackgroundMotionButton';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import { useCustomerIdentity } from '../features/customer/useCustomerIdentity';
import { useDriverDirectory } from '../features/customer/useDriverDirectory';
import { useCustomerReservation, type TripRequestForm } from '../features/customer/useCustomerReservation';

const colors = ['#059669', '#14b8a6', '#047857'];
type Identity = ReturnType<typeof useCustomerIdentity>;

function CustomerWorkspace({ identity, directory }: { identity: Identity; directory: ReturnType<typeof useDriverDirectory> }) {
  const { accountType, isAuthenticated, customerId, customerProfile } = identity;
  const { drivers, hasSnapshot, loading, refreshing, confirmedAvailability, listError, loadDrivers, canReserveDriver } = directory;
  const { lastRequest, reading, readError, reload, submitTrip, cancelTrip } = useCustomerReservation(
    customerId, isAuthenticated && accountType === 'customer'
  );
  const [search, setSearch] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<Profile | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const filteredDrivers = useMemo(() => {
    if (!search.trim()) return drivers;
    const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-AR');
    const term = fold(search.trim());
    return drivers.filter(driver => {
      const fields = [driver.username, driver.carModel, driver.carPlate, driver.phone, driver.displayName, driver.available?.toString()].filter(
        (value): value is string => Boolean(value)
      );
      return fields.some(field => fold(field).includes(term));
    });
  }, [drivers, search]);

  const reserve = async (driver: Profile, form: TripRequestForm) => {
    if (!canReserveDriver(driver.owner_id)) throw new Error('No pudimos confirmar que este conductor siga disponible. Actualizá el catálogo antes de solicitar el viaje.');
    await submitTrip(driver.owner_id, driver.username ?? 'Conductor', form);
    setConfirmation('Tu solicitud fue enviada. Esperá la confirmación del conductor.');
    setSelectedDriver(null);
  };

  const currentDriver = selectedDriver && drivers.find(driver => driver.owner_id === selectedDriver.owner_id);
  const availabilityIssue = !confirmedAvailability
    ? 'La disponibilidad del conductor todavía no está confirmada.'
    : !currentDriver?.available ? 'El conductor ya no está disponible.' : null;

  return (
    <div className="ui-page passenger-shell relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <BackGround colorStops={colors} blend={0.8} amplitude={0.8} speed={0.8} />
      </div>
      <header className="relative z-10 pt-2">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6" aria-label="Navegación del pasajero">
          <span className="flex items-center gap-2 font-bold"><span className="ui-badge p-2" data-tone="success"><Zap size={16} aria-hidden /></span> TaxiTrack</span>
          <div className="flex items-center gap-1">
          {isAuthenticated ? (
            <Link
              to={accountType === 'driver' ? '/driver' : '/customer/profile'}
              className="ui-button"
            >
              <UserCircle className="h-4 w-4" /> {accountType === 'driver' ? 'Panel conductor' : 'Mi perfil'}
            </Link>
          ) : (
            <Link to="/customer/login" className="ui-button passenger-sign-in">
              <LogIn className="h-4 w-4" /> Ingresar
            </Link>
          )}
          
            <ThemeButton />
            <BackgroundMotionButton />
          </div>
        </nav>
      </header>
      <main className="relative">
        <section className="px-4 sm:px-6 pt-8 sm:pt-16 pb-6 sm:pb-10 text-center max-w-4xl mx-auto">
          <span className="ui-badge mb-3" data-tone="success">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            {isAuthenticated && accountType === 'customer' ? 'Tu cuenta está sincronizada' : 'Solicita tu viaje sin registrarte'}
          </span>
          <h1 className="mb-3 text-2xl font-extrabold leading-tight sm:text-3xl md:text-4xl lg:text-5xl">
            Buscá un conductor y solicitá tu viaje
          </h1>
          <p className="text-sm sm:text-base lg:text-lg ui-muted leading-relaxed">
            Elegí un conductor disponible. Después de solicitar un viaje, podés consultar acá si lo aceptó.
          </p>
          {!isAuthenticated && (
            <p className="mt-2 text-sm ui-muted">
              Puedes reservar como invitado y consultar el estado desde este navegador durante 24 horas.
              Si quieres pagar en línea, inicia sesión antes de solicitar el viaje.
            </p>
          )}
          {confirmation && lastRequest?.status === 'requested' && (
            <div role="status" className="ui-notice mt-4 inline-flex items-center gap-2" data-tone="success">
              <CheckCircle className="w-4 h-4 shrink-0" />
              {confirmation}
            </div>
          )}
        </section>

        <div className="mx-auto max-w-4xl px-4"><RequestFeedback loading={reading} error={readError} onRetry={reload} loadingText="Consultando reserva…" /></div>
        {lastRequest && customerId && (
          <CustomerTripCard key={lastRequest.tripId} lastRequest={lastRequest} customerId={customerId} canPay={accountType === 'customer'} onCancel={cancelTrip} />
        )}

        <section className="passenger-directory mx-auto max-w-6xl px-4 pb-12 sm:px-6" aria-labelledby="drivers-title">
          <div className="ui-panel mb-6 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-start sm:items-center">
              <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                <div className="ui-badge h-10 w-10 shrink-0 justify-center" data-tone="success">
                  <Car className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <h2 className="ui-subtitle" id="drivers-title">Conductores</h2>
                  <p className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">{hasSnapshot
                    ? `${drivers.filter(driver => driver.available).length} disponibles${confirmedAvailability ? '' : ' (última consulta, sin confirmar)'}`
                    : 'Disponibilidad sin confirmar'}</p>
                </div>
              </div>

              <div className="flex-1 w-full">
                <label className="sr-only" htmlFor="driver-search">
                  Buscar conductor
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ui-muted" size={18} />
                  <input
                    id="driver-search"
                    type="search" maxLength={100}
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="Buscar por nombre, auto, patente o teléfono"
                    className="ui-field w-full ui-field-search"
                  />
                </div>
              </div>
            </div>
          </div>

          <RequestFeedback loading={loading} error={listError} onRetry={() => void loadDrivers()} loadingText="Cargando conductores…" />

          {hasSnapshot && !confirmedAvailability && (
            <p role="status" className="ui-notice my-3" data-tone="warning">
              {refreshing ? 'Actualizando disponibilidad… ' : 'No se pudo confirmar la disponibilidad actual. '}
              Se conserva la última consulta; no se pueden solicitar viajes hasta confirmarla.
            </p>
          )}
          {hasSnapshot && filteredDrivers.length === 0 && (
            <div className="ui-empty text-center">
              <p className="text-base sm:text-lg ui-muted">{!confirmedAvailability ? 'No encontramos coincidencias en la última consulta.' : search.trim() ? 'No encontramos conductores con ese criterio.' : 'No hay conductores para mostrar ahora.'}</p>
              {search.trim() && <button type="button" className="ui-button mt-3" onClick={() => setSearch("")}>Limpiar búsqueda</button>}
            </div>
          )}

          {filteredDrivers.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {filteredDrivers.map(driver => (
                <article
                  key={driver.id}
                  className="ui-panel flex flex-col p-4 sm:p-6"
                >
                  <div className="flex items-center gap-3 sm:gap-4 mb-3 sm:mb-4">
                    <div className="ui-badge h-12 w-12 shrink-0 justify-center uppercase" data-tone="success">
                      {driver.pictureUrl ? (
                        <img src={driver.pictureUrl} alt={driver.username ?? 'Conductor'} className="w-full h-full rounded-full object-cover" />
                      ) : (
                        <span className="text-sm sm:text-base">{driver.username?.slice(0, 2) || 'DR'}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-semibold">{driver.displayName || driver.username}</h3>
                      <p className="text-xs sm:text-sm ui-muted flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span className="truncate">{!confirmedAvailability ? 'Disponibilidad sin confirmar' : driver.available ? 'Disponible hoy' : 'No disponible'}</span>
                        <span className={`inline-block w-2 h-2 sm:w-3 sm:h-3 rounded-full ml-1 shrink-0 ${
                          !confirmedAvailability ? 'bg-gray-400' : driver.available ? 'bg-green-500' : 'bg-red-500'
                        }`} />
                      </p>
                    </div>
                  </div>

                  <div className="ui-card mb-3 flex-1 p-3">
                    <p className="text-[10px] sm:text-sm ui-muted uppercase tracking-wide">Vehículo</p>
                    <p className="break-words font-semibold">{driver.carModel || 'Modelo no informado'}</p>
                    <p className="text-xs sm:text-sm ui-muted truncate">Patente: {driver.carPlate || 'N/D'}</p>
                  </div>

                  <div className="flex items-center gap-2 ui-muted mb-3 sm:mb-4 text-xs sm:text-sm">
                    <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="truncate">{driver.phone || 'Sin teléfono'}</span>
                  </div>

                  <button
                    onClick={() => { if (canReserveDriver(driver.owner_id)) { setConfirmation(null); setSelectedDriver(driver); } }}
                    disabled={!confirmedAvailability || !driver.available || !customerId}
                    className="ui-button ui-primary mt-auto w-full"
                  >
                    <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    {!confirmedAvailability ? 'Disponibilidad sin confirmar' : driver.available ? 'Solicitar viaje' : 'No disponible'}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {selectedDriver && <TripRequestDialog driver={currentDriver || selectedDriver} profile={customerProfile}
        availabilityIssue={availabilityIssue} onRetryAvailability={() => void loadDrivers()}
        refreshingAvailability={refreshing} onClose={() => setSelectedDriver(null)} onSubmit={reserve} />}
    </div>
  );
};

export default function CustomerView() {
  const identity = useCustomerIdentity();
  const directory = useDriverDirectory();
  // Identity available to React only. Never write the guest credential to the DOM.
  return <CustomerWorkspace key={identity.customerId ?? 'no-passenger'} identity={identity} directory={directory} />;
}
