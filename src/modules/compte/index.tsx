import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { GrandMontant } from '../../composants/montant';
import { Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant } from '../../noyau/argent';
import { mouvementsDe, prevuSurCompte } from '../../noyau/calculs';
import { aujourdhui, dire, direJour } from '../../noyau/dates';
import { annoncer, etat, moi, nomDe } from '../../noyau/magasin';
import type { Personne } from '../../noyau/types';
import { enregistrerRepere, repereDe, repereDepuis, soldeCompte } from './donnees';

const signe = (c: number) => (c < 0 ? '− ' : '') + euros(Math.abs(c));
const MOUVEMENTS_VISIBLES = 15;

/** Solde du compte courant, dans l'espace d'une personne. Seul son titulaire le recale : l'autre ne voit pas les dépenses cachées. */
export function CarteCourant({ personne: p }: { personne: Personne }) {
  const r = repereDe(p);
  const auj = aujourdhui();
  if (!r) {
    return p === moi() ? <div class="owe"><p><b>Compte courant</b><br /><small>Suis le solde de ta banque ici</small></p>
      <div class="boutons"><button class="sec" onClick={() => montrer(() => <Recaler />)}>Noter mon solde</button></div></div> : null;
  }
  const solde = soldeCompte(etat.tables, p, r, auj);
  const prevu = prevuSurCompte(etat.tables, p, auj);
  return (
    <div class="owe"><p><b class={'n' + (solde < 0 ? ' over' : '')}>{signe(solde)}</b><br /><small>Compte courant de {nomDe(p)}</small>
      {prevu !== 0 && <><br /><small>Environ {signe(solde + prevu)} en fin de mois</small></>}</p>
      {p === moi() && <div class="boutons"><button class="sec" onClick={() => montrer(() => <Recaler />)}>Recaler</button></div>}</div>
  );
}

function Recaler() {
  const p = moi();
  const auj = aujourdhui();
  const r = repereDe(p);
  const attendu = r && soldeCompte(etat.tables, p, r, auj);
  const [saisie, setSaisie] = useState('');
  const [decouvert, setDecouvert] = useState(attendu !== null && attendu < 0);
  const [erreur, setErreur] = useState('');
  const montant = lireMontant(saisie);
  const solde = montant === null ? null : decouvert ? -montant : montant;
  const ecart = solde !== null && attendu !== null ? solde - attendu : null;
  const mouvements = r ? mouvementsDe(etat.tables, p, r.depuis, auj) : [];
  return (
    <Feuille titre="Compte courant" onFermer={fermerFeuille}>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        if (solde === null) return setErreur('Indique le solde affiché par ta banque.');
        const annuler = enregistrerRepere(p, repereDepuis(etat.tables, p, solde, auj));
        fermerFeuille();
        annoncer(r ? 'Solde recalé' : 'Solde noté', annuler);
      }}>
        <p class="s">{r ? 'Recopie le solde affiché par ta banque. L’appli repart de là.'
          : 'Recopie le solde affiché par ta banque. L’appli le fera évoluer avec tout ce que tu notes à partir d’aujourd’hui.'}</p>
        <GrandMontant valeur={saisie} onInput={setSaisie} autoFocus />
        <Segment etiquette="Sens du solde" valeur={decouvert} options={[[false, 'Positif'], [true, 'À découvert']]} onChange={setDecouvert} />
        {attendu !== null && <p class="encart apres" aria-live="polite"><small>L’appli pensait : {signe(attendu)}</small>
          {ecart !== null && <><b>{ecart === 0 ? 'Tout est raccord' : `${euros(Math.abs(ecart))} de ${ecart > 0 ? 'plus' : 'moins'} à la banque`}</b>
            {ecart !== 0 && <small>{ecart < 0 ? 'Une dépense a peut-être été oubliée.' : 'Un paiement n’est peut-être pas encore passé, ou un revenu a été oublié.'}</small>}</>}</p>}
        {!r && <p class="s aide">Note d’abord tes dépenses d’aujourd’hui déjà passées à la banque, sinon elles seront retirées une deuxième fois.</p>}
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {r && <button type="button" class="sec" onClick={() => { const annuler = enregistrerRepere(p, null); fermerFeuille(); annoncer('Compte courant plus suivi', annuler); }}>Ne plus suivre</button>}
          <button class="pri">Enregistrer</button></div>
      </form>
      {mouvements.length > 0 && <div><h2 class="titre">Compté depuis le {dire(r!.depuis, { day: 'numeric', month: 'long' })}</h2>
        {mouvements.slice(0, MOUVEMENTS_VISIBLES).map((m) => <div class="row" key={m.id}><span class="nom"><b>{m.nom}</b><small>{direJour(m.date)}</small></span><b class="n">{m.montant < 0 ? '− ' : '+ '}{euros(Math.abs(m.montant))}</b></div>)}
        {mouvements.length > MOUVEMENTS_VISIBLES && <p class="s aide">Et {mouvements.length - MOUVEMENTS_VISIBLES} autres plus anciens.</p>}</div>}
    </Feuille>
  );
}
