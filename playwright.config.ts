import { defineConfig, devices } from '@playwright/test';

const port = 4174;
/** WebKit est le moteur de Safari. Il tourne sur GitHub ; en local, il faut l'avoir installé. */
const webkit = !!process.env.CI || !!process.env.WEBKIT;
const serveur = (p: number, dossier: string, essai = '') => ({
  command: `npx vite build --outDir ${dossier} && npx vite preview --outDir ${dossier} --port ${p} --strictPort --bypass-lock`,
  env: { VITE_API_URL: `http://localhost:${p}/exec`, VITE_GOOGLE_CLIENT_ID: 'client-test', VITE_ESSAI: essai },
  url: `http://localhost:${p}/app-budget-maison/`,
  reuseExistingServer: false,
});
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
  // La variante d'essai est construite à part, sur le port suivant (essai.spec.ts).
  webServer: [serveur(port, 'dist-test'), serveur(port + 1, 'dist-essai', '1')],
});
