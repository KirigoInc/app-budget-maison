import { render } from 'preact';
import { App } from './App';
import { recueillirRetour } from './modules/reglages/Connexion';
import { demarrer } from './noyau/magasin';
import './styles.css';

recueillirRetour();
render(<App />, document.getElementById('app')!);
void demarrer();
