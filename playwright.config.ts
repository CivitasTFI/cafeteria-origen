import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { tmpdir } from 'node:os';

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  outputDir: 'test-results',
  workers: 1,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node --import tsx tests/e2e/servidor.ts',
    url: `${baseURL}/api/salud`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(port),
      DB_HOST: '127.0.0.1',
      DB_PORT: process.env.ORIGEN_E2E_DB_PORT ?? process.env.DB_PORT ?? '5432',
      DB_NAME: 'origen_e2e_test',
      DB_USER: 'origen_app',
      DB_PASSWORD: process.env.ORIGEN_TEST_DB_PASSWORD ?? process.env.DB_PASSWORD ?? '',
      ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD ?? '',
      DEMO_MODE: 'false',
      UPLOADS_DIR: path.join(tmpdir(), 'cafeteria-origen-e2e-uploads'),
    },
  },
});
