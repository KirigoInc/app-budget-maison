import { useEffect, useState } from 'preact/hooks';

/** Navigation par « # » : GitHub Pages ne sait pas réécrire les adresses. */
const lire = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
export const adresse = (...segments: string[]) => '#/' + segments.map(encodeURIComponent).join('/');
export const aller = (...segments: string[]) => { location.hash = adresse(...segments); };
/** Note l'état de l'écran dans l'adresse, sans le recharger : le retour arrière le retrouve. */
export const memoriser = (...segments: string[]) => { history.replaceState(null, '', adresse(...segments)); };
export const lireMois = (segment?: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(segment ?? '') ? segment! : null);
export const remplacer = (...segments: string[]) => { location.replace(adresse(...segments)); };

export function useRoute() {
  const [route, changer] = useState(lire);
  useEffect(() => {
    const f = () => changer(lire());
    addEventListener('hashchange', f);
    // L'adresse a pu changer entre le rendu et l'abonnement.
    f();
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}
