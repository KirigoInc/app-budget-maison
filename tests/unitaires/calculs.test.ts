import { describe, expect, it } from 'vitest';
import { euros, lireMontant, montantSaisi } from '../../src/noyau/argent';
import { aVenir, aVenirPour, bilanDuMois, budgetDuMois, communDe, detailSolde, limiteAvant, moitie, net, parDate, resteDe, revenusDe, solde } from '../../src/noyau/calculs';
import { ajouterJours, ajouterMois, aujourdhui, deMois, direJour, joursDuMois, rangSemaine } from '../../src/noyau/dates';
import { rejouer } from '../../src/noyau/rejeu';
import { prochainLot } from '../../src/noyau/magasin';
import { GABARITS, tablesVides, type Operation, type Recurrence } from '../../src/noyau/types';
import { prochaineDate } from '../../src/modules/depenses/Charges';
import { chercher } from '../../src/modules/depenses/donnees';
import { changerMode, lirePart, MOITIE, partA, reglageDe, reglageDefaut, saisieAffichee } from '../../src/modules/depenses/partage';
import { exemple } from '../outils/exemple';

describe('montants', () => {
  it.each([['12,50', 1250], ['12.5', 1250], ['1 234,56 €', 123456], ['0,07', 7], [',5', 50], ['12,', 1200], ['19,99', 1999], ['', null], ['abc', null], ['1,234', null], ['-5', null], ['1e5', null], [',', null]])('lit %s', (t, c) => {
    expect(lireMontant(t)).toBe(c);
  });
  it('fait l’aller-retour pour tous les centimes', () => {
    for (let c = 1; c < 30000; c += 7) expect(lireMontant(montantSaisi(c))).toBe(c);
  });
  it('affiche en français', () => {
    expect(euros(1250).replace(/\s/g, ' ')).toBe('12,50 €');
    expect(euros(1200).replace(/\s/g, ' ')).toBe('12 €');
  });
});

