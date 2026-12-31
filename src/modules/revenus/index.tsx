import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Case, Champ, Feuille, Point, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { rembourse } from '../../noyau/calculs';
import { aujourdhui, dire } from '../../noyau/dates';
import { annoncer, complet, etat, moi, nomDe } from '../../noyau/magasin';
import type { Module } from '../../noyau/registre';
import type { Personne, Revenu, TypeRevenu } from '../../noyau/types';
import { aRembourser, depense } from '../depenses/donnees';
import { ChoixDate } from '../depenses/Formulaire';
import { enregistrerRevenu, fixeActif, supprimerRevenu } from './donnees';

export const TYPES: [TypeRevenu, string][] = [['salaire', 'Salaire'], ['entreprise', 'Remboursement entreprise'], ['cadeau', 'Cadeau'], ['autre', 'Autre']];
export function LigneRevenu({ revenu: r }: { revenu: Revenu }) {
  const liee = r.depense_id && depense(r.depense_id);
  return (
    <button class="row" onClick={() => montrer(() => <Feuille titre="Modifier le revenu" onFermer={fermerFeuille}><FormulaireRevenu revenu={r} /></Feuille>)}>
      <Pastille nom="revenu" />
      <span><b>{r.nom || TYPES.find(([t]) => t === r.type)![1]}</b><small><Point espace={r.personne} />{dire(r.date, { day: 'numeric', month: 'long' })}{fixeActif(r) && ', chaque mois'}{liee && ', relié à ' + liee.nom}</small></span>
      <b class="n">+ {euros(r.montant)}</b>
    </button>
  );
}

export function FormulaireRevenu({ revenu: r, personne: depart }: { revenu?: Revenu; personne?: Personne }) {
  const [saisie, setSaisie] = useState(montantSaisi(r?.montant ?? null));
  const [date, setDate] = useState(r?.date ?? aujourdhui());
  const [personne, setPersonne] = useState<Personne>(r?.personne ?? depart ?? moi());
  const [type, setType] = useState<TypeRevenu>(r?.type ?? 'salaire');
  const [nom, setNom] = useState(r?.nom ?? '');
  const [lien, setLien] = useState(r?.depense_id ?? '');
  const actif = fixeActif(r);
  const [mensuel, setMensuel] = useState(!!actif);
  const [suivants, setSuivants] = useState(true);
  const [suppression, setSuppression] = useState(false);
  const [erreur, setErreur] = useState('');
  const attendues = aRembourser().filter((d) => d.espace === personne && d.id !== lien);
  const actuelle = lien ? depense(lien) : undefined;
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const montant = lireMontant(saisie);
    if (!montant) return setErreur('Indique un montant.');
    const annuler = enregistrerRevenu(r, { date, personne, type, nom: nom.trim(), montant, depense_id: type === 'entreprise' ? lien : '' }, { actif: mensuel, suivants });
    fermerFeuille();
    annoncer(r ? 'Revenu modifié' : 'Revenu ajouté', annuler);
  };
  const supprimer = (arreter: boolean) => { const annuler = supprimerRevenu(r!, arreter); fermerFeuille(); annoncer('Revenu supprimé', annuler); };
  return (
    <form onSubmit={enregistrer} noValidate>
      <GrandMontant valeur={saisie} onInput={setSaisie} autoFocus={!r} />
      <div><small>Pour</small><Segment etiquette="Pour" valeur={personne} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={(p) => { setPersonne(p); setLien(''); }} /></div>
      <div><small>Type de revenu</small><div class="chips" role="group" aria-label="Type de revenu">{TYPES.map(([t, n]) => (
        <button type="button" key={t} aria-pressed={t === type} onClick={() => setType(t)}>{n}</button>))}</div></div>
      {type === 'entreprise' && <div><label for="lien"><small>Dépense remboursée</small></label>
        <select class="f" id="lien" value={lien} onChange={(e) => {
          const id = e.currentTarget.value;
          setLien(id);
          const d = depense(id);
          if (d && !saisie) setSaisie(montantSaisi(d.montant - rembourse(etat.tables, id)));
        }}>
          <option value="">Aucune</option>
          {actuelle && <option value={actuelle.id}>{actuelle.nom}, {euros(actuelle.montant)}</option>}
          {attendues.map((d) => <option key={d.id} value={d.id}>{d.nom}, {euros(d.montant)}</option>)}
        </select><small class="aide">Reliée à une dépense, cette somme la réduit au lieu de gonfler les revenus.</small></div>}
      <ChoixDate jour={date} onChange={setDate} />
      <Champ titre="Nom" value={nom} onInput={setNom} maxLength={40} placeholder="Facultatif" />
      {complet() && type !== 'entreprise' && <>
        <Case coche={mensuel} onChange={setMensuel}>Revient chaque mois</Case>
        {actif && mensuel && <Case coche={suivants} onChange={setSuivants}>Changer aussi les prochains mois</Case>}</>}
      <p class="err" role="alert">{erreur}</p>
      {suppression && <div class="encart"><p>Ce revenu revient chaque mois.</p>
        <button type="button" class="pri" onClick={() => supprimer(false)}>Supprimer seulement celui-ci</button>
        <button type="button" class="pri" onClick={() => supprimer(true)}>Le supprimer et arrêter les prochains mois</button></div>}
      <div class="act">
        {r && !suppression && <button type="button" class="sec" onClick={() => (actif ? setSuppression(true) : supprimer(false))}>Supprimer</button>}
        <button class="pri">Enregistrer</button>
      </div>
    </form>
  );
}

export const revenus: Module = { id: 'revenus', titre: 'Revenus', icone: 'revenu', tables: ['Revenus', 'Revenus_fixes'], routes: {} };
