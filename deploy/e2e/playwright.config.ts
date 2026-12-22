import { defineConfig, devices } from '@playwright/test';

/** The full flow against a running registry. run.sh starts one and sets the variables; see README.md in this folder. */
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/stack',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env['BASE_URL'] ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
});
