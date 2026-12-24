import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import Layout from './components/Layout';
import { CustomerProtectedRoute, ProtectedRoute } from './features/auth/ProtectedRoute';
import { useAuth } from './features/auth/useAuth';
import { useDriverFinances } from './features/profile/useDriverFinances';
import { useTrips } from './features/trips/useTrips';
import { serviceErrorMessage } from './lib/serviceError';
import type { DriverTripFilter } from './features/trips/driver-search.service';
import { FullPageLoader } from './shared/ui/FullPageLoader';
import NotFoundPage from './shared/ui/NotFoundPage';
import { useToast } from './shared/ui/useToast';
import type { Trip, TripStatus, UserSettings } from './types';
import type { FuelExpenseIntent } from './features/expenses/fuel-intent';
import type { NewDriverTrip } from './features/trips/trip.service';

const CustomerView = lazy(() => import('./components/CustomerView'));
const CustomerLogin = lazy(() => import('./components/CustomerLogin'));
const CustomerProfile = lazy(() => import('./components/CustomerProfile'));
const Login = lazy(() => import('./components/Login'));
const Payment = lazy(() => import('./components/Payment').then((module) => ({ default: module.Payment })));
const ProfileView = lazy(() => import('./components/ProfileView'));
const TripsView = lazy(() => import('./components/TripsView'));

