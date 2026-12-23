import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests of the server's build (`npm run build:vps`) against the mock registry, with the real security policy.
 * deploy/e2e has the tests with the real registry and CLI.
 */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/mock',
  // The mock has one state, and each test begins by resetting it.
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env['CI'],
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4315', trace: 'retain-on-failure', actionTimeout: 5_000 },
  webServer: [
    { command: 'node e2e/mock/server.mjs --port 4315', port: 4315, reuseExistingServer: false },
    { command: 'node e2e/mock/server.mjs --port 4316 --gallery empty', port: 4316, reuseExistingServer: false },
  ],
});
