import type { Page } from '@playwright/test';
import { aJour, autreTelephone, expect, test } from './base';

const feuille = (page: Page) => page.getByRole('dialog');
const enregistrer = (page: Page) => feuille(page).getByRole('button', { name: 'Enregistrer' }).click();
async function creerProjet(page: Page, nom: string, modele: string) {
  await page.goto('./#/divers');
  await page.getByRole('button', { name: 'Créer un projet' }).click();
  await feuille(page).getByLabel('Nom').fill(nom);
  await feuille(page).getByRole('button', { name: modele }).click();
  await feuille(page).getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(page.getByLabel('Nom du projet')).toHaveValue(nom);
}

test('cache un cadeau à l’autre, puis le dévoile une fois offert', async ({ rempli: page, browser, google, baseURL }) => {
  await creerProjet(page, 'Noël', 'Cadeaux');
  await page.getByRole('button', { name: 'Ajouter un cadeau' }).click();
  await feuille(page).getByLabel('Pour qui ?').fill('Bob');
  await feuille(page).getByLabel('Idée de cadeau').fill('Casque');
  await feuille(page).getByLabel('Budget prévu').fill('70');
  await feuille(page).getByRole('button', { name: 'Acheté' }).click();
  await feuille(page).getByLabel('Cacher à Bob').check();
  await expect(feuille(page).getByText('toujours lisible dans votre fichier Google Sheets')).toBeVisible();
  await feuille(page).getByLabel('Prix payé').fill('64');
  await enregistrer(page);
  await expect(page.getByRole('button', { name: /Bob Casque Caché à Bob 64/ })).toBeVisible();
  await aJour(page);

  const bob = await autreTelephone(browser, google, baseURL);
  await bob.goto('./#/divers');
  await bob.getByRole('link', { name: /Noël/ }).click();
  await expect(bob.getByText('La liste est vide')).toBeVisible();
  await bob.goto('./#/depenses');
  await expect(bob.getByText('Raclette au village')).toBeVisible();
  await expect(bob.getByText('Cadeau pour Bob')).toHaveCount(0);

  await page.getByRole('button', { name: /Casque/ }).click();
  await feuille(page).getByRole('button', { name: 'Offert' }).click();
  await enregistrer(page);
  await aJour(page);
  await bob.reload();
  await expect(bob.getByRole('button', { name: /Cadeau pour Bob.*Casque/ })).toBeVisible();
});

test('refuse de cacher une dépense commune', async ({ rempli: page }) => {
  await creerProjet(page, 'Noël', 'Cadeaux');
  await page.getByRole('button', { name: 'Ajouter un cadeau' }).click();
  await feuille(page).getByLabel('Pour qui ?').fill('Les neveux');
  await feuille(page).getByRole('button', { name: 'Acheté' }).click();
  await feuille(page).getByLabel('Dans les dépenses').selectOption({ label: await feuille(page).locator('option', { hasText: 'Cadeaux des familles' }).textContent() ?? '' });
  await feuille(page).getByLabel('Cacher à Bob').check();
  await enregistrer(page);
  await expect(feuille(page).getByText('Une dépense commune ne peut pas être cachée')).toBeVisible();
  await feuille(page).getByLabel('Cacher à Bob').uncheck();
  await enregistrer(page);
  await expect(page.locator('.hero .big')).toHaveText(/^187\s€$/);
});

test('suit une liste simple et crée la dépense', async ({ rempli: page, google }) => {
  await creerProjet(page, 'Chambre', 'Liste simple');
  await page.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await feuille(page).getByLabel('Quoi ?').fill('Peinture');
  await feuille(page).getByLabel('Budget prévu').fill('60');
  await enregistrer(page);
  await page.getByRole('button', { name: /Peinture/ }).click();
  await feuille(page).getByRole('button', { name: 'Acheté' }).click();
  await feuille(page).getByLabel('Prix payé').fill('75,50');
  await enregistrer(page);
  await expect(page.getByText(/Dépassé de 15,50\s€/)).toBeVisible();
  await aJour(page);
  const d = google.lignes('Depenses').at(-1)!;
  expect(d).toMatchObject({ nom: 'Peinture', description: 'Chambre', montant: 75.5, part_a: 37.75, espace: 'commun' });
  await page.getByRole('button', { name: 'Supprimer ce projet' }).click();
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)!.supprime).toBe('');
  expect(google.lignes('Projets')[0]!.supprime).toBe('oui');
});

test('garde les surprises quand l’autre supprime le projet', async ({ rempli: page, browser, google, baseURL }) => {
  await creerProjet(page, 'Noël', 'Cadeaux');
  await page.getByRole('button', { name: 'Ajouter un cadeau' }).click();
  await feuille(page).getByLabel('Pour qui ?').fill('Bob');
  await feuille(page).getByLabel('Cacher à Bob').check();
  await enregistrer(page);
  await aJour(page);
  const bob = await autreTelephone(browser, google, baseURL);
  await bob.goto('./#/divers');
  await bob.getByRole('link', { name: /Noël/ }).click();
  await bob.getByRole('button', { name: 'Supprimer ce projet' }).click();
  await aJour(bob);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sans projet' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bob Caché à Bob/ })).toBeVisible();
});
