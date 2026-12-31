import type { Page } from '@playwright/test';
import { aJour, expect, test } from './base';

const feuille = (page: Page) => page.getByRole('dialog');
const enregistrer = (page: Page) => feuille(page).getByRole('button', { name: 'Enregistrer' }).click();
const mois = (page: Page) => page.locator('main .cm b').first();

async function ajouterCharge(page: Page, nom: string, montant: string, jour: string) {
  await page.goto('./#/charges');
  await page.getByRole('button', { name: 'Ajouter une charge fixe' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill(nom);
  await feuille(page).getByLabel('Montant en euros').fill(montant);
  await feuille(page).getByLabel('Jour du mois').selectOption(jour);
  await enregistrer(page);
}

test('garde le mois choisi en changeant d’espace et en revenant en arrière', async ({ rempli: page }) => {
  await page.getByRole('button', { name: 'Mois précédent' }).click();
  await page.getByRole('button', { name: 'Mois précédent' }).click();
  await page.getByRole('button', { name: 'Alice', exact: true }).click();
  await expect(page.locator('.hero.A')).toBeVisible();
  await expect(mois(page)).toHaveText('Octobre 2026');
  await page.getByRole('link', { name: 'Bilan' }).click();
  await page.goBack();
  await expect(mois(page)).toHaveText('Octobre 2026');
});

test('une catégorie a le même total dans le bilan et dans la liste', async ({ rempli: page }) => {
  await page.goto('./#/bilan');
  await page.getByRole('link', { name: /^Loisirs 138\s€/ }).click();
  await expect(page.getByText(/4 dépenses, 138\s€ après remboursements, hors voyages/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /En voyage, hors budget/ })).toContainText(/52\s€/);
});

test('compare un mois entamé au même jour du mois précédent', async ({ rempli: page, google }) => {
  google.etat.decalage += 9 * 24 * 3600 * 1000;
  await page.clock.setFixedTime(Date.now() + google.etat.decalage);
  await page.reload();
  await page.goto('./#/bilan');
  await expect(page.getByRole('link', { name: /^Logement/ })).toContainText(/1\s034\s€ de moins qu’au 5 décembre/);
  await expect(page.getByRole('link', { name: /^Courses/ })).toHaveCount(0);
});

test('ajoute une charge fixe, la compte d’avance, puis l’arrête', async ({ rempli: page, google }) => {
  await ajouterCharge(page, 'Internet', '30', '30');
  await expect(page.getByText(/Chaque mois : 30\s€/)).toBeVisible();
  await page.goto('./#/accueil');
  // 434,15 € de reste, moins les 30 € qui tomberont le 30.
  await expect(page.locator('.hero .big')).toHaveText(/^404\s€$/);
  await expect(page.getByRole('link', { name: /^Logement/ })).toContainText(/dépassera de 14\s€30\s€ de charges fixes à venir/);
  await expect(page.getByRole('button', { name: /Internet.*mercredi 30/ })).toBeVisible();
  await aJour(page);
  google.etat.decalage += 4 * 24 * 3600 * 1000;
  await page.clock.setFixedTime(Date.now() + google.etat.decalage);
  await page.reload();
  await aJour(page);
  // Le script a créé la dépense : elle n'est plus à venir, et le reste ne bouge pas.
  await expect(page.locator('.hero .big')).toHaveText(/^404\s€$/);
  await expect(page.getByText('Encore à venir')).toHaveCount(0);
  expect(google.lignes('Depenses').filter((d) => d.nom === 'Internet').map((d) => d.date)).toEqual(['2026-12-30']);
  await page.goto('./#/charges');
  await page.getByRole('button', { name: /Internet/ }).click();
  await feuille(page).getByRole('button', { name: 'Arrêter' }).click();
  await aJour(page);
  google.etat.decalage += 40 * 24 * 3600 * 1000;
  await page.reload();
  await aJour(page);
  expect(google.lignes('Depenses').filter((d) => d.nom === 'Internet')).toHaveLength(1);
});

test('note un solde de départ sans créer de dépense, et montre le résultat avant', async ({ rempli: page, google }) => {
  await page.getByRole('button', { name: 'Régler' }).click();
  await expect(feuille(page).getByText('Vous serez quittes')).toBeVisible();
  await feuille(page).getByRole('button', { name: 'Solde de départ', exact: true }).click();
  await feuille(page).getByRole('button', { name: 'Alice', exact: true }).click();
  await feuille(page).getByLabel('Montant en euros').fill('600');
  await expect(feuille(page).getByText(/Alice devra 49,18\s€ à Bob/)).toBeVisible();
  await enregistrer(page);
  await expect(page.locator('.owe')).toContainText(/49,18\s€Alice doit à Bob/);
  await expect(page.locator('.hero .big')).toHaveText(/^434\s€$/);
  await aJour(page);
  // Le corriger remplace l'ancien au lieu de s'y ajouter.
  await page.getByRole('button', { name: 'Régler' }).click();
  await feuille(page).getByRole('button', { name: 'Solde de départ', exact: true }).click();
  await expect(feuille(page).getByLabel('Montant en euros')).toHaveValue('600');
  await feuille(page).getByRole('button', { name: 'Bob', exact: true }).click();
  await enregistrer(page);
  await expect(page.locator('.owe')).toContainText(/1\s150,82\s€Bob doit à Alice/);
  await aJour(page);
  expect(google.lignes('Reglements')).toHaveLength(2);
  await page.getByRole('button', { name: 'Équilibre' }).click();
  await expect(feuille(page).getByRole('row', { name: /Solde de départ/ })).toBeVisible();
});

test('cherche dans tous les mois', async ({ rempli: page }) => {
  await page.goto('./#/depenses');
  await page.getByRole('searchbox').fill('restaurant');
  await expect(page.getByRole('status').filter({ hasText: /2 dépenses, 344\s€/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Octobre 2026' })).toBeVisible();
  await page.getByRole('searchbox').fill('introuvable');
  await expect(page.getByText('Aucune dépense trouvée.')).toBeVisible();
});

test('applique le partage par défaut aux nouvelles dépenses', async ({ rempli: page, google }) => {
  await page.goto('./#/reglages');
  await page.getByRole('button', { name: /Moitié-moitié : modifier/ }).click();
  await expect(feuille(page).getByRole('button', { name: /Selon vos revenus de décembre/ })).toBeVisible();
  await feuille(page).getByLabel(/Part de Alice/).fill('60');
  await expect(feuille(page).getByText('Alice 60 %, Bob 40 %')).toBeVisible();
  await enregistrer(page);
  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Plombier');
  await feuille(page).getByLabel('Montant en euros').fill('100');
  await expect(feuille(page).getByText(/Alice 60\s€, Bob 40\s€/)).toBeVisible();
  await feuille(page).getByRole('button', { name: 'Moitié', exact: true }).click();
  await expect(feuille(page).getByText(/Alice 50\s€, Bob 50\s€/)).toBeVisible();
  await feuille(page).getByRole('button', { name: '60 – 40' }).click();
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)).toMatchObject({ nom: 'Plombier', montant: 100, part_a: 60 });
});

test('garde en perso une dépense déjà remboursée par l’entreprise', async ({ rempli: page }) => {
  await page.goto('./#/depenses');
  await page.getByRole('button', { name: /Train pour Lyon/ }).click();
  await feuille(page).getByRole('group', { name: 'Pour qui' }).getByRole('button', { name: 'Commun' }).click();
  await enregistrer(page);
  await expect(feuille(page).getByText(/doit rester dans l’espace de Alice/)).toBeVisible();
});
