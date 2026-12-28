import { somme } from '../../noyau/argent';
import { net } from '../../noyau/calculs';
import { ajouterJours, aujourdhui, dire } from '../../noyau/dates';
import { etat } from '../../noyau/magasin';
import type { Etape, Tables, Voyage, VoyageLigne } from '../../noyau/types';

const parOrdre = <T extends { ordre: number }>(l: T[]) => [...l].sort((a, b) => a.ordre - b.ordre);
export const etapesDe = (t: Tables, voyageId: string) => parOrdre(t.Etapes.filter((e) => e.voyage_id === voyageId));
export const fraisDe = (t: Tables, voyageId: string) => parOrdre(t.Voyage_lignes.filter((l) => l.voyage_id === voyageId && !l.etape_id));
export const lignesDe = (t: Tables, etapeId: string) => parOrdre(t.Voyage_lignes.filter((l) => l.etape_id === etapeId));

const cout = (l: VoyageLigne, jours: number) => (l.montant ?? 0) * (l.mode === 'jour' ? jours : 1);
export const totalEtape = (t: Tables, e: Etape) => somme(lignesDe(t, e.id), (l) => cout(l, e.jours));
/** Un frais général est toujours un montant fixe. */
export const totalFrais = (t: Tables, voyageId: string) => somme(fraisDe(t, voyageId), (l) => l.montant ?? 0);
export const totalPrevu = (t: Tables, voyageId: string) => totalFrais(t, voyageId) + somme(etapesDe(t, voyageId), (e) => totalEtape(t, e));
export const totalReel = (t: Tables, voyageId: string) => somme(t.Depenses.filter((d) => d.voyage_id === voyageId), (d) => net(t, d));

export const joursDe = (t: Tables, voyageId: string) => somme(etapesDe(t, voyageId), (e) => e.jours);
export const finDe = (t: Tables, v: Voyage) => ajouterJours(v.depart, Math.max(1, joursDe(t, v.id)) - 1);
export type EtatVoyage = 'venir' | 'cours' | 'fini';
export const etatDe = (t: Tables, v: Voyage, auj = aujourdhui()): EtatVoyage => (v.depart > auj ? 'venir' : finDe(t, v) < auj ? 'fini' : 'cours');

/** À venir : le plus proche d'abord. Passés : le plus récent d'abord. */
export function voyagesPar(t: Tables, sorte: EtatVoyage, auj = aujourdhui()) {
  const l = t.Voyages.filter((v) => etatDe(t, v, auj) === sorte).sort((a, b) => a.depart.localeCompare(b.depart));
  return sorte === 'fini' ? l.reverse() : l;
}
export const voyageLe = (t: Tables, jour: string) => t.Voyages.find((v) => v.depart <= jour && jour <= finDe(t, v))?.id ?? '';
export const nomVoyage = (v: Voyage) => v.nom || 'Sans nom';
export const voyage = (id: string) => etat.tables.Voyages.find((v) => v.id === id);

export function periode(t: Tables, v: Voyage) {
  const fin = finDe(t, v);
  const complet = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  if (fin === v.depart) return dire(fin, complet);
  const debut = v.depart.slice(0, 7) === fin.slice(0, 7) ? (v.depart.endsWith('-01') ? '1er' : String(Number(v.depart.slice(8))))
    : dire(v.depart, v.depart.slice(0, 4) === fin.slice(0, 4) ? { day: 'numeric', month: 'long' } : complet);
  return `${debut} au ${dire(fin, complet)}`;
}
/** Ordre proposé dans le formulaire de dépense : en cours, à venir, puis passés. */
export const voyagesProposes = (t: Tables) => (['cours', 'venir', 'fini'] as const).flatMap((s) => voyagesPar(t, s));

/** Mois pour épargner, jusqu'au départ. */
export function moisAvant(depart: string, auj = aujourdhui()) {
  const n = (Number(depart.slice(0, 4)) - Number(auj.slice(0, 4))) * 12 + Number(depart.slice(5, 7)) - Number(auj.slice(5, 7));
  return Math.max(1, n);
}
/** Arrondi à l'euro supérieur, pour atteindre la cible. */
export const mensualite = (total: number, mois: number) => Math.ceil(total / mois / 2 / 100) * 100;
