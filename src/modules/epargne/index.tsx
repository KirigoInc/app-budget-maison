import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Anneau, Barre, Champ, Feuille, Point, Retour, Segment } from '../../composants/ui';
import { euros, eurosRonds, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { net, parDate } from '../../noyau/calculs';
import { aujourdhui, direJour } from '../../noyau/dates';
import { annoncer, complet, etat, modifier, moi, nomDe, nouvelId, poser, retirer } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import { delier } from '../../noyau/liens';
import type { Epargne, Personne, Versement } from '../../noyau/types';
import { LigneDepense } from '../depenses/Ligne';
import { compteDe, creerSiBesoin, epargne, estCompte, nomEpargne, ouvrirEpargne, totalEpargne, versementsDe } from './donnees';

const Ligne = ({ epargne: e }: { epargne: Epargne }) => {
  const total = totalEpargne(e.id);
  return <a class="cat" href={adresse('epargne', e.id)}><Pastille nom="epargne" /><div>
    <span><b>{estCompte(e.id) ? nomEpargne(e) : e.nom}</b><span class="n">{euros(total)}{e.cible ? ` sur ${euros(e.cible)}` : ''}</span></span>{!!e.cible && <Barre valeur={total} max={e.cible} />}</div></a>;
};

/** Le compte d'une personne d'abord, puis ses projets. */
const deLaPersonne = (p: Personne) => [compteDe(p), ...etat.tables.Epargne.filter((e) => e.personne === p && !estCompte(e.id))];

/** Épargne à deux puis celle de chacun, affichée sur l'écran Projets. */
export function ListeEpargne() {
  const communes = etat.tables.Epargne.filter((e) => !e.personne);
  return (
    <>
      <h2>Épargne{complet() && ' à deux'}</h2>
      {communes.length > 0 && <div class="bulle liste">{communes.map((e) => <Ligne key={e.id} epargne={e} />)}</div>}
      <button class="sec large" onClick={() => montrer(() => <FicheEpargne />)}>Créer un projet d’épargne</button>
      {complet() && (['A', 'B'] as const).map((p) => <div key={p}><h2>Épargne de {nomDe(p)}</h2><div class="bulle liste">{deLaPersonne(p).map((e) => <Ligne key={e.id} epargne={e} />)}</div></div>)}
    </>
  );
}

/** Bloc de l'espace d'une personne. */
export function CarteCompte({ personne: p }: { personne: Personne }) {
  if (!complet()) return null;
  const compte = compteDe(p);
  return (
    <div class="owe"><p><b class="n">{euros(somme(deLaPersonne(p), (e) => totalEpargne(e.id)))}</b><br /><small>Épargne de {nomDe(p)}</small></p>
      <div class="boutons"><a class="sec lien" style={{ padding: '0 16px' }} href={adresse('epargne', compte.id)}>Voir</a>
        <button class="pri" onClick={() => montrer(() => <Verser epargne={compte} />)}>Transférer</button></div></div>
  );
}

const nomSens = (v: Versement) => (v.sens === 'depart' ? 'Déjà épargné avant l’appli' : v.sens === 'retrait' ? 'Repris' : 'Mis de côté');

function DetailEpargne({ suite }: { suite: string[] }) {
  const e = ouvrirEpargne(suite[0] ?? '');
  if (!e) return <><div class="head"><Retour vers={adresse('projets')}>Projets</Retour><h1>Épargne</h1></div><section><ListeEpargne /></section></>;
  const total = totalEpargne(e.id);
  const versements = parDate(versementsDe(e.id));
  const payees = parDate(etat.tables.Depenses.filter((d) => d.epargne_id === e.id));
  const reel = !!epargne(e.id);
  return (
    <>
      <div class="hero"><Retour vers={adresse('projets')}>Projets</Retour><h1>{nomEpargne(e)}</h1>
        <div class="bulle tete"><div><p class="big n">{eurosRonds(total)}</p>
        {e.cible ? <small>{total >= e.cible ? 'Objectif atteint' : `Reste ${euros(e.cible - total)}`} sur {euros(e.cible)}.</small> : <small>mis de côté</small>}</div>{!!e.cible && <Anneau valeur={total} max={e.cible} />}</div></div>
      <section>
        {!!e.mensuel && <p style={{ marginTop: '16px' }}>Prévu : <b class="n">{euros(e.mensuel)}</b> par mois{e.personne ? '' : ' et par personne'}.</p>}
        <button class="pri large" onClick={() => montrer(() => <Verser epargne={e} />)}>{e.personne ? 'Transférer' : 'Mettre de côté'}</button>
        {reel && <button class="sec large" onClick={() => montrer(() => <FicheEpargne epargne={e} />)}>{e.personne ? 'Modifier' : 'Modifier ce projet'}</button>}
        {payees.length > 0 && <><h2 class="top">Payé avec cette épargne<span class="n">{euros(somme(payees, (d) => net(etat.tables, d)))}</span></h2><div class="bulle liste">{payees.map((d) => <LigneDepense key={d.id} depense={d} />)}</div></>}
        <h2>Versements</h2>
        {versements.length > 0 && <div class="bulle liste">{versements.map((v) => <div class="row" key={v.id}><Pastille nom="revenu" /><span><b>{e.personne ? nomSens(v) : nomDe(v.personne)}</b><small><Point espace={v.personne} />{!e.personne && v.sens && nomSens(v) + ', '}{direJour(v.date)}</small></span><b class="n">{v.sens === 'retrait' && '− '}{euros(v.montant)}</b>
          <button class="rond" aria-label={`Supprimer le versement de ${euros(v.montant)}`} onClick={() => annoncer('Versement supprimé', modifier([retirer('Versements', v.id)]))}><Icone nom="croix" /></button></div>)}</div>}
        {!versements.length && <p class="s">Aucun versement. L’appli note l’argent mis de côté, elle ne fait pas de virement.</p>}
      </section>
    </>
  );
}

const AIDES: Record<Versement['sens'], string> = {
  '': 'Cette somme apparaît sur la ligne « Mis de côté » du mois, pas dans les dépenses.',
  retrait: 'L’argent revient sur le compte courant : il s’ajoute à ce qu’il reste ce mois-ci.',
  depart: 'Ce qui était déjà sur ce compte avant l’appli. Cela ne change le reste d’aucun mois.',
};

function Verser({ epargne: e }: { epargne: Epargne }) {
  const [sens, setSens] = useState<Versement['sens']>('');
  const [choisie, setPersonne] = useState<Personne>(moi());
  const [saisie, setSaisie] = useState(montantSaisi(e.mensuel));
  const [erreur, setErreur] = useState('');
  const personne = e.personne || choisie;
  const total = totalEpargne(e.id);
  return (
    <Feuille titre={e.personne ? 'Transférer' : 'Mettre de côté'} onFermer={fermerFeuille}>
      <form noValidate onSubmit={(ev) => {
        ev.preventDefault();
        const montant = lireMontant(saisie);
        if (!montant) return setErreur('Indique un montant.');
        if (sens === 'retrait' && montant > total) return setErreur(`Il n’y a que ${euros(total)} à reprendre.`);
        const annuler = modifier([creerSiBesoin(e), poser('Versements', nouvelId(), { date: aujourdhui(), epargne_id: e.id, personne, montant, sens })]);
        fermerFeuille();
        annoncer(sens === 'retrait' ? 'Retrait noté' : 'Versement noté', annuler);
      }}>
        {complet() && <Segment<Versement['sens']> etiquette="Sens" valeur={sens} options={[['', 'Mettre'], ['retrait', 'Reprendre'], ['depart', 'Déjà dessus']]} onChange={(x) => { setSens(x); setErreur(''); }} />}
        {!e.personne && <Segment etiquette="Qui met de côté" valeur={choisie} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPersonne} />}
        <GrandMontant valeur={saisie} onInput={setSaisie} autoFocus />
        <p class="s">{AIDES[sens]}</p>
        <p class="err" role="alert">{erreur}</p>
        <button class="pri">Enregistrer</button>
      </form>
    </Feuille>
  );
}

