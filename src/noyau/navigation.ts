import { useEffect, useState } from 'preact/hooks';

/** Navigation par « # » : GitHub Pages ne sait pas réécrire les adresses. */
const lire = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
export const adresse = (...segments: string[]) => '#/' + segments.map(encodeURIComponent).join('/');
export const aller = (...segments: string[]) => { location.hash = adresse(...segments); };
export const remplacer = (...segments: string[]) => { location.replace(adresse(...segments)); };

export function useRoute() {
  const [route, changer] = useState(lire);
  useEffect(() => {
    const f = () => changer(lire());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}
