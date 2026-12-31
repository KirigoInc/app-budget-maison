import { contenu } from '../../noyau/calculs';
import { complet, etat, modifier, nomDe, nouvelId, poser } from '../../noyau/magasin';
import type { Epargne, Espace, Personne } from '../../noyau/types';

export const epargne = (id: string) => etat.tables.Epargne.find((e) => e.id === id);
export const epargneDuVoyage = (voyageId: string) => etat.tables.Epargne.find((e) => e.voyage_id === voyageId);
export const versementsDe = (id: string) => etat.tables.Versements.filter((v) => v.epargne_id === id);
export const totalEpargne = (id: string) => contenu(etat.tables, id);
export function epargnerPour(voyage_id: string, nom: string, cible: number, mensuel: number) {
  const id = nouvelId();
  return { id, annuler: modifier([poser('Epargne', id, { nom: nom.slice(0, 60), cible, voyage_id, mensuel })]) };
}

/** Le compte épargne de chacun existe toujours à l'écran. Il n'est créé dans le fichier qu'au premier transfert, avec un id fixe pour rester unique. */
const PREFIXE_COMPTE = 'compte-';
export const estCompte = (id: string) => id === PREFIXE_COMPTE + 'A' || id === PREFIXE_COMPTE + 'B';
export const compteDe = (p: Personne): Epargne => epargne(PREFIXE_COMPTE + p)
  ?? { id: PREFIXE_COMPTE + p, rev: 0, nom: 'Compte épargne', cible: null, voyage_id: '', mensuel: null, personne: p };
export const ouvrirEpargne = (id: string) => epargne(id) ?? (complet() && estCompte(id) ? compteDe(id.slice(-1) as Personne) : undefined);
/** À placer avant toute modification qui s'appuie sur ce projet. */
export const creerSiBesoin = (e: Epargne) => (epargne(e.id) ? null : poser('Epargne', e.id, { nom: e.nom, personne: e.personne }));
export const nomEpargne = (e: Epargne) => (e.personne ? `${e.nom} de ${nomDe(e.personne)}` : e.nom);

/** Épargnes qui peuvent payer une dépense : la commune, et celles des personnes concernées. */
export const epargnesPour = (espace: Espace, choisie = '') => etat.tables.Epargne
  .filter((e) => (!e.personne || espace === 'commun' || e.personne === espace) && (e.id === choisie || totalEpargne(e.id) > 0));
