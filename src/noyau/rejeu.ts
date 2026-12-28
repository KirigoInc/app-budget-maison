import { GABARITS, type NomTable, type Operation, type Tables } from './types';

type LigneLibre = Record<string, unknown> & { id: string; rev: number };

/** Complète les données reçues du script avec les valeurs vides qu'il a omises. */
export function completer(donnees: Partial<Record<NomTable, object[]>>): Tables {
  return Object.fromEntries(Object.entries(GABARITS).map(([nom, gabarit]) => [
    nom, (donnees[nom as NomTable] ?? []).map((l) => ({ ...gabarit, ...l })),
  ])) as unknown as Tables;
}

/** Applique des modifications locales par-dessus les données du script, sans toucher aux originaux. */
export function rejouer(base: Tables, operations: readonly Operation[]): Tables {
  if (!operations.length) return base;
  const tables = { ...base } as unknown as Record<NomTable, LigneLibre[]>;
  const copiees = new Set<NomTable>();
  for (const op of operations) {
    if (!copiees.has(op.table)) { tables[op.table] = [...tables[op.table]]; copiees.add(op.table); }
    const liste = tables[op.table];
    const i = liste.findIndex((l) => l.id === op.id);
    if (op.supprimer) { if (i >= 0) liste.splice(i, 1); continue; }
    const ancienne = liste[i];
    if (ancienne) liste[i] = { ...ancienne, ...op.champs };
    else liste.push({ ...GABARITS[op.table], id: op.id, rev: 0, ...op.champs });
  }
  return tables as unknown as Tables;
}
