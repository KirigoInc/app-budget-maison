import { useState } from 'preact/hooks';
import { Calendrier } from '../../composants/calendrier';
import { ChampDirect, Compteur, MontantDirect } from '../../composants/direct';
import { Icone, Pastille, teinte } from '../../composants/icones';
import { Anneau, Barre, Retour, Segment } from '../../composants/ui';
import { euros, eurosRonds, somme } from '../../noyau/argent';
import { net } from '../../noyau/calculs';
import { dire, direJour, majuscule } from '../../noyau/dates';
import { delier } from '../../noyau/liens';
import { annoncer, etat, modifier, nouvelId, poser, retirer } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Etape, Voyage, VoyageLigne } from '../../noyau/types';
import { ouvrirAjout } from '../accueil/Ajout';
import { iconeCategorie, nomCategorie } from '../budgets';
import { duVoyage } from '../depenses/donnees';
import { LigneDepense } from '../depenses/Ligne';
import { epargneDuVoyage, epargnerPour } from '../epargne/donnees';
import { Monnaie } from './Monnaie';
import { etapesDe, etatDe, fraisDe, joursDe, lignesDe, mensualite, moisAvant, nomVoyage, periode, totalEtape, totalFrais, totalPrevu, totalReel } from './donnees';

export const Parcours = ({ voyage: v }: { voyage: Voyage }) => {
  const etapes = etapesDe(etat.tables, v.id);
  return etapes.length ? <div class="way">{etapes.map((e) => <span key={e.id} style={{ flex: e.jours }}>{e.ville || 'Étape'} {e.jours} j</span>)}</div> : null;
};
export const ecart = (prevu: number, reel: number) =>
  reel === prevu ? 'Comme prévu' : `${euros(Math.abs(reel - prevu))} de ${reel > prevu ? 'plus' : 'moins'} que prévu`;

export function FicheVoyage({ voyage: v }: { voyage: Voyage }) {
  const t = etat.tables;
  const [vue, setVue] = useState<'prevu' | 'reel'>(etatDe(t, v) === 'venir' ? 'prevu' : 'reel');
  const prevu = totalPrevu(t, v.id);
  const reel = totalReel(t, v.id);
  const jours = joursDe(t, v.id);
  return (
    <>
      <div class="hero commun">
        <Retour vers={adresse('voyages')}>Voyages</Retour>
        <ChampDirect classe="vn" etiquette="Nom du voyage" placeholder="Nom du voyage" valeur={v.nom} max={40} onChange={(nom) => modifier([poser('Voyages', v.id, { nom: nom.trim() })])} />
        <p style={{ marginBottom: '12px' }}>{periode(t, v)}</p>
        <Segment etiquette="Vue du voyage" valeur={vue} options={[['prevu', 'Prévu'], ['reel', 'Dépensé']]} onChange={setVue} />
        <div class="bulle">{vue === 'prevu' ? <><p class="big n">{eurosRonds(prevu)}</p><small>{euros(Math.round(prevu / 2))} chacun{jours > 0 && `, ${jours} jour${jours > 1 ? 's' : ''}`}</small><Parcours voyage={v} /></>
          : <div class="tete"><div><p class="big n">{eurosRonds(reel)}</p>
            <small>{euros(prevu)} prévus. {etatDe(t, v) === 'fini' ? ecart(prevu, reel) : reel > prevu ? `Dépassé de ${euros(reel - prevu)}` : `Reste ${euros(prevu - reel)}`}.</small></div><Anneau valeur={reel} max={prevu} alerte={reel > prevu} /></div>}</div>
      </div>
      {vue === 'prevu' ? <Prevu voyage={v} total={prevu} /> : <Reel voyage={v} />}
    </>
  );
}

