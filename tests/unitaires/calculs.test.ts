import { describe, expect, it } from 'vitest';
import { euros, lireMontant, montantSaisi } from '../../src/noyau/argent';
import { bilanDuMois, budgetDuMois, communDe, detailSolde, moitie, net, parDate, resteDe, revenusDe, solde } from '../../src/noyau/calculs';
import { ajouterJours, ajouterMois, aujourdhui, deMois, direJour, joursDuMois, rangSemaine } from '../../src/noyau/dates';
import { rejouer } from '../../src/noyau/rejeu';
import { prochainLot } from '../../src/noyau/magasin';
import { tablesVides, type Operation } from '../../src/noyau/types';
import { changerMode, MOITIE, partA, reglageDe, saisieAffichee } from '../../src/modules/depenses/partage';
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
    const verifier = (x: typeof t) => {
      const d = detailSolde(x);
      expect(d.avance.total + d.recu.total + d.reglements.total).toBe(d.total);
      expect(d.crediteur === 'A' ? d.total : -d.total).toBe(solde(x));
      return d;
    };
    expect(verifier(t)).toMatchObject({ crediteur: 'A', debiteur: 'B', total: 55082 });
    const inverse = verifier({ ...t, Reglements: [...t.Reglements, { id: 's2', rev: 1, date: '2026-12-27', de: 'B', montant: 60000 }] });
    expect(inverse).toMatchObject({ crediteur: 'B', debiteur: 'A', total: 4918 });
    expect(inverse.reglements.lignes[0]!.effet).toBe(60000);
    expect(verifier({ ...t, Reglements: [...t.Reglements, { id: 's2', rev: 1, date: '2026-12-27', de: 'B', montant: 55082 }] }).total).toBe(0);
    expect(verifier(tablesVides()).avance.lignes).toEqual([]);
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

describe('partage', () => {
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
