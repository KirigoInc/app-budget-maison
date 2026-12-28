import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { parDate, solde } from '../../noyau/calculs';
import { aujourdhui, direJour } from '../../noyau/dates';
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
      <button class={s ? 'pri' : 'sec'} onClick={() => montrer(() => <Regler />)}>{s ? 'Régler' : 'Historique'}</button>
    </div>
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
        <div class="row" key={r.id}><span class="ic"><Icone nom="revenu" /></span>
          <span><b>{nomDe(r.de)} à {nomDe(autre(r.de))}</b><small>{direJour(r.date)}</small></span><b class="n">{euros(r.montant)}</b>
          <button type="button" class="rond" aria-label={`Supprimer ce remboursement de ${euros(r.montant)}`} onClick={() => {
            const annuler = modifier([retirer('Reglements', r.id)]);
            fermerFeuille();
            annoncer('Remboursement supprimé', annuler);
          }}><Icone nom="croix" /></button></div>))}</div>}
    </Feuille>
  );
}
