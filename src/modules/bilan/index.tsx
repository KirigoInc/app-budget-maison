import { useState } from 'preact/hooks';
import { NavMois } from '../../composants/calendrier';
import { Pastille, teinte } from '../../composants/icones';
import { Barre, Point } from '../../composants/ui';
import { euros, eurosRonds, somme } from '../../noyau/argent';
import { attendusDe, aVenir, bilanDuMois, limiteAvant } from '../../noyau/calculs';
import { ajouterMois, aujourdhui, dire, moisDe, nomMois } from '../../noyau/dates';
import { etat, nomDe } from '../../noyau/magasin';
import { adresse, lireMois, memoriser } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Espace } from '../../noyau/types';
import { Annee } from './Annee';
import { iconeCategorie, nomCategorie } from '../budgets';

const nomEspace = (e: Espace) => (e === 'commun' ? 'Commun' : nomDe(e));

function Bilan({ suite }: { suite: string[] }) {
  const auj = aujourdhui();
  const courant = moisDe(auj);
  const [mois, setMois] = useState(lireMois(suite[0]) ?? courant);
  const avant = ajouterMois(mois, -1);
  const limite = limiteAvant(mois, avant, auj);
  const b = bilanDuMois(etat.tables, mois, avant, limite);
  const prevu = mois === courant ? somme(aVenir(etat.tables, auj), (x) => x.charge.montant) : 0;
  const attendus = mois === courant ? somme([...attendusDe(etat.tables, 'A', auj), ...attendusDe(etat.tables, 'B', auj)], (x) => x.fixe.montant) : 0;
  const reste = b.reste - prevu + attendus;
  const max = Math.max(1, ...b.postes.map((p) => p.montant));
  const en = limite ? 'au ' + dire(limite, { day: 'numeric', month: 'long' }) : 'en ' + nomMois(avant);
  const ecart = (d: number) => (d === 0 ? `comme ${en}` : `${euros(Math.abs(d))} de ${d > 0 ? 'plus' : 'moins'} qu’${en}`);
  return (
    <>
      <div class="head"><p class="s">Bilan du mois</p><NavMois mois={mois} max={courant} onChange={(m) => { setMois(m); memoriser('bilan', m); }} />
        <h1 style={{ margin: '10px 0 14px' }}>{!(b.revenus + attendus) ? `${eurosRonds(b.depenses)} dépensés à deux` : reste >= 0 ? `Il vous reste ${eurosRonds(reste)} à deux` : `Vous dépassez vos revenus de ${eurosRonds(-reste)}`}</h1></div>
      <section>
        <div class="bulle lines">
          <div><span>Revenus à deux</span><b class="n">{euros(b.revenus)}</b></div>
          {attendus > 0 && <div><span>Revenus attendus</span><b class="n">{euros(attendus)}</b></div>}
          <div><span>Dépenses à deux</span><b class="n">− {euros(b.depenses)}</b></div>
          {prevu > 0 && <div><span>Charges fixes à venir</span><b class="n">− {euros(prevu)}</b></div>}
          {b.surEpargne > 0 && <div><span>Dont payé avec l’épargne</span><b class="n">+ {euros(b.surEpargne)}</b></div>}
          {b.epargne !== 0 && <div><span>{b.epargne > 0 ? 'Mis de côté' : 'Repris sur l’épargne'}</span><b class="n">{b.epargne > 0 ? '−' : '+'} {euros(Math.abs(b.epargne))}</b></div>}
        </div>
        {!(b.revenus + attendus) && <p class="s aide">Ajoute vos revenus du mois pour voir ce qu’il reste.</p>}
        {b.depenses > 0 && <>
          <h2>Qui a dépensé quoi</h2>
          <div class="bulle"><div class="split" aria-hidden="true">{b.espaces.filter((e) => e.montant).map((e) => <i key={e.espace} class={'d-' + e.espace} style={{ flex: e.montant }} />)}</div>
          <div class="leg">{b.espaces.map((e) => <span key={e.espace}><Point espace={e.espace} />{nomEspace(e.espace)} <b class="n">{euros(e.montant)}</b></span>)}</div></div>
        </>}
        <h2>Par catégorie</h2>
        {b.postes.length > 0 && <div class="bulle liste">{b.postes.map((p) => (
          <a class={'cat' + (p.hors ? '' : teinte(iconeCategorie(p.categorieId)))} key={p.hors || p.categorieId}
            href={p.hors ? adresse(p.hors) : adresse('depenses', mois, 'tout', p.categorieId || 'aucune')}>
            <Pastille nom={p.hors === 'voyages' ? 'carte' : p.hors ? 'epargne' : iconeCategorie(p.categorieId)} /><div>
            <span><b>{p.hors === 'voyages' ? 'Voyages' : p.hors ? 'Payé avec l’épargne' : nomCategorie(p.categorieId)}</b><b class="n">{euros(p.montant)}</b></span>
            <Barre valeur={p.montant} max={max} nue />
            <small>{p.hors ? 'Hors budgets par catégorie' : b.comparable && ecart(p.montant - p.avant)}</small></div>
          </a>
        ))}</div>}
        <a class="sec large lien" href={adresse('annee', mois.slice(0, 4))}>Voir toute l’année {mois.slice(0, 4)}</a>
        {!b.postes.length && <p class="s">Aucune dépense ce mois-ci.</p>}
        {(b.hausse || b.aRembourser > 0) && <><h2>À regarder ensemble</h2><div class="bulle">
          {b.hausse && <p>{nomCategorie(b.hausse.categorieId)} est le poste qui a le plus augmenté : {euros(b.hausse.montant - b.hausse.avant)} de plus qu’{en}.</p>}
          {b.aRembourser > 0 && <p style={{ marginTop: '6px' }}>{euros(b.aRembourser)} de frais professionnels restent à rembourser.</p>}</div></>}
      </section>
    </>
  );
}

export const bilan: Module = { id: 'bilan', titre: 'Bilan', icone: 'bilan', tables: [], routes: { bilan: Bilan, annee: Annee }, onglet: 'bilan' };
