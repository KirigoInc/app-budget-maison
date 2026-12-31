import { useState } from 'preact/hooks';
import { NavMois } from '../../composants/calendrier';
import { Icone, Pastille } from '../../composants/icones';
import { Anneau, Segment } from '../../composants/ui';
import { euros, eurosRonds, somme } from '../../noyau/argent';
import { attendusDe, aVenir, aVenirPour, budgetDuMois, communDe, epargneDe, persoDe, resteDe, revenusDe, surEpargneDe } from '../../noyau/calculs';
import { aujourdhui, moisDe } from '../../noyau/dates';
import { etat, nomDe } from '../../noyau/magasin';
import { adresse, aller, lireMois, memoriser } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Espace, Personne } from '../../noyau/types';
import { MODULES } from '..';
import { LigneBudget } from '../budgets';
import { ListeAVenir } from '../depenses/Charges';
import { depensesDuMois } from '../depenses/donnees';
import { optionsEspace } from '../depenses/Formulaire';
import { LigneDepense } from '../depenses/Ligne';
import { CarteCourant } from '../compte';
import { CarteCompte } from '../epargne';
import { LigneRevenu } from '../revenus';
import { revenusDuMois } from '../revenus/donnees';

function Accueil({ suite }: { suite: string[] }) {
  const courant = moisDe(aujourdhui());
  const [mois, setMois] = useState(lireMois(suite[1]) ?? courant);
  const espace = (['A', 'B'] as const).find((e) => e === suite[0]) ?? 'commun';
  const entete = (
    <>
      <div class="note"><NavMois mois={mois} max={courant} onChange={(m) => { setMois(m); memoriser('accueil', espace, m); }} /><a href={adresse('reglages')} aria-label="Réglages"><Icone nom="reglages" /></a></div>
      <Segment<Espace> etiquette="Espace" valeur={espace} options={optionsEspace()} onChange={(e) => aller('accueil', e, ...(mois === courant ? [] : [mois]))} />
    </>
  );
  const dernieres = depensesDuMois(mois, espace).slice(0, 4);
  return (
    <>
      {espace === 'commun' ? <Commun mois={mois} entete={entete} /> : <Perso personne={espace} mois={mois} entete={entete} />}
      <section>
        {mois === courant && <ListeAVenir espace={espace} />}
        <h2 class="top">Dernières dépenses{dernieres.length > 0 && <a class="s" href={adresse('depenses', mois, espace)}>Tout voir</a>}</h2>
        {dernieres.length ? <div class="bulle liste">{dernieres.map((d) => <LigneDepense key={d.id} depense={d} />)}</div> : <p class="s">Aucune dépense ce mois-ci. Ajoute la première avec le bouton +.</p>}
      </section>
    </>
  );
}

function Commun({ mois, entete }: { mois: string; entete: preact.JSX.Element }) {
  const b = budgetDuMois(etat.tables, mois);
  const auj = aujourdhui();
  const charges = mois === moisDe(auj) ? aVenir(etat.tables, auj).map((x) => x.charge).filter((r) => r.espace === 'commun') : [];
  const prevu = somme(charges, (r) => r.montant);
  // Une charge fixe qui n'est pas encore passée n'est plus disponible pour autre chose.
  const engage = b.depense + prevu;
  return (
    <>
      <div class="hero commun">{entete}<div class="bulle tete">
        {b.budget ? <><div>
          <p>{b.depense > b.budget ? 'Budget dépassé de' : engage > b.budget ? 'Budget bientôt dépassé de' : 'Reste à dépenser ensemble'}</p>
          <p class="big n">{eurosRonds(Math.abs(b.budget - (b.depense > b.budget ? b.depense : engage)))}</p>
          <small>{euros(b.depense)} dépensés{prevu > 0 && ` et ${euros(prevu)} à venir,`} sur {euros(b.budget)}{b.voyages > 0 && ', hors voyages'}</small></div>
          <Anneau valeur={engage} max={b.budget} alerte={engage > b.budget} />
        </> : <div><p>Dépensé ensemble</p><p class="big n">{eurosRonds(b.depense)}</p><small>{b.voyages > 0 ? 'Hors voyages. ' : ''}Fixe des budgets pour voir ce qu’il reste.</small></div>}
      </div></div>
      <section>
        {MODULES.map((m) => m.carteAccueil && <m.carteAccueil key={m.id} />)}
        <h2 class="top">{b.budget ? 'Budget par catégorie' : 'Par catégorie'}<a class="s" href={adresse('categories')}>Modifier</a></h2>
        <div class="bulle liste">
        {b.categories.map((c) => <LigneBudget key={c.categorie.id} icone={c.categorie.icone} nom={c.categorie.nom} depense={c.depense} budget={c.budget} prevu={somme(charges.filter((r) => r.categorie_id === c.categorie.id), (r) => r.montant)} vers={adresse('depenses', mois, 'commun', c.categorie.id)} />)}
        {b.sansCategorie > 0 && <LigneBudget icone="divers" nom="Sans catégorie" depense={b.sansCategorie} budget={0} vers={adresse('depenses', mois, 'commun', 'aucune')} />}
        {b.voyages > 0 && <a class="cat" href={adresse('voyages')}><Pastille nom="carte" /><div><span><b>Voyages</b><b class="n">{euros(b.voyages)}</b></span><small>Hors budgets du mois</small></div></a>}
        {b.epargne > 0 && <a class="cat" href={adresse('projets')}><Pastille nom="epargne" /><div><span><b>Payé avec l’épargne</b><b class="n">{euros(b.epargne)}</b></span><small>Hors budgets du mois</small></div></a>}
        </div>
      </section>
    </>
  );
}

