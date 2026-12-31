const TRACES = {
  home: 'M4 11 12 4l8 7v9H4zM10 20v-6h4v6',
  liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  bilan: 'M5 20v-7M12 20V5M19 20v-10',
  carte: 'M9 4 4 6v14l5-2 6 2 5-2V4l-5 2zM9 4v14M15 6v14',
  plus: 'M12 5v14M5 12h14',
  gauche: 'M14 6l-6 6 6 6',
  droite: 'M10 6l6 6-6 6',
  haut: 'M6 14l6-6 6 6',
  bas: 'M6 10l6 6 6-6',
  croix: 'M6 6l12 12M18 6 6 18',
  dossier: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  cache: 'M3 3l18 18M10 6a9 9 0 0 1 11 6 12 12 0 0 1-3 4M6 8a12 12 0 0 0-3 4 9 9 0 0 0 12 5M10 10a3 3 0 0 0 4 4',
  reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  revenu: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  logement: 'M4 11 12 4l8 7v9H4z',
  courses: 'M4 5h2l2 10h10l2-7H7M9 19.5h.01M17 19.5h.01',
  transport: 'M5 16V11l2-5h10l2 5v5zM5 11h14M8 16v2M16 16v2',
  loisirs: 'M4 8h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 8v10',
  sante: 'M12 20S4 15 4 9.5A4 4 0 0 1 12 8a4 4 0 0 1 8 1.5C20 15 12 20 12 20z',
  cadeaux: 'M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9S7 8 8 5s4 1 4 4c0-3 3-7 4-4s-4 4-4 4',
  divers: 'M6 12h.01M12 12h.01M18 12h.01',
  repas: 'M7 4v16M4 4v5a3 3 0 0 0 6 0V4M17 20v-7M17 13c-3 0-3-9 0-9z',
  vetements: 'M9 4l-6 4 2 4 2-1v9h10v-9l2 1 2-4-6-4a3 3 0 0 1-6 0z',
  telephone: 'M8 3h8v18H8zM11 18h2',
  enfant: 'M12 8a3 3 0 1 0 0-.01M6 20c0-5 3-8 6-8s6 3 6 8',
  animal: 'M6 10h.01M10 6h.01M14 6h.01M18 10h.01M12 11c-3 0-5 3-5 5s2 3 5 3 5-1 5-3-2-5-5-5z',
  maison: 'M6 11V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2',
  mot: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  epargne: 'M4 8h16v11H4zM4 8l3-4h10l3 4M12 11v5M9.5 13.5h5',
  impots: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
  sport: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
} as const;
export type NomIcone = keyof typeof TRACES;
/** Icônes proposées pour une catégorie. */
export const ICONES_CATEGORIE: NomIcone[] = [
  'logement', 'courses', 'transport', 'loisirs', 'sante', 'cadeaux', 'repas', 'vetements', 'telephone', 'enfant', 'animal', 'maison', 'impots', 'sport', 'divers',
];

/** Couleur attribuée à une icône de catégorie, toujours la même d'un écran à l'autre. */
export const teinte = (nom: string) => {
  const i = ICONES_CATEGORIE.indexOf(nom as NomIcone);
  return i < 0 ? '' : ' t' + (nom === 'divers' ? 6 : i % 6);
};

export const Icone = ({ nom }: { nom: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={TRACES[nom as NomIcone] ?? TRACES.divers} /></svg>
);

/** Icône dans une bulle de couleur. */
export const Pastille = ({ nom }: { nom: string }) => <span class={'ic' + teinte(nom)}><Icone nom={nom} /></span>;
