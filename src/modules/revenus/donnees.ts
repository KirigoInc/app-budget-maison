import { parDate } from '../../noyau/calculs';
import { ajouterMois, aujourdhui, moisDe } from '../../noyau/dates';
import { etat, modifier, nouvelId, poser, retirer, trouver } from '../../noyau/magasin';
import type { Champs, Personne, Revenu, RevenuFixe } from '../../noyau/types';

export const revenusDuMois = (p: Personne, mois: string) => parDate(etat.tables.Revenus.filter((r) => r.personne === p && moisDe(r.date) === mois));
export const revenusFixes = () => etat.tables.Revenus_fixes.filter((r) => !r.fin).sort((a, b) => a.personne.localeCompare(b.personne) || a.jour - b.jour);
/** Modèle mensuel encore actif d'un revenu. */
export function fixeActif(r?: Revenu): RevenuFixe | undefined {
  const f = r?.fixe_id ? trouver('Revenus_fixes', r.fixe_id) : undefined;
  return f && !f.fin ? f : undefined;
}

export type SaisieRevenu = Omit<Champs<'Revenus'>, 'fixe_id'> & { date: string; type: Revenu['type'] };

/** Enregistre un revenu, et le modèle qui le répète chaque mois. */
export function enregistrerRevenu(ancien: Revenu | undefined, champs: SaisieRevenu, mensuel: { actif: boolean; suivants: boolean }) {
  const actif = fixeActif(ancien);
  const { nom, personne, montant, type, date } = champs;
  // Un remboursement de l'entreprise ne revient pas tous les mois.
  const repete = mensuel.actif && type !== 'entreprise';
  const modele = { nom, personne, montant, type: type === 'entreprise' ? 'autre' : type, jour: Number(date.slice(8)) } as const;
  if (actif) return modifier([!repete ? poser('Revenus_fixes', actif.id, { fin: aujourdhui() }) : mensuel.suivants ? poser('Revenus_fixes', actif.id, modele) : null, poser('Revenus', ancien!.id, champs)]);
  if (!repete) return modifier([poser('Revenus', ancien?.id ?? nouvelId(), champs)]);
  const fixe = nouvelId();
  // Même forme d'id que celle du script, pour que le mois ne soit pas créé deux fois. Un revenu déjà noté garde le sien : le modèle commence le mois suivant.
  if (!ancien) return modifier([poser('Revenus_fixes', fixe, { ...modele, debut: date, fin: '' }), poser('Revenus', `rev-${fixe}-${moisDe(date)}`, { ...champs, fixe_id: fixe })]);
  return modifier([poser('Revenus_fixes', fixe, { ...modele, debut: suivant(date), fin: '' }), poser('Revenus', ancien.id, { ...champs, fixe_id: fixe })]);
}
/** Premier jour du mois qui suit. */
const suivant = (date: string) => ajouterMois(moisDe(date), 1) + '-01';

export const supprimerRevenu = (r: Revenu, arreter: boolean) =>
  modifier([arreter ? poser('Revenus_fixes', r.fixe_id, { fin: aujourdhui() }) : null, retirer('Revenus', r.id)]);
