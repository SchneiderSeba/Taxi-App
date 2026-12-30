import { expect, test } from '@playwright/test';

const taxi = {
  id: 1, owner_id: '00000000-0000-4000-8000-000000000001', username: 'José taxi',
  carModel: 'Auto de prueba', carPlate: 'TEST', available: true, created_at: '2026-01-01T12:00:00Z',
};
const other = { ...taxi, id: 2, owner_id: '00000000-0000-4000-8000-000000000002', username: 'Otro taxi' };

test('directory keeps filtered cards, blocks stale bookings and recovers after a 503', async ({ page }) => {
  await page.clock.install();
  await page.route('https://maps.googleapis.com/**', route => route.abort());
  let mode: 'good' | 'fail' | 'empty' = 'good';
  let directoryRequests = 0;
  let submissions = 0;
  let releaseRefresh: (() => void) | undefined;
  let delayRefresh = false;
  await page.route('https://taxi-ui-test.invalid/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('list_available_drivers')) {
      directoryRequests++;
      if (delayRefresh) {
        delayRefresh = false;
        await new Promise<void>(resolve => { releaseRefresh = resolve; });
      }
      return route.fulfill(mode === 'fail'
        ? { status: 503, json: { message: 'Unavailable' } }
        : { json: mode === 'empty' ? [] : [taxi, other] });
    }
    if (path.endsWith('get_customer_last_trip')) return route.fulfill({
      status: 406, json: { code: 'PGRST116', message: 'Cannot coerce result to object', details: 'The result contains 0 rows' },
    });
    if (path.endsWith('request_trip')) submissions++;
    return route.fulfill({ json: [] });
  });

  await page.goto('/customer');
  const directory = page.getByRole('region', { name: 'Conductores' });
  await expect(directory.getByText('2 disponibles', { exact: true })).toBeVisible();
  await directory.getByLabel('Buscar conductor').fill('jose');
  const chosen = directory.getByRole('article').filter({ hasText: 'José taxi' });
  await expect(chosen.getByRole('button', { name: 'Solicitar viaje' })).toBeEnabled();
  await expect(directory.getByRole('article')).toHaveCount(1);

  mode = 'fail';
  delayRefresh = true;
  const before = directoryRequests;
  await page.clock.fastForward(90_001);
  await expect.poll(() => directoryRequests).toBeGreaterThan(before);
  await expect(chosen).toBeVisible();
  await expect(directory.getByText(/Actualizando disponibilidad/)).toBeVisible();
  await expect(chosen.getByRole('button')).toBeDisabled();
  releaseRefresh?.();
  await expect(directory.getByRole('alert')).toBeVisible();
  await expect(chosen).toBeVisible();
  await expect(directory.getByText('2 disponibles (última consulta, sin confirmar)', { exact: true })).toBeVisible();
  await expect(directory.getByLabel('Buscar conductor')).toHaveValue('jose');

  mode = 'good';
  await directory.getByRole('button', { name: 'Reintentar' }).click();
  await expect(chosen.getByRole('button', { name: 'Solicitar viaje' })).toBeEnabled();
  await expect(directory.getByRole('article')).toHaveCount(1);
  await expect(directory.getByLabel('Buscar conductor')).toHaveValue('jose');

  // Refresh while the form is open. Do not lose inputs or allow the stale form to send.
  await chosen.getByRole('button', { name: 'Solicitar viaje' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre y apellido').fill('Pasajera demo');
  await dialog.getByLabel('Punto de partida').fill('Origen demo');
  await dialog.getByLabel('Destino').fill('Destino demo');
  mode = 'fail';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(dialog.getByText(/disponibilidad del conductor todavía no está confirmada/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirmar solicitud' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Actualizar disponibilidad' })).toBeEnabled();
  expect(submissions).toBe(0);
  mode = 'good';
  await dialog.getByRole('button', { name: 'Actualizar disponibilidad' }).click();
  await expect(dialog.getByRole('button', { name: 'Confirmar solicitud' })).toBeEnabled();
  await expect(dialog.getByLabel('Nombre y apellido')).toHaveValue('Pasajera demo');
  await expect(dialog.getByLabel('Punto de partida')).toHaveValue('Origen demo');
  await expect(dialog.getByLabel('Destino')).toHaveValue('Destino demo');

  // The actual browser offline/online events invalidate and reconfirm.
  await page.context().setOffline(true);
  await expect(dialog.getByRole('button', { name: 'Confirmar solicitud' })).toBeDisabled();
  await page.context().setOffline(false);
  await expect(dialog.getByRole('button', { name: 'Confirmar solicitud' })).toBeEnabled();
  mode = 'empty';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(dialog.getByText(/El conductor ya no está disponible/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirmar solicitud' })).toBeDisabled();
  expect(submissions).toBe(0);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(directory.getByText('0 disponibles', { exact: true })).toBeVisible();
  await expect(directory.getByRole('article')).toHaveCount(0);
  await expect(directory.getByRole('alert')).toHaveCount(0);
  await expect(directory.getByLabel('Buscar conductor')).toHaveValue('jose');
});
