import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'UTC' });

test('fuel registered after midnight UTC appears on the current Buenos Aires day', async ({ page }) => {
  const owner_id = '00000000-0000-4000-8000-000000000001';
  const instant = new Date('2026-03-02T00:01:00Z'); // March 1, 21:01 in Buenos Aires.
  const day = '2026-03-01';
  const amount = 75;
  await page.clock.setFixedTime(instant);
  await page.addInitScript(({ owner }) => {
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
  }, { owner: owner_id });

  const rows = [{ id: 1, owner_id, type: 'gas', date: '2026-02-28', amount: 125 }];
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/UsersProfile')) return route.fulfill({ json: [{
      id: 1, owner_id, username: 'Chofer demo', email: 'driver@example.test',
      available: true, created_at: instant.toISOString(),
    }] });
    if (path.endsWith('/usersettings')) return route.fulfill({ json: {
      gas_unit_cost: amount, insurance_monthly: 100, registration_monthly: 50,
    } });
    if (path.endsWith('/Expenses') && route.request().method() === 'POST') {
      const expense = { id: 2, ...route.request().postDataJSON() };
      rows.unshift(expense);
      return route.fulfill({ status: 201, json: expense });
    }
    if (path.endsWith('/taxi_expense_totals') || path.endsWith('/taxi_expense_page')) {
      const args = route.request().postDataJSON();
      expect(args.p_owner).toBe(owner_id);
      expect(args.p_from).toBe(day);
      expect(args.p_to).toBe(day);
      expect(args.p_type).toBe('gas');
      const current = rows.filter(row => row.date === day);
      return route.fulfill({ json: path.endsWith('/taxi_expense_totals') ?
        [{ expense_count: current.length, expense_total: current.reduce((sum, row) => sum + row.amount, 0) }] : current });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/driver/profile');
  await page.getByRole('button', { name: 'Configuración' }).click();
  const fuel = page.getByRole('region', { name: 'Gastos de combustible' });
  await expect(fuel.getByText('Todavía no registraste cargas hoy.')).toBeVisible();
  await fuel.getByRole('button', { name: 'Registrar carga' }).click();
  const dialog = page.getByRole('dialog', { name: 'Registrar carga de combustible' });
  await expect(dialog.getByText('Costo configurado por carga:')).toContainText('75,00');

  const saved = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/Expenses'));
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
  expect((await saved).postDataJSON()).toEqual({ owner_id, type: 'gas', amount, date: day });
  await expect(dialog).toHaveCount(0);
  const items = fuel.getByRole('list', { name: 'Cargas de hoy' }).getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('75,00');
  await expect(fuel.getByText('Gasto de hoy', { exact: true }).locator('..')).toContainText('75,00');
  await expect(fuel.getByText('Cargas registradas').locator('..')).toContainText('1');
});
