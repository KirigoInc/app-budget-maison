import { URL_API } from '../config';

export type CodeErreur = 'NON_CONNECTE' | 'NON_AUTORISE' | 'INVALIDE' | 'OCCUPE' | 'VERSION' | 'INTERNE' | 'RESEAU' | 'REPONSE';
export class ErreurApi extends Error {
  constructor(readonly code: CodeErreur, message: string) { super(message); }
}

/**
 * Le corps part en text/plain : un type JSON déclencherait une requête CORS préalable,
 * à laquelle Apps Script ne répond pas. Le script répond toujours en 200.
 */
export async function appeler<T>(action: string, donnees: object = {}): Promise<T> {
  let texte: string;
  try {
    const r = await fetch(URL_API, {
      method: 'POST', redirect: 'follow', credentials: 'omit', signal: AbortSignal.timeout(45000),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...donnees }),
    });
    texte = await r.text();
  } catch {
    throw new ErreurApi('RESEAU', 'Pas de connexion. Réessaie quand le réseau revient.');
  }
  let reponse: { ok: boolean; erreur?: { code: CodeErreur; message: string } };
  try { reponse = JSON.parse(texte); } catch {
    throw new ErreurApi('REPONSE', 'Le script Google ne répond pas comme prévu. Il est peut-être mal déployé, ou son quota du jour est atteint.');
  }
  if (!reponse.ok) throw new ErreurApi(reponse.erreur?.code ?? 'INTERNE', reponse.erreur?.message ?? 'Erreur inconnue.');
  return reponse as T;
}
