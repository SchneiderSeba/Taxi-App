import { expect, test } from '@playwright/test';

const driver = {
  id: 1, owner_id: '00000000-0000-4000-8000-000000000001', username: 'Demo taxi',
  carModel: 'Auto de prueba', carPlate: 'TEST', available: true, created_at: '2026-01-01T12:00:00Z',
};

test('mobile guest can retry, open with focus, reserve manually and track progress', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let directoryRequests = 0;
  let trip: Record<string, unknown> | null = null;
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('list_available_drivers')) {
      directoryRequests++;
      await route.fulfill(directoryRequests === 1
        ? { status: 500, json: { message: 'Temporary catalogue error' } }
        : { json: [driver] });
    } else if (path.endsWith('get_customer_last_trip')) {
      await route.fulfill(trip ? { json: trip } : {
        status: 406, json: { code: 'PGRST116', message: 'Cannot coerce result to object', details: 'The result contains 0 rows' },
      });
    } else if (path.endsWith('request_trip')) {
      const { p_name, p_pickup, p_destination } = route.request().postDataJSON();
      expect([p_name, p_pickup, p_destination]).toEqual(['Pasajera demo', 'Origen demo', 'Destino demo']);
      trip = {
        trip_id: 42, pickup: p_pickup, destination: p_destination, driver_name: driver.username,
        created_at: '2026-12-20T03:00:00Z', status: 'accepted', status_updated_at: '2026-12-20T03:02:00Z',
      };
      await route.fulfill({ json: { trip_id: 42, created_at: trip.created_at } });
    } else if (path.endsWith('taxi_customer_trip_details')) {
      await route.fulfill({ json: { pickup_ref: null, destination_ref: null, vehicle_label: 'Taxi demo', vehicle_plate: 'TEST' } });
    } else if (path.endsWith('cancel_customer_trip')) {
      trip = { ...trip, status: 'cancelled', status_updated_at: '2026-12-20T03:04:00Z' };
      await route.fulfill({ json: true });
    } else {
      await route.abort();
    }
  });
  await page.goto('/customer');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar' }).click();
  const motion = page.getByRole('button', { name: 'Fondo animado' });
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('canvas')).toHaveCount(0);
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
  await motion.click();
  const request = page.getByRole('button', { name: 'Solicitar viaje' });
  await request.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nombre y apellido')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(request).toBeFocused();
  await request.click();
  await dialog.getByLabel('Nombre y apellido').fill('Pasajera demo');
  await dialog.getByLabel('Punto de partida').fill('Origen demo');
  await dialog.getByLabel('Destino').fill('Destino demo');
  await dialog.getByRole('button', { name: 'Confirmar solicitud' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Etapas del viaje' }).locator('[aria-current=step]')).toContainText('Aceptado');
  await expect(page.getByText('Taxi demo (TEST)')).toBeVisible();
  await page.getByRole('button', { name: 'Ver ruta' }).click();
  await expect(page.getByText('Ruta estimada, sin ubicación en vivo.', { exact: false })).toBeVisible();
  await expect(page.getByText('No pudimos cargar Google Maps.', { exact: false })).toBeVisible();
  page.once('dialog', confirmation => confirmation.accept());
  await page.getByRole('button', { name: 'Cancelar reserva' }).click();
  await expect(page.getByRole('list', { name: 'Etapas del viaje' })).toHaveCount(0);
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
});
