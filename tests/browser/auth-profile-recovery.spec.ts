import { expect, test } from '@playwright/test';

for (const recovery of ['button', 'reconnect'] as const) {
  test(`unresolved driver profile never redirects to passenger and recovers by ${recovery}`, async ({ page }) => {
    const owner = '00000000-0000-4000-8000-000000000001';
    await page.addInitScript(id => localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    })), owner);
    let unavailable = true;
    let lookups = 0;
    let customerRequests = 0;
    await page.route('https://taxi-ui-test.invalid/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/UsersProfile')) {
        lookups++;
        return route.fulfill(unavailable
          ? { status: 503, json: { message: 'Temporary profile failure' } }
          : { json: [{ owner_id: owner, id: 1, username: 'Chofer demo', available: true }] });
      }
      if (path.endsWith('/customer_profiles') || path.endsWith('/list_available_drivers')) customerRequests++;
      if (path.endsWith('/usersettings')) return route.fulfill({ json: { gas_unit_cost: 50, insurance_monthly: 100, registration_monthly: 50 } });
      return route.fulfill({ json: [] });
    });
    await page.goto('/driver/trips');
    await expect(page.getByRole('alert')).toContainText('No pudimos verificar tu tipo de cuenta.');
    await expect(page).toHaveURL(/\/driver\/trips$/);
    expect(customerRequests).toBe(0);
    const beforeRetry = lookups;
    unavailable = false;
    if (recovery === 'button') {
      await page.getByRole('button', { name: 'Reintentar' }).click();
    } else {
      await page.context().setOffline(true);
      await page.context().setOffline(false);
    }
    await expect(page.getByRole('heading', { name: /Solicitudes y viajes activos/ })).toBeVisible();
    await expect(page).toHaveURL(/\/driver\/trips$/);
    expect(lookups).toBeGreaterThan(beforeRetry);
    expect(customerRequests).toBe(0);
  });
}
