import { etat, poser } from './magasin';
import type { Champs, NomTable } from './types';

/** Qui pointe vers quoi : à la suppression, ces liens facultatifs sont vidés et l'élément relié est conservé. */
const LIENS: Partial<Record<NomTable, [NomTable, string][]>> = {
  Depenses: [['Revenus', 'depense_id'], ['Projet_lignes', 'depense_id']],
  Voyages: [['Depenses', 'voyage_id'], ['Epargne', 'voyage_id']],
  Epargne: [['Depenses', 'epargne_id']],
};
export const delier = (table: NomTable, id: string) => (LIENS[table] ?? []).flatMap(([autre, champ]) =>
  (etat.tables[autre] as unknown as Record<string, unknown>[]).filter((l) => l[champ] === id)
    .map((l) => poser(autre, l.id as string, { [champ]: '' } as Champs)));
