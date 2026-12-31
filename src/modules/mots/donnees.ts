import { etat, moi, trouver } from '../../noyau/magasin';

/** Dans l'ordre où ils ont été écrits : le script ajoute toujours en bas de l'onglet. */
export const motsDe = (depenseId: string) => etat.tables.Mots.filter((m) => m.depense_id === depenseId);
export const motsNonLus = () => etat.tables.Mots.filter((m) => m.auteur !== moi() && !m.vu)
  .flatMap((mot) => { const depense = trouver('Depenses', mot.depense_id); return depense ? [{ mot, depense }] : []; });
