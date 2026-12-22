import { expect, test } from '@playwright/test';

test('settings use only the authenticated driver row, and cached values are read-only offline', async ({ page }) => {
  const a = '00000000-0000-4000-8000-000000000001';
  const b = '00000000-0000-4000-8000-000000000002';
  const accounts = new Map<string, { gas_unit_cost: number; insurance_monthly: number; registration_monthly: number }>([
    [a, { gas_unit_cost: 987, insurance_monthly: 543, registration_monthly: 123 }],
  ]);
  let owner = a;
  let initialized = 0;
  let saved = 0;
  await page.addInitScript(({ first }) => {
    const owner = sessionStorage.getItem('test-owner') || first;
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
    localStorage.setItem('settings', JSON.stringify({ gasUnitCost: 9999, insuranceMonthly: 9999, registrationMonthly: 9999 }));
  }, { first: a });

  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/UsersProfile')) return route.fulfill({ json: [{
      id: 1, owner_id: owner, username: 'Chofer demo', email: 'driver@example.test', available: true, created_at: new Date().toISOString(),
    }] });
    if (path.endsWith('/usersettings')) {
      if (req.method() === 'POST') {
        const payload = req.postDataJSON();
        expect(payload.owner_id).toBe(owner);
        if ('gas_unit_cost' in payload) {
          saved++;
          const row = { gas_unit_cost: payload.gas_unit_cost, insurance_monthly: payload.insurance_monthly, registration_monthly: payload.registration_monthly };
          accounts.set(owner, row);
          return route.fulfill({ status: 201, json: row });
        }
        initialized++;
        expect(owner).toBe(b);
        accounts.set(owner, { gas_unit_cost: 50, insurance_monthly: 100, registration_monthly: 50 });
        return route.fulfill({ status: 201, body: '' });
      }
      return route.fulfill({ json: accounts.get(owner) ?? null });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/driver/profile');
  await page.getByRole('button', { name: 'Configuración', exact: true }).click();
  await expect(page.getByText('$987.00')).toBeVisible();

  // Second login on the same browser with no row in the database.
  owner = b;
  await page.evaluate(id => sessionStorage.setItem('test-owner', id), b);
  await page.reload();
  await page.getByRole('button', { name: 'Configuración', exact: true }).click();
  await expect(page.getByText('Gas (por carga)', { exact: true }).locator('../..').getByText('$50.00')).toBeVisible();
  expect(initialized).toBe(1);
  await expect(page.getByText('$987.00')).toHaveCount(0);

  await page.getByRole('button', { name: 'Editar Configuración' }).click();
  await page.getByLabel('Gas (por carga)').fill('82');
  await page.getByRole('button', { name: 'Guardar Cambios' }).click();
  await expect(page.getByText('$82.00')).toBeVisible();
  expect(saved).toBe(1);
  expect(accounts.get(a)?.gas_unit_cost).toBe(987);

  await page.context().setOffline(true);
  await expect(page.getByText(/solo lectura/)).toBeVisible();
  await expect(page.getByText('$82.00')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Configuración' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Registrar carga', exact: true })).toHaveCount(0);

  accounts.set(b, { gas_unit_cost: 91, insurance_monthly: 100, registration_monthly: 50 });
  await page.context().setOffline(false);
  await expect(page.getByText('$91.00')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Configuración' })).toBeEnabled();
  expect(saved).toBe(1);
});
