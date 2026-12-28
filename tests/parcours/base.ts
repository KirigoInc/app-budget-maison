import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creerFauxGoogle } from '../outils/faux-google.mjs';
import { exemple } from '../outils/exemple';

export type Google = ReturnType<typeof creerFauxGoogle> & { compte: string; enLigne: boolean; appels: number };

/** Branche un navigateur sur le vrai script, exécuté dans Node, et sur un faux écran de connexion Google. */
export async function brancher(contexte: BrowserContext, google: Google, compte: () => string = () => google.compte) {
  await contexte.route('**/exec', async (route) => {
    google.appels++;
    if (!google.enLigne) return route.abort('internetdisconnected');
    return route.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(google.appeler(route.request().postData()!)) });
  });
  await contexte.route('https://accounts.google.com/**', (route) => {
    const p = new URL(route.request().url()).searchParams;
    const idToken = google.jeton({ email: compte(), nonce: p.get('nonce'), aud: p.get('client_id'), jti: randomUUID() });
    // Une page qui redirige : Playwright ne sait pas simuler un code 302 sous WebKit.
    const retour = `${p.get('redirect_uri')}#state=${p.get('state')}&id_token=${idToken}`;
    return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(retour)})</script>` });
  });
}
/** Remplit le faux classeur avec les données de contrôle, et fixe la date au 27 décembre 2026. */
export async function charger(google: Google, page: Page) {
  const maintenant = Date.parse('2026-12-27T10:00:00Z');
  google.etat.decalage = maintenant - Date.now();
  await page.clock.setFixedTime(maintenant);
  const enEuros = new Set(['montant', 'part_a', 'budget', 'prevu', 'cible', 'mensuel']);
  for (const [nom, lignes] of Object.entries(exemple())) {
    const cellules = google.feuilles.get(nom)!.cellules as unknown[][];
    const tetes = cellules[0] as string[];
    cellules.splice(1, Infinity, ...(lignes as unknown as Record<string, unknown>[]).map((l) => tetes.map((t) => {
      const x = l[t];
      return x === undefined || x === null || x === false ? '' : x === true ? 'oui' : enEuros.has(t) ? (x as number) / 100 : x;
    })));
  }
}
/** Ouvre un deuxième téléphone, connecté à l'autre compte. */
export async function autreTelephone(browser: Browser, google: Google, baseURL: string | undefined) {
  const contexte = await browser.newContext({ baseURL, serviceWorkers: 'block', locale: 'fr-FR', viewport: { width: 390, height: 760 } });
  await brancher(contexte, google, () => 'bob@example.com');
  const page = await contexte.newPage();
  if (google.etat.decalage) await page.clock.setFixedTime(Date.now() + google.etat.decalage);
  await seConnecter(page);
  return page;
}
export async function seConnecter(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await aJour(page);
}
export async function aJour(page: Page) {
  // Laisse d'abord l'écran refléter le dernier geste, sinon on lirait l'état d'avant.
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await expect(page.locator('[data-sync=a_jour]')).toBeAttached({ timeout: 10000 });
}

export const test = base.extend<{ google: Google; connecte: Page; rempli: Page }>({
  google: async ({}, use) => {
    const g = Object.assign(creerFauxGoogle(), { compte: 'alice@example.com', enLigne: true, appels: 0 });
    g.installer();
    const r = g.feuilles.get('Reglages')!.cellules as unknown[][];
    r[1]![1] = 'Alice';
    r[2]![1] = 'Bob';
    await use(g);
  },
  context: async ({ context, google }, use) => { await brancher(context, google); await use(context); },
  rempli: async ({ page, google }, use) => { await charger(google, page); await seConnecter(page); await use(page); },
  connecte: async ({ page }, use) => { await seConnecter(page); await use(page); },
});
export { expect };
