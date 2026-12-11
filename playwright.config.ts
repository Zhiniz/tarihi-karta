import { defineConfig } from '@playwright/test';

// e2e-тесты запускаются локально (`npm run e2e`): собирают сайт и поднимают vite preview.
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1400, height: 850 }, serviceWorkers: 'allow' },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 180_000 },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
