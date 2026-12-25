import { expect, test } from '@playwright/test';

const fakeMapsScript = `
(() => {
  const maps = window.google.maps;
  class Map { constructor(container) { container.textContent = 'Mapa de prueba'; } }
  class DirectionsService {
    route({ origin, destination }) {
      return Promise.resolve({ routes: [{ legs: [{
        distance: { text: origin.placeId || origin }, duration: { text: destination.placeId || destination },
      }] }] });
    }
  }
  class DirectionsRenderer { setMap() {} setDirections() {} }
  maps.TravelMode = { DRIVING: 'DRIVING' };
  const finishBootstrap = maps.__ib__;
  maps.importLibrary = async name => name === 'maps' ? { Map } : { DirectionsService, DirectionsRenderer };
  finishBootstrap();
})();
`;
const details = { pickup_ref: 'ORI-REF', destination_ref: 'DEST-REF', vehicle_label: 'Taxi confirmado', vehicle_plate: 'TEST' };
const empty = { status: 406, json: { code: 'PGRST116', message: 'Cannot coerce result to object', details: 'The result contains 0 rows' } };
const fail = { status: 503, json: { message: 'Temporary read failure' } };

test('same trip detail failure retries via button, retaining confirmed place references across later failure', async ({ page }) => {
  let detailReads = 0;
  let state = 'accepted';
  let updated = new Date().toISOString();
  const created = new Date().toISOString();
  await page.route('https://maps.googleapis.com/maps/api/js?**', route =>
    route.fulfill({ contentType: 'application/javascript', body: fakeMapsScript }));
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('get_customer_last_trip')) return route.fulfill({ json: {
      trip_id: 42, pickup: 'Origen escrito', destination: 'Destino escrito',
      driver_name: 'Conductor demo', status: state, created_at: created, status_updated_at: updated,
    } });
    if (path.endsWith('taxi_customer_trip_details')) {
      detailReads++;
      if (detailReads === 1 || detailReads === 3) return route.fulfill(fail);
      if (detailReads === 5) return route.fulfill(empty);
      return route.fulfill({ json: details });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByRole('alert')).toContainText('No pudimos consultar los detalles');
  await page.getByRole('button', { name: 'Ver ruta' }).click();
  // Opening the map after an initial failed accepted-trip read retries as well.
  await expect(page.getByText('Taxi confirmado (TEST)')).toBeVisible();
  await expect(page.locator('#customer-route').getByText('ORI-REF', { exact: false })).toBeVisible();
  await expect(page.locator('#customer-route').getByText('DEST-REF', { exact: false })).toBeVisible();
  expect(detailReads).toBe(2);

  state = 'en_route';
  updated = new Date(Date.parse(updated) + 1000).toISOString();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('alert')).toContainText('últimos detalles confirmados');
  await expect(page.getByText('Taxi confirmado (TEST)')).toBeVisible();
  await expect(page.locator('#customer-route').getByText('ORI-REF', { exact: false })).toBeVisible();
  await expect(page.locator('#customer-route').getByText('DEST-REF', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar detalles' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => detailReads).toBe(4);
  await expect(page.getByText('Taxi confirmado (TEST)')).toBeVisible();

  state = 'arrived';
  updated = new Date(Date.parse(updated) + 1000).toISOString();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('No hay detalles disponibles para esta reserva.')).toBeVisible();
  await expect(page.getByText('Taxi confirmado (TEST)')).toHaveCount(0);
  await expect(page.getByLabel('Mapa de la ruta solicitada')).toHaveCount(0);
  expect(detailReads).toBe(5);
});

test('same trip detail recovers on reconnect and a confirmed empty row does not look like a network error', async ({ page }) => {
  let detailReads = 0;
  const created = new Date().toISOString();
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('get_customer_last_trip')) return route.fulfill({ json: {
      trip_id: 42, pickup: 'Origen escrito', destination: 'Destino escrito',
      driver_name: 'Conductor demo', status: 'accepted', created_at: created, status_updated_at: created,
    } });
    if (path.endsWith('taxi_customer_trip_details')) {
      detailReads++;
      if (detailReads === 1) return route.fulfill(fail);
      if (detailReads === 2) return route.fulfill(empty);
      return route.fulfill({ json: details });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByRole('alert')).toContainText('No pudimos consultar los detalles');
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await expect(page.getByText('No hay detalles disponibles para esta reserva.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Taxi confirmado (TEST)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Volver a consultar detalles' }).click();
  await expect(page.getByText('Taxi confirmado (TEST)')).toBeVisible();
  expect(detailReads).toBe(3);
});

