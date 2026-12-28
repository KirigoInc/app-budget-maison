import { depensesDe, parDate, rembourse } from '../../noyau/calculs';
import { ajouterMois, aujourdhui, moisDe } from '../../noyau/dates';
import { delier } from '../../noyau/liens';
import { etat, modifier, nouvelId, poser, retirer, trouver } from '../../noyau/magasin';
import type { Champs, Depense, Espace, Recurrence } from '../../noyau/types';

export const depense = (id: string) => trouver('Depenses', id);
export const depensesDuMois = (mois: string, espace?: Espace) => parDate(depensesDe(etat.tables, mois, espace));
export const duVoyage = (voyageId: string) => parDate(etat.tables.Depenses.filter((d) => d.voyage_id === voyageId));
/** Dépenses avancées pour l'entreprise et pas encore remboursées en totalité. */
export const aRembourser = () => parDate(etat.tables.Depenses.filter((d) => d.a_rembourser && rembourse(etat.tables, d.id) < d.montant));

/** Noms déjà saisis, les plus fréquents d'abord, avec leur dernière catégorie. */
export function nomsFrequents(n = 6) {
  const vus = new Map<string, { nom: string; categorie_id: string; fois: number }>();
  for (const d of parDate(etat.tables.Depenses)) {
    if (d.recurrence_id || d.voyage_id || d.cache_par) continue;
    const cle = d.nom.toLowerCase();
    const vu = vus.get(cle);
    if (vu) vu.fois++;
    else vus.set(cle, { nom: d.nom, categorie_id: d.categorie_id, fois: 1 });
  }
  return [...vus.values()].sort((a, b) => b.fois - a.fois).slice(0, n);
}

/** Modèle mensuel encore actif d'une dépense. */
export function recurrenceActive(d?: Depense): Recurrence | undefined {
  const r = d?.recurrence_id ? trouver('Recurrences', d.recurrence_id) : undefined;
  return r && !r.fin ? r : undefined;
}

export type SaisieDepense = Omit<Champs<'Depenses'>, 'recurrence_id'> & { date: string };
export interface Mensuel { actif: boolean; /** Reporter les changements sur les mois à venir. */ suivants: boolean }

/** Prépare l'enregistrement d'une dépense et de son modèle mensuel. À passer à `modifier`. */
export function preparerDepense(ancienne: Depense | undefined, champs: SaisieDepense, mensuel: Mensuel) {
  const modele = () => {
    const { nom, description, montant, categorie_id, espace, paye_par, part_a, a_rembourser, date } = champs;
    return { nom, description, montant, categorie_id, espace, paye_par, part_a, a_rembourser, jour: Number(date.slice(8)) };
  };
  const active = recurrenceActive(ancienne);
  if (!ancienne) {
    if (!mensuel.actif) return { id: nouvelId(), ops: (id: string) => [poser('Depenses', id, champs)] };
    const rec = nouvelId();
    // Même forme d'id que celle du script, pour que le mois en cours ne soit pas créé deux fois.
    return { id: `rec-${rec}-${moisDe(champs.date)}`, ops: (id: string) => [
      poser('Recurrences', rec, { ...modele(), debut: champs.date, fin: '' }), poser('Depenses', id, { ...champs, recurrence_id: rec }),
    ] };
  }
  return { id: ancienne.id, ops: (id: string) => {
    if (active && !mensuel.actif) return [poser('Recurrences', active.id, { fin: aujourdhui() }), poser('Depenses', id, champs)];
    if (active) return [mensuel.suivants ? poser('Recurrences', active.id, modele()) : null, poser('Depenses', id, champs)];
    if (!mensuel.actif) return [poser('Depenses', id, champs)];
    const rec = nouvelId();
    return [poser('Recurrences', rec, { ...modele(), debut: ajouterMois(moisDe(champs.date), 1) + '-01', fin: '' }), poser('Depenses', id, { ...champs, recurrence_id: rec })];
  } };
}
export function enregistrerDepense(...args: Parameters<typeof preparerDepense>) {
  const p = preparerDepense(...args);
  return modifier(p.ops(p.id));
}
export function supprimerDepense(d: Depense, arreter = false) {
  const active = recurrenceActive(d);
  return modifier([
    arreter && active ? poser('Recurrences', active.id, { fin: aujourdhui() }) : null, ...delier('Depenses', d.id), retirer('Depenses', d.id),
  ]);
}
