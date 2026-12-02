import { defineConfig } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || process.env.FRONTEND_URL;
if (!baseURL) {
  throw new Error('PLAYWRIGHT_BASE_URL or FRONTEND_URL is required for post-deployment verification');
}

export default defineConfig({
  testDir: './postdeployment',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: [
    ['list'],
    ['json', { outputFile: 'playwright-report/results.json' }],
    ['html', { outputFolder: 'playwright-report/html', open: 'never' }],
  ],
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
});
