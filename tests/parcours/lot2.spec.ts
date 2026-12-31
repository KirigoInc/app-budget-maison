import type { Page } from '@playwright/test';
import { aJour, autreTelephone, expect, test } from './base';

const feuille = (page: Page) => page.getByRole('dialog');
const enregistrer = (page: Page) => feuille(page).getByRole('button', { name: 'Enregistrer' }).click();
const montant = (page: Page, m: string) => feuille(page).getByLabel(/^Montant en/).fill(m);
const reste = (page: Page) => page.locator('.hero .big');

test('le compte épargne : solde de départ, transfert, puis dépense payée avec', async ({ rempli: page, google }) => {
  await page.goto('./#/accueil/A');
  const avant = Number((await reste(page).innerText()).replace(/\D/g, ''));
  await page.getByRole('button', { name: 'Transférer' }).click();
  await feuille(page).getByRole('button', { name: 'Déjà dessus' }).click();
  await montant(page, '500');
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/500\s€Épargne de Alice/);
  await expect(page.locator('main')).not.toContainText('Mis de côté');
  await page.getByRole('button', { name: 'Transférer' }).click();
  await montant(page, '100');
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/600\s€Épargne de Alice/);
  expect(Number((await reste(page).innerText()).replace(/\D/g, ''))).toBe(avant - 100);

  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Vélo');
  await montant(page, '700');
  await feuille(page).getByRole('button', { name: /^Compte épargne de Alice/ }).click();
  await enregistrer(page);
  await expect(feuille(page).getByRole('alert').last()).toContainText(/Il n’y a que 600\s€/);
  await montant(page, '250');
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/350\s€Épargne de Alice/);
  expect(Number((await reste(page).innerText()).replace(/\D/g, ''))).toBe(avant - 100);
  await aJour(page);
  expect(google.lignes('Epargne').map((e) => [e.id, e.personne])).toEqual([['compte-A', 'A']]);
  expect(google.lignes('Depenses').at(-1)).toMatchObject({ nom: 'Vélo', epargne_id: 'compte-A' });
  await page.goto('./#/epargne/compte-A');
  await expect(page.locator('main')).toContainText('Payé avec cette épargne');
  await expect(page.locator('main')).toContainText('Déjà épargné avant l’appli');
});

test('le salaire revient tout seul, et se corrige un mois', async ({ rempli: page, google }) => {
  await page.goto('./#/charges');
  await page.getByRole('button', { name: 'Ajouter un revenu fixe' }).click();
  await montant(page, '2150');
  await feuille(page).getByLabel('Jour du mois').selectOption('29');
  await enregistrer(page);
  await expect(page.getByRole('button', { name: /Salaire.*Alice, le 29 du mois/ })).toBeVisible();
  await page.goto('./#/accueil/A');
  await expect(page.locator('main')).toContainText(/Revenus attendus2\s150\s€/);
  await aJour(page);
  google.etat.decalage += 3 * 24 * 3600 * 1000;
  await page.clock.setFixedTime(Date.now() + google.etat.decalage);
  await page.reload();
  await aJour(page);
  await expect(page.locator('main')).not.toContainText('Revenus attendus');
  await page.getByRole('button', { name: /Salaire.*29 décembre, chaque mois/ }).click();
  await montant(page, '2300');
  await feuille(page).getByLabel('Changer aussi les prochains mois').uncheck();
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Revenus').at(-1)).toMatchObject({ date: '2026-12-29', montant: 2300 });
  expect(google.lignes('Revenus_fixes')[0]).toMatchObject({ montant: 2150, jour: 29 });
});

test('note un revenu qui revient, puis l’arrête en le supprimant', async ({ rempli: page, google }) => {
  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  await feuille(page).getByRole('button', { name: 'Revenu', exact: true }).click();
  await montant(page, '40');
  await feuille(page).getByRole('button', { name: 'Autre', exact: true }).click();
  await feuille(page).getByLabel('Revient chaque mois').check();
  await enregistrer(page);
  await aJour(page);
  const fixe = google.lignes('Revenus_fixes')[0]!;
  expect(google.lignes('Revenus').at(-1)).toMatchObject({ id: `rev-${fixe.id}-2026-12`, fixe_id: fixe.id });
  await page.goto('./#/accueil/A');
  await page.getByRole('button', { name: /^Autre.*chaque mois/ }).click();
  await feuille(page).getByRole('button', { name: 'Supprimer' }).click();
  await feuille(page).getByRole('button', { name: /arrêter les prochains mois/ }).click();
  await aJour(page);
  expect(google.lignes('Revenus_fixes')[0]!.fin).toBe('2026-12-27');
});

