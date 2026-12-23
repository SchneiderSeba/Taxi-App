import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { VITE_PUBLIC_SUPABASE_URL: 'https://taxi-ui-test.invalid', VITE_PUBLIC_SUPABASE_KEY: 'test-only', VITE_PUBLIC_GOOGLEMAP_KEY: 'test-only' },
    url: 'http://127.0.0.1:4173',
  },
});
