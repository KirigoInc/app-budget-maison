import { useEffect, useReducer } from 'preact/hooks';
import { VERSION_SCHEMA } from '../config';
import { appeler, ErreurApi } from './api';
import { completer, rejouer } from './rejeu';
import * as stockage from './stockage';
import type { Copie, Session } from './stockage';
import { CHAMPS_V2, tablesVides, type Champs, type Ligne, type NomTable, type Operation, type Personne, type Tables } from './types';

export type EtatSync = 'a_jour' | 'envoi' | 'hors_ligne' | 'erreur';
export interface Message { texte: string; annuler?: () => void; urgent?: boolean }

/** L'état affiché = dernière copie reçue du script + modifications locales rejouées par-dessus. */
export const etat = {
  pret: false,
  session: null as Session | null,
  /** Vrai dès qu'une première copie est arrivée du script. */
  charge: false,
  tables: tablesVides(),
  file: [] as Operation[],
  sync: 'envoi' as EtatSync,
  erreur: '',
  alertes: [] as string[],
  /** Version du script, telle qu'il l'annonce. Un script d'avant cette annonce vaut 1. */
  script: 1,
  message: null as Message | null,
};
let copie: Copie = { tables: tablesVides(), empreinte: '', alertes: [] };

const abonnes = new Set<() => void>();
export const prevenir = () => abonnes.forEach((f) => f());
export function useEtat() {
  const [, forcer] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const f = () => forcer(undefined);
    abonnes.add(f);
    // L'état a pu changer entre le rendu et l'abonnement.
    f();
    return () => { abonnes.delete(f); };
  }, []);
  return etat;
}
const recalculer = () => { etat.tables = rejouer(copie.tables, etat.file); };

/** Vrai quand le script collé dans le classeur connaît les fonctions du lot 2. */
export const complet = () => etat.script >= 2;
export const moi = (): Personne => etat.session?.personne ?? 'A';
export const autre = (p: Personne = moi()): Personne => (p === 'A' ? 'B' : 'A');
export const nomDe = (p: Personne) => etat.tables.Reglages.find((r) => r.cle === 'nom_' + p.toLowerCase())?.valeur || 'Personne ' + p;
export const trouver = <T extends NomTable>(table: T, id: string) => (etat.tables[table] as Ligne<T>[]).find((l) => l.id === id);

// --- Messages -------------------------------------------------------------

let minuterie: ReturnType<typeof setTimeout> | undefined;
export function annoncer(texte: string, annuler?: () => void, urgent = false) {
  clearTimeout(minuterie);
  etat.message = { texte, annuler, urgent };
  minuterie = setTimeout(fermerMessage, urgent ? 12000 : 7000);
  prevenir();
}
export function fermerMessage() {
  clearTimeout(minuterie);
  etat.message = null;
  prevenir();
}

// --- Modifications --------------------------------------------------------

export const nouvelId = () => crypto.randomUUID();
type Brouillon = Omit<Operation, 'opId' | 'groupe'>;

/** Prépare une création ou une modification. Seuls les champs qui changent partent au script. */
export function poser<T extends NomTable>(table: T, id: string, champs: Champs<T>): Brouillon | null {
  const actuel = trouver(table, id) as unknown as Record<string, unknown> | undefined;
  if (!actuel) return { table, id, champs };
  const nouveaux = champs as Record<string, unknown>;
  const cles = Object.keys(nouveaux).filter((c) => nouveaux[c] !== actuel[c]);
  // Montant et partage forment un bloc, sinon deux modifications croisées donneraient une part absurde.
  if (cles.some((c) => BLOC.includes(c)) && 'part_a' in actuel) BLOC.forEach((c) => { if (!cles.includes(c)) cles.push(c); });
  if (!cles.length) return null;
  const extrait = (source: Record<string, unknown>, repli?: Record<string, unknown>) =>
    Object.fromEntries(cles.map((c) => [c, c in source ? source[c] : repli?.[c]]));
  return { table, id, champs: extrait(nouveaux, actuel), base: extrait(actuel) };
}
const BLOC = ['montant', 'espace', 'paye_par', 'part_a'];
export const retirer = (table: NomTable, id: string): Brouillon => ({ table, id, supprimer: true });

