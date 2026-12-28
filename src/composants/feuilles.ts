import type { VNode } from 'preact';
import { prevenir } from '../noyau/magasin';

/** Une seule feuille ouverte à la fois, affichée par l'appli au-dessus de l'écran courant. */
let courante: (() => VNode) | null = null;
export const feuilleCourante = () => courante;
export const montrer = (rendu: () => VNode) => { courante = rendu; prevenir(); };
export const fermerFeuille = () => { courante = null; prevenir(); };
