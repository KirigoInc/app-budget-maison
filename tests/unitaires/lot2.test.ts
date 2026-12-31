import { expect, it } from 'vitest';
import { annuellesProches, attendusDe, aVenir, bilanAnnuel, bilanDuMois, budgetDuMois, contenu, epargneDe, prochaineDate, resteDe, solde } from '../../src/noyau/calculs';
import { GABARITS, type Recurrence, type Tables } from '../../src/noyau/types';
import { anniversaire, dansMois } from '../../src/modules/logement';
import { lireTaux, versDevise, versEuros } from '../../src/modules/voyages/devises';
import { exemple } from '../outils/exemple';

const mois = '2026-12';
/** Épargne commune de 1 000 € et compte d'Alice de 500 €, versés avant décembre. */
function avecEpargne(): Tables {
  const t = exemple();
  t.Epargne = [{ ...GABARITS.Epargne, id: 'pot', rev: 1, nom: 'Italie' }, { ...GABARITS.Epargne, id: 'compte-A', rev: 1, nom: 'Compte épargne', personne: 'A' }];
  const v = { ...GABARITS.Versements, rev: 1, date: '2026-10-01' };
  t.Versements = [{ ...v, id: 'v1', epargne_id: 'pot', montant: 60000 }, { ...v, id: 'v2', epargne_id: 'pot', personne: 'B', montant: 40000 }, { ...v, id: 'v3', epargne_id: 'compte-A', montant: 50000, sens: 'depart' }];
  return t;
}
const payer = (t: Tables, id: string, epargne_id: string): Tables => ({ ...t, Depenses: t.Depenses.map((d) => (d.id === id ? { ...d, epargne_id } : d)) });
const restes = (t: Tables) => [resteDe(t, 'A', mois), resteDe(t, 'B', mois)] as const;

it('payer avec l’épargne commune ne compte pas une deuxième fois et ne crée pas de dette', () => {
  const avant = avecEpargne();
  // d4 : supermarché de 96,40 €, commun, payé par Bob, moitié-moitié.
  const apres = payer(avant, 'd4', 'pot');
  expect(contenu(apres, 'pot')).toBe(100000 - 9640);
  expect(restes(apres)).toEqual([restes(avant)[0] + 4820, restes(avant)[1] + 4820]);
  expect(solde(apres)).toBe(solde(avant) + 4820);
  expect(budgetDuMois(apres, mois)).toMatchObject({ depense: budgetDuMois(avant, mois).depense - 9640, epargne: 9640 });
});
it('payer une dépense commune avec son compte garde la dette de l’autre', () => {
  const avant = avecEpargne();
  // d10 : 112,75 €, commun, payé par Alice.
  const apres = payer(avant, 'd10', 'compte-A');
  expect(solde(apres)).toBe(solde(avant));
  expect(restes(apres)).toEqual([restes(avant)[0] + 5638, restes(avant)[1]]);
  expect(contenu(apres, 'compte-A')).toBe(50000 - 11275);
});
it('le reste du bilan est toujours la somme des deux restes', () => {
  for (const t of [exemple(), payer(avecEpargne(), 'd4', 'pot'), payer(avecEpargne(), 'd10', 'compte-A'), payer(avecEpargne(), 'd2', 'pot'), payer(avecEpargne(), 'd19', 'pot')]) {
    const [a, b] = restes(t);
    expect(bilanDuMois(t, mois, '2026-11').reste).toBe(a + b);
    const an = bilanAnnuel(t, '2026');
    expect(an.mois[11]!.reste).toBe(a + b);
    expect(an.postes.reduce((s, p) => s + p.total, 0)).toBe(an.total.depenses);
  }
});
it('un retrait revient dans le mois, un solde de départ ne compte dans aucun', () => {
  const t = avecEpargne();
  t.Versements.push({ ...t.Versements[2]!, id: 'v4', date: '2026-12-02', montant: 20000, sens: 'retrait' });
  expect([epargneDe(t, 'A', '2026-10'), epargneDe(t, 'A', mois), contenu(t, 'compte-A')]).toEqual([60000, -20000, 30000]);
});
it('calcule les budgets de chacun', () => {
  const t = exemple();
  t.Categories.find((c) => c.id === 'loisirs')!.budget_a = 5000;
  const b = budgetDuMois(t, mois, 'A');
  expect(b.categories.find((c) => c.categorie.id === 'loisirs')).toMatchObject({ budget: 5000, depense: 3500 });
  expect(b.budget).toBe(5000);
});
it('annonce une échéance annuelle sans la compter trop tôt', () => {
  const t = exemple();
  t.Recurrences = [{ ...GABARITS.Recurrences, id: 'r', rev: 1, nom: 'Assurance', montant: 24000, jour: 31, mois: 2, debut: '2026-12-01' } as Recurrence];
  expect(prochaineDate(31, '2026-12-27', 2)).toBe('2027-02-28');
  expect(prochaineDate(5, '2026-12-27', 12)).toBe('2027-12-05');
  expect(aVenir(t, '2026-12-27')).toEqual([]);
  expect(annuellesProches(t, '2026-12-27')).toEqual([]);
  expect(annuellesProches(t, '2027-01-02').map((x) => x.date)).toEqual(['2027-02-28']);
  expect(annuellesProches(t, '2027-02-02')).toEqual([]);
  expect(aVenir(t, '2027-02-02').map((x) => x.date)).toEqual(['2027-02-28']);
});
it('attend le salaire jusqu’à ce qu’il arrive', () => {
  const t = exemple();
  t.Revenus_fixes = [{ ...GABARITS.Revenus_fixes, id: 'f', rev: 1, montant: 200000, jour: 29, debut: '2026-12-01' }];
  expect(attendusDe(t, 'A', '2026-12-27').map((x) => x.date)).toEqual(['2026-12-29']);
  expect([attendusDe(t, 'B', '2026-12-27'), attendusDe(t, 'A', '2026-12-29')]).toEqual([[], []]);
});
it('convertit une monnaie', () => {
  expect(lireTaux('36,224')).toBe(36.224);
  expect([lireTaux('19 694,42'), lireTaux('0'), lireTaux('abc'), lireTaux('')]).toEqual([19694.42, null, null, null]);
  expect(versEuros(45000, 36.224)).toBe(1242);
  expect(versDevise(1242, 36.224)).toBe(44990);
});
it('calcule les dates du bail', () => {
  expect(dansMois('2026-11-30', 3)).toBe('2027-02-28');
  expect(anniversaire('2024-03-01', '2026-12-31')).toBe('2027-03-01');
  expect(anniversaire('2024-12-31', '2026-12-31')).toBe('2026-12-31');
  expect(anniversaire('2026-12-01', '2026-12-31')).toBe('2027-12-01');
});
