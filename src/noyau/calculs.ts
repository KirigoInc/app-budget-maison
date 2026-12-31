import { somme } from './argent';
import { ajouterJours, ajouterMois, joursDuMois, moisDe } from './dates';
import type { Depense, Epargne, Espace, Partage, Personne, Recurrence, Tables, Versement } from './types';

/** Fonctions pures : règles de calcul de la spécification, section 3. Tout est en centimes. */

const dansMois = (mois: string) => (x: { date: string }) => moisDe(x.date) === mois;

/** Sur un montant impair, A prend le centime de plus. */
export const moitie = (montant: number) => Math.round(montant / 2);
export const partDe = (d: Partage, p: Personne) =>
  d.espace === 'commun' ? (p === 'A' ? (d.part_a ?? 0) : d.montant - (d.part_a ?? 0)) : d.espace === p ? d.montant : 0;

export const rembourse = (t: Tables, depenseId: string) => somme(t.Revenus.filter((r) => r.depense_id === depenseId), (r) => r.montant);
/** Ce que la dépense coûte vraiment, une fois l'entreprise passée. Une dépense commune n'est jamais réduite : ses parts sont figées. */
export const net = (t: Tables, d: Depense) => (d.espace === 'commun' ? d.montant : Math.max(0, d.montant - rembourse(t, d.id)));

/** Un remboursement relié à une dépense perso la réduit : il ne compte pas comme revenu. */
export function revenusDe(t: Tables, p: Personne, mois: string) {
  const depenses = new Set(t.Depenses.filter((d) => d.espace !== 'commun').map((d) => d.id));
  return somme(t.Revenus.filter(dansMois(mois)).filter((r) => r.personne === p && !depenses.has(r.depense_id)), (r) => r.montant);
}
export const depensesDe = (t: Tables, mois: string, espace?: Espace) =>
  t.Depenses.filter(dansMois(mois)).filter((d) => !espace || d.espace === espace);

/** Projet d'épargne qui a payé une dépense, s'il existe encore. */
export const payeur = (t: Tables, d: Depense): Epargne | undefined => (d.epargne_id ? t.Epargne.find((e) => e.id === d.epargne_id) : undefined);
/** Une dépense payée par l'épargne commune, ou par la sienne, sort de l'argent déjà mis de côté : elle ne réduit plus le reste du mois. */
const surEpargne = (t: Tables, d: Depense, p: Personne) => { const e = payeur(t, d); return !!e && (!e.personne || e.personne === p); };
const effetVersement = (v: Versement) => (v.sens === 'retrait' ? -v.montant : v.montant);
/** Ce qu'il y a sur un projet ou un compte : versements, moins retraits, moins dépenses payées avec. */
export const contenu = (t: Tables, epargneId: string) =>
  somme(t.Versements.filter((v) => v.epargne_id === epargneId), effetVersement) - somme(t.Depenses.filter((d) => d.epargne_id === epargneId), (d) => net(t, d));

export const persoDe = (t: Tables, p: Personne, mois: string) => somme(depensesDe(t, mois, p).filter((d) => !surEpargne(t, d, p)), (d) => net(t, d));
export const communDe = (t: Tables, p: Personne, mois: string) => somme(depensesDe(t, mois, 'commun').filter((d) => !surEpargne(t, d, p)), (d) => partDe(d, p));
/** Part d'une personne dans les dépenses du mois payées avec de l'argent déjà épargné. */
export const surEpargneDe = (t: Tables, p: Personne, mois: string) =>
  somme(depensesDe(t, mois).filter((d) => surEpargne(t, d, p)), (d) => (d.espace === 'commun' ? partDe(d, p) : d.espace === p ? net(t, d) : 0));
/** Négatif quand on a repris plus qu'on n'a mis. Un solde de départ ne compte dans aucun mois. */
export const epargneDe = (t: Tables, p: Personne, mois: string) =>
  somme(t.Versements.filter(dansMois(mois)).filter((v) => v.personne === p && v.sens !== 'depart'), effetVersement);
export const resteDe = (t: Tables, p: Personne, mois: string) =>
  revenusDe(t, p, mois) - persoDe(t, p, mois) - communDe(t, p, mois) - epargneDe(t, p, mois);

