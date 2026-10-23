import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4310);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: {
    // Production server: the dev HMR socket is unreliable in sandboxes and
    // hydration must be tested against the same output users receive.
    command: `npm run build && npm run start -- -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...(process.env as Record<string, string>),
      NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'hello@example.com',
      // Exercise the Resend-backed form without sending real email. Every API
      // call is intercepted by the contact tests.
      RESEND_API_KEY: 're_playwright_test',
      CONTACT_FROM_EMAIL: 'FilePolish <contact@example.com>',
      CONTACT_TO_EMAIL: 'inbox@example.com',
    },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
});
