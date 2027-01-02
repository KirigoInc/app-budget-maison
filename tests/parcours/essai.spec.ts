import AxeBuilder from '@axe-core/playwright';
import { expect, seConnecter, test } from './base';

const bandeau = 'Version d’essai, données inventées';

test('la version normale n’a pas de bandeau d’essai', async ({ connecte: page }) => {
  await expect(page).toHaveTitle('Budget à deux');
  await expect(page.getByText(bandeau)).toHaveCount(0);
});

test.describe('variante d’essai', () => {
  test.use({ baseURL: 'http://localhost:4175/app-budget-maison/' });
  test('garde son bandeau lisible avant et après la connexion', async ({ page }) => {
    const verifier = async () => {
      await expect(page.getByText(bandeau)).toBeInViewport({ ratio: 1 });
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        expect((await new AxeBuilder({ page }).include('.essai').withRules(['color-contrast']).analyze()).violations).toEqual([]);
      }
      // Rien ne dépasse de l'écran : le bandeau prend sa place, il ne pousse pas le menu dehors.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    };
    await page.goto('./');
    await expect(page).toHaveTitle('Budget essai');
    await verifier();
    await seConnecter(page);
    await expect(page.getByRole('navigation')).toBeInViewport({ ratio: 1 });
    await verifier();
    await page.getByRole('button', { name: 'Ajouter une dépense ou un revenu' }).click();
    await expect(page.getByText(bandeau)).toBeInViewport();
  });
});
