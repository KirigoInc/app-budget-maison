import { aJour, expect, test } from './base';

test('simule l’Italie : 1 960 €, soit 980 € chacun', async ({ connecte: page, google }) => {
  await page.getByRole('link', { name: 'Projets' }).click();
  await page.getByRole('link', { name: /Voyages/ }).click();
  await page.getByRole('button', { name: 'Préparer un voyage' }).click();
  await page.getByRole('dialog').getByLabel('Nom').fill('Italie');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByLabel('Montant prévu pour Transport').fill('600');
  await page.getByRole('button', { name: 'Ajouter un frais' }).click();
  await page.locator('.gen').getByLabel('Nom de la dépense prévue').nth(1).fill('Voiture');
  await page.locator('.gen .ln').nth(1).locator('input').nth(1).fill('350');
  await page.getByRole('button', { name: 'Ajouter une étape' }).click();
  // La nouvelle étape prend le focus : l'attendre, sinon la saisie suivante peut lui arriver.
  await expect(page.locator('.step').nth(1).getByLabel('Ville')).toBeFocused();
  for (const [i, ville, jours, nuit] of [[0, 'Rome', 1, '90'], [1, 'Florence', 1, '100']] as const) {
    const etape = page.locator('.step').nth(i);
    await etape.getByLabel('Ville').fill(ville);
    for (let n = 0; n < jours; n++) await etape.getByRole('button', { name: /un de plus/ }).click();
    await etape.getByLabel('Montant prévu pour Logement').fill(nuit);
    await etape.getByLabel('Montant prévu pour Repas').fill('50');
  }
  await expect(page.locator('.hero .big')).toHaveText(/^1\s960\s€$/);
  await expect(page.getByText(/980\s€ chacun, 7 jours/)).toBeVisible();
  await expect(page.locator('.way')).toHaveText('Rome 4 jFlorence 3 j');
  await page.getByRole('button', { name: 'Monter Florence' }).click();
  await expect(page.locator('.way')).toHaveText('Florence 3 jRome 4 j');
  await aJour(page);
  expect(google.lignes('Voyage_lignes')).toHaveLength(6);
});

test('compare le prévu au dépensé et sort le voyage des budgets', async ({ rempli: page }) => {
  await page.goto('./#/voyages/v3');
  await expect(page.locator('.hero')).toContainText(/466\s€670\s€ prévus. Reste 204\s€/);
  await page.getByRole('button', { name: 'Ajouter une dépense à ce voyage' }).click();
  await page.getByRole('dialog').getByLabel('Nom', { exact: true }).fill('Forfaits');
  await page.getByLabel('Montant en euros').fill('100');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.hero .big')).toHaveText(/^566\s€$/);
  await page.getByRole('link', { name: 'Accueil' }).click();
  await expect(page.locator('.hero .big')).toHaveText(/^434\s€$/);
  await expect(page.getByRole('link', { name: /Voyages 216\s€/ })).toBeVisible();
});

test('rattache d’office une dépense faite pendant un voyage', async ({ rempli: page, google }) => {
  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  const choix = page.getByRole('dialog').getByRole('group', { name: 'Voyage' });
  await expect(choix.getByRole('button', { name: 'Annecy' })).toHaveAttribute('aria-pressed', 'true');
  await choix.getByRole('button', { name: 'Aucun' }).click();
  await page.getByRole('dialog').getByLabel('Nom', { exact: true }).fill('Cadeau tardif');
  await page.getByLabel('Montant en euros').fill('5');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)!.voyage_id).toBe('');
});

test('supprime un voyage sans perdre ses dépenses, puis annule', async ({ rempli: page, google }) => {
  await page.goto('./#/voyages/v3');
  await page.getByRole('button', { name: 'Prévu' }).click();
  await page.getByRole('button', { name: 'Supprimer ce voyage' }).click();
  await aJour(page);
  expect(google.lignes('Depenses').find((d) => d.id === 'd21')).toMatchObject({ voyage_id: '', supprime: '' });
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('link', { name: /Annecy/ })).toContainText(/466\s€/);
  await aJour(page);
  expect(google.lignes('Depenses').find((d) => d.id === 'd21')!.voyage_id).toBe('v3');
});

test('transforme un voyage en épargne, comptée à part des dépenses', async ({ rempli: page }) => {
  await page.goto('./#/voyages/v4');
  await expect(page.getByText(/164\s€/)).toBeVisible();
  await page.getByRole('button', { name: 'Créer le projet d’épargne' }).click();
  await expect(page.getByText(/Reste 1\s960\s€ sur 1\s960\s€/)).toBeVisible();
  await page.getByRole('button', { name: 'Mettre de côté' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.hero .big')).toHaveText(/^164\s€$/);
  await page.goto('./#/accueil/A');
  await expect(page.locator('.hero .lines')).toContainText(/Mis de côté− 164\s€/);
});
