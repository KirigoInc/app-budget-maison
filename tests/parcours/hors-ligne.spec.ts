import { aJour, expect, seConnecter, test } from './base';

test.use({ serviceWorkers: 'allow' });

test('s’ouvre et enregistre sans réseau, puis envoie une seule fois', async ({ page, context, google, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright ne pilote pas les service workers de WebKit');
  await seConnecter(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  google.enLigne = false;
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Hors ligne')).toBeVisible();
  await page.goto('./#/reglages');
  await page.getByRole('button', { name: 'Alice et Bob : modifier' }).click();
  await page.getByLabel('Deuxième personne').fill('Bobby');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Hors ligne, 1 modification à envoyer')).toBeVisible();
  // L'écran change avant la fin de l'écriture sur le disque, de quelques millisecondes.
  await expect.poll(() => page.evaluate(() => new Promise<number>((ok) => {
    const ouverture = indexedDB.open('budget');
    ouverture.onsuccess = () => {
      const compte = ouverture.result.transaction('file').objectStore('file').count();
      compte.onsuccess = () => { ouverture.result.close(); ok(compte.result); };
    };
  }))).toBe(1);
  await page.reload();
  await expect(page.getByText('Hors ligne, 1 modification à envoyer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alice et Bobby : modifier' })).toBeVisible();
  google.enLigne = true;
  await context.setOffline(false);
  await aJour(page);
  expect(google.lignes('Reglages')[1]!.valeur).toBe('Bobby');
  expect(google.lignes('Journal')).toHaveLength(1);
});