/** Modification qui défait un ensemble de modifications, dans l'ordre inverse. */
function inverser(ops: Brouillon[], avant: Tables): Brouillon[] {
  let t = avant;
  return ops.map((op) => {
    const ancienne = (t[op.table] as unknown as Record<string, unknown>[]).find((l) => l.id === op.id);
    t = rejouer(t, [{ ...op, opId: '' }]);
    if (!ancienne) return retirer(op.table, op.id);
    if (!op.supprimer) return { table: op.table, id: op.id, champs: op.base ?? {} };
    const { id: _i, rev: _r, modifie_par: _m, ...champs } = ancienne;
    return { table: op.table, id: op.id, champs, restaurer: true as const };
  }).reverse();
}

/** Retire ce qu'un ancien script refuserait. Les écrans concernés sont masqués : rien de saisi n'est perdu. */
function adapter(b: Brouillon): Brouillon {
  const inconnus = complet() ? undefined : CHAMPS_V2[b.table];
  if (!inconnus) return b;
  const sans = (o?: Record<string, unknown>) => o && Object.fromEntries(Object.entries(o).filter(([c]) => !inconnus.includes(c)));
  return { ...b, ...(b.champs && { champs: sans(b.champs) }), ...(b.base && { base: sans(b.base) }) };
}

/**
 * Enregistre des modifications liées : elles seront acceptées ou refusées ensemble.
 * Renvoie la fonction qui les annule.
 */
export function modifier(brouillons: (Brouillon | null)[]): () => void {
  const utiles = brouillons.filter((b) => b !== null).map(adapter);
  if (!utiles.length) return () => undefined;
  const inverse = inverser(utiles, etat.tables);
  const groupe = utiles.length > 1 ? nouvelId() : undefined;
  const ops: Operation[] = utiles.map((b) => ({ ...b, opId: nouvelId(), ...(groupe && { groupe }) }));
  etat.file = [...etat.file, ...ops];
  recalculer();
  prevenir();
  ecritures = ecritures.then(() => stockage.ajouterALaFile(ops)).catch(() => {
    annoncer('Ce téléphone n’arrive plus à enregistrer. Garde l’appli ouverte jusqu’à « À jour ».', undefined, true);
  });
  void synchroniser();
  return () => { modifier(inverse); };
}
let ecritures: Promise<unknown> = Promise.resolve();

// --- Synchronisation ------------------------------------------------------

interface Resultat { opId: string; etat: 'ok' | 'deja' | 'refuse' | 'supprime'; message?: string; conflit?: { champs: string[]; par: Personne } }
interface ReponseSync {
  version?: number;
  personne: Personne; empreinte: string; inchange?: true; resultats: Resultat[]; alertes?: string[];
  donnees?: Partial<Record<NomTable, object[]>>;
}
const TAILLE_LOT = 100;
let enCours = false;
let encore = false;
let echecs = 0;
let reprise: ReturnType<typeof setTimeout> | undefined;

/** Prend les premières modifications, sans couper un groupe en deux. */
export function prochainLot(file: readonly Operation[], taille = TAILLE_LOT) {
  let n = Math.min(taille, file.length);
  while (n < file.length && file[n]!.groupe && file[n]!.groupe === file[n - 1]!.groupe) n++;
  return file.slice(0, n);
}