function Perso({ personne: p, mois, entete }: { personne: Personne; mois: string; entete: preact.JSX.Element }) {
  const t = etat.tables;
  const [recu, perso, commun, epargne] = [revenusDe, persoDe, communDe, epargneDe].map((f) => f(t, p, mois)) as [number, number, number, number];
  const sorties = perso + commun + Math.max(0, epargne);
  const auj = aujourdhui();
  const prevu = mois === moisDe(auj) ? aVenirPour(t, p, auj) : 0;
  const attendu = mois === moisDe(auj) ? somme(attendusDe(t, p, auj), (x) => x.fixe.montant) : 0;
  const revenus = recu + attendu;
  const reste = resteDe(t, p, mois) - prevu + attendu;
  const surEpargne = surEpargneDe(t, p, mois);
  const b = budgetDuMois(t, mois, p);
  const charges = mois === moisDe(auj) ? aVenir(t, auj).map((x) => x.charge).filter((r) => r.espace === p) : [];
  const budgets = b.categories.filter((c) => c.budget > 0);
  const recus = revenusDuMois(p, mois);
  return (
    <>
      <div class={'hero ' + p}>{entete}<div class="bulle"><div class="tete">
        {revenus ? <><div><p>Il reste à {nomDe(p)}</p><p class="big n">{eurosRonds(reste)}</p><small>{euros(sorties)} sortis{prevu > 0 && ` et ${euros(prevu)} à venir,`} sur {euros(revenus)}</small></div><Anneau valeur={sorties + prevu} max={revenus} alerte={reste < 0} /></>
          : <div><p>Sorties du mois</p><p class="big n">{eurosRonds(sorties)}</p><small>Ajoute un revenu pour voir ce qu’il reste.</small></div>}</div>
        <div class="lines">
          <div><span>Revenus</span><b class="n">{euros(recu)}</b></div>
          {attendu > 0 && <div><span>Revenus attendus</span><b class="n">{euros(attendu)}</b></div>}
          <div><span>Dépenses perso</span><b class="n">− {euros(perso)}</b></div>
          <div><span>Sa part du commun</span><b class="n">− {euros(commun)}</b></div>
          {prevu > 0 && <div><span>Charges fixes à venir</span><b class="n">− {euros(prevu)}</b></div>}
          {epargne !== 0 && <div><span>{epargne > 0 ? 'Mis de côté' : 'Repris sur l’épargne'}</span><b class="n">{epargne > 0 ? '−' : '+'} {euros(Math.abs(epargne))}</b></div>}
        </div>
        {surEpargne > 0 && <p class="s aide">En plus, {euros(surEpargne)} payés avec de l’argent déjà épargné.</p>}
      </div></div>
      <section>{mois === moisDe(auj) && <CarteCourant personne={p} />}<CarteCompte personne={p} />
        {budgets.length > 0 && <><h2 class="top">Budget de {nomDe(p)}<a class="s" href={adresse('categories')}>Modifier</a></h2><div class="bulle liste">{budgets.map((c) => (
          <LigneBudget key={c.categorie.id} icone={c.categorie.icone} nom={c.categorie.nom} depense={c.depense} budget={c.budget} prevu={somme(charges.filter((r) => r.categorie_id === c.categorie.id), (r) => r.montant)} vers={adresse('depenses', mois, p, c.categorie.id)} />))}</div></>}
        <h2>Revenus</h2>{recus.length ? <div class="bulle liste">{recus.map((r) => <LigneRevenu key={r.id} revenu={r} />)}</div> : <p class="s">Aucun revenu ce mois-ci.</p>}</section>
    </>
  );
}

export const accueil: Module = { id: 'accueil', titre: 'Accueil', icone: 'home', tables: [], routes: { accueil: Accueil }, onglet: 'accueil' };
