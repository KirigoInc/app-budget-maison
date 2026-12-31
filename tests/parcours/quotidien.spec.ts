import type { Page } from '@playwright/test';
import { aJour, autreTelephone, expect, test } from './base';

const ajouter = (page: Page) => page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
const feuille = (page: Page) => page.getByRole('dialog');
const montant = (page: Page) => feuille(page).getByLabel('Montant en euros');
const enregistrer = (page: Page) => feuille(page).getByRole('button', { name: 'Enregistrer' }).click();

test('retrouve les valeurs de contrôle', async ({ rempli: page }) => {
  await expect(page.locator('.hero .big')).toHaveText(/^434\s€$/);
  await expect(page.getByText(/1\s875,85\s€ dépensés sur 2\s310\s€, hors voyages/)).toBeVisible();
  await expect(page.locator('.owe')).toContainText(/550,82\s€Bob doit à Alice/);
  await page.getByRole('button', { name: 'Alice', exact: true }).click();
  await expect(page.locator('.hero.A .lines')).toContainText(/Revenus2\s150\s€/);
});

test('détaille le calcul de l’équilibre', async ({ rempli: page }) => {
  await page.getByRole('button', { name: 'Équilibre' }).click();
  await expect(feuille(page).locator('.ecart')).toContainText(/Bob doit à Alice550,82\s€/);
  const cases = (nom: string) => feuille(page).getByRole('row', { name: nom }).getByRole('cell');
  // Cadeaux des familles : 187 €, dont 110 € pour Alice. Elle a donc avancé 77 € pour Bob.
  await expect(cases('Cadeaux des familles')).toHaveText([/^77\s€$/, '']);
  await expect(cases('Électricité')).toHaveText(['', /^42\s€$/]);
  await expect(feuille(page).getByText('Cadeau pour Bob')).toHaveCount(0);
  await expect(feuille(page).getByText('Billets d’avion')).toHaveCount(0);
  await feuille(page).getByRole('button', { name: /Voir les \d+ lignes/ }).click();
  await expect(feuille(page).getByText('Billets d’avion')).toBeVisible();
  await feuille(page).getByRole('button', { name: 'Fermer' }).click();
  await expect(feuille(page)).toHaveCount(0);
});

test('ajoute une dépense en quelques gestes, visible sur l’autre téléphone', async ({ connecte: page, browser, google, baseURL }) => {
  await ajouter(page);
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Boulangerie');
  await montant(page).fill('10,01');
  await enregistrer(page);
  await expect(page.locator('.owe')).toContainText(/5\s€Bob doit à Alice/);
  await aJour(page);
  const bob = await autreTelephone(browser, google, baseURL);
  await expect(bob.getByRole('button', { name: /Boulangerie/ })).toBeVisible();
  await bob.getByRole('button', { name: 'Régler' }).click();
  await enregistrer(bob);
  await expect(bob.getByText('Vous êtes quittes')).toBeVisible();
  await aJour(bob);
  await page.goto('./#/reglages');
  await page.getByRole('button', { name: 'Synchroniser maintenant' }).click();
  await page.getByRole('link', { name: 'Accueil' }).first().click();
  await expect(page.getByText('Vous êtes quittes')).toBeVisible();
});

test('refuse une dépense incomplète', async ({ connecte: page }) => {
  await ajouter(page);
  await enregistrer(page);
  await expect(feuille(page).getByText('Donne un nom à cette dépense.')).toBeVisible();
  await expect(feuille(page).getByLabel('Nom', { exact: true })).toBeFocused();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Test');
  await enregistrer(page);
  await expect(feuille(page).getByText('Indique un montant.')).toBeVisible();
  await expect(montant(page)).toBeFocused();
});

test('ajuste un partage, puis garde le rapport quand le montant change', async ({ connecte: page, google }) => {
  await ajouter(page);
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Courses');
  await montant(page).fill('90');
  await feuille(page).getByRole('button', { name: 'Ajuster' }).click();
  await feuille(page).getByRole('button', { name: '1/3 – 2/3' }).click();
  await expect(feuille(page).getByText(/Alice 30\s€, Bob 60\s€/)).toBeVisible();
  await enregistrer(page);
  await page.getByRole('button', { name: /Courses.*90/ }).click();
  await montant(page).fill('120');
  await expect(feuille(page).getByText(/Alice 40\s€, Bob 80\s€/)).toBeVisible();
  await feuille(page).getByLabel('Part de Alice').fill('130');
  await enregistrer(page);
  await expect(feuille(page).getByRole('alert').filter({ hasText: 'dépasse le total' })).toBeVisible();
  await feuille(page).getByLabel('Part de Alice').fill('20');
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Depenses')[0]).toMatchObject({ montant: 120, part_a: 20 });
});

