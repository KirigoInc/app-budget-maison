import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Champ, Feuille, Point, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { aujourdhui } from '../../noyau/dates';
import { annoncer, modifier, moi, nomDe, nouvelId, poser } from '../../noyau/magasin';
import type { Personne, RevenuFixe } from '../../noyau/types';
import { TYPES } from '.';
import { revenusFixes } from './donnees';

const nomFixe = (r: RevenuFixe) => r.nom || TYPES.find(([t]) => t === r.type)![1];
const ouvrir = (fixe?: RevenuFixe) => montrer(() => <FicheFixe fixe={fixe} />);

export const LigneFixe = ({ fixe: r, quand }: { fixe: RevenuFixe; quand: string }) => (
  <button class="row" onClick={() => ouvrir(r)}><Pastille nom="revenu" />
    <span><b>{nomFixe(r)}</b><small><Point espace={r.personne} />{quand}</small></span><b class="n">+ {euros(r.montant)}</b></button>
);

/** Salaires et autres revenus que le script ajoute chaque mois. */
export function RevenusFixes() {
  const liste = revenusFixes();
  return (
    <>
      <h2>Salaires et revenus fixes</h2>
      {liste.length > 0 ? <div class="bulle liste">{liste.map((r) => <LigneFixe key={r.id} fixe={r} quand={`${nomDe(r.personne)}, le ${r.jour === 1 ? '1er' : r.jour} du mois`} />)}</div>
        : <p class="s">Notez vos salaires une fois, l’appli les ajoute chaque mois.</p>}
      <button class="sec large" onClick={() => ouvrir()}>Ajouter un revenu fixe</button>
    </>
  );
}

function FicheFixe({ fixe: r }: { fixe?: RevenuFixe }) {
  const [nom, setNom] = useState(r?.nom ?? '');
  const [saisie, setSaisie] = useState(montantSaisi(r?.montant ?? null));
  const [personne, setPersonne] = useState<Personne>(r?.personne ?? moi());
  const [jour, setJour] = useState(r?.jour ?? 1);
  const [erreur, setErreur] = useState('');
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const montant = lireMontant(saisie);
    if (!montant) return setErreur('Indique un montant.');
    const annuler = modifier([poser('Revenus_fixes', r?.id ?? nouvelId(), { nom: nom.trim(), montant, personne, jour, ...(!r && { type: 'salaire', debut: aujourdhui(), fin: '' }) })]);
    fermerFeuille();
    annoncer(r ? 'Revenu fixe modifié' : 'Revenu fixe ajouté', annuler);
  };
  return (
    <Feuille titre={r ? 'Modifier le revenu fixe' : 'Ajouter un revenu fixe'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <GrandMontant valeur={saisie} onInput={setSaisie} autoFocus={!r} />
        <Segment etiquette="Pour" valeur={personne} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPersonne} />
        <div><label for="jour-fixe"><small>Jour du mois</small></label>
          <select class="f" id="jour-fixe" value={jour} onChange={(e) => setJour(Number(e.currentTarget.value))}>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i === 0 ? '1er' : i + 1}</option>)}</select>
          <small class="aide">Si le montant change un mois, corrige-le sur le revenu de ce mois-là.</small></div>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={40} placeholder="Salaire" />
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {r && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([poser('Revenus_fixes', r.id, { fin: aujourdhui() })]);
            fermerFeuille();
            annoncer('Revenu arrêté, mois passés gardés', annuler);
          }}>Arrêter</button>}
          <button class="pri">Enregistrer</button></div>
      </form>
    </Feuille>
  );
}
