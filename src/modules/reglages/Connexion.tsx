import { useEffect, useState } from 'preact/hooks';
import { CLIENT_ID, URL_API } from '../../config';
import { Champ } from '../../composants/ui';
import { etat, ouvrirSession, useEtat } from '../../noyau/magasin';
import { echangerJeton, estInstallee, estIOS, lireRetour, partirChezGoogle, utiliserCode, type Retour } from '../../noyau/session';

/** Lu une seule fois, avant que la navigation n'interprète l'adresse. */
let retour: Retour | null = null;
export const recueillirRetour = () => { retour = lireRetour(); };

const LogoGoogle = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.4v2.8h3.6c2.1-2 3.2-4.8 3.2-8.2z" />
    <path fill="#34A853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.3-2-6.2-4.6H2.1v2.9A11 11 0 0 0 12 23z" />
    <path fill="#FBBC05" d="M5.8 14c-.2-.7-.3-1.3-.3-2s.1-1.400.3-2V7.1H2.1a11 11 0 0 0 0 9.8z" />
    <path fill="#EA4335" d="M12 5.4c1.6 0 3.100.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1L5.8 10c.9-2.6 3.3-4.6 6.2-4.6z" />
  </svg>
);

export function Connexion() {
  useEtat();
  const [attente, setAttente] = useState(false);
  const [erreur, setErreur] = useState(etat.erreur);
  const [parCode, setParCode] = useState(false);
  const [code, setCode] = useState('');

  const tenter = async (f: () => ReturnType<typeof utiliserCode>) => {
    setAttente(true);
    setErreur('');
    try { await ouvrirSession(await f()); } catch (e) { setErreur((e as Error).message); setAttente(false); }
  };
  useEffect(() => {
    const r = retour;
    retour = null;
    if (!r) return;
    if ('erreur' in r) setErreur(r.erreur);
    else void tenter(() => echangerJeton(r));
  }, []);

  if (!URL_API || !CLIENT_ID) {
    return <div class="seul"><h1>Appli à configurer</h1><p>Il manque l’adresse du script ou l’identifiant Google. Suis le guide de mise en ligne du dépôt.</p></div>;
  }
  return (
    <div class="seul">
      <div class="marque" aria-hidden="true"><i /><i /><i /></div>
      <h1>Budget à deux</h1>
      {attente ? <p role="status">Connexion en cours…</p> : <>
        <p>Connecte-toi une fois sur cet appareil. Ensuite, l’appli s’en souvient.</p>
        {etat.file.length > 0 && <p class="s">{etat.file.length} modification(s) attendent ta reconnexion pour partir.</p>}
        {erreur && <p class="err gauche" role="alert">{erreur}</p>}
        <button type="button" class="google" onClick={partirChezGoogle}><LogoGoogle />Se connecter avec Google</button>
        {parCode ? (
          <form class="encart" onSubmit={(e) => { e.preventDefault(); void tenter(() => utiliserCode(code)); }}>
            <Champ titre="Code à 8 caractères" value={code} onInput={setCode} maxLength={10} autoFocus autoComplete="one-time-code"
              aide="Dans le navigateur où tu es déjà connecté : Réglages, puis « Connecter un autre appareil »." />
            <button class="pri">Valider le code</button>
          </form>
        ) : <button type="button" onClick={() => setParCode(true)}>J’ai un code de connexion</button>}
        {!estInstallee() && <Installer />}
      </>}
    </div>
  );
}

interface InviteInstallation extends Event { prompt: () => Promise<unknown> }
let invite: InviteInstallation | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e as InviteInstallation; });

/** Bouton natif sur Android, consigne écrite sur iPhone, qui n'en propose pas. */
export function Installer() {
  const [, rafraichir] = useState(0);
  useEffect(() => {
    const f = () => rafraichir((n) => n + 1);
    addEventListener('beforeinstallprompt', f);
    addEventListener('appinstalled', f);
    return () => { removeEventListener('beforeinstallprompt', f); removeEventListener('appinstalled', f); };
  }, []);
  if (estInstallee()) return null;
  if (estIOS()) return <p class="s">Pour l’installer : dans Safari, touche <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>. Connecte-toi ensuite depuis la nouvelle icône.</p>;
  if (!invite) return null;
  return <button type="button" class="sec" onClick={() => { void invite?.prompt(); invite = null; }}>Installer l’appli sur cet appareil</button>;
}
