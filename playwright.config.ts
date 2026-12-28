import { defineConfig, devices } from '@playwright/test';

const port = 4174;
/** WebKit est le moteur de Safari. Il tourne sur GitHub ; en local, il faut l'avoir installé. */
const webkit = !!process.env.CI || !!process.env.WEBKIT;
export default defineConfig({
  testDir: 'tests/parcours',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${port}/app-budget-maison/`, locale: 'fr-FR', timezoneId: 'America/New_York', serviceWorkers: 'block' },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    ...(webkit ? [{ name: 'iphone', use: { ...devices['iPhone 15'], viewport: { width: 390, height: 760 } } }] : []),
  ],
  webServer: {
    command: `npx vite build --outDir dist-test && npx vite preview --outDir dist-test --port ${port} --strictPort`,
    env: { VITE_API_URL: `http://localhost:${port}/exec`, VITE_GOOGLE_CLIENT_ID: 'client-test' },
    url: `http://localhost:${port}/app-budget-maison/`,
    reuseExistingServer: false,
  },
});
