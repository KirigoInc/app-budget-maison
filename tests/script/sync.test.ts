import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { creerFauxGoogle } from '../outils/faux-google.mjs';

let g: ReturnType<typeof creerFauxGoogle>;
let a: string, b: string;
beforeEach(() => {
  g = creerFauxGoogle();
  g.installer();
  a = g.connecter().session;
  b = g.connecter('bob@example.com').session;
});
const sync = (session: string, operations: object[] = [], plus = {}) =>
  g.appeler({ action: 'sync', session, schema: 1, operations: operations.map((o) => ({ opId: randomUUID(), ...o })), ...plus });
const partage = (montant: number, espace = 'commun', paye_par = 'A', part_a = Math.round(montant / 2)) => ({ montant, espace, paye_par, part_a });
const depense = (id: string, plus = {}) => ({ table: 'Depenses', id, champs: { date: '2026-12-01', nom: 'Marché', categorie_id: 'courses', ...partage(1001), ...plus } });
const poser = (feuille: string, ligne: number, colonne: string, valeur: unknown) => {
  const c = g.feuilles.get(feuille)!.cellules;
  c[ligne - 1]![c[0]!.indexOf(colonne as never)] = valeur as never;
};

describe('synchronisation', () => {
  it('explique une installation oubliée', () => {
    const neuf = creerFauxGoogle();
    expect(neuf.contexte.doGet().getContent()).toContain('incomplète');
    neuf.installer();
    expect(neuf.contexte.doGet().getContent()).toBe('Le script Budget à deux répond.');
  });
  it('installe les onglets sans écraser ce qui existe', () => {
    sync(a, [depense('d1')]);
    g.installer();
    expect(g.lignes('Depenses')).toHaveLength(1);
    expect(g.lignes('Categories')).toHaveLength(7);
  });
  it('complète un classeur où seul l’onglet Reglages existe déjà', () => {
    const neuf = creerFauxGoogle();
    const f = neuf.classeur.insertSheet('Reglages') as unknown as { cellules: unknown[][] };
    f.cellules = [['cle', 'valeur', 'id', 'rev', 'modifie_le', 'modifie_par', 'supprime'], ['nom_a', 'Alice', 'nom_a', 1, '', '', ''], ['nom_b', 'Bob', 'nom_b', 1, '', '', '']];
    neuf.installer();
    const r = neuf.appeler({ action: 'sync', session: neuf.connecter().session, schema: 1 });
    expect(r.donnees.Reglages.map((x: { valeur: string }) => x.valeur)).toEqual(['Alice', 'Bob']);
    expect(r.donnees.Categories).toHaveLength(7);
  });
  it('reste sous 1 Mo après trois ans de dépenses', () => {
    const f = g.feuilles.get('Depenses')!;
    f.max = 10000;
    const tetes = f.cellules[0] as string[];
    for (let i = 0; i < 3600; i++) {
      const l: Record<string, unknown> = { id: randomUUID(), date: '2026-01-15', nom: 'Supermarché', montant: 45.5, categorie_id: 'courses', espace: 'commun', paye_par: 'A', part_a: 22.75, rev: 1, modifie_par: 'A' };
      f.cellules.push(tetes.map((t) => l[t] ?? '') as never);
    }
    const taille = JSON.stringify(sync(a)).length;
    expect(taille).toBeLessThan(1000000);
  });
  it('partage une dépense entre les deux personnes, en euros dans la feuille', () => {
    const r = sync(a, [depense('d1')]);
    expect(r.resultats[0].etat).toBe('ok');
    expect(g.lignes('Depenses')[0]).toMatchObject({ montant: 10.01, part_a: 5.01, modifie_par: 'A', date: '2026-12-01' });
    expect(sync(b).donnees.Depenses[0]).toMatchObject({ id: 'd1', montant: 1001, part_a: 501 });
  });
  it('ne renvoie rien si rien n’a changé, et voit une modification faite à la main', () => {
    const { empreinte } = sync(a, [depense('d1')]);
    expect(sync(a, [], { empreinte })).toMatchObject({ inchange: true });
    poser('Depenses', 2, 'montant', '12,50');
    poser('Depenses', 2, 'part_a', '');
    const r = sync(a, [], { empreinte });
    expect(r.donnees.Depenses[0]).toMatchObject({ montant: 1250, part_a: 625 });
  });
  it('ignore un renvoi de la même modification', () => {
    const op = { opId: randomUUID(), ...depense('d1') };
    sync(a, [op]);
    sync(b, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Autre' } }]);
    expect(sync(a, [op]).resultats[0].etat).toBe('deja');
    expect(g.lignes('Depenses')[0]!.nom).toBe('Autre');
    expect(g.lignes('Journal')).toHaveLength(2);
  });
  it('garde les deux modifications de champs différents, et signale un même champ', () => {
    sync(a, [depense('d1')]);
    sync(a, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Halles' }, base: { nom: 'Marché' } }]);
    const r = sync(b, [{ table: 'Depenses', id: 'd1', champs: { description: 'Fruits' }, base: { description: '' } }]);
    expect(r.resultats[0].conflit).toBeUndefined();
    expect(r.donnees.Depenses[0]).toMatchObject({ nom: 'Halles', description: 'Fruits' });
    sync(a, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Halles 1' }, base: { nom: 'Halles' } }]);
    const c = sync(b, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Halles 2' }, base: { nom: 'Halles' } }]);
    expect(c.resultats[0].conflit).toEqual({ champs: ['nom'], par: 'A' });
    expect(c.donnees.Depenses[0].nom).toBe('Halles 2');
  });
  it('fait gagner la suppression, puis permet de restaurer', () => {
    sync(a, [depense('d1')]);
    sync(a, [{ table: 'Depenses', id: 'd1', supprimer: true }]);
    const r = sync(b, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Halles' } }]);
    expect(r.resultats[0].etat).toBe('supprime');
    expect(r.donnees.Depenses).toHaveLength(0);
    expect(sync(b, [{ table: 'Depenses', id: 'd1', restaurer: true }]).donnees.Depenses).toHaveLength(1);
  });
  it('refuse un groupe en entier', () => {
    const r = sync(a, [
      { ...depense('d1'), groupe: 'g1' }, { ...depense('d2', { montant: -5 }), groupe: 'g1' }, depense('d3'),
    ]);
    expect(r.resultats.map((x: { etat: string }) => x.etat)).toEqual(['refuse', 'refuse', 'ok']);
    expect(g.lignes('Depenses').map((l) => l.id)).toEqual(['d3']);
    expect(g.lignes('Journal')).toHaveLength(1);
  });
  it('annule aussi une modification dans un groupe refusé', () => {
    sync(a, [depense('d1')]);
    sync(a, [{ table: 'Depenses', id: 'd1', champs: { nom: 'X' }, groupe: 'g' }, { table: 'Depenses', id: 'd1', champs: { date: '2026-02-30' }, groupe: 'g' }]);
    expect(g.lignes('Depenses')[0]!.nom).toBe('Marché');
  });
  it.each([
    ['montant sans son partage', { montant: 5 }], ['champ inconnu', { modifie_par: 'B' }], ['nom vide', { nom: ' ' }], ['nom trop long', { nom: 'x'.repeat(61) }],
    ['date impossible', { date: '2026-02-30' }], ['part trop grande', partage(100, 'commun', 'A', 101)], ['montant à virgule', { ...partage(100), montant: 1.5 }],
    ['espace inconnu', { ...partage(100), espace: 'C' }],
  ])('refuse : %s', (_, champs) => {
    sync(a, [depense('d1')]);
    expect(sync(b, [{ table: 'Depenses', id: 'd1', champs }]).resultats[0].etat).toBe('refuse');
    expect(g.lignes('Depenses')[0]).toMatchObject({ nom: 'Marché', montant: 10.01, modifie_par: 'A' });
  });
  it('refuse les tables et identifiants inventés', () => {
    for (const x of [{ table: 'Journal', id: 'x1' }, { table: '__proto__', id: 'x1' }, { table: 'Depenses', id: '../x' }, { table: 'Depenses' }]) {
      expect(sync(a, [{ champs: {}, ...x }]).resultats[0].etat).toBe('refuse');
    }
  });
  it('déduit l’auteur de la session', () => {
    sync(b, [depense('d1')], { personne: 'A' });
    expect(g.lignes('Depenses')[0]!.modifie_par).toBe('B');
  });
  it('neutralise une formule injectée', () => {
    for (const [i, nom] of ['=IMPORTXML("https://x","//a")', '+1', '-1', '@x', "'x", '12,50', '2026-01-01'].entries()) {
      sync(a, [depense('d' + i, { nom })]);
      expect(sync(b).donnees.Depenses[i].nom).toBe(nom);
      expect(g.lignes('Depenses')[i]!.nom).toBe(nom);
    }
  });
  it('signale une ligne abîmée sans bloquer le reste', () => {
    sync(a, [depense('d1'), depense('d2')]);
    poser('Depenses', 2, 'montant', 'douze');
    const r = sync(a);
    expect(r.donnees.Depenses.map((d: { id: string }) => d.id)).toEqual(['d2']);
    expect(r.alertes[0]).toBe('Onglet Depenses, ligne 2, montant : montant illisible.');
  });
  it('adopte une ligne ajoutée à la main', () => {
    const f = g.feuilles.get('Depenses')!;
    const tetes = f.cellules[0] as string[];
    f.cellules.push(tetes.map((t) => ({ date: '28/12/2026', nom: 'Main', montant: '1 200,5', espace: 'commun', paye_par: 'B' } as Record<string, string>)[t] ?? '') as never);
    const [d] = sync(a).donnees.Depenses;
    expect(d).toMatchObject({ date: '2026-12-28', montant: 120050, part_a: 60025 });
    expect(sync(a).donnees.Depenses[0].id).toBe(d.id);
  });
  it('supporte des colonnes déplacées ou ajoutées', () => {
    const f = g.feuilles.get('Depenses')!;
    sync(a, [depense('d1')]);
    f.cellules = f.cellules.map((r, i) => [i ? 'à garder' : 'Mes notes', ...[...r].reverse()]) as never;
    sync(b, [{ table: 'Depenses', id: 'd1', champs: { nom: 'Halles' } }]);
    expect(g.lignes('Depenses')[0]).toMatchObject({ nom: 'Halles', montant: 10.01, 'Mes notes': 'à garder', rev: 2 });
  });
  it('explique une colonne renommée', () => {
    g.feuilles.get('Depenses')!.cellules[0]![0] = 'jour' as never;
    expect(sync(a).erreur.message).toContain('« date » manque dans l’onglet « Depenses »');
  });
  it('conserve une saisie dont le voyage a disparu', () => {
    const r = sync(a, [depense('d1', { voyage_id: 'disparu' })]);
    expect(r.resultats[0].etat).toBe('ok');
    expect(r.donnees.Depenses[0].voyage_id).toBeUndefined();
    expect(sync(a, [{ table: 'Versements', id: 'v1', champs: { date: '2026-12-01', epargne_id: 'x', personne: 'A', montant: 100 } }]).resultats[0].etat).toBe('refuse');
  });
  it('agrandit la feuille quand elle est pleine', () => {
    g.feuilles.get('Depenses')!.max = 2;
    expect(sync(a, [depense('d1'), depense('d2'), depense('d3')]).ok).toBe(true);
    expect(g.lignes('Depenses')).toHaveLength(3);
  });
  it('répond OCCUPE et VERSION', () => {
    expect(g.appeler({ action: 'sync', session: a, schema: 2 }).erreur.code).toBe('VERSION');
    g.etat.verrouPris = true;
    expect(sync(a).erreur.code).toBe('OCCUPE');
  });
});

describe('dépenses mensuelles', () => {
  const rec = (plus = {}) => ({ table: 'Recurrences', id: 'r1', champs: { nom: 'Loyer', categorie_id: 'logement', ...partage(95000), jour: 31, debut: '2027-01-31', ...plus } });
  const au = (jour: string) => { g.etat.decalage = Date.parse(jour + 'T12:00:00Z') - Date.now(); };
  it('crée les mois manquants, sans doublon, au dernier jour des mois courts', () => {
    au('2027-04-30');
    sync(a, [rec()]);
    const dates = () => g.lignes('Depenses').map((d) => d.date);
    expect(dates()).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    sync(b); sync(a);
    expect(dates()).toHaveLength(4);
  });
  it('n’anticipe pas, s’arrête à la fin et respecte une suppression', () => {
    au('2027-02-10');
    sync(a, [rec()]);
    expect(g.lignes('Depenses')).toHaveLength(1);
    sync(a, [{ table: 'Depenses', id: 'rec-r1-2027-01', supprimer: true }, { table: 'Recurrences', id: 'r1', champs: { fin: '2027-02-28' } }]);
    au('2027-06-01');
    expect(sync(a).donnees.Depenses.map((d: { date: string }) => d.date)).toEqual(['2027-02-28']);
  });
  it('ne recrée pas une occurrence dont la ligne est abîmée', () => {
    au('2027-02-10');
    sync(a, [rec()]);
    poser('Depenses', 2, 'montant', 'oups');
    sync(a); sync(a);
    expect(g.lignes('Depenses')).toHaveLength(1);
  });
});

describe('cadeaux cachés', () => {
  const cache = depense('secret1', { nom: 'Bracelet', ...partage(8500, 'A', 'A', 0), cache_par: 'A' });
  const ligne = { table: 'Projet_lignes', id: 'ligne1', champs: { projet_id: 'p1', pour_qui: 'Bob', quoi: 'Bracelet', etat: 'achete', depense_id: 'secret1', cache_par: 'A' } };
  beforeEach(() => {
    const r = sync(a, [{ table: 'Projets', id: 'p1', champs: { nom: 'Noël', modele: 'cadeaux' } }, { ...cache, groupe: 'g' }, { ...ligne, groupe: 'g' }]);
    expect(r.resultats.every((x: { etat: string }) => x.etat === 'ok')).toBe(true);
  });
  it('n’apparaît dans aucune réponse à l’autre personne', () => {
    const r = sync(b);
    expect(r.donnees.Projets).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/Bracelet|secret1|ligne1|8500/);
    expect(sync(a).donnees.Depenses).toHaveLength(1);
  });
  it('ne change même pas l’empreinte de l’autre', () => {
    const { empreinte } = sync(b);
    sync(a, [{ table: 'Depenses', id: 'secret1', champs: { nom: 'Collier' } }]);
    expect(sync(b).empreinte).toBe(empreinte);
    poser('Depenses', 2, 'montant', 'abîmé');
    expect(sync(b)).toMatchObject({ empreinte, alertes: [] });
  });
  it('ne peut être ni lu, ni modifié, ni relié, ni supprimé par l’autre', () => {
    const message = sync(b, [{ table: 'Depenses', id: 'secret1', restaurer: true, opId: 'inexistant-1' }, { table: 'Depenses', id: 'inconnu', restaurer: true }]).resultats;
    expect(message[0].message).toBe(message[1].message);
    for (const op of [{ champs: { nom: 'x' } }, { supprimer: true }, { champs: { cache_par: '' } }]) {
      expect(sync(b, [{ table: 'Depenses', id: 'secret1', ...op }]).resultats[0].etat).toBe('refuse');
    }
    const lie = sync(b, [{ table: 'Revenus', id: 'i1', champs: { date: '2026-12-01', personne: 'B', type: 'entreprise', montant: 100, depense_id: 'secret1' } }]);
    expect(JSON.stringify(lie.donnees)).not.toContain('secret1');
  });
  it('doit rester personnel et caché par soi-même', () => {
    expect(sync(a, [depense('x1', { cache_par: 'A' })]).resultats[0].etat).toBe('refuse');
    expect(sync(b, [depense('x2', { ...partage(100, 'A', 'A', 0), cache_par: 'A' })]).resultats[0].etat).toBe('refuse');
  });
  it('se dévoile quand il est offert', () => {
    sync(a, [{ table: 'Projet_lignes', id: 'ligne1', champs: { etat: 'offert', cache_par: '' }, groupe: 'g' }, { table: 'Depenses', id: 'secret1', champs: { cache_par: '' }, groupe: 'g' }]);
    const r = sync(b);
    expect(r.donnees.Projet_lignes[0]).toMatchObject({ quoi: 'Bracelet', depense_id: 'secret1' });
    expect(r.donnees.Depenses).toHaveLength(1);
  });
});