function Reel({ voyage: v }: { voyage: Voyage }) {
  const liste = duVoyage(v.id);
  const parCat = [...Map.groupBy(liste, (d) => d.categorie_id)].map(([id, l]) => ({ id, total: somme(l, (d) => net(etat.tables, d)) })).sort((a, b) => b.total - a.total);
  return (
    <section>
      {parCat.length > 0 && <><h2>Par catégorie</h2><div class="bulle liste">{parCat.map((c) => (
        <div class={'cat' + teinte(iconeCategorie(c.id))} key={c.id}><Pastille nom={iconeCategorie(c.id)} /><div><span><b>{nomCategorie(c.id)}</b><b class="n">{euros(c.total)}</b></span><Barre valeur={c.total} max={parCat[0]!.total} nue /></div></div>))}</div></>}
      <h2>Dépenses du voyage</h2>
      {liste.length > 0 && <div class="bulle liste">{liste.map((d) => <div key={d.id}><small class="dv">{direJour(d.date)}</small><LigneDepense depense={d} dansVoyage /></div>)}</div>}
      {!liste.length && <p class="s">Rien pour le moment. Une réservation payée à l’avance peut déjà être ajoutée ici.</p>}
      <button class="pri large" onClick={() => ouvrirAjout({ voyage_id: v.id })}>Ajouter une dépense à ce voyage</button>
    </section>
  );
}

const ordreSuivant = (l: { ordre: number }[]) => Math.max(0, ...l.map((x) => x.ordre)) + 1;

