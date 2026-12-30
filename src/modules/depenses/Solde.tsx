import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { detailSolde, parDate, solde } from '../../noyau/calculs';
import { aujourdhui, direJour } from '../../noyau/dates';
import { iconeCategorie } from '../budgets';
import { annoncer, autre, etat, modifier, nomDe, nouvelId, poser, retirer } from '../../noyau/magasin';
import type { ComponentChildren } from 'preact';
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

const signe = (c: number) => (c < 0 ? '− ' : c > 0 ? '+ ' : '') + euros(Math.abs(c));

/** Le calcul du solde, ligne par ligne. */
function Equilibre() {
  const { crediteur, debiteur, total, avance, recu, reglements } = detailSolde(etat.tables);
  const [c, d] = [nomDe(crediteur), nomDe(debiteur)];
  const depenses = (g: typeof avance) => g.lignes.map(({ depense: x, effet }) => (
    <LigneEffet key={x.id} icone={iconeCategorie(x.categorie_id)} nom={x.nom} detail={`${direJour(x.date)}, sur\u00a0${euros(x.montant)}`} effet={effet} />));
  return (
    <Feuille titre="Équilibre" onFermer={fermerFeuille}>
      <div class="encart lines">
        <div><span>Payé par {c}, part de {d}</span><b class="n">{signe(avance.total)}</b></div>
        <div><span>Payé par {d}, part de {c}</span><b class="n">{signe(recu.total)}</b></div>
        {reglements.lignes.length > 0 && <div><span>Remboursements</span><b class="n">{signe(reglements.total)}</b></div>}
        <div class="total"><b>{total ? `${d} doit à ${c}` : 'Vous êtes quittes'}</b><b class="n">{euros(total)}</b></div>
      </div>
      <Groupe titre={`Payé par ${c}`} aide={`Part de ${d}, à ajouter`}>{depenses(avance)}</Groupe>
      <Groupe titre={`Payé par ${d}`} aide={`Part de ${c}, à déduire`}>{depenses(recu)}</Groupe>
      <Groupe titre="Remboursements">{reglements.lignes.map(({ reglement: r, effet }) => (
        <LigneEffet key={r.id} icone="revenu" nom={`${nomDe(r.de)} à ${nomDe(autre(r.de))}`} detail={direJour(r.date)} effet={effet} />))}</Groupe>
    </Feuille>
  );
}

const LigneEffet = ({ icone, nom, detail, effet }: { icone: string; nom: string; detail: string; effet: number }) => (
  <div class="row"><Pastille nom={icone} /><span><b>{nom}</b><small>{detail}</small></span><b class="n">{signe(effet)}</b></div>
);

/** Les plus récentes d'abord ; le reste se déplie, car la liste grandit avec les mois. */
function Groupe({ titre, aide, children }: { titre: string; aide?: string; children: ComponentChildren[] }) {
  const [tout, setTout] = useState(false);
  if (!children.length) return null;
  const visibles = tout ? children : children.slice(0, 10);
  return (
    <div><h2 class="titre">{titre}</h2>{aide && <p class="s">{aide}</p>}
      {visibles}
      {visibles.length < children.length && <button type="button" class="sec large" onClick={() => setTout(true)}>Voir les {children.length} lignes</button>}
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
