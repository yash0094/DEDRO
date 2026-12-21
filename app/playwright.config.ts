import { defineConfig } from '@playwright/test';

// Screen tests with a pretend backend. First time only:  npx playwright install chromium
// Run:  npm run e2e   (builds the website with dummy keys, serves it, runs the tests)
export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8099', viewport: { width: 390, height: 844 }, launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'] } },
  webServer: { command: 'node e2e/serve.mjs dist-e2e 8099', url: 'http://127.0.0.1:8099', reuseExistingServer: true, timeout: 30000 },
});
