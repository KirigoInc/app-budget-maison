import { somme } from '../../noyau/argent';
import { etat, modifier, nouvelId, poser } from '../../noyau/magasin';

export const epargne = (id: string) => etat.tables.Epargne.find((e) => e.id === id);
export const epargneDuVoyage = (voyageId: string) => etat.tables.Epargne.find((e) => e.voyage_id === voyageId);
export const versementsDe = (id: string) => etat.tables.Versements.filter((v) => v.epargne_id === id);
export const totalEpargne = (id: string) => somme(versementsDe(id), (v) => v.montant);
export function epargnerPour(voyage_id: string, nom: string, cible: number, mensuel: number) {
  const id = nouvelId();
  return { id, annuler: modifier([poser('Epargne', id, { nom: nom.slice(0, 60), cible, voyage_id, mensuel })]) };
}
