import { somme } from '../../noyau/argent';
import { mouvementsDe } from '../../noyau/calculs';
import { modifier, poser, trouver } from '../../noyau/magasin';
import type { Personne, Tables } from '../../noyau/types';

/**
 * Rangé dans les réglages, sans colonne de plus : « jour;écart en centimes ».
 * L'écart est ce qu'il faut ajouter aux mouvements notés depuis ce jour, ce jour compris, pour retrouver le solde de la banque.
 * Une dépense oubliée d'avant ce jour est déjà dans le solde recopié : la noter plus tard ne le change pas.
 */
export interface Repere { depuis: string; ecart: number }
export function lireRepere(valeur: string | undefined): Repere | null {
  const m = /^(\d{4}-\d{2}-\d{2});(-?\d{1,12})$/.exec(valeur ?? '');
  return m ? { depuis: m[1]!, ecart: Number(m[2]) } : null;
}
const cle = (p: Personne) => 'compte_' + p.toLowerCase();
export const repereDe = (p: Personne) => lireRepere(trouver('Reglages', cle(p))?.valeur);
export const soldeCompte = (t: Tables, p: Personne, r: Repere, auj: string) => r.ecart + somme(mouvementsDe(t, p, r.depuis, auj), (m) => m.montant);
export const repereDepuis = (t: Tables, p: Personne, solde: number, auj: string): Repere => ({ depuis: auj, ecart: solde - somme(mouvementsDe(t, p, auj, auj), (m) => m.montant) });
/** Sans repère, le compte n'est plus suivi. */
export const enregistrerRepere = (p: Personne, r: Repere | null) =>
  modifier([poser('Reglages', cle(p), { ...(trouver('Reglages', cle(p)) ? {} : { cle: cle(p) }), valeur: r ? `${r.depuis};${r.ecart}` : '' })]);
