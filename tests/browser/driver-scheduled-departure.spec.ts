import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Europe/Dublin' });

test('scheduled driver action opens automatically at the exact departure boundary', async ({ page }) => {
  const owner_id = '00000000-0000-4000-8000-000000000001';
  const created_at = '2026-12-30T12:00:00Z';
  const profile = { id: 1, owner_id, username: 'Chofer demo', email: 'driver@example.test', available: true, created_at };
  const time = new Date('2026-12-30T14:55:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date('2026-12-30T14:55:01Z'));
  await page.addInitScript(({ owner }) => {
    localStorage.setItem('sb-taxi-ui-test-auth-token', JSON.stringify({
      access_token: 'fixture-only', refresh_token: 'fixture-only',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: owner, email: 'driver@example.test', user_metadata: {}, app_metadata: {} },
    }));
  }, { owner: owner_id });
  let trip = {
    id: 101, owner_id, name: 'Viaje programado', status: 'accepted', created_at,
    pickup: 'Córdoba', destination: 'Aeropuerto', scheduled_at: '2026-12-30T13:00:00-03:00',
    scheduled_timezone: 'America/Argentina/Buenos_Aires', status_updated_at: created_at, done: 'pending',
  };
  const transitions: Record<string, unknown>[] = [];
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('UsersProfile')) return route.fulfill({ json: [profile] });
    if (path.endsWith('/Trips')) {
      if (url.searchParams.has('id')) return route.fulfill({ json: trip });
      return route.fulfill({ json: url.searchParams.has('status') ? [trip] : [] });
    }
    if (path.endsWith('advance_driver_trip')) {
      transitions.push(route.request().postDataJSON());
      trip = { ...trip, status: 'en_route', status_updated_at: '2026-12-30T15:00:00Z' };
      return route.fulfill({ json: true });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/driver/trips');
  const scheduled = page.getByRole('article').filter({ hasText: 'Viaje programado' });
  const button = scheduled.getByRole('button', { name: 'En camino' });
  await expect(button).toBeDisabled();
  await expect(scheduled.getByRole('timer')).toContainText('4 min 59 s');
  await expect(scheduled.getByRole('button', { name: 'Cancelar viaje' })).toBeEnabled();
  // requestSubmit also exercises the handler even if the native button is disabled.
  await scheduled.locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit());
  expect(transitions).toHaveLength(0);
  await page.clock.fastForward(298_999);
  await expect(button).toBeDisabled();
  await expect(scheduled.getByRole('timer')).toContainText('1 s');
  await page.clock.fastForward(1);
  await expect(button).toBeEnabled();
  await expect(scheduled.getByRole('timer')).toHaveCount(0);
  await expect(scheduled.getByText('Ya podés iniciar el camino hacia el origen.')).toBeVisible();
  await button.click();
  await expect.poll(() => transitions.length).toBe(1);
  expect(transitions[0]).toMatchObject({ p_trip_id: 101, p_expected: 'accepted', p_next: 'en_route' });
  await expect(scheduled.getByRole('button', { name: 'Llegué' })).toBeVisible();
});
