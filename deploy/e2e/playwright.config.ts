import { defineConfig, devices } from '@playwright/test';

/**
 * `stack`: the full flow against a running registry; run.mjs starts one and sets the variables.
 * `pages`: the read-only site that `npm run build:pages` writes.
 */
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/stack',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  projects: [
    { name: 'stack', testMatch: ['server.spec.ts', 'flow.spec.ts'] },
    { name: 'pages', testMatch: 'pages.spec.ts' },
  ],
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env['BASE_URL'] ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
});
