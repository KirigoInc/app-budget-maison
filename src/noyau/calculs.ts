import { somme } from './argent';
import { ajouterJours, joursDuMois, moisDe } from './dates';
import type { Depense, Espace, Partage, Personne, Tables } from './types';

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
export const persoDe = (t: Tables, p: Personne, mois: string) => somme(depensesDe(t, mois, p), (d) => net(t, d));
export const communDe = (t: Tables, p: Personne, mois: string) => somme(depensesDe(t, mois, 'commun'), (d) => partDe(d, p));
export const epargneDe = (t: Tables, p: Personne, mois: string) => somme(t.Versements.filter(dansMois(mois)).filter((v) => v.personne === p), (v) => v.montant);
export const resteDe = (t: Tables, p: Personne, mois: string) =>
  revenusDe(t, p, mois) - persoDe(t, p, mois) - communDe(t, p, mois) - epargneDe(t, p, mois);

/** Positif : B doit à A. Négatif : A doit à B. */
export const solde = (t: Tables) =>
  somme(t.Depenses.filter((d) => d.espace === 'commun'), (d) => (d.paye_par === 'A' ? d.montant : 0) - (d.part_a ?? 0))
  + somme(t.Reglements, (r) => (r.de === 'A' ? r.montant : -r.montant));

/** Le solde expliqué : ce que chacun a avancé pour l'autre, remboursements compris. L'écart entre les deux est le solde. */
export function detailSolde(t: Tables) {
  const lignes = parDate([
    ...t.Depenses.filter((d) => d.espace === 'commun').map((d) => {
      // Comme dans `solde`, une dépense sans payeur compte comme payée par B.
      const par: Personne = d.paye_par === 'A' ? 'A' : 'B';
      return { id: d.id, date: d.date, par, avance: partDe(d, par === 'A' ? 'B' : 'A'), depense: d as Depense | null };
    }),
    ...t.Reglements.map((r) => ({ id: r.id, date: r.date, par: r.de, avance: r.montant, depense: null })),
  ]).filter((l) => l.avance !== 0);
  const total = (p: Personne) => somme(lignes.filter((l) => l.par === p), (l) => l.avance);
  return { lignes, A: total('A'), B: total('B') };
}

/** Dépenses communes hors voyages, à comparer aux budgets. */
export function budgetDuMois(t: Tables, mois: string) {
  const communes = depensesDe(t, mois, 'commun');
  const voyages = new Set(t.Voyages.map((v) => v.id));
  const enVoyage = (d: Depense) => voyages.has(d.voyage_id);
  const horsVoyage = communes.filter((d) => !enVoyage(d));
  const connues = new Set(t.Categories.map((c) => c.id));
  const depense = (id: string) => somme(horsVoyage.filter((d) => d.categorie_id === id), (d) => net(t, d));
  const categories = [...t.Categories].sort((a, b) => a.ordre - b.ordre)
    .map((c) => ({ categorie: c, depense: depense(c.id), budget: c.budget ?? 0 }))
    .filter((c) => !c.categorie.archivee || c.depense > 0);
  return {
    categories,
    sansCategorie: somme(horsVoyage.filter((d) => !connues.has(d.categorie_id)), (d) => net(t, d)),
    depense: somme(horsVoyage, (d) => net(t, d)),
    budget: somme(categories.filter((c) => !c.categorie.archivee), (c) => c.budget),
    voyages: somme(communes.filter(enVoyage), (d) => net(t, d)),
  };
}

/** Charges fixes qui tomberont d'ici la fin du mois. L'id est celui que le script donnera à la dépense. */
export function aVenir(t: Tables, auj: string) {
  const mois = moisDe(auj);
  const faites = new Set(t.Depenses.map((d) => d.id));
  return t.Recurrences
    .map((r) => ({ charge: r, date: `${mois}-${String(Math.min(r.jour, joursDuMois(mois))).padStart(2, '0')}` }))
    .filter(({ charge: r, date }) => date > auj && date >= r.debut && (!r.fin || date <= r.fin) && !faites.has(`rec-${r.id}-${mois}`))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
/** Ce que ces charges coûteront à une personne : les siennes, et sa part des communes. */
export const aVenirPour = (t: Tables, p: Personne, auj: string) => somme(aVenir(t, auj), (x) => partDe(x.charge, p));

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
  const voyages = new Set(t.Voyages.map((v) => v.id));
  const cout = (d: Depense) => net(t, d);
  const parCategorie = (m: string, fin?: string) => {
    const totaux = new Map<string, number>();
    for (const d of depensesDe(t, m)) {
      if (fin && d.date > fin) continue;
      // Une catégorie disparue rejoint les dépenses sans catégorie.
      const cle = voyages.has(d.voyage_id) ? 'voyages' : t.Categories.some((c) => c.id === d.categorie_id) ? 'cat:' + d.categorie_id : 'cat:';
      totaux.set(cle, (totaux.get(cle) ?? 0) + cout(d));
    }
    return totaux;
  };
  const maintenant = parCategorie(mois);
  const avant = parCategorie(moisAvant, limite);
  const postes = [...new Set([...maintenant.keys(), ...avant.keys()])]
    .map((cle) => ({ voyages: cle === 'voyages', categorieId: cle.slice(4), montant: maintenant.get(cle) ?? 0, avant: avant.get(cle) ?? 0 }))
    .sort((a, b) => b.montant - a.montant || b.avant - a.avant);
  const duMois = depensesDe(t, mois);
  const revenus = revenusDe(t, 'A', mois) + revenusDe(t, 'B', mois);
  const depenses = somme(duMois, cout);
  const epargne = epargneDe(t, 'A', mois) + epargneDe(t, 'B', mois);
  const hausses = postes.filter((p) => !p.voyages && p.avant > 0 && p.montant > p.avant).sort((a, b) => b.montant - b.avant - (a.montant - a.avant));
  return {
    revenus, depenses, epargne, reste: revenus - depenses - epargne, postes,
    /** Faux quand le mois précédent n'a rien : comparer à rien n'apprend rien. */
    comparable: avant.size > 0,
    hausse: hausses[0],
    espaces: (['commun', 'A', 'B'] as const).map((espace) => ({ espace, montant: somme(duMois.filter((d) => d.espace === espace), cout) })),
    aRembourser: somme(t.Depenses.filter((d) => d.a_rembourser), cout),
  };
}
