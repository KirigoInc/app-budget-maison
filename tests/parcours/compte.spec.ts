import type { Page } from '@playwright/test';
import { aJour, autreTelephone, expect, test } from './base';

const feuille = (page: Page) => page.getByRole('dialog');
const enregistrer = (page: Page) => feuille(page).getByRole('button', { name: 'Enregistrer' }).click();

test('note le solde de la banque, le suit, puis le recale', async ({ rempli: page, google, browser, baseURL }) => {
  await page.goto('./#/accueil/A');
  const reste = await page.locator('.hero .big').innerText();
  await page.getByRole('button', { name: 'Noter mon solde' }).click();
  await feuille(page).getByLabel('Montant en euros').fill('1000');
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/1\s000\s€Compte courant de Alice/);
  // Le solde n'est pas un revenu.
  await expect(page.locator('.hero .big')).toHaveText(reste);

  // Une dépense commune payée par Alice sort en entier de son compte.
  await page.goto('./#/accueil');
  await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
  await feuille(page).getByLabel('Nom', { exact: true }).fill('Marché');
  await feuille(page).getByLabel('Montant en euros').fill('60');
  await enregistrer(page);
  await page.goto('./#/accueil/A');
  await expect(page.locator('main')).toContainText(/940\s€Compte courant de Alice/);

  await page.getByRole('button', { name: 'Recaler' }).click();
  await expect(feuille(page)).toContainText('Marché');
  await feuille(page).getByLabel('Montant en euros').fill('925');
  await expect(feuille(page)).toContainText(/15\s€ de moins à la banque/);
  await enregistrer(page);
  await expect(page.locator('main')).toContainText(/925\s€Compte courant de Alice/);
  await aJour(page);
  expect(google.lignes('Reglages').find((r) => r.id === 'compte_a')!.valeur).toBe('2026-12-27;98500');

  const bob = await autreTelephone(browser, google, baseURL);
  await bob.goto('./#/accueil/A');
  await expect(bob.locator('main')).toContainText(/925\s€Compte courant de Alice/);
  await expect(bob.getByRole('button', { name: 'Recaler' })).toHaveCount(0);
  await bob.context().close();

  await page.getByRole('button', { name: 'Recaler' }).click();
  await feuille(page).getByRole('button', { name: 'Ne plus suivre' }).click();
  await expect(page.getByRole('button', { name: 'Noter mon solde' })).toBeVisible();
});
