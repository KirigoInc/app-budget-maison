import { useEffect, useRef } from 'preact/hooks';
import { feuilleCourante } from './composants/feuilles';
import { Icone, type NomIcone } from './composants/icones';
import { MODULES } from './modules';
import { ouvrirAjout } from './modules/accueil/Ajout';
import { Connexion } from './modules/reglages/Connexion';
import { etat, fermerMessage, synchroniser, useEtat } from './noyau/magasin';
import { adresse, useRoute } from './noyau/navigation';
import type { Onglet } from './noyau/registre';

const ONGLETS: [Onglet, string, NomIcone][] = [['accueil', 'Accueil', 'home'], ['depenses', 'Dépenses', 'liste'], ['bilan', 'Bilan', 'bilan'], ['projets', 'Projets', 'carte']];
/** Onglets dont au moins un module fournit l'écran. */
const ouverts = () => ONGLETS.filter(([id]) => MODULES.some((m) => m.routes[id]));

export function App() {
  useEtat();
  const route = useRoute();
  const page = useRef<HTMLElement>(null);
  const cle = route.join('/');
  useEffect(() => { page.current?.scrollTo(0, 0); }, [cle]);

  if (!etat.pret) return <div class="cadre" />;
  if (!etat.session) return <div class="cadre"><main><Connexion /></main></div>;

  const module = MODULES.find((m) => route[0] && m.routes[route[0]]) ?? MODULES[0]!;
  const Ecran = module.routes[route[0] ?? ''] ?? Object.values(module.routes)[0]!;
  const Feuille = feuilleCourante();
  const lien = ([id, titre, icone]: (typeof ONGLETS)[number]) => (
    <a key={id} href={adresse(id)} aria-current={module.onglet === id ? 'page' : undefined}><Icone nom={icone} />{titre}</a>
  );
  return (
    <div class="cadre">
      <main ref={page} tabIndex={-1} class={etat.message ? 'avec-message' : undefined}>
        {etat.charge ? <Ecran key={cle} suite={route.slice(1)} /> : (
          <div class="seul"><p role="status">{etat.erreur || 'Premier chargement de vos données…'}</p>
            {etat.erreur && <button class="pri" onClick={() => void synchroniser()}>Réessayer</button>}</div>
        )}
      </main>
      <Bandeau />
      <div role="status" class={etat.message ? 'toast' : undefined}>
        {etat.message && <><span>{etat.message.texte}</span>
          {etat.message.annuler ? <button onClick={() => { const f = etat.message?.annuler; fermerMessage(); f?.(); }}>Annuler</button>
            : <button onClick={fermerMessage}>OK</button>}</>}
      </div>
      <nav aria-label="Écrans">
        {ouverts().slice(0, 2).map(lien)}
        <button class="add" aria-label="Ajouter une dépense ou un revenu" disabled={!etat.charge}
          onClick={() => ouvrirAjout(route[0] === 'accueil' && (route[1] === 'A' || route[1] === 'B') ? { espace: route[1] } : {})}><Icone nom="plus" /></button>
        {ouverts().slice(2).map(lien)}
      </nav>
      {Feuille && <Feuille />}
    </div>
  );
}

/** Discret : rien quand tout est à jour. */
function Bandeau() {
  const n = etat.file.length;
  const attente = n ? `${n} modification${n > 1 ? 's' : ''} à envoyer` : '';
  if (!etat.charge) return null;
  if (etat.sync === 'hors_ligne') return <div class="sync">Hors ligne{attente && ', ' + attente}</div>;
  if (etat.sync === 'erreur') return <div class="sync">{etat.erreur} <button onClick={() => void synchroniser()}>Réessayer</button></div>;
  return <div class="cache-visuel" data-sync={n ? 'envoi' : etat.sync}>{n ? attente : 'À jour'}</div>;
}
