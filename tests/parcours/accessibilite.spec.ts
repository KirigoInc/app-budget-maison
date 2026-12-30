import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './base';

const ECRANS = ['#/accueil', '#/accueil/A', '#/accueil/B', '#/depenses', '#/bilan', '#/projets', '#/voyages', '#/voyages/v3', '#/voyages/v4', '#/divers', '#/epargne', '#/categories', '#/reglages'];

for (const theme of ['light', 'dark'] as const) {
  test(`les écrans respectent les règles d’accessibilité, thème ${theme}`, async ({ rempli: page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: theme });
    const analyser = async (nom: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect.soft(violations.map((v) => `${nom} ${v.id} : ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).slice(0, 3).join(' | ')}`)).toEqual([]);
    };
    for (const ecran of ECRANS) {
      await page.goto('./' + ecran);
      await expect(page.locator('main h1, main .hero').first()).toBeVisible();
      await analyser(ecran);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main')].every((m) => m.scrollWidth <= m.clientWidth)), ecran + ' ne déborde pas').toBe(true);
    }
    await page.goto('./#/accueil');
    await page.getByRole('button', { name: 'Équilibre' }).click();
    await analyser('équilibre');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
    await page.getByRole('button', { name: 'Ajuster' }).click();
    await page.getByRole('button', { name: 'Autre date' }).click();
    await analyser('ajout');
  });
}