test('annonce une échéance annuelle et dit combien prévoir', async ({ rempli: page }) => {
  await page.goto('./#/charges');
  await page.getByRole('button', { name: 'Ajouter une charge fixe' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Assurance');
  await montant(page, '240');
  await feuille(page).getByRole('button', { name: 'Chaque année' }).click();
  await feuille(page).getByLabel('Mois de l’année').selectOption('2');
  await feuille(page).getByLabel('Jour du mois').selectOption('10');
  await expect(feuille(page)).toContainText('Première dépense ajoutée le 10 février 2027');
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/prévoyez 20\s€ par mois/);
  await page.goto('./#/accueil');
  await expect(page.getByRole('button', { name: /Assurance.*le 10 février/ })).toBeVisible();
  // Elle ne pèse pas encore sur le mois en cours.
  await expect(reste(page)).toHaveText(/^434\s€$/);
});

test('laisse un mot, que l’autre lit et auquel il répond', async ({ rempli: page, google, browser, baseURL }) => {
  await page.goto('./#/depenses');
  await page.getByRole('button', { name: /^Essence Commun|^Essence.*62/ }).first().click();
  await feuille(page).getByRole('button', { name: 'Laisser un mot à Bob' }).click();
  await feuille(page).getByLabel('Mot pour Bob').fill('Le plein ou les courses ?');
  await feuille(page).getByRole('button', { name: 'Envoyer' }).click();
  await expect(feuille(page)).toContainText('Le plein ou les courses ?');
  await aJour(page);
  const bob = await autreTelephone(browser, google, baseURL);
  await bob.getByRole('button', { name: /Alice : Le plein ou les courses/ }).click();
  await feuille(bob).getByLabel('Mot pour Alice').fill('Le plein.');
  await feuille(bob).getByRole('button', { name: 'Envoyer' }).click();
  await feuille(bob).getByRole('button', { name: 'Fermer' }).click();
  await expect(bob.getByRole('heading', { name: 'Pour toi' })).toHaveCount(0);
  await aJour(bob);
  await page.reload();
  await aJour(page);
  await page.goto('./#/accueil');
  await page.getByRole('button', { name: /Bob : Le plein\./ }).click();
  await expect(feuille(page)).toContainText('vu');
  await feuille(page).getByRole('button', { name: 'J’ai vu' }).click();
  await feuille(page).getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('heading', { name: 'Pour toi' })).toHaveCount(0);
  await bob.context().close();
});

test('saisit une dépense dans la monnaie du voyage', async ({ rempli: page, google }) => {
  await page.goto('./#/voyages/v3');
  await page.getByRole('button', { name: 'Prévu', exact: true }).click();
  await page.getByLabel('Monnaie sur place').selectOption('THB');
  await expect(page.getByText(/Taux de la Banque centrale européenne du 24 décembre/)).toBeVisible();
  await expect(page.getByLabel('Taux de change')).toHaveValue('36,224');
  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Marché de nuit');
  await feuille(page).getByLabel('Montant en THB').fill('450');
  await expect(feuille(page)).toContainText(/Soit 12,42\s€/);
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)).toMatchObject({ montant: 12.42, devise: 'THB', montant_devise: 450, part_a: 6.21, voyage_id: 'v3' });
  await page.getByRole('button', { name: 'Dépensé', exact: true }).click();
  await page.getByRole('button', { name: /Marché de nuit.*450 THB/ }).click();
  await feuille(page).getByRole('button', { name: 'Euros', exact: true }).click();
  await expect(feuille(page).getByLabel('Montant en euros')).toHaveValue('12,42');
  await enregistrer(page);
  await aJour(page);
  expect(google.lignes('Depenses').at(-1)).toMatchObject({ montant: 12.42, devise: '', montant_devise: '' });
});

test('donne à chacun son budget, et montre l’année', async ({ rempli: page }) => {
  await page.goto('./#/categories');
  await page.getByRole('button', { name: 'Modifier Loisirs' }).click();
  await feuille(page).getByLabel('Budget de Alice').fill('50');
  await enregistrer(page);
  await page.goto('./#/accueil/A');
  await expect(page.getByRole('link', { name: /^Loisirs/ })).toContainText(/reste 15\s€/);
  await page.goto('./#/bilan');
  await page.getByRole('link', { name: 'Voir toute l’année 2026' }).click();
  await page.getByRole('button', { name: /^Octobre : / }).click();
  await expect(page.locator('main')).toContainText('Octobre 2026');
  await page.getByRole('link', { name: 'Voir ce mois en détail' }).click();
  await expect(page.locator('main .cm b').first()).toHaveText('Octobre 2026');
});

test('range le bail et le loyer dans le dossier Logement', async ({ rempli: page, google }) => {
  await page.goto('./#/charges');
  await page.getByRole('button', { name: 'Ajouter une charge fixe' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Loyer');
  await montant(page, '950');
  await enregistrer(page);
  await page.goto('./#/projets');
  await page.getByRole('link', { name: /^Logement/ }).click();
  await page.getByRole('button', { name: 'Ajouter notre logement' }).click();
  await feuille(page).getByLabel('Loyer').selectOption({ label: 'Loyer, 950 €' });
  await feuille(page).getByLabel('Début du bail').fill('2025-03-01');
  await feuille(page).getByLabel('Dépôt de garantie').fill('950');
  await enregistrer(page);
  await expect(reste(page)).toHaveText(/950\s€/);
  await expect(page.locator('main')).toContainText('le bail s’arrête le 27 mars 2027');
  await expect(page.locator('main')).toContainText('Prochain anniversaire1er mars 2027');
  await aJour(page);
  expect(google.lignes('Logements')[0]).toMatchObject({ debut: '2025-03-01', depot: 950, preavis: 3 });
});
