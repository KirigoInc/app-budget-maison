export type Personne = 'A' | 'B';
export type Espace = 'commun' | Personne;

interface Base { id: string; rev: number; modifie_par?: string }
export interface Reglage extends Base { cle: string; valeur: string }
export interface Categorie extends Base { nom: string; icone: string; budget: number | null; ordre: number; archivee: boolean; budget_a: number | null; budget_b: number | null }
export interface Partage { montant: number; espace: Espace; paye_par: Personne | ''; part_a: number | null }
export interface Depense extends Base, Partage {
  date: string; nom: string; description: string; categorie_id: string; voyage_id: string;
  a_rembourser: boolean; recurrence_id: string; cache_par: Personne | '';
  /** Projet d'épargne qui a payé cette dépense. */
  epargne_id: string;
  /** Monnaie d'origine, et montant dans cette monnaie, quand la dépense n'a pas été saisie en euros. */
  devise: string; montant_devise: number | null;
}
/** Un mot laissé à l'autre sur une dépense. `vu` : l'autre l'a lu. */
export interface Mot extends Base { depense_id: string; auteur: Personne; date: string; texte: string; vu: boolean }
export type TypeRevenu = 'salaire' | 'entreprise' | 'cadeau' | 'autre';
export interface Revenu extends Base { date: string; personne: Personne; type: TypeRevenu; nom: string; montant: number; depense_id: string; fixe_id: string }
export interface RevenuFixe extends Base { nom: string; personne: Personne; type: Exclude<TypeRevenu, 'entreprise'>; montant: number; jour: number; debut: string; fin: string }
export interface Reglement extends Base { date: string; de: Personne; montant: number }
export interface Recurrence extends Base, Partage {
  nom: string; description: string; categorie_id: string; a_rembourser: boolean; jour: number; debut: string; fin: string;
  /** 0 : tous les mois. 1 à 12 : une fois par an, ce mois-là. */
  mois: number;
}
export interface Voyage extends Base { nom: string; depart: string; devise: string; /** Unités de la devise pour 1 euro. */ taux: string }
export interface Etape extends Base { voyage_id: string; ville: string; jours: number; ordre: number }
export interface VoyageLigne extends Base { voyage_id: string; etape_id: string; nom: string; montant: number | null; mode: 'jour' | 'fixe'; ordre: number }
export interface Projet extends Base { nom: string; modele: 'cadeaux' | 'liste' }
export type EtatLigne = 'a_faire' | 'achete' | 'offert';
export interface ProjetLigne extends Base {
  projet_id: string; pour_qui: string; quoi: string; prevu: number | null; etat: EtatLigne;
  prix_hors_depenses: number | null; depense_id: string; cache_par: Personne | '';
}
export interface Epargne extends Base { nom: string; cible: number | null; voyage_id: string; mensuel: number | null; /** Vide : épargne à deux. */ personne: Personne | '' }
export interface Versement extends Base { date: string; epargne_id: string; personne: Personne; montant: number; /** « depart » : déjà là avant l'appli, ne compte dans aucun mois. */ sens: '' | 'retrait' | 'depart' }
export interface Logement extends Base {
  nom: string; adresse: string; contact: string; debut: string; fin: string; preavis: number; depot: number | null; recurrence_id: string; notes: string;
}

/** Montants en centimes, dates en AAAA-MM-JJ, liens vides en ''. */
export interface Tables {
  Reglages: Reglage[]; Categories: Categorie[]; Depenses: Depense[]; Revenus: Revenu[]; Reglements: Reglement[];
  Recurrences: Recurrence[]; Voyages: Voyage[]; Etapes: Etape[]; Voyage_lignes: VoyageLigne[]; Projets: Projet[];
  Projet_lignes: ProjetLigne[]; Epargne: Epargne[]; Versements: Versement[];
  Mots: Mot[]; Revenus_fixes: RevenuFixe[]; Logements: Logement[];
}
export type NomTable = keyof Tables;
export type Ligne<T extends NomTable> = Tables[T][number];
export type Champs<T extends NomTable = NomTable> = Partial<Omit<Ligne<T>, keyof Base>>;

/** Le script omet les valeurs vides : ces gabarits les rétablissent. */
export const GABARITS: { [T in NomTable]: Omit<Ligne<T>, keyof Base> } = {
  Reglages: { cle: '', valeur: '' },
  Categories: { nom: '', icone: 'divers', budget: null, ordre: 0, archivee: false, budget_a: null, budget_b: null },
  Depenses: {
    date: '', nom: '', description: '', montant: 0, categorie_id: '', espace: 'commun', paye_par: '', part_a: 0,
    voyage_id: '', a_rembourser: false, recurrence_id: '', cache_par: '',
    epargne_id: '', devise: '', montant_devise: null,
  },
  Revenus: { date: '', personne: 'A', type: 'autre', nom: '', montant: 0, depense_id: '', fixe_id: '' },
  Reglements: { date: '', de: 'A', montant: 0 },
  Recurrences: {
    nom: '', description: '', montant: 0, categorie_id: '', espace: 'commun', paye_par: '', part_a: 0,
    a_rembourser: false, jour: 1, debut: '', fin: '', mois: 0,
  },
  Voyages: { nom: '', depart: '', devise: '', taux: '' },
  Etapes: { voyage_id: '', ville: '', jours: 1, ordre: 0 },
  Voyage_lignes: { voyage_id: '', etape_id: '', nom: '', montant: null, mode: 'jour', ordre: 0 },
  Projets: { nom: '', modele: 'liste' },
  Projet_lignes: { projet_id: '', pour_qui: '', quoi: '', prevu: null, etat: 'a_faire', prix_hors_depenses: null, depense_id: '', cache_par: '' },
  Epargne: { nom: '', cible: null, voyage_id: '', mensuel: null, personne: '' },
  Versements: { date: '', epargne_id: '', personne: 'A', montant: 0, sens: '' },
  Mots: { depense_id: '', auteur: 'A', date: '', texte: '', vu: false },
  Revenus_fixes: { nom: '', personne: 'A', type: 'salaire', montant: 0, jour: 1, debut: '', fin: '' },
  Logements: { nom: '', adresse: '', contact: '', debut: '', fin: '', preavis: 3, depot: null, recurrence_id: '', notes: '' },
};
/** Champs inconnus d'un script antérieur à la version 2 : il refuserait toute la modification. */
export const CHAMPS_V2: Partial<Record<NomTable, string[]>> = {
  Categories: ['budget_a', 'budget_b'], Depenses: ['epargne_id', 'devise', 'montant_devise'], Revenus: ['fixe_id'], Recurrences: ['mois'],
  Voyages: ['devise', 'taux'], Epargne: ['personne'], Versements: ['sens'],
};
export const NOMS_TABLES = Object.keys(GABARITS) as NomTable[];
export const tablesVides = () => Object.fromEntries(NOMS_TABLES.map((n) => [n, []])) as unknown as Tables;

export interface Operation {
  opId: string;
  groupe?: string;
  table: NomTable;
  id: string;
  champs?: Record<string, unknown>;
  /** Valeurs vues avant la modification : le script s'en sert pour repérer un conflit. */
  base?: Record<string, unknown>;
  supprimer?: true;
  restaurer?: true;
}