describe('dates', () => {
  it('suit l’heure de Paris', () => {
    expect(aujourdhui(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(aujourdhui(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
  });
  it('traverse mois, années, 29 février et changements d’heure', () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(ajouterJours('2028-02-28', 1)).toBe('2028-02-29');
    expect(ajouterJours('2027-03-27', 2)).toBe('2027-03-29');
    expect(ajouterMois('2026-01', -1)).toBe('2025-12');
    expect([joursDuMois('2027-02'), joursDuMois('2028-02'), joursDuMois('2026-12')]).toEqual([28, 29, 31]);
    expect(rangSemaine('2026-12-28')).toBe(0);
  });
  it('parle français', () => {
    expect(direJour('2026-12-28', '2026-12-28')).toBe('Aujourd’hui');
    expect(direJour('2026-12-01', '2026-12-28')).toBe('Mardi 1er décembre');
    expect(direJour('2025-12-01', '2026-12-28')).toBe('Lundi 1er décembre 2025');
    expect([deMois('2026-10'), deMois('2026-12')]).toEqual(['d’octobre', 'de décembre']);
  });
});

describe('valeurs de contrôle de la spécification', () => {
  const t = exemple();
  const mois = '2026-12';
  it('budget commun', () => {
    const b = budgetDuMois(t, mois);
    expect([b.depense, b.budget, b.budget - b.depense]).toEqual([187585, 231000, 43415]);
    expect(b.voyages).toBe(11600);
  });
  it('solde', () => { expect(solde(t)).toBe(55082); });
  it('explique le solde, quel que soit le sens', () => {
    const avec = (montant: number) => ({ ...t, Reglements: [...t.Reglements, { id: 's2', rev: 1, date: '2026-12-27', de: 'B' as const, montant }] });
    for (const x of [t, avec(60000), avec(55082), tablesVides()]) {
      const d = detailSolde(x);
      expect(d.A - d.B).toBe(solde(x));
      expect(d.lignes.reduce((s, l) => s + (l.par === 'A' ? l.avance : -l.avance), 0)).toBe(solde(x));
    }
    expect(detailSolde(avec(60000)).lignes[0]).toMatchObject({ id: 's2', par: 'B', avance: 60000, depense: null });
    expect(detailSolde(t).lignes.find((l) => l.id === 'd14')).toMatchObject({ par: 'A', avance: 7700 });
  });
  it('un remboursement relié réduit la dépense sans compter comme revenu', () => {
    expect(net(t, t.Depenses.find((d) => d.id === 'd8')!)).toBe(0);
    expect(revenusDe(t, 'A', mois)).toBe(215000);
  });
  it('la somme des parts retrouve le total commun', () => {
    expect(communDe(t, 'A', mois) + communDe(t, 'B', mois)).toBe(187585 + 11600);
    expect(resteDe(t, 'A', mois)).toBe(215000 - 8900 - 3500 - 11200 - 8500 - communDe(t, 'A', mois));
  });
  it('bilan, comparé au mois précédent', () => {
    const b = bilanDuMois(t, mois, '2026-11');
    expect([b.revenus, b.depenses, b.reste]).toEqual([433000, 244535, 188465]);
    expect(b.espaces.map((e) => e.montant)).toEqual([199185, 32100, 13250]);
    expect(b.postes.reduce((s, p) => s + p.montant, 0)).toBe(b.depenses);
    expect(b.aRembourser).toBe(11200);
    expect([b.comparable, b.hausse]).toEqual([false, undefined]);
    t.Depenses.push({ ...t.Depenses[0]!, id: 'x', date: '2026-11-04', montant: 90000, part_a: 45000 }, { ...t.Depenses.find((d) => d.id === 'd4')!, id: 'y', date: '2026-11-05' });
    const c = bilanDuMois(t, mois, '2026-11');
    expect(c.hausse).toMatchObject({ categorieId: 'courses', montant: 51185, avant: 9640 });
    t.Depenses.splice(-2);
  });
  it('trie du plus récent au plus ancien, dernière saisie d’abord', () => {
    expect(parDate([{ date: '2026-01-01', n: 1 }, { date: '2026-01-02', n: 2 }, { date: '2026-01-01', n: 3 }]).map((x) => x.n)).toEqual([2, 3, 1]);
  });
});

describe('mois entamé', () => {
  it('compare à la même date, sauf quand les deux mois sont entiers', () => {
    expect(limiteAvant('2027-01', '2026-12', '2027-01-02')).toBe('2026-12-02');
    expect(limiteAvant('2026-12', '2026-11', '2027-01-02')).toBeUndefined();
    expect(limiteAvant('2026-04', '2026-03', '2026-04-30')).toBeUndefined();
    expect(limiteAvant('2026-03', '2026-02', '2026-03-30')).toBeUndefined();
  });
  it('n’annonce pas de fausses économies', () => {
    const b = bilanDuMois(exemple(), '2027-01', '2026-12', '2026-12-03');
    expect(b.postes).toEqual([{ voyages: false, categorieId: 'logement', montant: 0, avant: 95000 }]);
  });
  it('un remboursement relié à une dépense passée en commun garde des comptes justes', () => {
    const t = exemple();
    Object.assign(t.Depenses.find((d) => d.id === 'd8')!, { espace: 'commun', part_a: 4200, a_rembourser: false });
    expect(resteDe(t, 'A', '2026-12') + resteDe(t, 'B', '2026-12')).toBe(bilanDuMois(t, '2026-12', '2026-11').reste);
  });
});

describe('charges fixes à venir', () => {
  const charge = (x: Partial<Recurrence>): Recurrence => ({ ...GABARITS.Recurrences, id: 'r', rev: 1, nom: 'Loyer', montant: 90001, paye_par: 'A', part_a: 45001, debut: '2026-01-05', jour: 5, ...x });
  const pour = (c: Recurrence, jour: string, depense?: string) => {
    const t = tablesVides();
    t.Recurrences.push(c);
    if (depense) t.Depenses.push({ ...GABARITS.Depenses, id: depense, rev: 1 });
    return aVenir(t, jour).map((x) => x.date);
  };
  it('ne garde que ce qui reste à passer ce mois-ci', () => {
    expect(pour(charge({}), '2027-01-02')).toEqual(['2027-01-05']);
    expect(pour(charge({}), '2027-01-05')).toEqual([]);
    expect(pour(charge({ jour: 31 }), '2027-02-02')).toEqual(['2027-02-28']);
    expect(pour(charge({ fin: '2027-01-02' }), '2027-01-02')).toEqual([]);
    expect(pour(charge({ debut: '2027-02-01' }), '2027-01-02')).toEqual([]);
    expect(pour(charge({ jour: 20 }), '2027-01-06', 'rec-r-2027-01')).toEqual([]);
  });
  it('se partage comme la dépense à venir', () => {
    const t = { ...tablesVides(), Recurrences: [charge({}), charge({ id: 's', espace: 'B', paye_par: 'B', part_a: 0, montant: 1000 })] };
    expect([aVenirPour(t, 'A', '2027-01-02'), aVenirPour(t, 'B', '2027-01-02')]).toEqual([45001, 46000]);
  });
  it('annonce la première date', () => {
    expect([prochaineDate(5, '2026-12-31'), prochaineDate(31, '2026-12-31'), prochaineDate(31, '2027-02-03')]).toEqual(['2027-01-05', '2026-12-31', '2027-02-28']);
  });
});

it('cherche sur tous les mois, sans accents, et respecte l’espace', () => {
  const noms = (q: string, e?: 'A' | 'commun') => chercher(exemple(), q, e).map((d) => d.id);
  expect(noms('ELECTRICITE')).toEqual(['d3']);
  expect(noms('restau')).toEqual(['d9', 'd24']);
  expect(noms('cadeau', 'A')).toEqual(['d30']);
  expect(noms('nuit lyon')).toEqual(['d6']);
  expect(noms('  ')).toEqual([]);
});

describe('partage', () => {
  it('applique et retrouve un partage par défaut', () => {
    expect([undefined, '', 'x', '101', '50', '33,33'].map(lirePart)).toEqual([50, 50, 50, 50, 50, 33.33]);
    expect(reglageDefaut(50)).toBe(MOITIE);
    expect(partA(9999, reglageDefaut(60))).toBe(5999);
    expect(reglageDe(9999, 5999, 60).defaut).toBe(true);
    expect(reglageDe(9999, 5000, 60)).toBe(MOITIE);
  });
  it('donne le centime impair à A', () => { expect([moitie(1001), moitie(1)]).toEqual([501, 1]); });
  it('conserve le rapport quand le montant change', () => {
    const r = reglageDe(18700, 11000);
    expect(partA(18700, r)).toBe(11000);
    expect(partA(37400, r)).toBe(22000);
  });
  it('retrouve exactement toute part existante', () => {
    for (let m = 1; m < 3000; m += 13) for (let p = 0; p <= m; p += 17) expect(partA(m, reglageDe(m, p))).toBe(p);
  });
  it('accepte % et euros, refuse plus que le total', () => {
    const base = { ajuste: true, rapport: null } as const;
    expect(partA(10000, { ...base, mode: 'pct', saisie: '33,33' })).toBe(3333);
    expect(partA(10000, { ...base, mode: 'eur', saisie: '40' })).toBe(4000);
    expect(partA(10000, { ...base, mode: 'eur', saisie: '100,01' })).toBeNull();
    expect(partA(10000, { ...base, mode: 'pct', saisie: '101' })).toBeNull();
    expect(partA(10000, { ...base, mode: 'pct', saisie: 'x' })).toBeNull();
    expect(partA(10000, { ...base, mode: 'pct', saisie: '' })).toBe(0);
  });
  it('passe de % à € sans changer la part', () => {
    const r = changerMode(20000, { ajuste: true, mode: 'pct', rapport: null, saisie: '25' }, 'eur');
    expect([partA(20000, r), saisieAffichee(20000, r)]).toEqual([5000, '50']);
    expect(partA(999, MOITIE)).toBe(500);
  });
});

describe('modifications rejouées', () => {
  const op = (x: Partial<Operation>): Operation => ({ opId: 'o', table: 'Projets', id: 'p1', ...x });
  it('crée, modifie, supprime sans toucher à la base', () => {
    const base = tablesVides();
    const t1 = rejouer(base, [op({ champs: { nom: 'Jardin' } })]);
    expect(t1.Projets[0]).toMatchObject({ id: 'p1', nom: 'Jardin', modele: 'liste' });
    expect(rejouer(t1, [op({ champs: { nom: 'Potager' } })]).Projets[0]!.nom).toBe('Potager');
    expect(t1.Projets[0]!.nom).toBe('Jardin');
    expect(rejouer(t1, [op({ supprimer: true })]).Projets).toHaveLength(0);
    expect(base.Projets).toHaveLength(0);
  });
  it('ne coupe pas un groupe en deux envois', () => {
    const file = ['a', 'a', 'a', 'b'].map((groupe) => op({ groupe }));
    expect(prochainLot(file, 2)).toHaveLength(3);
    expect(prochainLot([op({}), op({})], 1)).toHaveLength(1);
  });
});