/** Une dépense payée par l'épargne commune n'a été avancée par personne. */
const avancees = (t: Tables) => t.Depenses.filter((d) => { const e = payeur(t, d); return d.espace === 'commun' && !(e && !e.personne); });
/** Positif : B doit à A. Négatif : A doit à B. */
export const solde = (t: Tables) =>
  somme(avancees(t), (d) => (d.paye_par === 'A' ? d.montant : 0) - (d.part_a ?? 0))
  + somme(t.Reglements, (r) => (r.de === 'A' ? r.montant : -r.montant));

/** Le solde expliqué : ce que chacun a avancé pour l'autre, remboursements compris. L'écart entre les deux est le solde. */
export function detailSolde(t: Tables) {
  const lignes = parDate([
    ...avancees(t).map((d) => {
      // Comme dans `solde`, une dépense sans payeur compte comme payée par B.
      const par: Personne = d.paye_par === 'A' ? 'A' : 'B';
      return { id: d.id, date: d.date, par, avance: partDe(d, par === 'A' ? 'B' : 'A'), depense: d as Depense | null };
    }),
    ...t.Reglements.map((r) => ({ id: r.id, date: r.date, par: r.de, avance: r.montant, depense: null })),
  ]).filter((l) => l.avance !== 0);
  const total = (p: Personne) => somme(lignes.filter((l) => l.par === p), (l) => l.avance);
  return { lignes, A: total('A'), B: total('B') };
}

/** Pourquoi une dépense ne compte pas dans le budget de sa catégorie. */
export function horsBudget(t: Tables, d: Depense): 'voyages' | 'epargne' | '' {
  return d.voyage_id && t.Voyages.some((v) => v.id === d.voyage_id) ? 'voyages' : payeur(t, d) ? 'epargne' : '';
}
const CHAMP_BUDGET = { commun: 'budget', A: 'budget_a', B: 'budget_b' } as const;

/** Dépenses d'un espace, hors voyages et hors épargne, à comparer à ses budgets. */
export function budgetDuMois(t: Tables, mois: string, espace: Espace = 'commun') {
  const toutes = depensesDe(t, mois, espace).map((d) => ({ d, hors: horsBudget(t, d), cout: net(t, d) }));
  const comptees = toutes.filter((x) => !x.hors);
  const connues = new Set(t.Categories.map((c) => c.id));
  const total = (l: typeof toutes) => somme(l, (x) => x.cout);
  const categories = [...t.Categories].sort((a, b) => a.ordre - b.ordre)
    .map((c) => ({ categorie: c, depense: total(comptees.filter((x) => x.d.categorie_id === c.id)), budget: c[CHAMP_BUDGET[espace]] ?? 0 }))
    .filter((c) => !c.categorie.archivee || c.depense > 0);
  return {
    categories,
    sansCategorie: total(comptees.filter((x) => !connues.has(x.d.categorie_id))),
    depense: total(comptees),
    budget: somme(categories.filter((c) => !c.categorie.archivee), (c) => c.budget),
    voyages: total(toutes.filter((x) => x.hors === 'voyages')),
    epargne: total(toutes.filter((x) => x.hors === 'epargne')),
  };
}

const leJour = (mois: string, jour: number) => `${mois}-${String(Math.min(jour, joursDuMois(mois))).padStart(2, '0')}`;
/** Une charge annuelle ne tombe que dans son mois. */
const tombeEn = (r: Recurrence, mois: string) => !r.mois || r.mois === Number(mois.slice(5));

