import { lireMontant, montantSaisi } from '../../noyau/argent';
import { moitie } from '../../noyau/calculs';

/** Partage d'une dépense commune, tel qu'il est réglé dans le formulaire. */
export interface Reglage {
  ajuste: boolean;
  mode: 'pct' | 'eur';
  /** Rapport choisi ou hérité. Il est conservé quand le montant change. */
  rapport: number | null;
  /** Ce que la personne a tapé, en % ou en euros selon le mode. */
  saisie: string;
  /** Partage par défaut choisi dans les réglages, quand ce n'est pas moitié-moitié. */
  defaut?: boolean;
}
export const RAPPORTS: [number, string][] = [[1 / 4, '1/4 – 3/4'], [1 / 3, '1/3 – 2/3'], [2 / 3, '2/3 – 1/3'], [3 / 4, '3/4 – 1/4']];
export const MOITIE: Reglage = { ajuste: false, mode: 'pct', rapport: null, saisie: '50' };

/** Part de A en centimes, ou null si la saisie est illisible ou dépasse le total. */
export function partA(montant: number, r: Reglage): number | null {
  if (!r.ajuste) return moitie(montant);
  if (r.rapport !== null) return Math.round(montant * r.rapport);
  // En %, deux décimales suffisent : lireMontant rend des centièmes de pour cent.
  const valeur = lireMontant(r.saisie || '0');
  if (valeur === null) return null;
  const part = r.mode === 'pct' ? (valeur > 10000 ? null : Math.round((montant * valeur) / 10000)) : valeur;
  return part === null || part > montant ? null : part;
}
export const enPourcent = (rapport: number) => String(Math.round(rapport * 1000) / 10).replace('.', ',');

/** Texte à afficher dans le champ libre. */
export function saisieAffichee(montant: number, r: Reglage) {
  if (r.rapport === null) return r.saisie;
  return r.mode === 'pct' ? enPourcent(r.rapport) : montantSaisi(Math.round(montant * r.rapport)) || '0';
}
export function changerMode(montant: number, r: Reglage, mode: Reglage['mode']): Reglage {
  if (mode === r.mode) return r;
  const part = partA(montant, r);
  if (r.rapport !== null || part === null) return { ...r, mode };
  return { ...r, mode, saisie: mode === 'eur' ? montantSaisi(part) || '0' : montant ? enPourcent(part / montant) : '50' };
}
/** Part de A en %, telle que notée dans les réglages. Une valeur absente ou illisible vaut moitié-moitié. */
export function lirePart(valeur: string | undefined): number {
  const c = lireMontant(valeur ?? '');
  return c === null || c > 10000 ? 50 : c / 100;
}
export const reglageDefaut = (pct: number): Reglage => (pct === 50 ? MOITIE : { ajuste: true, mode: 'pct', rapport: pct / 100, saisie: '', defaut: true });
/** Retrouve le réglage d'une dépense existante. */
export const reglageDe = (montant: number, part: number, pct = 50): Reglage =>
  part === moitie(montant) ? MOITIE : part === partA(montant, reglageDefaut(pct)) ? reglageDefaut(pct) : { ajuste: true, mode: 'eur', rapport: montant ? part / montant : 0.5, saisie: '' };
