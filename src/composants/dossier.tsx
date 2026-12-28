import { Pastille } from './icones';

/** Grande tuile de l'écran Projets. */
export const Dossier = ({ vers, icone, titre, nombre, detail }: { vers: string; icone: string; titre: string; nombre: number; detail: string }) => (
  <a href={vers}><Pastille nom={icone} /><b>{titre}</b><small>{nombre} projet{nombre > 1 ? 's' : ''}<br />{detail}</small></a>
);
