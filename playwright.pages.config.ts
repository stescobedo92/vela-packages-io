import { defineConfig, devices } from '@playwright/test';

/** Browser tests of the read-only site that `npm run build:pages` writes, served as GitHub Pages does. */
export default defineConfig({
  testDir: 'e2e-pages',
  outputDir: 'test-results/pages',
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env['CI'],
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure', actionTimeout: 5_000 },
});
