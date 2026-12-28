import { expect, test } from './base';

test('résume le mois et mène aux dépenses d’une catégorie', async ({ rempli: page }) => {
  await page.getByRole('link', { name: 'Bilan' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Il vous reste 1\s885\s€ à deux/);
  await expect(page.locator('.leg')).toContainText(/Commun 1\s991,85\s€/);
  await expect(page.getByText(/112\s€ de frais professionnels restent à rembourser/)).toBeVisible();
  await page.getByRole('link', { name: /^Cadeaux/ }).click();
  await expect(page.getByText(/3 dépenses, 317\s€/)).toBeVisible();
});

test('ne compte pas la surprise de l’autre', async ({ rempli: page, google }) => {
  google.compte = 'bob@example.com';
  await page.goto('./#/reglages');
  await page.getByRole('button', { name: 'Se déconnecter de cet appareil' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Se déconnecter' }).click();
  await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
  await page.getByRole('link', { name: 'Bilan' }).click();
  await expect(page.locator('.leg')).toContainText(/Alice 236\s€/);
  await page.getByRole('link', { name: 'Dépenses' }).click();
  await expect(page.getByText('Coiffeur')).toBeVisible();
  await expect(page.getByText('Bracelet')).toHaveCount(0);
});
