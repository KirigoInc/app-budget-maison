import { useState } from 'preact/hooks';
import { Calendrier } from '../../composants/calendrier';
import { Dossier } from '../../composants/dossier';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { Anneau, Champ, Feuille, Retour } from '../../composants/ui';
import { euros, eurosRonds } from '../../noyau/argent';
import { ajouterJours, aujourdhui } from '../../noyau/dates';
import { etat, modifier, nouvelId, poser } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Voyage } from '../../noyau/types';
import { etatDe, nomVoyage, periode, totalPrevu, totalReel, voyage, voyagesPar } from './donnees';
import { ecart, FicheVoyage, lignesParDefaut, Parcours } from './Fiche';

function Carte({ voyage: v }: { voyage: Voyage }) {
  const t = etat.tables;
  const prevu = totalPrevu(t, v.id);
  const reel = totalReel(t, v.id);
  const enCours = etatDe(t, v) === 'cours';
  return (
    <a class="trip" href={adresse('voyages', v.id)}>
      <b style={{ fontSize: '24px' }}>{nomVoyage(v)}</b><br /><small>{periode(t, v)}</small><Parcours voyage={v} />
      <div class="tete"><div><p style={{ fontSize: '28px', fontWeight: 800 }} class="n">{eurosRonds(enCours ? reel : prevu)}</p>
      <small>{enCours ? `dépensés sur ${euros(prevu)} prévus` : 'prévus' + (reel ? `, dont ${euros(reel)} déjà payés` : '')}</small></div>{enCours && <Anneau valeur={reel} max={prevu} alerte={reel > prevu} />}</div>
    </a>
  );
}

function Voyages({ suite }: { suite: string[] }) {
  const choisi = suite[0] && voyage(suite[0]);
  if (choisi) return <FicheVoyage voyage={choisi} />;
  const t = etat.tables;
  const [cours, venir, finis] = (['cours', 'venir', 'fini'] as const).map((s) => voyagesPar(t, s)) as [Voyage[], Voyage[], Voyage[]];
  return (
    <>
      <div class="head"><Retour vers={adresse('projets')}>Projets</Retour><h1>Voyages</h1></div>
      <section>
        {cours.length > 0 && <><h2>En voyage</h2>{cours.map((v) => <Carte key={v.id} voyage={v} />)}</>}
        <h2>Voyages à venir</h2>
        {venir.map((v) => <Carte key={v.id} voyage={v} />)}
        {!venir.length && <p class="s">Aucun voyage prévu.</p>}
        <button class="sec large" onClick={() => montrer(() => <Preparer />)}>Préparer un voyage</button>
        {finis.length > 0 && <><h2>Voyages passés</h2><div class="bulle liste">{finis.map((v) => {
          const [prevu, reel] = [totalPrevu(t, v.id), totalReel(t, v.id)];
          return <a class="row" key={v.id} href={adresse('voyages', v.id)}><Pastille nom="carte" />
            <span><b>{nomVoyage(v)}</b><small>{periode(t, v)}</small>{prevu > 0 && <small class={reel > prevu ? 'over' : ''}>{ecart(prevu, reel)}</small>}</span><b class="n">{euros(reel)}</b></a>;
        })}</div></>}
      </section>
    </>
  );
}

function Preparer() {
  const [nom, setNom] = useState('');
  const [depart, setDepart] = useState(ajouterJours(aujourdhui(), 30));
  const [erreur, setErreur] = useState('');
  const creer = (e: Event) => {
    e.preventDefault();
    if (!nom.trim()) return setErreur('Donne un nom à ce voyage.');
    const [id, etape] = [nouvelId(), nouvelId()];
    modifier([poser('Voyages', id, { nom: nom.trim(), depart }), poser('Voyage_lignes', nouvelId(), { voyage_id: id, nom: 'Transport', mode: 'fixe', ordre: 1 }),
      poser('Etapes', etape, { voyage_id: id, ville: '', jours: 3, ordre: 1 }), ...lignesParDefaut(id, etape)]);
    fermerFeuille();
    aller('voyages', id);
  };
  return (
    <Feuille titre="Préparer un voyage" onFermer={fermerFeuille}>
      <form onSubmit={creer} noValidate>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={40} placeholder="Italie, week-end à Lille…" erreur={erreur} autoFocus />
        <div><small>Départ</small><Calendrier jour={depart} onChange={setDepart} /></div>
        <div class="act"><button class="pri">Créer</button></div>
      </form>
    </Feuille>
  );
}

function DossierVoyages() {
  const t = etat.tables;
  const cours = voyagesPar(t, 'cours')[0];
  const venir = voyagesPar(t, 'venir')[0];
  return <Dossier vers={adresse('voyages')} icone="carte" titre="Voyages" nombre={t.Voyages.length} detail={cours ? nomVoyage(cours) + ' en cours' : venir ? 'Prochain : ' + nomVoyage(venir) : ''} />;
}

export const voyages: Module = {
  id: 'voyages', titre: 'Voyages', icone: 'carte', tables: ['Voyages', 'Etapes', 'Voyage_lignes'], routes: { voyages: Voyages }, onglet: 'projets', carteProjets: DossierVoyages,
};
