import type { Module } from '../noyau/registre';
import { accueil } from './accueil';
import { bilan } from './bilan';
import { budgets } from './budgets';
import { depenses } from './depenses';
import { divers } from './divers';
import { moduleEpargne } from './epargne';
import { logement } from './logement';
import { mots } from './mots';
import { projets } from './projets';
import { reglages } from './reglages';
import { revenus } from './revenus';
import { voyages } from './voyages';

/** Ajouter un module à l'appli, c'est l'ajouter ici. */
export const MODULES: Module[] = [accueil, mots, depenses, revenus, budgets, bilan, projets, voyages, divers, logement, moduleEpargne, reglages];
