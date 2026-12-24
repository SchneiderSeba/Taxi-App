import { expect, test } from '@playwright/test';

test('confirmed totals are independent of page size, range, and failed history requests', async ({ page }) => {
  const owner_id = '00000000-0000-4000-8000-000000000001';
  const date = '2026-04-04';
  await page.clock.setFixedTime(new Date('2026-04-05T18:00:00Z'));
  await page.addInitScript(owner => {
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only', expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
  }, owner_id);
  let pageFailure = true;
  let totalFailure = false;
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/UsersProfile')) return route.fulfill({ json: [{ id: 1, owner_id, username: 'Chofer demo', email: 'driver@example.test', available: true, created_at: date }] });
    if (path.endsWith('/usersettings')) return route.fulfill({ json: { gas_unit_cost: 75, insurance_monthly: 100, registration_monthly: 50 } });
    if (path.endsWith('/taxi_expense_totals') || path.endsWith('/taxi_expense_page')) {
      const args = route.request().postDataJSON();
      expect(args.p_owner).toBe(owner_id);
      const includesDay = args.p_from <= date && args.p_to >= date;
      if (path.endsWith('/taxi_expense_totals')) {
        if (totalFailure) return route.fulfill({ status: 400, json: { message: 'Rejected' } });
        return route.fulfill({ json: [{ expense_count: includesDay ? 1100 : 0, expense_total: includesDay ? 1353 : 0 }] });
      }
      if (!includesDay) return route.fulfill({ json: [] });
      if (args.p_before_id) {
        expect(args.p_before_id).toBe(1076);
        expect(args.p_before_date).toBe(date);
        if (pageFailure) return route.fulfill({ status: 400, json: { message: 'Temporary' } });
      }
      return route.fulfill({ json: Array.from({ length: 26 }, (_, index) => ({ id: (args.p_before_id ?? 1101) - 1 - index, owner_id, type: 'gas', date, amount: 1.23 })) });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/driver/profile');
  await page.getByRole('button', { name: 'Ganancias' }).click();
  const total = page.getByText(/^Gastos registrados en el rango/);
  const history = page.getByRole('region', { name: 'Historial de gastos' });
  await expect(total).toContainText('(1100): 1.353,00');
  await expect(history.locator('tbody tr')).toHaveCount(25);
  await page.getByRole('button', { name: 'Cargar más gastos' }).click();
  await expect(page.getByText(/Los datos anteriores siguen disponibles/)).toBeVisible();
  await expect(total).toContainText('(1100): 1.353,00');
  await expect(history.locator('tbody tr')).toHaveCount(25);
  pageFailure = false;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(history.locator('tbody tr')).toHaveCount(50);
  await expect(total).toContainText('(1100): 1.353,00');
  totalFailure = true;
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await expect(page.getByText('No pudimos consultar los gastos registrados.')).toBeVisible();
  await expect(total).toHaveCount(0);
  totalFailure = false;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(total).toContainText('(0): 0,00');
  await expect(history.getByText('No hay gastos registrados en el período.')).toBeVisible();
});
