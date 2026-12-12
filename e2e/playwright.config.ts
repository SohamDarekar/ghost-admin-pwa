import { defineConfig, devices } from '@playwright/test';

// Runs against the built app served by the Hono server, which proxies to the local
// dev Ghost (dev/docker-compose.ghost.yml). BASE_URL defaults to the dev server.
export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3998',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'iphone-webkit',
      use: { ...devices['iPhone 14'], browserName: 'webkit' },
    },
  ],
});
