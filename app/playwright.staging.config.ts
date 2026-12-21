import { defineConfig } from '@playwright/test';

// Screen tests against the private STAGING copy (real database, real rules, real API). Start it first:
//   npm run staging:build && bash ../scripts/staging/up.sh && WORLD_OUT=/tmp/world.json node ../scripts/staging/journeys.mjs
//   npm run staging:test
export default defineConfig({
  testDir: './e2e-staging', timeout: 60000, retries: 0, workers: Number(process.env.WORKERS ?? 2), reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8100', viewport: { width: 390, height: 844 }, launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'] } },
});