function Prevu({ voyage: v, total }: { voyage: Voyage; total: number }) {
  const t = etat.tables;
  const [calendrier, setCalendrier] = useState(false);
  const [mois, setMois] = useState(moisAvant(v.depart));
  const [neuf, setNeuf] = useState('');
  const frais = fraisDe(t, v.id);
  const etapes = etapesDe(t, v.id);
  const projet = epargneDuVoyage(v.id);
  const creerLigne = (champs: Partial<VoyageLigne>) => {
    const id = nouvelId();
    setNeuf(id);
    modifier([poser('Voyage_lignes', id, { voyage_id: v.id, ...champs })]);
  };
  const creerEtape = () => {
    const id = nouvelId();
    setNeuf(id);
    modifier([poser('Etapes', id, { voyage_id: v.id, ville: '', jours: 2, ordre: ordreSuivant(etapes) }), ...lignesParDefaut(v.id, id)]);
  };
  const supprimer = () => {
    const annuler = modifier([...delier('Voyages', v.id), ...t.Voyage_lignes.filter((l) => l.voyage_id === v.id).map((l) => retirer('Voyage_lignes', l.id)),
      ...t.Etapes.filter((e) => e.voyage_id === v.id).map((e) => retirer('Etapes', e.id)), retirer('Voyages', v.id)]);
    aller('voyages');
    annoncer('Voyage supprimé, dépenses conservées', annuler);
  };
  return (
    <section>
      <h2>Départ</h2>
      <button class="sec large" style={{ marginTop: 0 }} aria-expanded={calendrier} onClick={() => setCalendrier(!calendrier)}>
        {majuscule(dire(v.depart, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</button>
      {calendrier && <Calendrier jour={v.depart} onChange={(depart) => { modifier([poser('Voyages', v.id, { depart })]); setCalendrier(false); setMois(moisAvant(depart)); }} />}
      <Monnaie voyage={v} />
      <h2 class="top">Frais généraux <span class="n">{euros(totalFrais(t, v.id))}</span></h2>
      <div class={frais.length ? 'bulle gen' : 'gen'}>{frais.map((l) => <LignePrevue key={l.id} ligne={l} exemple="Assurance" autoFocus={l.id === neuf} />)}</div>
      <button class="sec" style={{ marginTop: '10px' }} onClick={() => creerLigne({ mode: 'fixe', ordre: ordreSuivant(frais) })}>Ajouter un frais</button>
      <h2>Étapes</h2>
      {etapes.map((e, i) => <BlocEtape key={e.id} etape={e} avant={etapes[i - 1]} apres={etapes[i + 1]} neuf={neuf} onLigne={creerLigne} />)}
      <button class="sec large" onClick={creerEtape}>Ajouter une étape</button>
      {total > 0 && etatDe(t, v) === 'venir' && <>
        <h2>Épargner pour ce voyage</h2>
        {projet ? <a class="carte" href={adresse('epargne', projet.id)}><b>{projet.nom}</b><small>Ouvrir le projet d’épargne</small></a> : <>
          <div class="bulle top"><Compteur valeur={mois} unite="mois" max={60} etiquette="Durée d’épargne" onChange={setMois} />
            <p style={{ textAlign: 'right' }}><b class="n">{euros(mensualite(total, mois))}</b><br /><small>par mois et par personne</small></p></div>
          <button class="pri large" onClick={() => {
            const { id, annuler } = epargnerPour(v.id, 'Voyage ' + nomVoyage(v), total, mensualite(total, mois));
            aller('epargne', id);
            annoncer('Projet d’épargne créé', annuler);
          }}>Créer le projet d’épargne</button></>}
      </>}
      <button class="large danger" onClick={supprimer}>Supprimer ce voyage</button>
    </section>
  );
}

export const lignesParDefaut = (voyage_id: string, etape_id: string) => ['Logement', 'Repas'].map((nom, i) =>
  poser('Voyage_lignes', nouvelId(), { voyage_id, etape_id, nom, montant: null, mode: 'jour', ordre: i + 1 }));

function LignePrevue({ ligne: l, exemple, autoFocus, parJour }: { ligne: VoyageLigne; exemple: string; autoFocus?: boolean; parJour?: boolean }) {
  const nom = l.nom || 'cette ligne';
  return (
    <div class="ln">
      <ChampDirect etiquette="Nom de la dépense prévue" placeholder={exemple} valeur={l.nom} max={40} autoFocus={autoFocus} onChange={(x) => modifier([poser('Voyage_lignes', l.id, { nom: x.trim() })])} />
      <MontantDirect etiquette={`Montant prévu pour ${nom}`} placeholder="0" valeur={l.montant} onChange={(montant) => modifier([poser('Voyage_lignes', l.id, { montant })])} />
      {parJour && <button type="button" class="u" aria-label={`${l.mode === 'jour' ? 'Par jour' : 'Montant fixe'} pour ${nom}, changer`}
        onClick={() => modifier([poser('Voyage_lignes', l.id, { mode: l.mode === 'jour' ? 'fixe' : 'jour' })])}>{l.mode === 'jour' ? 'par jour' : 'fixe'}</button>}
      <button type="button" aria-label={`Supprimer ${nom}`} onClick={() => annoncer('Ligne supprimée', modifier([retirer('Voyage_lignes', l.id)]))}><Icone nom="croix" /></button>
    </div>
  );
}

function BlocEtape({ etape: e, avant, apres, neuf, onLigne }: { etape: Etape; avant?: Etape; apres?: Etape; neuf: string; onLigne: (c: Partial<VoyageLigne>) => void }) {
  const lignes = lignesDe(etat.tables, e.id);
  const nom = e.ville || 'cette étape';
  const echanger = (autre: Etape) => modifier([poser('Etapes', e.id, { ordre: autre.ordre }), poser('Etapes', autre.id, { ordre: e.ordre })]);
  return (
    <div class="step">
      <div class="top"><ChampDirect classe="name" etiquette="Ville" placeholder="Nom de la ville" valeur={e.ville} max={40} autoFocus={e.id === neuf} onChange={(ville) => modifier([poser('Etapes', e.id, { ville: ville.trim() })])} />
        <b class="n">{euros(totalEtape(etat.tables, e))}</b></div>
      <div class="top"><Compteur valeur={e.jours} unite={e.jours > 1 ? 'jours' : 'jour'} etiquette={`Durée de ${nom}`} onChange={(jours) => modifier([poser('Etapes', e.id, { jours })])} />
        <div style={{ display: 'flex' }}>
          {avant && <button class="rond" aria-label={`Monter ${nom}`} onClick={() => echanger(avant)}><Icone nom="haut" /></button>}
          {apres && <button class="rond" aria-label={`Descendre ${nom}`} onClick={() => echanger(apres)}><Icone nom="bas" /></button>}
          <button class="rond" aria-label={`Supprimer ${nom}`} onClick={() => annoncer('Étape supprimée', modifier([...lignes.map((l) => retirer('Voyage_lignes', l.id)), retirer('Etapes', e.id)]))}><Icone nom="croix" /></button>
        </div></div>
      {lignes.map((l) => <LignePrevue key={l.id} ligne={l} exemple="Visite" parJour autoFocus={l.id === neuf} />)}
      <button style={{ fontWeight: 700, padding: 0, marginTop: '4px' }} onClick={() => onLigne({ etape_id: e.id, mode: 'fixe', ordre: ordreSuivant(lignes) })}>+ Ajouter une dépense prévue</button>
    </div>
  );
}
