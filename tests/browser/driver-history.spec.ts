import { expect, test } from '@playwright/test';

test('driver profile searches the entire history with server filters and pagination', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  const owner_id = '00000000-0000-4000-8000-000000000001';
  const date = '2026-03-01T10:00:00.123456+00:00';
  const profile = { id: 1, owner_id, username: 'Chofer demo', email: 'driver@example.test', available: true };
  await page.addInitScript(({ owner }) => {
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
  }, { owner: owner_id });

  const row = (id: number, name: string, status = 'completed') => ({
    id, name, status, pickup: 'Córdoba', destination: 'Aeropuerto', created_at: date,
    price: null, price_currency: null,
  });
  const posted: Record<string, unknown>[] = [];
  let refuseFirst = true;
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('UsersProfile')) return route.fulfill({ json: [{ ...profile, created_at: date }] });
    if (path.endsWith('/usersettings')) return route.fulfill({ json: { gas_unit_cost: 50, insurance_monthly: 100, registration_monthly: 50 } });
    if (path.endsWith('/taxi_expense_totals')) return route.fulfill({ json: [{ expense_count: 0, expense_total: 0 }] });
    if (path.endsWith('/Trips') && new URL(route.request().url()).searchParams.has('status')) {
      return route.fulfill({ json: [{ ...row(101, 'Ya aceptado', 'accepted'), owner_id, created_at: date },
        { ...row(100, 'Viaje pendiente', 'requested'), owner_id, passenger_request: true }] });
    }
    if (path.endsWith('taxi_search_driver_trips')) {
      const args = route.request().postDataJSON();
      posted.push(args);
      if (refuseFirst) {
        refuseFirst = false;
        return route.fulfill({ status: 500, json: { message: 'Temporary' } });
      }
      if (args.p_state === 'pending') return route.fulfill({ json: [row(100, 'Viaje pendiente', 'requested')] });
      if (args.p_before_id) return route.fulfill({ json: [row(5, 'Viaje de página dos')] });
      if (args.p_query === 'perez') return route.fulfill({ json: [row(4, 'José Pérez')] });
      if (args.p_query === 'no existe') return route.fulfill({ json: [] });
      return route.fulfill({ json: Array.from({ length: 26 }, (_, index) => row(50 - index, `Viaje ${index + 1}`)) });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/driver/profile');
  const history = page.getByRole('region', { name: 'Historial de viajes' });
  await expect(history.getByRole('alert')).toHaveText('No pudimos consultar tus viajes.');
  await history.getByRole('button', { name: 'Reintentar' }).click();
  await expect(history.getByRole('status')).toHaveText('25 viajes mostrados');
  await history.getByRole('button', { name: 'Cargar más viajes' }).click();
  await expect(history.getByText('Viaje de página dos')).toBeVisible();
  expect(posted.some(args => args.p_before_time === date && args.p_before_id === 26)).toBe(true);

  await history.getByLabel('Estado').selectOption('pending');
  await expect(history.getByText('Viaje pendiente')).toBeVisible();
  await expect(history.getByText('Viaje de página dos')).toHaveCount(0);
  await history.getByRole('link', { name: 'Gestionar viaje 100' }).click();
  await expect(page.getByRole('heading', { name: 'Viaje pendiente' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Solicitudes y viajes activos (2)' })).toBeVisible();
  expect(await page.locator('article h3').allTextContents()).toEqual(['Viaje pendiente', 'Ya aceptado']);
  await page.getByRole('link', { name: 'Ir al historial con filtros' }).click();
  await expect(history.getByLabel('Estado')).toHaveValue('pending');

  await history.getByLabel('Estado').selectOption('completed');
  await history.getByLabel('Buscar viaje').fill('perez');
  await expect(history.getByText('José Pérez')).toBeVisible();
  expect(posted.some(args => args.p_state === 'completed' && args.p_query === 'perez' && !args.p_before_id)).toBe(true);

  await history.getByRole('link', { name: 'Ir a viajes activos' }).click();
  await expect(page.getByRole('heading', { name: 'Solicitudes y viajes activos (2)' })).toBeFocused();
  await page.getByRole('link', { name: 'Ir al historial con filtros' }).click();
  await expect(history.getByLabel('Buscar viaje')).toHaveValue('perez');
  await expect(history.getByLabel('Estado')).toHaveValue('completed');
  expect(page.url()).not.toContain('perez');
  await page.getByRole('button', { name: 'Ganancias' }).click();
  await expect(page.getByRole('heading', { name: 'Servicios y cobros' })).toBeVisible();
  await page.getByRole('button', { name: 'Configuración' }).click();
  const addFuel = page.getByRole('button', { name: 'Registrar carga' });
  await addFuel.click();
  await expect(page.getByRole('dialog', { name: 'Registrar carga de combustible' }).getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(addFuel).toBeFocused();
  await page.getByRole('button', { name: 'Datos' }).click();
  const editVehicle = page.getByRole('button', { name: 'Editar modelo' });
  await editVehicle.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Editar modelo del auto' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editVehicle).toBeFocused();
  await page.getByRole('button', { name: 'Historial' }).click();
  await expect(history.getByLabel('Buscar viaje')).toHaveValue('perez');
  await page.getByRole('button', { name: 'Usar modo oscuro' }).click();
  await expect(history.getByLabel('Buscar viaje')).toHaveCSS('background-color', 'rgb(31, 41, 55)');
  await history.getByLabel('Buscar viaje').fill('no existe');
  await expect(history.getByRole('status')).toHaveText('No encontramos viajes con estos filtros.');
  await history.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(history.getByLabel('Buscar viaje')).toHaveValue('');
  await expect(history.getByLabel('Estado')).toHaveValue('all');
  await expect(history.getByRole('status')).toHaveText('25 viajes mostrados');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
