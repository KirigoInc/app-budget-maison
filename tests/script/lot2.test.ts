import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it } from 'vitest';
import { creerFauxGoogle } from '../outils/faux-google.mjs';

let g: ReturnType<typeof creerFauxGoogle>;
let a: string, b: string;
const ALLER = (jour: string) => { g.etat.decalage = Date.parse(jour + 'T10:00:00Z') - Date.now(); };
beforeEach(() => {
  g = creerFauxGoogle();
  ALLER('2027-01-10');
  g.installer();
  a = g.connecter().session;
  b = g.connecter('bob@example.com').session;
});
const sync = (session: string, operations: object[] = []) => g.appeler({ action: 'sync', session, schema: 1, operations: operations.map((o) => ({ opId: randomUUID(), ...o })) });
const depense = (id: string, plus = {}) => ({ table: 'Depenses', id, champs: { date: '2027-01-05', nom: 'Marché', categorie_id: 'courses', montant: 1000, espace: 'commun', paye_par: 'A', part_a: 500, ...plus } });
const perso = { espace: 'A', part_a: 0 };
const mot = (id: string, plus = {}) => ({ table: 'Mots', id, champs: { depense_id: 'd1', auteur: 'A', date: '2027-01-05', texte: 'C’est quoi ?', vu: false, ...plus } });

it('annonce sa version à l’appli', () => { expect(sync(a).version).toBe(2); });

it('ajoute ses colonnes à un classeur existant sans toucher aux lignes', () => {
  sync(a, [depense('d1')]);
  const f = g.feuilles.get('Depenses')! as unknown as { cellules: unknown[][] };
  const nouvelles = ['epargne_id', 'devise', 'montant_devise'];
  const garder = (f.cellules[0] as string[]).map((t, i) => (nouvelles.includes(t) ? -1 : i)).filter((i) => i >= 0);
  f.cellules = f.cellules.map((l) => garder.map((i) => l[i] ?? ''));
  g.feuilles.delete('Mots');
  const avant = structuredClone(f.cellules[1]);
  expect(sync(a).ok).toBe(false);
  g.installer();
  expect(f.cellules[1]!.slice(0, avant!.length)).toEqual(avant);
  expect(f.cellules[0]!.slice(-3)).toEqual(nouvelles);
  expect(sync(a).donnees.Depenses[0]).toMatchObject({ id: 'd1', montant: 1000 });
});

it('ajoute le salaire chaque mois, une seule fois, et respecte une correction', () => {
  sync(a, [{ table: 'Revenus_fixes', id: 'f1', champs: { nom: '', personne: 'A', type: 'salaire', montant: 200000, jour: 31, debut: '2027-01-10', fin: '' } }]);
  expect(g.lignes('Revenus')).toHaveLength(0);
  ALLER('2027-03-01');
  sync(b);
  sync(a, [{ table: 'Revenus', id: 'rev-f1-2027-02', champs: { montant: 210000 } }]);
  expect(g.lignes('Revenus').map((r) => [r.id, r.date, r.montant, r.type, r.fixe_id])).toEqual([['rev-f1-2027-01', '2027-01-31', 2000, 'salaire', 'f1'], ['rev-f1-2027-02', '2027-02-28', 2100, 'salaire', 'f1']]);
  sync(a, [{ table: 'Revenus_fixes', id: 'f1', champs: { fin: '2027-03-01' } }]);
  ALLER('2027-05-02');
  expect(sync(a).donnees.Revenus).toHaveLength(2);
});

it('ne crée une charge annuelle que dans son mois', () => {
  const { nom, montant, categorie_id, espace, paye_par, part_a } = depense('x').champs;
  sync(a, [{ table: 'Recurrences', id: 'r1', champs: { nom, montant, categorie_id, espace, paye_par, part_a, jour: 15, mois: 3, debut: '2025-12-10', fin: '' } }]);
  ALLER('2027-04-01');
  expect(sync(a).donnees.Depenses.map((d: { date: string }) => d.date)).toEqual(['2026-03-15', '2027-03-15']);
});

it('laisse un mot que l’autre lit, sans pouvoir l’écrire à sa place', () => {
  sync(a, [depense('d1'), mot('m1')]);
  expect(sync(b).donnees.Mots).toMatchObject([{ id: 'm1', auteur: 'A', texte: 'C’est quoi ?' }]);
  expect(sync(b, [{ table: 'Mots', id: 'm1', champs: { vu: true } }]).resultats[0].etat).toBe('ok');
  expect(sync(b, [mot('m2')]).resultats[0].etat).toBe('refuse');
});

it('cache aussi les mots d’une dépense cachée', () => {
  sync(a, [depense('d1', perso), mot('m1')]);
  sync(a, [{ table: 'Depenses', id: 'd1', champs: { cache_par: 'A' } }]);
  expect(JSON.stringify(sync(b).donnees)).not.toContain('C’est quoi');
  expect(sync(b, [{ table: 'Mots', id: 'm1', champs: { vu: true } }]).resultats[0].etat).toBe('refuse');
  expect(sync(a).donnees.Mots).toHaveLength(1);
});

it('garde l’épargne et la monnaie d’une dépense, mais refuse de cacher un achat payé par l’épargne', () => {
  sync(a, [{ table: 'Epargne', id: 'compte-A', champs: { nom: 'Compte épargne', personne: 'A' } }, depense('d1', { ...perso, epargne_id: 'compte-A', devise: 'THB', montant_devise: 36224 })]);
  expect(g.lignes('Depenses')[0]).toMatchObject({ epargne_id: 'compte-A', devise: 'THB', montant_devise: 362.24 });
  expect(sync(a, [{ table: 'Depenses', id: 'd1', champs: { cache_par: 'A' } }]).resultats[0].etat).toBe('refuse');
});

it('donne le taux officiel, une fois connecté', () => {
  const avant = g.etat.telechargements;
  expect(g.appeler({ action: 'taux', session: a, devise: 'THB' })).toMatchObject({ ok: true, taux: '36.224', date: '2026-12-24' });
  expect(g.appeler({ action: 'taux', session: a, devise: 'USD' }).taux).toBe('1.0662');
  expect(g.etat.telechargements).toBe(avant + 1);
  expect(g.appeler({ action: 'taux', session: a, devise: 'MAD' }).erreur.message).toContain('Saisis-le toi-même');
  expect(g.appeler({ action: 'taux', session: 'x', devise: 'USD' }).erreur.code).toBe('NON_CONNECTE');
});
