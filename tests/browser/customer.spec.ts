import { expect, test } from '@playwright/test';

const driver = {
  id: 1, owner_id: '00000000-0000-4000-8000-000000000001', username: 'Demo taxi',
  carModel: 'Auto de prueba', carPlate: 'TEST', available: true, created_at: '2026-01-01T12:00:00Z',
};

test('mobile guest can retry, open with focus, reserve manually and track progress', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await page.route('https://maps.googleapis.com/**', route => route.abort());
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
        created_at: new Date().toISOString(), status: 'accepted', status_updated_at: new Date().toISOString(),
      };
      await route.fulfill({ json: { trip_id: 42, created_at: trip.created_at } });
    } else if (path.endsWith('taxi_customer_trip_details')) {
      await route.fulfill({ json: { pickup_ref: null, destination_ref: null, vehicle_label: 'Taxi demo', vehicle_plate: 'TEST' } });
    } else if (path.endsWith('cancel_customer_trip')) {
      trip = { ...trip, status: 'cancelled', status_updated_at: new Date(Date.now() + 1000).toISOString() };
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
  const cancel = page.getByRole('button', { name: 'Cancelar reserva' });
  await cancel.click();
  const confirm = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
  await expect(confirm.getByRole('button', { name: 'Volver' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(confirm.getByRole('button', { name: 'Sí, cancelar reserva' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Etapas del viaje' })).toHaveCount(0);
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
});

test('the same theme follows passenger navigation and survives reload', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route('https://taxi-ui-test.invalid/**', route => route.fulfill({ json: [] }));
  await page.goto('/customer');
  const directory = page.getByRole('region', { name: 'Conductores' });
  await expect(directory.locator('.ui-panel').first()).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.25)');
  const login = page.getByRole('link', { name: 'Ingresar' });
  await expect(login).toHaveCSS('background-color', 'rgb(2, 6, 23)');
  await page.getByRole('button', { name: 'Usar modo oscuro' }).click();
  await expect(directory.locator('.ui-panel').first()).toHaveCSS('background-color', 'rgb(17, 24, 39)');
  await expect(page.locator('html')).toHaveClass('dark');
  await page.getByRole('link', { name: 'Ingresar' }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenido de nuevo' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Correo electrónico' })).toHaveCSS('background-color', 'rgb(31, 41, 55)');
  await page.getByRole('link', { name: 'Accede al panel profesional' }).click();
  await expect(page.getByRole('heading', { name: 'TaxiTrack' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar modo claro' })).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/payment');
    await expect(page.getByRole('heading', { name: 'Resultado del pago' })).toBeVisible();
    await expect(page.locator('section')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole('button', { name: 'Usar modo claro' }).click();
  await page.reload();
  await expect(page.locator('html')).not.toHaveClass('dark');
  await expect(page.locator('section')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('payment verification explains the next step without offering a second payment', async ({ page }) => {
  const payer = { id: '00000000-0000-4000-8000-000000000010', email: 'passenger@example.test', user_metadata: {}, app_metadata: {} };
  await page.addInitScript(user => localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
    access_token: 'fixture-only', refresh_token: 'fixture-only', user,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  })), payer);
  let requests = 0;
  await page.route('https://taxi-ui-test.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/customer_profiles')) return route.fulfill({ json: [{ user_id: payer.id, full_name: 'Pasajera demo', phone: null }] });
    if (path.endsWith('/get_trip_payment')) {
      const row = { status: ++requests === 1 ? 'pending' : 'approved', amount: 1250, refunded_amount: 0, currency: 'ARS' };
      const accept = route.request().headers().accept ?? '';
      return route.fulfill({ json: accept.includes('vnd.pgrst.object') ? row : [row] });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/payment?trip=42');
  await expect(page.getByRole('status')).toHaveText('Pago pendiente');
  await expect(page.getByText('Importe de la reserva:', { exact: false })).toBeVisible();
  await expect(page.getByText('No hagas otro pago.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /pagar/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'Volver a consultar' }).click();
  await expect(page.getByRole('status')).toHaveText('Pago aprobado');
  await expect(page.getByText('No hagas otro pago.', { exact: false })).toHaveCount(0);
});
