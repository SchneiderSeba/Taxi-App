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
    if (path.endsWith('/taxi_register_fuel_expense')) {
      const args = route.request().postDataJSON();
      const expense = { id: 2, owner_id: args.p_owner, type: 'gas', date: args.p_day, amount: args.p_amount, request_id: args.p_request };
      rows.unshift(expense);
      return route.fulfill({ json: [expense] });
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
    request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/taxi_register_fuel_expense'));
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
  expect((await saved).postDataJSON()).toEqual({ p_owner: owner_id, p_amount: amount, p_day: day, p_request: expect.stringMatching(/^[0-9a-f-]{36}$/i) });
  await expect(dialog).toHaveCount(0);
  const items = fuel.getByRole('list', { name: 'Cargas de hoy' }).getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('75,00');
  await expect(fuel.getByText('Gasto de hoy', { exact: true }).locator('..')).toContainText('75,00');
  await expect(fuel.getByText('Cargas registradas').locator('..')).toContainText('1');
});

test('lost fuel response preserves one pending intent across reload, account changes and changed configuration', async ({ page }) => {
  const a = '00000000-0000-4000-8000-000000000001';
  const b = '00000000-0000-4000-8000-000000000002';
  const day = '2026-03-01';
  let owner = a;
  let amount = 75;
  let lost = true;
  const calls: { p_owner: string; p_request: string; p_day: string; p_amount: number }[] = [];
  const records = new Map<string, { id: number; owner_id: string; type: string; date: string; amount: number; request_id: string }>();
  await page.clock.setFixedTime(new Date('2026-03-02T00:01:00Z'));
  await page.addInitScript(first => {
    const owner = sessionStorage.getItem('test-owner') || first;
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only', expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
  }, a);
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/UsersProfile')) return route.fulfill({ json: [{
      id: 1, owner_id: owner, username: 'Chofer demo', email: 'driver@example.test', available: true, created_at: day,
    }] });
    if (path.endsWith('/usersettings')) return route.fulfill({ json: {
      gas_unit_cost: owner === a ? amount : 50, insurance_monthly: 100, registration_monthly: 50,
    } });
    if (path.endsWith('/taxi_register_fuel_expense')) {
      const args = route.request().postDataJSON();
      expect(args.p_owner).toBe(owner);
      calls.push(args);
      const key = owner + ':' + args.p_request;
      if (!records.has(key)) records.set(key, {
        id: records.size + 1, owner_id: owner, type: 'gas', date: args.p_day, amount: args.p_amount, request_id: args.p_request,
      });
      if (lost) {
        lost = false;
        // The DB has committed but the interface never gets the response.
        return route.abort('connectionreset');
      }
      return route.fulfill({ json: [records.get(key)] });
    }
    if (path.endsWith('/taxi_expense_totals') || path.endsWith('/taxi_expense_page')) {
      const args = route.request().postDataJSON();
      const rows = [...records.values()].filter(row => row.owner_id === owner && row.date >= args.p_from && row.date <= args.p_to);
      return route.fulfill({ json: path.endsWith('/taxi_expense_totals') ?
        [{ expense_count: rows.length, expense_total: rows.reduce((sum, row) => sum + row.amount, 0) }] : rows });
    }
    return route.fulfill({ json: [] });
  });
  const settings = () => page.getByRole('button', { name: 'Configuración', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Registrar carga de combustible' });
  await page.goto('/driver/profile');
  await settings();
  await page.getByRole('button', { name: 'Registrar carga', exact: true }).click();
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(dialog.getByText(/No pudimos confirmar la carga/)).toBeVisible();
  expect(records.size).toBe(1);
  expect(calls).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('button', { name: 'Resolver carga pendiente' })).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByRole('button', { name: 'Resolver carga pendiente' })).toBeDisabled();
  expect(calls).toHaveLength(1);
  await page.context().setOffline(false);
  await expect(page.getByRole('button', { name: 'Resolver carga pendiente' })).toBeEnabled();
  expect(calls).toHaveLength(1);

  owner = b;
  await page.evaluate(id => sessionStorage.setItem('test-owner', id), b);
  await page.reload();
  await settings();
  await expect(page.getByRole('button', { name: 'Registrar carga', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Resolver carga pendiente' })).toHaveCount(0);
  expect(calls).toHaveLength(1);

  owner = a;
  amount = 90;
  await page.evaluate(id => sessionStorage.setItem('test-owner', id), a);
  await page.reload();
  await settings();
  await page.getByRole('button', { name: 'Resolver carga pendiente' }).click();
  await expect(dialog.getByText('Costo del intento pendiente:')).toContainText('75,00');
  await dialog.getByRole('button', { name: 'Reintentar registro' }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls[1]).toEqual(calls[0]);
  expect(records.size).toBe(1);
  await expect(page.getByText('Cargas registradas').locator('..')).toContainText('1');
  await page.getByRole('button', { name: 'Registrar carga', exact: true }).click();
  await expect(dialog.getByText('Costo configurado por carga:')).toContainText('90,00');
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls[2].p_request).not.toBe(calls[0].p_request);
  expect(calls[2].p_amount).toBe(90);
  expect(records.size).toBe(2);
  await expect(page.getByText('Cargas registradas').locator('..')).toContainText('2');
  await expect(page.getByText('Gasto de hoy', { exact: true }).locator('..')).toContainText('165,00');
});
