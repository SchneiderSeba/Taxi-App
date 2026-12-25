import { expect, test } from '@playwright/test';

const driver = {
  id: 1, owner_id: '00000000-0000-4000-8000-000000000001', username: 'Demo taxi',
  available: true, created_at: '2026-01-01T12:00:00Z',
};
const empty = { status: 406, json: { code: 'PGRST116', message: 'Cannot coerce result to object', details: 'The result contains 0 rows' } };
const now = new Date('2026-12-25T13:00:00Z');
const previous = {
  trip_id: 42, pickup: 'Origen privado', destination: 'Destino privado', driver_name: 'Conductor privado',
  created_at: '2026-12-24T13:01:00Z', status: 'accepted', status_updated_at: '2026-12-24T13:02:00Z',
};

test('a failed read retains the reservation; a confirmed missing row removes it and stops polling', async ({ page }) => {
  await page.clock.install({ time: now });
  let exactReads = 0;
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('get_customer_last_trip')) {
      if (!route.request().postDataJSON().p_trip_id) return route.fulfill({ json: previous });
      exactReads++;
      return route.fulfill(exactReads === 1 ? { status: 503, json: { message: 'Temporary read failure' } } : empty);
    }
    if (path.endsWith('taxi_customer_trip_details')) return route.fulfill({ json: {
      pickup_ref: null, destination_ref: null, vehicle_label: 'Vehículo privado', vehicle_plate: 'TEST',
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByText('Origen privado')).toBeVisible();
  await expect(page.getByText('Vehículo privado (TEST)')).toBeVisible();
  await page.clock.fastForward(10_500);
  await expect.poll(() => exactReads).toBe(1);
  await expect(page.getByText('Origen privado')).toBeVisible();
  await page.clock.fastForward(21_000);
  await expect.poll(() => exactReads).toBe(2);
  await expect(page.getByText('Origen privado')).toHaveCount(0);
  await expect(page.getByText('Vehículo privado (TEST)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver ruta' })).toHaveCount(0);
  await page.clock.fastForward(120_000);
  expect(exactReads).toBe(2);
});

test('a terminal guest reservation is removed at 24 hours even while offline', async ({ page }) => {
  await page.clock.install({ time: now });
  let exactReads = 0;
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('get_customer_last_trip')) {
      if (route.request().postDataJSON().p_trip_id) exactReads++;
      return route.fulfill({ json: { ...previous, status: 'completed' } });
    }
    if (path.endsWith('taxi_customer_trip_details')) return route.fulfill({ json: {
      pickup_ref: null, destination_ref: null, vehicle_label: 'Vehículo privado', vehicle_plate: 'TEST',
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByText('Origen privado')).toBeVisible();
  await expect(page.getByText('Vehículo privado (TEST)')).toBeVisible();
  await page.context().setOffline(true);
  await page.clock.fastForward(61_000);
  await expect(page.getByText('Origen privado')).toHaveCount(0);
  await expect(page.getByText('Vehículo privado (TEST)')).toHaveCount(0);
  expect(exactReads).toBe(0);
});

test('a late empty result for the old reservation cannot erase a newly submitted trip', async ({ page }) => {
  let nextTrip: Record<string, unknown> | undefined;
  let oldReadStarted = false;
  let resolveOldRead!: () => void;
  const oldRead = new Promise<void>(resolve => { resolveOldRead = resolve; });
  let globalReads = 0;
  await page.route('https://maps.googleapis.com/**', route => route.abort());
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('list_available_drivers')) return route.fulfill({ json: [driver] });
    if (path.endsWith('get_customer_last_trip')) {
      if (!route.request().postDataJSON().p_trip_id && ++globalReads > 1) {
        oldReadStarted = true;
        await oldRead;
        return route.fulfill(empty);
      }
      return route.fulfill({ json: nextTrip ?? { ...previous, created_at: new Date().toISOString(), status: 'cancelled' } });
    }
    if (path.endsWith('request_trip')) {
      nextTrip = { trip_id: 43, pickup: 'Nuevo origen', destination: 'Nuevo destino',
        driver_name: driver.username, status: 'accepted', created_at: new Date().toISOString() };
      return route.fulfill({ json: { trip_id: 43, created_at: nextTrip.created_at } });
    }
    if (path.endsWith('taxi_customer_trip_details')) return route.fulfill({ json: {
      pickup_ref: null, destination_ref: null, vehicle_label: 'Taxi nuevo', vehicle_plate: 'TEST',
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/customer');
  await expect(page.getByText('Origen privado')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => oldReadStarted).toBe(true);
  await page.getByRole('button', { name: 'Solicitar viaje' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre y apellido').fill('Pasajera demo');
  await dialog.getByLabel('Punto de partida').fill('Nuevo origen');
  await dialog.getByLabel('Destino').fill('Nuevo destino');
  await dialog.getByRole('button', { name: 'Confirmar solicitud' }).click();
  await expect(page.getByText('Nuevo origen')).toBeVisible();
  await expect(page.getByText('Taxi nuevo (TEST)')).toBeVisible();
  const oldResponse = page.waitForResponse(response => response.url().endsWith('get_customer_last_trip') && response.status() === 406);
  resolveOldRead();
  await oldResponse;
  await expect(page.getByText('Nuevo origen')).toBeVisible();
  await expect(page.getByText('Origen privado')).toHaveCount(0);
});
