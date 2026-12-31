import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './base';

const ECRANS = ['#/accueil', '#/accueil/A', '#/accueil/B', '#/depenses', '#/depenses/2026-12/commun/loisirs', '#/charges', '#/bilan', '#/annee', '#/logement', '#/epargne/compte-A', '#/projets', '#/voyages', '#/voyages/v3', '#/voyages/v4', '#/divers', '#/epargne', '#/categories', '#/reglages'];

for (const theme of ['light', 'dark'] as const) {
  test(`les écrans respectent les règles d’accessibilité, thème ${theme}`, async ({ rempli: page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: theme });
    const analyser = async (nom: string) => {
      // Le bouton « Enregistrer » reste collé en bas et recouvre ce qui défile dessous. En fin de feuille, plus rien ne passe derrière lui.
      await page.evaluate(async () => {
        // La feuille s'ouvre juste après le rendu.
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        for (const d of document.querySelectorAll('dialog[open]')) d.scrollTop = d.scrollHeight;
      });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect.soft(violations.map((v) => `${nom} ${v.id} : ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).slice(0, 3).join(' | ')}`)).toEqual([]);
    };
    for (const ecran of ECRANS) {
      await page.goto('./' + ecran);
      await expect(page.locator('main h1, main .hero').first()).toBeVisible();
      await analyser(ecran);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main')].every((m) => m.scrollWidth <= m.clientWidth)), ecran + ' ne déborde pas').toBe(true);
    }
    await page.goto('./#/charges');
    await page.getByRole('button', { name: 'Ajouter une charge fixe' }).click();
    await analyser('charge fixe');
    await page.getByLabel('Nom', { exact: true }).fill('Loyer');
    await page.getByLabel('Montant en euros').fill('900');
    await page.getByLabel('Jour du mois').selectOption('30');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await analyser('charges remplies');
    await page.getByRole('button', { name: 'Ajouter un revenu fixe' }).click();
    await analyser('revenu fixe');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.goto('./#/accueil/A');
    for (const bouton of ['Noter mon solde', 'Recaler']) {
      await page.getByRole('button', { name: bouton }).click();
      await page.getByLabel('Montant en euros').fill('1000');
      await analyser(bouton);
      await page.getByRole('button', { name: 'Enregistrer' }).click();
    }
    await analyser('compte courant');
    await page.goto('./#/epargne/compte-A');
    await page.getByRole('button', { name: 'Transférer' }).click();
    await analyser('transférer');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.goto('./#/logement');
    await page.getByRole('button', { name: 'Ajouter notre logement' }).click();
    await analyser('ajouter un logement');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.locator('.hero h1')).toBeVisible();
    await analyser('logement rempli');
    await page.goto('./#/reglages');
    await page.getByRole('button', { name: /Moitié-moitié/ }).click();
    await analyser('partage par défaut');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.goto('./#/accueil');
    await expect(page.getByText('Encore à venir')).toBeVisible();
    await analyser('accueil avec charges');
    await page.getByRole('button', { name: 'Régler' }).click();
    await analyser('régler');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Équilibre' }).click();
    await analyser('équilibre');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
    await page.getByRole('button', { name: 'Ajuster' }).click();
    await page.getByRole('button', { name: 'Autre date' }).click();
    await analyser('ajout');
  });
}
