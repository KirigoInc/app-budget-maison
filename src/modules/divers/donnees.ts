import { net, parDate } from '../../noyau/calculs';
import { aujourdhui } from '../../noyau/dates';
import { etat, modifier, moi, nouvelId, poser, retirer } from '../../noyau/magasin';
import type { Depense, Espace, EtatLigne, Personne, Projet, ProjetLigne, Tables } from '../../noyau/types';
import { categoriesActives } from '../budgets';
import { depense, partDefaut } from '../depenses/donnees';
import { partA, reglageDefaut } from '../depenses/partage';

export const projet = (id: string) => etat.tables.Projets.find((p) => p.id === id);
export const lignesDuProjet = (id: string) => etat.tables.Projet_lignes.filter((l) => l.projet_id === id);
/** Si l'autre supprime un projet, les surprises qu'il ne voyait pas restent chez la personne qui les cache. */
export const lignesOrphelines = () => etat.tables.Projet_lignes.filter((l) => !projet(l.projet_id));
export const ligneDeDepense = (depenseId: string) => etat.tables.Projet_lignes.find((l) => l.depense_id === depenseId);

/** Prix réellement payé : celui de la dépense reliée, sinon celui noté à part. */
export function prixPaye(t: Tables, l: ProjetLigne) {
  const d = l.depense_id ? t.Depenses.find((x) => x.id === l.depense_id) : undefined;
  return d ? net(t, d) : (l.prix_hors_depenses ?? 0);
}
/** Dépenses déjà saisies qu'on peut rattacher à un achat. */
export function depensesLibres(modele: Projet['modele'], n = 15) {
  const prises = new Set(etat.tables.Projet_lignes.map((l) => l.depense_id));
  const libres = parDate(etat.tables.Depenses).filter((d) => !prises.has(d.id) && !d.voyage_id && !d.recurrence_id);
  const dabord = modele === 'cadeaux' ? libres.filter((d) => d.categorie_id === 'cadeaux') : [];
  return [...new Set([...dabord, ...libres])].slice(0, n);
}

export interface Saisie {
  pour_qui: string; quoi: string; prevu: number | null; etat: EtatLigne;
  prix: number; cache: boolean;
  /** Dépense à créer, à relier (son id), ou aucune. */
  lien: 'nouvelle' | 'aucune' | (string & {});
  espace: Espace;
}

/** Vérifie qu'un achat peut être caché. Une dépense commune trahirait la surprise par le solde. */
export function empechement(s: Saisie, d: Depense | undefined, p: Personne): string {
  if (!s.cache || s.etat === 'offert' || !d) return '';
  if (d.espace === 'commun') return 'Une dépense commune ne peut pas être cachée. Passe-la d’abord en dépense perso.';
  if (d.espace !== p) return 'Cette dépense est dans l’espace de l’autre : elle ne peut pas être cachée.';
  if (d.a_rembourser || d.recurrence_id) return 'Une dépense mensuelle ou remboursée par l’entreprise ne peut pas être cachée.';
  if (d.epargne_id) return 'Une dépense payée avec l’épargne ne peut pas être cachée.';
  return '';
}

/** Enregistre une ligne, et dans le même groupe la dépense créée ou reliée. */
export function enregistrerLigne(p: { id: string; modele: Projet['modele']; nom: string }, ancienne: ProjetLigne | undefined, s: Saisie) {
  const cache_par: Personne | '' = s.cache && s.etat !== 'offert' ? moi() : '';
  const achete = s.etat !== 'a_faire';
  const reliee = depense(ancienne?.depense_id || (achete ? s.lien : ''));
  let depense_id = reliee?.id ?? '';
  const ops = [];
  if (reliee) {
    // Le nouveau prix garde le partage de la dépense.
    const montant = achete && s.prix ? s.prix : reliee.montant;
    const part_a = reliee.espace === 'commun' ? Math.round(((reliee.part_a ?? 0) * montant) / reliee.montant) : 0;
    ops.push(poser('Depenses', reliee.id, { montant, part_a, cache_par }));
  } else if (achete && s.prix && s.lien === 'nouvelle') {
    depense_id = nouvelId();
    const cadeau = p.modele === 'cadeaux';
    const cats = categoriesActives();
    const espace = cache_par || s.espace;
    ops.push(poser('Depenses', depense_id, {
      date: aujourdhui(), nom: (cadeau ? 'Cadeau pour ' + s.pour_qui : s.quoi).slice(0, 60), description: cadeau ? s.quoi : p.nom,
      categorie_id: (cats.find((c) => c.id === (cadeau ? 'cadeaux' : 'divers')) ?? cats[0])?.id ?? '',
      montant: s.prix, espace, paye_par: espace === 'commun' ? moi() : espace, part_a: espace === 'commun' ? partA(s.prix, reglageDefaut(partDefaut())) : 0, cache_par,
    }));
  }
  ops.push(poser('Projet_lignes', ancienne?.id ?? nouvelId(), {
    ...(!ancienne && { projet_id: p.id }), pour_qui: s.pour_qui, quoi: s.quoi, prevu: s.prevu, etat: s.etat,
    prix_hors_depenses: achete && !depense_id && s.prix ? s.prix : null, depense_id, cache_par,
  }));
  return modifier(ops);
}
export const supprimerProjet = (id: string) => modifier([...lignesDuProjet(id).map((l) => retirer('Projet_lignes', l.id)), retirer('Projets', id)]);