test('first read failure of requested route allows an explicit same-state retry without a text fallback', async ({ page }) => {
  let reads = 0;
  const created = new Date().toISOString();
  await page.route('https://maps.googleapis.com/maps/api/js?**', route =>
    route.fulfill({ contentType: 'application/javascript', body: fakeMapsScript }));
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('get_customer_last_trip')) return route.fulfill({ json: {
      trip_id: 42, pickup: 'Origen escrito', destination: 'Destino escrito',
      driver_name: 'Conductor demo', status: 'requested', created_at: created, status_updated_at: created,
    } });
    if (path.endsWith('taxi_customer_trip_details')) return route.fulfill(++reads === 1 ? fail : { json: details });
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByRole('button', { name: 'Ver ruta' })).toBeVisible();
  expect(reads).toBe(0);
  await page.getByRole('button', { name: 'Ver ruta' }).click();
  await expect(page.getByRole('alert')).toContainText('No pudimos consultar los detalles');
  await expect(page.getByLabel('Mapa de la ruta solicitada')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reintentar detalles' }).click();
  await expect(page.locator('#customer-route').getByText('ORI-REF', { exact: false })).toBeVisible();
  await expect(page.locator('#customer-route').getByText('DEST-REF', { exact: false })).toBeVisible();
  expect(reads).toBe(2);
});

test('late details from a previous reservation never replace the new card', async ({ page }) => {
  const created = new Date().toISOString();
  const driver = { id: 1, owner_id: '00000000-0000-4000-8000-000000000001', username: 'Demo taxi',
    available: true, created_at: created };
  let newTrip = false;
  let oldPending = false;
  let oldFinished = false;
  let releaseOld!: () => void;
  const oldResponse = new Promise<void>(resolve => { releaseOld = resolve; });
  await page.route('https://maps.googleapis.com/**', route => route.abort());
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('list_available_drivers')) return route.fulfill({ json: [driver] });
    if (path.endsWith('get_customer_last_trip')) return route.fulfill({ json: {
      trip_id: newTrip ? 43 : 42, pickup: newTrip ? 'Nuevo origen' : 'Origen anterior',
      destination: newTrip ? 'Nuevo destino' : 'Destino anterior', driver_name: 'Conductor demo',
      status: newTrip ? 'accepted' : 'completed', created_at: created, status_updated_at: created,
    } });
    if (path.endsWith('request_trip')) {
      newTrip = true;
      return route.fulfill({ json: { trip_id: 43, created_at: created } });
    }
    if (path.endsWith('taxi_customer_trip_details')) {
      if (route.request().postDataJSON().p_trip_id === 42) {
        oldPending = true;
        await oldResponse;
        try { await route.fulfill({ json: { ...details, vehicle_label: 'Taxi anterior' } }); }
        catch { /* the request may already have been aborted by the new card */ }
        oldFinished = true;
        return;
      }
      return route.fulfill({ json: { ...details, vehicle_label: 'Taxi nuevo' } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByText('Origen anterior')).toBeVisible();
  await expect.poll(() => oldPending).toBe(true);
  await page.getByRole('button', { name: 'Solicitar viaje' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre y apellido').fill('Pasajera demo');
  await dialog.getByLabel('Punto de partida').fill('Nuevo origen');
  await dialog.getByLabel('Destino').fill('Nuevo destino');
  await dialog.getByRole('button', { name: 'Confirmar solicitud' }).click();
  await expect(page.getByText('Taxi nuevo (TEST)')).toBeVisible();
  releaseOld();
  await expect.poll(() => oldFinished).toBe(true);
  await expect(page.getByText('Taxi nuevo (TEST)')).toBeVisible();
  await expect(page.getByText('Taxi anterior (TEST)')).toHaveCount(0);
});