function App() {
  const navigate = useNavigate();
  const { accountType, user, isAuthenticated, isInitializing, logout, error: authError, profileError, retryProfile } = useAuth();
  const { trips, loading: tripsLoading, error: tripsError, addTrip, updateTrip, loadHistory, hasMoreHistory, loadingHistory } = useTrips();
  const {
    expenseRevision,
    settings,
    loading: financesLoading,
    error: financesError,
    addExpense,
    updateSettings,
    source: settingsSource, writable: settingsWritable, retry: retryFinances,
  } = useDriverFinances();
  const { notify } = useToast();
  // Keep passenger search text in memory, scoped to this driver, never in URLs or storage.
  const ownerId = accountType === 'driver' ? user?.id : undefined;
  const [history, setHistory] = useState<{ owner?: string; query: string; filter: DriverTripFilter }>(
    { owner: ownerId, query: '', filter: 'all' },
  );
  if (history.owner !== ownerId) setHistory({ owner: ownerId, query: '', filter: 'all' });

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      notify(serviceErrorMessage(error instanceof Error ? error : null, 'No pudimos cerrar la sesión.'), 'error');
    }
  }, [logout, navigate, notify]);

  const handleAddTrip = useCallback(async (trip: NewDriverTrip) => {
    try {
      await addTrip(trip);
      notify('Viaje agregado correctamente.', 'success');
    } catch (error) {
      notify(serviceErrorMessage(error instanceof Error ? error : null, 'No pudimos agregar el viaje.'), 'error');
      throw error;
    }
  }, [addTrip, notify]);

  const handleUpdateTripStatus = useCallback(async (trip: Trip, status: TripStatus, price?: number) => {
    try {
      await updateTrip(trip, status, price);
      notify('Viaje actualizado correctamente.', 'success');
    } catch (error) {
      notify(serviceErrorMessage(error instanceof Error ? error : null, 'No pudimos actualizar el viaje.'), 'error');
      throw error;
    }
  }, [notify, updateTrip]);

  const handleAddExpense = useCallback(async (expense: FuelExpenseIntent) => {
    try {
      await addExpense(expense);
      notify('Gasto registrado.', 'success');
    } catch (error) {
      notify(serviceErrorMessage(error instanceof Error ? error : null, 'No pudimos registrar el gasto.'), 'error');
      throw error;
    }
  }, [addExpense, notify]);

  const handleUpdateSettings = useCallback(async (nextSettings: UserSettings) => {
    try {
      await updateSettings(nextSettings);
      notify('Configuración guardada en tu cuenta.', 'success');
    } catch (error) {
      notify(serviceErrorMessage(error instanceof Error ? error : null, 'No pudimos guardar la configuración.'), 'error');
      throw error;
    }
  }, [notify, updateSettings]);

  if (isInitializing) return <FullPageLoader label="Preparando TaxiTrack…" />;
  // A signed-in user whose role hasn't been confirmed must not enter either
  // account workspace or be redirected away from the requested destination.
  if (profileError) return (
    <main className="flex min-h-screen items-center justify-center ui-page p-4">
      <section className="ui-panel w-full max-w-md space-y-4 p-5">
        <h1 className="text-xl font-semibold">No pudimos verificar tu cuenta</h1>
        <p role="alert" className="ui-notice" data-tone="danger">{profileError}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ui-button" onClick={retryProfile}>Reintentar</button>
          <button type="button" className="ui-button" onClick={() => void handleLogout()}>Cerrar sesión</button>
        </div>
      </section>
    </main>
  );

  const metadataName = user?.user_metadata.full_name ?? user?.user_metadata.name;
  const userName = typeof metadataName === 'string'
    ? metadataName
    : user?.email?.split('@')[0] || 'Usuario';
  const serviceError = authError || tripsError || financesError;

  const driverLayout = (currentView: 'trips' | 'profile', content: ReactNode) => (
    <ProtectedRoute>
      <Layout
        currentView={currentView}
        onNavigate={(view) => navigate(view === 'trips' ? '/driver/trips' : '/driver/profile')}
        onLogout={handleLogout}
        userName={userName}
      >
        {serviceError ? (
          <div role="alert" className="mb-4 ui-notice" data-tone="danger">
            {serviceError}
          </div>
        ) : null}
        {(tripsLoading || financesLoading) ? (
          <div role="status" className="mb-4 ui-notice">
            Sincronizando tus datos…
          </div>
        ) : null}
        {content}
      </Layout>
    </ProtectedRoute>
  );

  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/customer" element={<CustomerView />} />
        <Route path="/customer/login" element={isAuthenticated ? <Navigate to={accountType === 'driver' ? '/driver/trips' : '/customer'} replace /> : <CustomerLogin />} />
        <Route path="/customer/profile" element={<CustomerProtectedRoute><CustomerProfile /></CustomerProtectedRoute>} />
        <Route path="/login" element={isAuthenticated ? <Navigate to={accountType === 'driver' ? '/driver/trips' : '/customer'} replace /> : <Login />} />
        <Route path="/" element={<Navigate to={isAuthenticated ? (accountType === 'driver' ? '/driver/trips' : '/customer') : '/customer'} replace />} />
        <Route path="/driver" element={<Navigate to="/driver/trips" replace />} />
        <Route
          path="/driver/trips"
          element={driverLayout('trips', (
            <TripsView
              trips={trips}
              onAddTrip={handleAddTrip}
              onUpdateTripStatus={handleUpdateTripStatus}
              loadHistory={loadHistory}
              hasMoreHistory={hasMoreHistory}
              loadingHistory={loadingHistory}
            />
          ))}
        />
        <Route
          path="/driver/profile"
          element={driverLayout('profile', (
            <ProfileView
              key={ownerId}
              settings={settings}
              settingsSource={settingsSource}
              settingsWritable={settingsWritable}
              retryFinances={retryFinances}
              onUpdateSettings={handleUpdateSettings}
              history={history.owner === ownerId ? history : { query: '', filter: 'all' }}
              onHistoryChange={(filter, query) => setHistory({ owner: ownerId, filter, query })}
              expenseRevision={expenseRevision}
              onAddExpense={handleAddExpense}
              trips={trips}
            />
          ))}
        />
        <Route path="/trips" element={<Navigate to="/driver/trips" replace />} />
        <Route path="/profile" element={<Navigate to="/driver/profile" replace />} />
        <Route path="/payment" element={<Payment />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default App;
