import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Anneau, Barre, Champ, Feuille, Point, Retour, Segment } from '../../composants/ui';
import { euros, eurosRonds, lireMontant, montantSaisi } from '../../noyau/argent';
import { parDate } from '../../noyau/calculs';
import { aujourdhui, direJour } from '../../noyau/dates';
import { annoncer, etat, modifier, moi, nomDe, nouvelId, poser, retirer } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Epargne, Personne } from '../../noyau/types';
import { epargne, totalEpargne, versementsDe } from './donnees';

/** Liste des projets d'épargne, affichée sur l'écran Projets. */
export function ListeEpargne() {
  return (
    <>
      <h2>Épargne</h2>
      {etat.tables.Epargne.length > 0 && <div class="bulle liste">{etat.tables.Epargne.map((e) => {
        const total = totalEpargne(e.id);
        return <a class="cat" key={e.id} href={adresse('epargne', e.id)}><Pastille nom="revenu" /><div>
          <span><b>{e.nom}</b><span class="n">{euros(total)}{e.cible ? ` sur ${euros(e.cible)}` : ''}</span></span>{!!e.cible && <Barre valeur={total} max={e.cible} />}</div></a>;
      })}</div>}
      <button class="sec large" onClick={() => montrer(() => <FicheEpargne />)}>Créer un projet d’épargne</button>
    </>
  );
}

function DetailEpargne({ suite }: { suite: string[] }) {
  const e = epargne(suite[0] ?? '');
  if (!e) return <><div class="head"><Retour vers={adresse('projets')}>Projets</Retour><h1>Épargne</h1></div><section><ListeEpargne /></section></>;
  const total = totalEpargne(e.id);
  const versements = parDate(versementsDe(e.id));
  return (
    <>
      <div class="hero"><Retour vers={adresse('projets')}>Projets</Retour><h1>{e.nom}</h1>
        <div class="bulle tete"><div><p class="big n">{eurosRonds(total)}</p>
        {e.cible ? <small>{total >= e.cible ? 'Objectif atteint' : `Reste ${euros(e.cible - total)}`} sur {euros(e.cible)}.</small> : <small>mis de côté</small>}</div>{!!e.cible && <Anneau valeur={total} max={e.cible} />}</div></div>
      <section>
        {!!e.mensuel && <p style={{ marginTop: '16px' }}>Prévu : <b class="n">{euros(e.mensuel)}</b> par mois et par personne.</p>}
        <button class="pri large" onClick={() => montrer(() => <Verser epargne={e} />)}>Mettre de côté</button>
        <button class="sec large" onClick={() => montrer(() => <FicheEpargne epargne={e} />)}>Modifier ce projet</button>
        <h2>Versements</h2>
        {versements.length > 0 && <div class="bulle liste">{versements.map((v) => <div class="row" key={v.id}><Pastille nom="revenu" /><span><b>{nomDe(v.personne)}</b><small><Point espace={v.personne} />{direJour(v.date)}</small></span><b class="n">{euros(v.montant)}</b>
          <button class="rond" aria-label={`Supprimer le versement de ${euros(v.montant)}`} onClick={() => annoncer('Versement supprimé', modifier([retirer('Versements', v.id)]))}><Icone nom="croix" /></button></div>)}</div>}
        {!versements.length && <p class="s">Aucun versement. L’appli note ce que vous mettez de côté, elle ne fait pas de virement.</p>}
      </section>
    </>
  );
}

function Verser({ epargne: e }: { epargne: Epargne }) {
  const [personne, setPersonne] = useState<Personne>(moi());
  const [saisie, setSaisie] = useState(montantSaisi(e.mensuel));
  const [erreur, setErreur] = useState('');
  return (
    <Feuille titre="Mettre de côté" onFermer={fermerFeuille}>
      <form noValidate onSubmit={(ev) => {
        ev.preventDefault();
        const montant = lireMontant(saisie);
        if (!montant) return setErreur('Indique un montant.');
        const annuler = modifier([poser('Versements', nouvelId(), { date: aujourdhui(), epargne_id: e.id, personne, montant })]);
        fermerFeuille();
        annoncer('Versement noté', annuler);
      }}>
        <Segment etiquette="Qui met de côté" valeur={personne} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPersonne} />
        <GrandMontant valeur={saisie} onInput={setSaisie} autoFocus />
        <p class="s">Cette somme apparaît sur la ligne « Mis de côté » du mois, pas dans les dépenses.</p>
        <p class="err" role="alert">{erreur}</p>
        <button class="pri">Enregistrer</button>
      </form>
    </Feuille>
  );
}

function FicheEpargne({ epargne: e }: { epargne?: Epargne }) {
  const [nom, setNom] = useState(e?.nom ?? '');
  const [cible, setCible] = useState(montantSaisi(e?.cible ?? null));
  const [mensuel, setMensuel] = useState(montantSaisi(e?.mensuel ?? null));
  const [erreur, setErreur] = useState('');
  const enregistrer = (ev: Event) => {
    ev.preventDefault();
    const [c, m] = [cible, mensuel].map((x) => (x.trim() ? lireMontant(x) : 0));
    if (!nom.trim()) return setErreur('Donne un nom à ce projet.');
    if (c === null || m === null) return setErreur('Un des montants n’est pas lisible.');
    const id = e?.id ?? nouvelId();
    const annuler = modifier([poser('Epargne', id, { nom: nom.trim(), cible: c || null, mensuel: m || null })]);
    fermerFeuille();
    if (!e) aller('epargne', id);
    annoncer(e ? 'Projet modifié' : 'Projet créé', annuler);
  };
  return (
    <Feuille titre={e ? 'Modifier ce projet' : 'Créer un projet d’épargne'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={50} placeholder="Fonds de secours, travaux…" autoFocus={!e} />
        <Champ titre="Objectif, en euros" value={cible} onInput={setCible} inputMode="decimal" placeholder="Facultatif" />
        <Champ titre="Par mois et par personne, en euros" value={mensuel} onInput={setMensuel} inputMode="decimal" placeholder="Facultatif" />
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {e && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([...versementsDe(e.id).map((v) => retirer('Versements', v.id)), retirer('Epargne', e.id)]);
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
