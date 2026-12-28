import { useState } from 'preact/hooks';
import { NavMois } from '../../composants/calendrier';
import { Icone, Pastille } from '../../composants/icones';
import { Anneau, Segment } from '../../composants/ui';
import { euros, eurosRonds } from '../../noyau/argent';
import { budgetDuMois, communDe, epargneDe, persoDe, resteDe, revenusDe } from '../../noyau/calculs';
import { aujourdhui, moisDe } from '../../noyau/dates';
import { etat, nomDe } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Espace, Personne } from '../../noyau/types';
import { MODULES } from '..';
import { LigneBudget } from '../budgets';
import { depensesDuMois } from '../depenses/donnees';
import { optionsEspace } from '../depenses/Formulaire';
import { LigneDepense } from '../depenses/Ligne';
import { LigneRevenu, revenusDuMois } from '../revenus';

function Accueil({ suite }: { suite: string[] }) {
  const courant = moisDe(aujourdhui());
  const [mois, setMois] = useState(courant);
  const espace = (['A', 'B'] as const).find((e) => e === suite[0]) ?? 'commun';
  const entete = (
    <>
      <div class="note"><NavMois mois={mois} max={courant} onChange={setMois} /><a href={adresse('reglages')} aria-label="Réglages"><Icone nom="reglages" /></a></div>
      <Segment<Espace> etiquette="Espace" valeur={espace} options={optionsEspace()} onChange={(e) => aller('accueil', e)} />
    </>
  );
  const dernieres = depensesDuMois(mois, espace).slice(0, 4);
  return (
    <>
      {espace === 'commun' ? <Commun mois={mois} entete={entete} /> : <Perso personne={espace} mois={mois} entete={entete} />}
      <section>
        <h2 class="top">Dernières dépenses{dernieres.length > 0 && <a class="s" href={adresse('depenses', mois, espace)}>Tout voir</a>}</h2>
        {dernieres.length ? <div class="bulle liste">{dernieres.map((d) => <LigneDepense key={d.id} depense={d} />)}</div> : <p class="s">Aucune dépense ce mois-ci. Ajoute la première avec le bouton +.</p>}
      </section>
    </>
  );
}

function Commun({ mois, entete }: { mois: string; entete: preact.JSX.Element }) {
  const b = budgetDuMois(etat.tables, mois);
  return (
    <>
      <div class="hero commun">{entete}<div class="bulle tete">
        {b.budget ? <><div>
          <p>{b.depense > b.budget ? 'Budget dépassé de' : 'Reste à dépenser ensemble'}</p>
          <p class="big n">{eurosRonds(Math.abs(b.budget - b.depense))}</p>
          <small>{euros(b.depense)} dépensés sur {euros(b.budget)}{b.voyages > 0 && ', hors voyages'}</small></div>
          <Anneau valeur={b.depense} max={b.budget} alerte={b.depense > b.budget} />
        </> : <div><p>Dépensé ensemble</p><p class="big n">{eurosRonds(b.depense)}</p><small>{b.voyages > 0 ? 'Hors voyages. ' : ''}Fixe des budgets pour voir ce qu’il reste.</small></div>}
      </div></div>
      <section>
        {MODULES.map((m) => m.carteAccueil && <m.carteAccueil key={m.id} />)}
        <h2 class="top">{b.budget ? 'Budget par catégorie' : 'Par catégorie'}<a class="s" href={adresse('categories')}>Modifier</a></h2>
        <div class="bulle liste">
        {b.categories.map((c) => <LigneBudget key={c.categorie.id} icone={c.categorie.icone} nom={c.categorie.nom} depense={c.depense} budget={c.budget} vers={adresse('depenses', mois, 'commun', c.categorie.id)} />)}
        {b.sansCategorie > 0 && <LigneBudget icone="divers" nom="Sans catégorie" depense={b.sansCategorie} budget={0} vers={adresse('depenses', mois, 'commun')} />}
        {b.voyages > 0 && <a class="cat" href={adresse('voyages')}><Pastille nom="carte" /><div><span><b>Voyages</b><b class="n">{euros(b.voyages)}</b></span><small>Hors budgets du mois</small></div></a>}
        </div>
      </section>
    </>
  );
}

function Perso({ personne: p, mois, entete }: { personne: Personne; mois: string; entete: preact.JSX.Element }) {
  const t = etat.tables;
  const [revenus, perso, commun, epargne] = [revenusDe, persoDe, communDe, epargneDe].map((f) => f(t, p, mois)) as [number, number, number, number];
  const sorties = perso + commun + epargne;
  const reste = resteDe(t, p, mois);
  const recus = revenusDuMois(p, mois);
  return (
    <>
      <div class={'hero ' + p}>{entete}<div class="bulle"><div class="tete">
        {revenus ? <><div><p>Il reste à {nomDe(p)}</p><p class="big n">{eurosRonds(reste)}</p><small>{euros(sorties)} sortis sur {euros(revenus)}</small></div><Anneau valeur={sorties} max={revenus} alerte={reste < 0} /></>
          : <div><p>Sorties du mois</p><p class="big n">{eurosRonds(sorties)}</p><small>Ajoute un revenu pour voir ce qu’il reste.</small></div>}</div>
        <div class="lines">
          <div><span>Revenus</span><b class="n">{euros(revenus)}</b></div>
          <div><span>Dépenses perso</span><b class="n">− {euros(perso)}</b></div>
          <div><span>Sa part du commun</span><b class="n">− {euros(commun)}</b></div>
          {epargne > 0 && <div><span>Mis de côté</span><b class="n">− {euros(epargne)}</b></div>}
        </div>
      </div></div>
      <section><h2>Revenus</h2>{recus.length ? <div class="bulle liste">{recus.map((r) => <LigneRevenu key={r.id} revenu={r} />)}</div> : <p class="s">Aucun revenu ce mois-ci.</p>}</section>
    </>
  );
}

export const accueil: Module = { id: 'accueil', titre: 'Accueil', icone: 'home', tables: [], routes: { accueil: Accueil }, onglet: 'accueil' };
