import { expect, it } from 'vitest';
import { mouvementsDe, prevuSurCompte } from '../../src/noyau/calculs';
import { GABARITS, type Recurrence } from '../../src/noyau/types';
import { lireRepere, repereDepuis, soldeCompte } from '../../src/modules/compte/donnees';
import { exemple } from '../outils/exemple';

const total = (l: { montant: number }[]) => l.reduce((s, m) => s + m.montant, 0);
const ajouter = (t: ReturnType<typeof exemple>, plus: object) => { t.Depenses.push({ ...GABARITS.Depenses, id: 'n' + t.Depenses.length, rev: 1, nom: 'X', ...plus }); };

it('compte en entier une dépense commune, pour la seule personne qui a payé', () => {
  const t = exemple();
  t.Revenus = []; t.Reglements = []; t.Versements = [];
  // Le 3 : loyer de 950 € payé par Alice. Le 5 : électricité de 84 € payée par Bob.
  expect(mouvementsDe(t, 'A', '2026-12-03', '2026-12-05').map((m) => m.montant)).toEqual([-3500, -95000]);
  expect(mouvementsDe(t, 'B', '2026-12-03', '2026-12-05').map((m) => m.montant)).toEqual([-8400]);
});
it('suit revenus, remboursements, épargne et règlements', () => {
  const t = exemple();
  t.Depenses = [];
  t.Epargne = [{ ...GABARITS.Epargne, id: 'compte-A', rev: 1, nom: 'E', personne: 'A' }];
  t.Revenus = [{ ...GABARITS.Revenus, id: 'r', rev: 1, date: '2026-12-10', type: 'entreprise', montant: 8400, depense_id: 'p' }];
  ajouter(t, { id: 'p', date: '2026-12-10', espace: 'A', paye_par: 'A', montant: 8400 });
  t.Versements = ([['', 10000], ['retrait', 3000], ['depart', 50000]] as const).map(([sens, montant], i) => ({ ...GABARITS.Versements, id: 'v' + i, rev: 1, date: '2026-12-10', epargne_id: 'compte-A', montant, sens }));
  t.Reglements = [{ id: 's', rev: 1, date: '2026-12-10', de: 'B', montant: 2000 }, { id: 'depart-1', rev: 1, date: '2026-12-10', de: 'B', montant: 99900 }];
  expect(total(mouvementsDe(t, 'A', '2026-12-01', '2026-12-31'))).toBe(-10000 + 3000 + 2000);
  expect(total(mouvementsDe(t, 'B', '2026-12-01', '2026-12-31'))).toBe(-2000);
  // Payée par l'épargne, la dépense ne touche pas le compte, et son remboursement retourne à l'épargne.
  t.Depenses[0]!.epargne_id = 'compte-A';
  expect(total(mouvementsDe(t, 'A', '2026-12-01', '2026-12-31'))).toBe(-10000 + 3000 + 2000);
});
it('repart du solde de la banque, sans recompter le jour même ni le passé', () => {
  const t = exemple();
  const auj = '2026-12-23';
  const r = repereDepuis(t, 'A', 100000, auj);
  // Le repas du 23, déjà noté, est déjà dans le solde recopié.
  expect(soldeCompte(t, 'A', r, auj)).toBe(100000);
  ajouter(t, { date: '2026-12-20', espace: 'A', paye_par: 'A', montant: 700 });
  expect(soldeCompte(t, 'A', r, auj)).toBe(100000);
  ajouter(t, { date: auj, espace: 'A', paye_par: 'A', montant: 1500 });
  expect(soldeCompte(t, 'A', r, auj)).toBe(98500);
});
it('lit un repère, même à découvert, et ignore le reste', () => {
  expect(lireRepere('2026-12-31;-1250')).toEqual({ depuis: '2026-12-31', ecart: -1250 });
  expect([lireRepere(undefined), lireRepere(''), lireRepere('abc'), lireRepere('2026-12-31;12,5')]).toEqual([null, null, null, null]);
});
it('prévoit la fin du mois avec ce que la personne paie vraiment', () => {
  const t = exemple();
  t.Recurrences = [{ ...GABARITS.Recurrences, id: 'x', rev: 1, montant: 90000, part_a: 45000, paye_par: 'A', jour: 30, debut: '2026-12-01' } as Recurrence];
  t.Revenus_fixes = [{ ...GABARITS.Revenus_fixes, id: 'f', rev: 1, montant: 200000, jour: 29, debut: '2026-12-01', personne: 'B' }];
  expect([prevuSurCompte(t, 'A', '2026-12-27'), prevuSurCompte(t, 'B', '2026-12-27')]).toEqual([-90000, 200000]);
});
