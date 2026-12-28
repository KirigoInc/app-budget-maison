import type { ComponentType } from 'preact';
import type { NomIcone } from '../composants/icones';
import type { NomTable } from './types';

export type Onglet = 'accueil' | 'depenses' | 'bilan' | 'projets';

/**
 * Un module décrit ce qu'il apporte à l'appli. Il ne lit pas les tables d'un autre module :
 * il passe par les fonctions que celui-ci exporte.
 */
export interface Module {
  id: string;
  titre: string;
  icone: NomIcone;
  /** Tables dont ce module est responsable. */
  tables: NomTable[];
  /** Premier segment de l'adresse vers écran. L'écran reçoit les segments suivants. */
  routes: Record<string, ComponentType<{ suite: string[] }>>;
  /** Onglet de la barre du bas à mettre en avant sur ces écrans. */
  onglet?: Onglet;
  /** Bloc affiché sur l'accueil commun. */
  carteAccueil?: ComponentType;
  /** Dossier affiché sur l'écran Projets. */
  carteProjets?: ComponentType;
}