/** Charges fixes qui tomberont d'ici la fin du mois. L'id est celui que le script donnera à la dépense. */
export function aVenir(t: Tables, auj: string) {
  const mois = moisDe(auj);
  const faites = new Set(t.Depenses.map((d) => d.id));
  return t.Recurrences.filter((r) => tombeEn(r, mois))
    .map((r) => ({ charge: r, date: leJour(mois, r.jour) }))
    .filter(({ charge: r, date }) => date > auj && date >= r.debut && (!r.fin || date <= r.fin) && !faites.has(`rec-${r.id}-${mois}`))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
/** Ce que ces charges coûteront à une personne : les siennes, et sa part des communes. */
export const aVenirPour = (t: Tables, p: Personne, auj: string) => somme(aVenir(t, auj), (x) => partDe(x.charge, p));

/** Premier jour, à partir d'aujourd'hui, où une charge tombera. Un 31 devient le dernier jour du mois. */
export function prochaineDate(jour: number, auj: string, mois = 0) {
  let m = moisDe(auj);
  while ((mois && Number(m.slice(5)) !== mois) || leJour(m, jour) < auj) m = ajouterMois(m, 1);
  return leJour(m, jour);
}
/** Échéances annuelles des mois suivants, assez proches pour être annoncées. */
export function annuellesProches(t: Tables, auj: string, jours = 60) {
  const fin = ajouterJours(auj, jours);
  return t.Recurrences.filter((r) => r.mois && !r.fin).map((r) => ({ charge: r, date: prochaineDate(r.jour, auj, r.mois) }))
    .filter((x) => moisDe(x.date) > moisDe(auj) && x.date <= fin).sort((a, b) => a.date.localeCompare(b.date));
}

/** Salaires et autres revenus fixes attendus d'ici la fin du mois. */
export function attendusDe(t: Tables, p: Personne, auj: string) {
  const mois = moisDe(auj);
  const recus = new Set(t.Revenus.map((r) => r.id));
  return t.Revenus_fixes.map((r) => ({ fixe: r, date: leJour(mois, r.jour) }))
    .filter(({ fixe: r, date }) => r.personne === p && date > auj && date >= r.debut && (!r.fin || date <= r.fin) && !recus.has(`rev-${r.id}-${mois}`))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Un solde de départ est un règlement comme un autre pour ce qu'on se doit, mais aucun argent n'a bougé. Son id le distingue. */
export const PREFIXE_DEPART = 'depart-';
export const estDepart = (r: { id: string }) => r.id.startsWith(PREFIXE_DEPART);

export interface Mouvement { id: string; date: string; nom: string; montant: number }
/**
 * Ce qui a bougé sur le compte courant d'une personne, à partir d'un jour. À la différence du reste du mois,
 * une dépense commune y compte en entier pour qui l'a payée, et l'argent déjà épargné n'y passe pas.
 */
export function mouvementsDe(t: Tables, p: Personne, depuis: string, jusqua: string): Mouvement[] {
  // Remboursée, une dépense payée par l'épargne y rend l'argent : voir `contenu`.
  const surEpargneAussi = new Set(t.Depenses.filter((d) => d.espace !== 'commun' && payeur(t, d)).map((d) => d.id));
  const autrui = (d: Depense) => (d.espace === 'commun' ? (d.paye_par === 'A' ? 'A' : 'B') : d.espace) !== p;
  return parDate([
    ...t.Depenses.filter((d) => !autrui(d) && !payeur(t, d)).map((d) => ({ id: d.id, date: d.date, nom: d.nom, montant: -d.montant })),
    ...t.Revenus.filter((r) => r.personne === p && !surEpargneAussi.has(r.depense_id)).map((r) => ({ id: r.id, date: r.date, nom: r.nom || 'Revenu', montant: r.montant })),
    ...t.Versements.filter((v) => v.personne === p && v.sens !== 'depart').map((v) => ({ id: v.id, date: v.date, nom: v.sens === 'retrait' ? 'Repris sur l’épargne' : 'Mis de côté', montant: -effetVersement(v) })),
    ...t.Reglements.filter((r) => !estDepart(r)).map((r) => ({ id: r.id, date: r.date, nom: 'Remboursement entre vous', montant: r.de === p ? -r.montant : r.montant })),
  ].filter((m) => m.date >= depuis && m.date <= jusqua));
}
/** Ce qui doit encore passer sur ce compte d'ici la fin du mois : revenus attendus, moins charges fixes payées par cette personne. */
export const prevuSurCompte = (t: Tables, p: Personne, auj: string) =>
  somme(attendusDe(t, p, auj), (x) => x.fixe.montant) - somme(aVenir(t, auj).filter(({ charge: r }) => (r.espace === 'commun' ? r.paye_par : r.espace) === p), (x) => x.charge.montant);

/** Une année, mois par mois. */
export function bilanAnnuel(t: Tables, annee: string) {
  const mois = Array.from({ length: 12 }, (_, i) => {
    const m = `${annee}-${String(i + 1).padStart(2, '0')}`;
    const deux = (f: (t: Tables, p: Personne, m: string) => number) => f(t, 'A', m) + f(t, 'B', m);
    return { mois: m, depenses: somme(depensesDe(t, m), (d) => net(t, d)), revenus: deux(revenusDe), epargne: deux(epargneDe), reste: deux(resteDe) };
  });
  const connues = new Set(t.Categories.map((c) => c.id));
  const totaux = new Map<string, number[]>();
  for (const d of t.Depenses.filter((x) => x.date.startsWith(annee + '-'))) {
    const cle = horsBudget(t, d) || 'cat:' + (connues.has(d.categorie_id) ? d.categorie_id : '');
    const l = totaux.get(cle) ?? Array<number>(12).fill(0);
    l[Number(d.date.slice(5, 7)) - 1]! += net(t, d);
    totaux.set(cle, l);
  }
  const postes = [...totaux].map(([cle, parMois]) => ({ cle, categorieId: cle.startsWith('cat:') ? cle.slice(4) : null, parMois, total: somme(parMois, (x) => x) }))
    .filter((p) => p.total > 0).sort((a, b) => b.total - a.total);
  return { mois, postes, total: { depenses: somme(mois, (m) => m.depenses), revenus: somme(mois, (m) => m.revenus), epargne: somme(mois, (m) => m.epargne), reste: somme(mois, (m) => m.reste) } };
}

/** Dernier jour du mois précédent à comparer à un mois entamé, ou rien si les deux mois se comparent en entier. */
export function limiteAvant(mois: string, moisAvant: string, auj: string) {
  const jour = auj.slice(8);
  const entier = mois !== moisDe(auj) || moisDe(ajouterJours(auj, 1)) !== mois || Number(jour) >= joursDuMois(moisAvant);
  return entier ? undefined : `${moisAvant}-${jour}`;
}

/** Du plus récent au plus ancien ; à date égale, la dernière saisie d'abord. */
export function parDate<T extends { date: string }>(liste: readonly T[]): T[] {
  return liste.map((x, i) => [x, i] as const).sort(([a, i], [b, j]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : j - i)).map(([x]) => x);
}

/** Bilan d'un mois, comparé au mois précédent, ou à son début seulement quand `limite` est donnée. */
export function bilanDuMois(t: Tables, mois: string, moisAvant: string, limite?: string) {
  const cout = (d: Depense) => net(t, d);
  const parCategorie = (m: string, fin?: string) => {
    const totaux = new Map<string, number>();
    for (const d of depensesDe(t, m)) {
      if (fin && d.date > fin) continue;
      // Une catégorie disparue rejoint les dépenses sans catégorie.
      const cle = horsBudget(t, d) || (t.Categories.some((c) => c.id === d.categorie_id) ? 'cat:' + d.categorie_id : 'cat:');
      totaux.set(cle, (totaux.get(cle) ?? 0) + cout(d));
    }
    return totaux;
  };
  const maintenant = parCategorie(mois);
  const avant = parCategorie(moisAvant, limite);
  const postes = [...new Set([...maintenant.keys(), ...avant.keys()])]
    .map((cle) => ({ hors: cle === 'voyages' || cle === 'epargne' ? cle as 'voyages' | 'epargne' : '' as const, categorieId: cle.slice(4), montant: maintenant.get(cle) ?? 0, avant: avant.get(cle) ?? 0 }))
    .sort((a, b) => b.montant - a.montant || b.avant - a.avant);
  const duMois = depensesDe(t, mois);
  const revenus = revenusDe(t, 'A', mois) + revenusDe(t, 'B', mois);
  const depenses = somme(duMois, cout);
  const epargne = epargneDe(t, 'A', mois) + epargneDe(t, 'B', mois);
  const surEpargne = surEpargneDe(t, 'A', mois) + surEpargneDe(t, 'B', mois);
  const hausses = postes.filter((p) => !p.hors && p.avant > 0 && p.montant > p.avant).sort((a, b) => b.montant - b.avant - (a.montant - a.avant));
  return {
    revenus, depenses, epargne, surEpargne, reste: revenus - depenses + surEpargne - epargne, postes,
    /** Faux quand le mois précédent n'a rien : comparer à rien n'apprend rien. */
    comparable: avant.size > 0,
    hausse: hausses[0],
    espaces: (['commun', 'A', 'B'] as const).map((espace) => ({ espace, montant: somme(duMois.filter((d) => d.espace === espace), cout) })),
    aRembourser: somme(t.Depenses.filter((d) => d.a_rembourser), cout),
  };
}
