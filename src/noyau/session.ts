import { adresseAppli, CLIENT_ID } from '../config';
import { appeler } from './api';
import type { Session } from './stockage';
import type { Personne } from './types';

/**
 * Connexion par redirection de page entière (OpenID Connect, response_type=id_token).
 * Google renvoie le jeton après le « # » de l'adresse, qui n'est jamais envoyé à un serveur.
 * Pas de fenêtre surgissante : elles sont peu fiables dans une appli de l'écran d'accueil iPhone.
 */
const CLE = 'connexion-en-cours';
const aleatoire = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (o) => o.toString(16).padStart(2, '0')).join('');

export function partirChezGoogle() {
  const attente = { nonce: aleatoire(), state: aleatoire(), le: Date.now() };
  localStorage.setItem(CLE, JSON.stringify(attente));
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: adresseAppli(), response_type: 'id_token', response_mode: 'fragment',
    scope: 'openid email profile', nonce: attente.nonce, state: attente.state, prompt: 'select_account',
  }).toString();
  location.assign(u);
}

export type Retour = { idToken: string; nonce: string } | { erreur: string };

/** Lit le retour de Google dans l'adresse, puis l'en efface aussitôt. */
export function lireRetour(): Retour | null {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('id_token') && !p.has('error')) return null;
  history.replaceState(null, '', location.pathname);
  const brut = localStorage.getItem(CLE);
  localStorage.removeItem(CLE);
  if (p.has('error')) return { erreur: p.get('error') === 'access_denied' ? 'Connexion annulée.' : 'Google a refusé la connexion. Recommence.' };
  const attente = brut ? (JSON.parse(brut) as { nonce: string; state: string; le: number }) : null;
  if (!attente || attente.state !== p.get('state') || Date.now() - attente.le > 15 * 60 * 1000) {
    return { erreur: 'Cette connexion a commencé ailleurs ou il y a trop longtemps. Recommence ici.' };
  }
  return { idToken: p.get('id_token')!, nonce: attente.nonce };
}

export function nomAppareil() {
  const u = navigator.userAgent;
  const machine = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'PC Windows' : 'Navigateur';
  return machine + (estInstallee() ? ', appli installée' : ', navigateur');
}
export const estInstallee = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const estIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

type Ouverture = { session: string; personne: Personne };
const enSession = (r: Ouverture): Session => ({ jeton: r.session, personne: r.personne });
export const echangerJeton = async (r: { idToken: string; nonce: string }) =>
  enSession(await appeler<Ouverture>('connexion', { ...r, appareil: nomAppareil() }));
export const utiliserCode = async (code: string) => enSession(await appeler<Ouverture>('code_utiliser', { code, appareil: nomAppareil() }));
export const creerCode = (session: string) => appeler<{ code: string; expire: number }>('code_creer', { session });
export interface Appareil { id: string; nom: string; creee: number; vue: number; actuel: boolean }
export const appareils = async (session: string) => (await appeler<{ appareils: Appareil[] }>('appareils', { session })).appareils;
export const revoquer = async (session: string, id: string) => (await appeler<{ appareils: Appareil[] }>('revoquer', { session, id })).appareils;