export async function synchroniser(): Promise<void> {
  if (!etat.session) return;
  if (enCours) { encore = true; return; }
  enCours = true;
  clearTimeout(reprise);
  const session = etat.session;
  try {
    do {
      encore = false;
      await ecritures;
      const lot = prochainLot(etat.file);
      if (lot.length || etat.sync !== 'a_jour') { etat.sync = 'envoi'; prevenir(); }
      const r = await appeler<ReponseSync>('sync', {
        session: session.jeton, schema: VERSION_SCHEMA, empreinte: copie.empreinte, operations: lot,
      });
      // Déconnexion pendant l'appel : cette réponse ne concerne plus personne.
      if (etat.session !== session) return;
      if (r.donnees) copie = { tables: completer(r.donnees), empreinte: r.empreinte, alertes: r.alertes ?? [], script: r.version ?? 1 };
      const recus = new Set(r.resultats.map((x) => x.opId));
      await stockage.confirmer(recus, r.donnees ? copie : undefined);
      etat.file = etat.file.filter((op) => !recus.has(op.opId));
      etat.alertes = copie.alertes;
      etat.script = copie.script ?? 1;
      etat.charge = true;
      etat.erreur = '';
      echecs = 0;
      recalculer();
      signaler(r.resultats);
      if (etat.file.length && recus.size) encore = true;
    } while (encore);
    etat.sync = 'a_jour';
  } catch (e) {
    if (etat.session !== session) return;
    const err = e instanceof ErreurApi ? e : new ErreurApi('INTERNE', 'Une erreur est survenue sur ce téléphone.');
    if (err.code === 'NON_CONNECTE') {
      // Les données et la file restent en place : elles repartiront après la reconnexion.
      etat.session = null;
      await stockage.ecrire('session', null);
      etat.erreur = err.message;
    } else {
      etat.sync = err.code === 'RESEAU' ? 'hors_ligne' : 'erreur';
      etat.erreur = err.message;
      echecs++;
      reprise = setTimeout(() => void synchroniser(), Math.min(300, 3 * 2 ** echecs) * 1000);
    }
  } finally {
    enCours = false;
    prevenir();
    // Une modification est arrivée pendant un échec : la reprise programmée s'en charge.
    if (encore && etat.sync === 'a_jour') void synchroniser();
  }
}

function signaler(resultats: Resultat[]) {
  const refus = resultats.find((r) => r.etat === 'refuse');
  if (refus) return annoncer('Modification refusée : ' + (refus.message ?? 'raison inconnue'), undefined, true);
  if (resultats.some((r) => r.etat === 'supprime')) return annoncer(nomDe(autre()) + ' avait supprimé cet élément.', undefined, true);
  const conflit = resultats.find((r) => r.conflit);
  if (conflit) annoncer('Modifié aussi par ' + nomDe(conflit.conflit!.par) + '. Ta version est gardée.', undefined, true);
}

// --- Démarrage et session -------------------------------------------------

export async function demarrer() {
  const [session, sauvee, file] = await Promise.all([
    stockage.lire<Session | null>('session'), stockage.lire<Copie>('copie'), stockage.lireFile(),
  ]);
  if (sauvee) {
    // Une copie écrite par une version précédente de l'appli n'a pas les tables ajoutées depuis.
    copie = { ...sauvee, tables: completer(sauvee.tables) };
    Object.assign(etat, { charge: true, alertes: sauvee.alertes, script: sauvee.script ?? 1 });
  }
  etat.session = session ?? null;
  etat.file = file;
  recalculer();
  etat.pret = true;
  prevenir();
  const siVisible = () => { if (document.visibilityState === 'visible') void synchroniser(); };
  document.addEventListener('visibilitychange', siVisible);
  addEventListener('online', siVisible);
  addEventListener('pageshow', (e) => { if (e.persisted) siVisible(); });
  setInterval(siVisible, 60000);
  void synchroniser();
}

export async function ouvrirSession(session: Session) {
  const titulaire = await stockage.lire<Personne>('titulaire');
  // Un autre compte sur ce téléphone : ne jamais envoyer sous son nom, ni lui montrer, ce qui appartient au précédent.
  if (titulaire && titulaire !== session.personne) await viderLocal();
  await stockage.ecrire('titulaire', session.personne);
  await stockage.ecrire('session', session);
  stockage.proteger();
  etat.session = session;
  etat.erreur = '';
  etat.sync = 'envoi';
  recalculer();
  prevenir();
  void synchroniser();
}

async function viderLocal() {
  await stockage.toutEffacer();
  copie = { tables: tablesVides(), empreinte: '', alertes: [] };
  Object.assign(etat, { file: [], charge: false, alertes: [], script: 1, message: null });
  recalculer();
}

export async function seDeconnecter() {
  const jeton = etat.session?.jeton;
  etat.session = null;
  await ecritures;
  await viderLocal();
  prevenir();
  if (jeton) await appeler('deconnexion', { session: jeton }).catch(() => undefined);
}
