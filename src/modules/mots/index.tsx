import { useState } from 'preact/hooks';
import { montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { euros } from '../../noyau/argent';
import { aujourdhui, direJour } from '../../noyau/dates';
import { annoncer, autre, complet, modifier, moi, nomDe, nouvelId, poser } from '../../noyau/magasin';
import type { Module } from '../../noyau/registre';
import type { Depense } from '../../noyau/types';
import { FicheDepense } from '../depenses/Formulaire';
import { motsDe, motsNonLus } from './donnees';

/** Conversation sur une dépense, en haut de sa fiche. */
export function Mots({ depense: d }: { depense: Depense }) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState('');
  // Une dépense cachée n'existe pas pour l'autre.
  if (!complet() || d.cache_par) return null;
  const mots = motsDe(d.id);
  const nonLus = mots.filter((m) => m.auteur !== moi() && !m.vu);
  const vus = () => nonLus.map((m) => poser('Mots', m.id, { vu: true }));
  const envoyer = (e: Event) => {
    e.preventDefault();
    if (!texte.trim()) return;
    modifier([...vus(), poser('Mots', nouvelId(), { depense_id: d.id, auteur: moi(), date: aujourdhui(), texte: texte.trim(), vu: false })]);
    setTexte('');
    annoncer('Mot envoyé');
  };
  if (!mots.length && !ouvert) return <button type="button" class="sec" onClick={() => setOuvert(true)}>Laisser un mot à {nomDe(autre())}</button>;
  return (
    <div class="encart" role="group" aria-label="Mots sur cette dépense">
      {mots.map((m) => <div key={m.id}><small>{nomDe(m.auteur)}, {direJour(m.date).toLowerCase()}{m.auteur === moi() && m.vu && ', vu'}</small><p class="mot">{m.texte}</p></div>)}
      {nonLus.length > 0 && <button type="button" class="pri" onClick={() => modifier(vus())}>J’ai vu</button>}
      <form class="repondre" onSubmit={envoyer}>
        <input class="f" value={texte} maxLength={300} autoComplete="off" onInput={(e) => setTexte(e.currentTarget.value)}
          aria-label={`Mot pour ${nomDe(autre())}`} placeholder={mots.length ? 'Répondre' : 'C’est pour quoi ?'} />
        <button class="sec">Envoyer</button>
      </form>
    </div>
  );
}

/** Bloc de l'accueil : les mots que l'autre a laissés et qui attendent une lecture. */
function CarteMots() {
  const liste = motsNonLus();
  return liste.length ? (
    <><h2>Pour toi</h2><div class="bulle liste">{liste.map(({ mot, depense: d }) => (
      <button class="row" key={mot.id} onClick={() => montrer(() => <FicheDepense depense={d} />)}><Pastille nom="mot" />
        <span><b>{nomDe(mot.auteur)} : {mot.texte}</b><small>{d.nom}, {euros(d.montant)}</small></span></button>))}</div></>
  ) : null;
}

export const mots: Module = { id: 'mots', titre: 'Mots', icone: 'mot', tables: ['Mots'], routes: {}, carteAccueil: CarteMots };
