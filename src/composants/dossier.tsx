import { Icone } from './icones';

/** Grande tuile de l'écran Projets. */
export const Dossier = ({ vers, titre, nombre, detail }: { vers: string; titre: string; nombre: number; detail: string }) => (
  <a href={vers}><Icone nom="dossier" /><b>{titre}</b><small>{nombre} projet{nombre > 1 ? 's' : ''}<br />{detail}</small></a>
);