function FicheEpargne({ epargne: e }: { epargne?: Epargne }) {
  const [nom, setNom] = useState(e?.nom ?? '');
  const [pour, setPour] = useState<Personne | ''>(e?.personne ?? '');
  const [cible, setCible] = useState(montantSaisi(e?.cible ?? null));
  const [mensuel, setMensuel] = useState(montantSaisi(e?.mensuel ?? null));
  const [erreur, setErreur] = useState('');
  const enregistrer = (ev: Event) => {
    ev.preventDefault();
    const [c, m] = [cible, mensuel].map((x) => (x.trim() ? lireMontant(x) : 0));
    if (!nom.trim()) return setErreur('Donne un nom à ce projet.');
    if (c === null || m === null) return setErreur('Un des montants n’est pas lisible.');
    const id = e?.id ?? nouvelId();
    const annuler = modifier([poser('Epargne', id, { nom: nom.trim(), cible: c || null, mensuel: m || null, ...(!e && { personne: pour }) })]);
    fermerFeuille();
    if (!e) aller('epargne', id);
    annoncer(e ? 'Projet modifié' : 'Projet créé', annuler);
  };
  return (
    <Feuille titre={e ? 'Modifier ce projet' : 'Créer un projet d’épargne'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={50} placeholder="Fonds de secours, travaux…" autoFocus={!e} />
        {!e && complet() && <div><small>Pour qui ?</small><Segment<Personne | ''> etiquette="Pour qui" valeur={pour} options={[['', 'À deux'], ['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPour} /></div>}
        <Champ titre="Objectif, en euros" value={cible} onInput={setCible} inputMode="decimal" placeholder="Facultatif" />
        <Champ titre={pour ? 'Par mois, en euros' : 'Par mois et par personne, en euros'} value={mensuel} onInput={setMensuel} inputMode="decimal" placeholder="Facultatif" />
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {e && !estCompte(e.id) && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([...delier('Epargne', e.id), ...versementsDe(e.id).map((v) => retirer('Versements', v.id)), retirer('Epargne', e.id)]);
            fermerFeuille();
            aller('projets');
            annoncer('Projet et versements supprimés', annuler);
          }}>Supprimer</button>}
          <button class="pri">Enregistrer</button></div>
      </form>
    </Feuille>
  );
}

export const moduleEpargne: Module = { id: 'epargne', titre: 'Épargne', icone: 'revenu', tables: ['Epargne', 'Versements'], routes: { epargne: DetailEpargne }, onglet: 'projets' };