test('propose les noms déjà utilisés et leur catégorie', async ({ rempli: page, google }) => {
  await ajouter(page);
  await feuille(page).getByRole('button', { name: 'Cinéma', exact: true }).click();
  await expect(feuille(page).getByRole('button', { name: 'Loisirs' })).toHaveAttribute('aria-pressed', 'true');
  await montant(page).fill('50');
  await feuille(page).getByRole('button', { name: 'Autre date' }).click();
  await expect(feuille(page).getByRole('button', { name: 'lundi 28 décembre' })).toBeDisabled();
  await feuille(page).getByRole('button', { name: 'dimanche 20 décembre' }).click();
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)).toMatchObject({ nom: 'Cinéma', date: '2026-12-20', categorie_id: 'loisirs' });
});

test('supprime puis annule', async ({ rempli: page, google }) => {
  await page.goto('./#/depenses');
  await page.getByRole('button', { name: /Train pour Lyon/ }).click();
  await feuille(page).getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByRole('button', { name: /Train pour Lyon/ })).toHaveCount(0);
  await aJour(page);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('button', { name: /Train pour Lyon.*remboursé/ })).toBeVisible();
  await aJour(page);
  expect(google.lignes('Revenus').find((r) => r.id === 'r3')!.depense_id).toBe('d8');
});

test('filtre et classe les dépenses', async ({ rempli: page }) => {
  await page.goto('./#/depenses');
  await page.getByRole('group', { name: 'Espace' }).getByRole('button', { name: 'Commun' }).click();
  await page.getByRole('button', { name: 'Courses', exact: true }).click();
  await expect(page.getByText(/4 dépenses, 511,85\s€/)).toBeVisible();
  await page.getByRole('button', { name: 'Toutes' }).click();
  await page.getByRole('button', { name: 'Catégorie', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('Logement');
  await page.getByRole('button', { name: 'Mois précédent' }).click();
  await expect(page.getByText('Aucune dépense ici')).toBeVisible();
});

test('relie un remboursement de l’entreprise à sa dépense', async ({ rempli: page }) => {
  await page.goto('./#/accueil/A');
  await ajouter(page);
  await feuille(page).getByRole('button', { name: 'Revenu', exact: true }).click();
  await feuille(page).getByRole('button', { name: 'Remboursement entreprise' }).click();
  await feuille(page).getByLabel('Dépense remboursée').selectOption({ index: 1 });
  await expect(montant(page)).toHaveValue('112');
  await enregistrer(page);
  await expect(page.locator('.hero .lines')).toContainText(/Revenus2\s150\s€Dépenses perso− 209\s€/);
});

test('répète une dépense chaque mois, puis l’arrête', async ({ rempli: page, google }) => {
  await ajouter(page);
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Internet');
  await montant(page).fill('30');
  await feuille(page).getByLabel('Revient chaque mois').check();
  await enregistrer(page);
  await aJour(page);
  google.etat.decalage += 40 * 24 * 3600 * 1000;
  await page.clock.setFixedTime(Date.now() + google.etat.decalage);
  await page.reload();
  await aJour(page);
  await expect(page.getByText('Février 2027')).toBeVisible();
  expect(google.lignes('Depenses').filter((d) => d.nom === 'Internet').map((d) => d.date)).toEqual(['2026-12-27', '2027-01-27']);
  await page.goto('./#/depenses/2027-01');
  await page.getByRole('button', { name: /Internet/ }).click();
  await feuille(page).getByRole('button', { name: 'Supprimer' }).click();
  await feuille(page).getByRole('button', { name: 'La supprimer et arrêter les prochains mois' }).click();
  await aJour(page);
  google.etat.decalage += 40 * 24 * 3600 * 1000;
  await page.reload();
  await aJour(page);
  expect(google.lignes('Depenses').filter((d) => d.nom === 'Internet')).toHaveLength(2);
});

test('règle les budgets et les catégories', async ({ connecte: page }) => {
  await expect(page.getByText('Fixe des budgets')).toBeVisible();
  await page.getByRole('link', { name: 'Modifier' }).click();
  await page.getByRole('button', { name: 'Modifier Courses' }).click();
  await feuille(page).getByLabel('Budget commun par mois').fill('400');
  await enregistrer(page);
  await page.getByRole('button', { name: 'Ajouter une catégorie' }).click();
  await feuille(page).getByLabel('Nom').fill('Animaux');
  await enregistrer(page);
  await page.getByRole('button', { name: 'Monter Animaux' }).click();
  await page.getByRole('link', { name: 'Accueil' }).first().click();
  await expect(page.locator('.hero .big')).toHaveText(/^400\s€$/);
  await expect(page.locator('.cat b').nth(6)).toHaveText('Animaux');
});

test('avertit quand les deux modifient la même chose', async ({ rempli: page, browser, google, baseURL }) => {
  const bob = await autreTelephone(browser, google, baseURL);
  google.enLigne = false;
  await page.getByRole('button', { name: /Repas de Noël/ }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Réveillon');
  await enregistrer(page);
  await expect(page.getByText('Hors ligne, 1 modification à envoyer')).toBeVisible();
  google.enLigne = true;
  await bob.getByRole('button', { name: /Repas de Noël/ }).click();
  await feuille(bob).getByLabel('Nom', { exact: true }).fill('Dîner');
  await enregistrer(bob);
  await aJour(bob);
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.getByText('Modifié aussi par Bob. Ta version est gardée.')).toBeVisible();
});
