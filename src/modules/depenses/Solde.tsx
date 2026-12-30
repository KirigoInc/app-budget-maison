import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Barre, Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { detailSolde, parDate, solde } from '../../noyau/calculs';
import { aujourdhui, dire, direJour } from '../../noyau/dates';
import { iconeCategorie } from '../budgets';
import { annoncer, autre, etat, modifier, nomDe, nouvelId, poser, retirer } from '../../noyau/magasin';
import type { Personne } from '../../noyau/types';

/** Bloc « qui doit combien » de l'accueil commun. */
export function CarteSolde() {
  const s = solde(etat.tables);
  const doit: Personne = s > 0 ? 'B' : 'A';
  return (
    <div class="owe">
      <p>{s === 0 ? <><b>Vous êtes quittes</b><br /><small>Rien à se rembourser</small></>
        : <><b class="n">{euros(Math.abs(s))}</b><br /><small>{nomDe(doit)} doit à {nomDe(autre(doit))}</small></>}</p>
      <div class="boutons">
        <button class="sec" onClick={() => montrer(() => <Equilibre />)}>Équilibre</button>
        <button class={s ? 'pri' : 'sec'} onClick={() => montrer(() => <Regler />)}>{s ? 'Régler' : 'Historique'}</button>
      </div>
    </div>
  );
}

const PERSONNES: Personne[] = ['A', 'B'];
const LIGNES_VISIBLES = 15;

/** Le calcul du solde : ce que chacun a avancé, puis le détail avec une colonne par personne. */
function Equilibre() {
  const [tout, setTout] = useState(false);
  const detail = detailSolde(etat.tables);
  const { lignes, A, B } = detail;
  const ecart = Math.abs(A - B);
  const doit: Personne = A > B ? 'B' : 'A';
  const annee = aujourdhui().slice(0, 4);
  const jour = (d: string) => dire(d, { day: 'numeric', month: 'short', ...(d.startsWith(annee) ? {} : { year: 'numeric' }) });
  // La liste grandit avec les mois : les plus récentes d'abord, le reste se déplie.
  const visibles = tout ? lignes : lignes.slice(0, LIGNES_VISIBLES);
  return (
    <Feuille titre="Équilibre" onFermer={fermerFeuille}>
      <div class="ecart"><p>{ecart ? `${nomDe(doit)} doit à ${nomDe(autre(doit))}` : 'Vous êtes quittes'}</p><p class="big n">{euros(ecart)}</p></div>
      {lignes.length === 0 ? <p class="s">Aucune dépense commune pour l’instant.</p> : <>
        <div class="encart">
          {PERSONNES.map((p) => <div key={p} class={'avance p-' + p}>
            <p class="top"><span>{nomDe(p)} a avancé pour {nomDe(autre(p))}</span><b class="n">{euros(detail[p])}</b></p>
            <Barre valeur={detail[p]} max={Math.max(A, B)} /></div>)}
          <p class="calcul">{euros(Math.max(A, B))} − {euros(Math.min(A, B))} = <b class="n">{euros(ecart)}</b></p>
        </div>
        <table class="avances">
          <thead><tr><th scope="col">Qui a avancé</th>{PERSONNES.map((p) => <th scope="col" key={p}>{nomDe(p)}</th>)}</tr></thead>
          <tbody>{visibles.map((l) => <tr key={l.id}>
            <th scope="row"><div><Pastille nom={l.depense ? iconeCategorie(l.depense.categorie_id) : 'revenu'} />
              <span><b>{l.depense?.nom ?? 'Remboursement'}</b><small>{jour(l.date)}{l.depense && <>, <span class="n">sur {euros(l.depense.montant)}</span></>}</small></span></div></th>
            {PERSONNES.map((p) => <td key={p}>{l.par === p && <b class={'n p-' + p}>{euros(l.avance)}</b>}</td>)}</tr>)}
            {visibles.length < lignes.length && <tr><td colSpan={3}><button type="button" class="sec large" onClick={() => setTout(true)}>Voir les {lignes.length} lignes</button></td></tr>}</tbody>
          <tfoot><tr><th scope="row">Total</th>{PERSONNES.map((p) => <td key={p}><b class="n">{euros(detail[p])}</b></td>)}</tr></tfoot>
        </table></>}
    </Feuille>
  );
}

function Regler() {
  const s = solde(etat.tables);
  const [de, setDe] = useState<Personne>(s >= 0 ? 'B' : 'A');
  const [saisie, setSaisie] = useState(montantSaisi(Math.abs(s)));
  const [erreur, setErreur] = useState('');
  const passes = parDate(etat.tables.Reglements);
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const montant = lireMontant(saisie);
    if (!montant) return setErreur('Indique un montant.');
    const annuler = modifier([poser('Reglements', nouvelId(), { date: aujourdhui(), de, montant })]);
    fermerFeuille();
    annoncer('Remboursement noté', annuler);
  };
  return (
    <Feuille titre="Noter un remboursement" onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <p class="s">L’appli ne fait pas de virement : elle note que l’argent a été versé.</p>
        <Segment etiquette="Qui verse" valeur={de} options={(['A', 'B'] as Personne[]).map((p) => [p, `${nomDe(p)} à ${nomDe(autre(p))}`])} onChange={setDe} />
        <GrandMontant valeur={saisie} onInput={setSaisie} />
        <p class="err" role="alert">{erreur}</p>
        <button class="pri">Enregistrer</button>
      </form>
      {passes.length > 0 && <div><h2 class="titre">Remboursements passés</h2>{passes.slice(0, 20).map((r) => (
        <div class="row" key={r.id}><Pastille nom="revenu" />
          <span><b>{nomDe(r.de)} à {nomDe(autre(r.de))}</b><small>{direJour(r.date)}</small></span><b class="n">{euros(r.montant)}</b>
          <button type="button" class="rond" aria-label={`Supprimer ce remboursement de ${euros(r.montant)}`} onClick={() => {
            const annuler = modifier([retirer('Reglements', r.id)]);
            fermerFeuille();
            annoncer('Remboursement supprimé', annuler);
          }}><Icone nom="croix" /></button></div>))}</div>}
    </Feuille>
  );
}
