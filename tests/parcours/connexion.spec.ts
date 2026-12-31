import { brancher, expect, seConnecter, test } from './base';

test('se connecte, puis reste connecté à la réouverture', async ({ page, context }) => {
  await seConnecter(page);
  await expect(page.getByText('Alice').first()).toBeVisible();
  expect(page.url()).not.toContain('id_token');
  await page.close();
  const plusTard = await context.newPage();
  await plusTard.goto('./');
  await expect(plusTard.getByRole('navigation')).toBeVisible();
});

test('refuse une troisième adresse', async ({ page, google }) => {
  google.compte = 'eve@example.com';
  await page.goto('./');
  await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
  await expect(page.getByRole('alert')).toContainText('n’a pas accès');
});

test('refuse un retour de Google non demandé', async ({ page, google }) => {
  await page.goto(`./#state=abc&id_token=${google.jeton()}`);
  await expect(page.getByRole('alert')).toContainText('commencé ailleurs');
  expect(google.appels).toBe(0);
});

test('connecte l’appli installée avec un code', async ({ connecte, browser, google, baseURL }) => {
  await connecte.goto('./#/reglages');
  await connecte.getByRole('button', { name: 'Connecter un autre appareil' }).click();
  const code = connecte.locator('.code');
  await expect(code).toHaveText(/^\w{4} \w{4}$/);
  const autre = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  await brancher(autre, google);
  const page = await autre.newPage();
  await page.goto('./');
  await page.getByRole('button', { name: 'J’ai un code de connexion' }).click();
  await page.getByLabel('Code à 8 caractères').fill('AAAA AAAA');
  await page.getByRole('button', { name: 'Valider le code' }).click();
  await expect(page.getByRole('alert')).toContainText('ne marche pas');
  await page.getByRole('button', { name: 'J’ai un code de connexion' }).or(page.getByLabel('Code à 8 caractères')).first().click();
  await page.getByLabel('Code à 8 caractères').fill((await code.textContent())!.toLowerCase());
  await page.getByRole('button', { name: 'Valider le code' }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await autre.close();
});

test('déconnecte un autre appareil', async ({ connecte, google }) => {
  const { session } = google.connecter();
  await connecte.goto('./#/reglages');
  await connecte.getByRole('button', { name: 'Déconnecter Test' }).click();
  await expect(connecte.getByRole('button', { name: 'Déconnecter Test' })).toHaveCount(0);
  expect(google.appeler({ action: 'sync', session, schema: 1 }).ok).toBe(false);
});

test('ne montre rien du compte précédent à un autre compte', async ({ connecte, google }) => {
  google.enLigne = false;
  await connecte.goto('./#/reglages');
  await connecte.getByRole('button', { name: 'Alice et Bob : modifier' }).click();
  await connecte.getByLabel('Première personne').fill('Alix');
  await connecte.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(connecte.getByText('Hors ligne, 1 modification à envoyer')).toBeVisible();
  // La session expire côté script, puis l'autre personne se connecte sur ce téléphone.
  for (const cle of [...google.proprietes.keys()]) if (cle.startsWith('session-')) google.proprietes.delete(cle);
  google.enLigne = true;
  google.compte = 'bob@example.com';
  await connecte.reload();
  await expect(connecte.getByText('1 modification(s) attendent')).toBeVisible();
  await connecte.getByRole('button', { name: 'Se connecter avec Google' }).click();
  await expect(connecte.getByText('Bob').first()).toBeVisible();
  expect(google.lignes('Reglages')[0]!.valeur).toBe('Alice');
});

test('n’est bloquée par aucune règle de sécurité du navigateur', async ({ page }) => {
  const erreurs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(e.message));
  await seConnecter(page);
  await page.goto('./#/reglages');
  await expect(page.getByText('Mes appareils connectés')).toBeVisible();
  expect(erreurs).toEqual([]);
});
