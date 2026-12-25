import { expect, test } from '@playwright/test';

const fakeMapsScript = `
(() => {
  const maps = window.google.maps;
  class Map {
    constructor(container) { container.textContent = 'Mapa de prueba'; }
  }
  let routeCalls = 0;
  class DirectionsService {
    route() {
      if (++routeCalls === 1) return Promise.reject(new Error('Temporary route failure'));
      return Promise.resolve({ routes: [{ legs: [{ distance: { text: '4 km' }, duration: { text: '9 min' } }] }] });
    }
  }
  class DirectionsRenderer {
    setMap() {}
    setDirections() {}
  }
  maps.TravelMode = { DRIVING: 'DRIVING' };
  const finishBootstrap = maps.__ib__;
  maps.importLibrary = async name => name === 'maps' ? { Map } : { DirectionsService, DirectionsRenderer };
  finishBootstrap();
})();
`;

for (const recovery of ['button', 'reconnect'] as const) {
  test(`route map retries a failed library bootstrap by ${recovery}, then retries route errors`, async ({ page }) => {
    let scriptAttempts = 0;
    await page.route('https://maps.googleapis.com/maps/api/js?**', route => {
      if (++scriptAttempts === 1) return route.abort();
      return route.fulfill({ contentType: 'application/javascript', body: fakeMapsScript });
    });
    await page.route('https://taxi-ui-test.invalid/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('get_customer_last_trip')) return route.fulfill({ json: {
        trip_id: 42, pickup: 'Origen demo', destination: 'Destino demo', driver_name: 'Taxi demo',
        created_at: new Date().toISOString(), status: 'accepted', status_updated_at: new Date().toISOString(),
      } });
      if (path.endsWith('taxi_customer_trip_details')) return route.fulfill({ json: {
        pickup_ref: null, destination_ref: null, vehicle_label: 'Taxi demo', vehicle_plate: 'TEST',
      } });
      return route.fulfill({ json: [] });
    });
    await page.goto('/customer');
    await page.getByRole('button', { name: 'Ver ruta' }).click();
    const mapPanel = page.locator('#customer-route');
    await expect(mapPanel.getByRole('alert')).toContainText('No pudimos cargar Google Maps.');
    expect(scriptAttempts).toBe(1);
    if (recovery === 'button') {
      await mapPanel.getByRole('button', { name: 'Reintentar mapa' }).click();
    } else {
      await page.context().setOffline(true);
      await page.context().setOffline(false);
    }
    await expect(mapPanel.getByRole('alert')).toContainText('No pudimos calcular esta ruta.');
    expect(scriptAttempts).toBe(2);
    await mapPanel.getByRole('button', { name: 'Reintentar ruta' }).click();
    await expect(mapPanel.getByText('4 km', { exact: false })).toBeVisible();
    await expect(mapPanel.getByText('9 min', { exact: false })).toBeVisible();
    await expect(mapPanel.getByRole('alert')).toHaveCount(0);
    expect(scriptAttempts).toBe(2);
  });
}
