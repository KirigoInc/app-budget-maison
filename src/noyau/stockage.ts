import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Operation, Personne, Tables } from './types';

export interface Session { jeton: string; personne: Personne }
export interface Copie { tables: Tables; empreinte: string; alertes: string[]; script?: number }

interface Schema extends DBSchema {
  divers: { key: string; value: unknown };
  /** File durable : une modification n'en sort qu'une fois confirmée par le script. */
  file: { key: number; value: Operation };
}

let base: Promise<IDBPDatabase<Schema>> | undefined;
const ouvrir = () => (base ??= openDB<Schema>('budget', 1, {
  upgrade(db) {
    db.createObjectStore('divers');
    db.createObjectStore('file', { autoIncrement: true });
  },
}));

export const lire = async <T,>(cle: string) => (await (await ouvrir()).get('divers', cle)) as T | undefined;
export const ecrire = async (cle: string, valeur: unknown) => { await (await ouvrir()).put('divers', valeur, cle); };

export const lireFile = async () => (await ouvrir()).getAll('file');
export async function ajouterALaFile(ops: Operation[]) {
  const t = (await ouvrir()).transaction('file', 'readwrite');
  await Promise.all([...ops.map((op) => t.store.add(op)), t.done]);
}
/** Retire les modifications confirmées et range la copie des données dans la même transaction. */
export async function confirmer(opIds: Set<string>, copie?: Copie) {
  const t = (await ouvrir()).transaction(['file', 'divers'], 'readwrite');
  if (copie) void t.objectStore('divers').put(copie, 'copie');
  for (let c = await t.objectStore('file').openCursor(); c; c = await c.continue()) {
    if (opIds.has(c.value.opId)) await c.delete();
  }
  await t.done;
}
export async function toutEffacer() {
  const t = (await ouvrir()).transaction(['file', 'divers'], 'readwrite');
  await Promise.all([t.objectStore('file').clear(), t.objectStore('divers').clear(), t.done]);
}
/** Demande au navigateur de ne pas effacer ces données quand la place manque. */
export const proteger = () => { void navigator.storage?.persist?.().catch(() => undefined); };
