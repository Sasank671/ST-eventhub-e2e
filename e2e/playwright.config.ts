import { defineConfig, devices } from '@playwright/test';

export const WEB_URL = 'http://localhost:5180';
export const API_URL = 'http://localhost:4010';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 4,
  retries: 0, // report failures as they are; no flaky-test masking
  timeout: 30_000,
  expect: { timeout: 7_000 },
  globalSetup: './global-setup.ts',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'results/results.json' }],
  ],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // HTTP-level bypass and authorization tests: no browser, run once.
    { name: 'api', testDir: './tests/api', use: { baseURL: API_URL } },
    // UI tests run in all three engines for cross-browser coverage.
    { name: 'chromium', testDir: './tests/ui', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testDir: './tests/ui', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testDir: './tests/ui', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command: 'npm --prefix ../server run start:test',
      url: `${API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'npm --prefix ../client run dev',
      env: { API_PORT: '4010', WEB_PORT: '5180' },
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
