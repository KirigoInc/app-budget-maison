import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, ICONES_CATEGORIE, Pastille, teinte } from '../../composants/icones';
import { Barre, Champ, Feuille, Retour } from '../../composants/ui';
import { euros, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { annoncer, complet, etat, modifier, nomDe, nouvelId, poser } from '../../noyau/magasin';
import { adresse } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Categorie } from '../../noyau/types';

export const categoriesActives = () => etat.tables.Categories.filter((c) => !c.archivee).sort((a, b) => a.ordre - b.ordre);
export const categorie = (id: string) => etat.tables.Categories.find((c) => c.id === id);
export const nomCategorie = (id: string) => categorie(id)?.nom ?? 'Sans catégorie';
export const iconeCategorie = (id: string) => categorie(id)?.icone || 'divers';

/** Une ligne « catégorie, reste, barre » de l'accueil. */
export function LigneBudget({ icone, nom, depense, budget, prevu = 0, vers }: {
  icone: string; nom: string; depense: number; budget: number; /** Charges fixes encore à venir. */ prevu?: number; vers: string;
}) {
  const engage = depense + prevu;
  const depasse = budget > 0 && engage > budget;
  return (
    <a class={'cat' + teinte(icone)} href={vers}><Pastille nom={icone} /><div>
      <span><b>{nom}</b><span class={'n' + (depasse ? ' over' : '')}>
        {!budget ? euros(depense) : depense > budget ? `dépassé de ${euros(depense - budget)}` : depasse ? `dépassera de ${euros(engage - budget)}` : `reste ${euros(budget - engage)}`}</span></span>
      {budget > 0 && <Barre valeur={engage} max={budget} alerte={depasse} />}
      {prevu > 0 && <small>{euros(prevu)} de charges fixes à venir</small>}
    </div></a>
  );
}

const direBudgets = (c: Categorie) => ([['à deux', c.budget], [nomDe('A'), c.budget_a], [nomDe('B'), c.budget_b]] as const)
  .filter(([, b]) => b).map(([qui, b]) => `${euros(b!)} ${qui}`).join(', ') || 'Sans budget';

function Categories() {
  const actives = categoriesActives();
  const archivees = etat.tables.Categories.filter((c) => c.archivee);
  const echanger = (i: number, j: number) => modifier(actives.map((c, k) =>
    poser('Categories', c.id, { ordre: (k === i ? j : k === j ? i : k) + 1 })));
  return (
    <>
      <div class="head"><Retour vers={adresse('accueil')}>Accueil</Retour><h1>Catégories et budgets</h1>
        <p class="s">Les budgets sont mensuels, hors voyages et hors épargne. Total commun : <b class="n">{euros(somme(actives, (c) => c.budget ?? 0))}</b></p></div>
      <section>
        <div class="bulle liste">{actives.map((c, i) => (
          <div class="row" key={c.id}>
            <Pastille nom={c.icone} />
            <span><b>{c.nom}</b><small>{direBudgets(c)}</small></span>
            {i > 0 && <button class="rond" aria-label={`Monter ${c.nom}`} onClick={() => echanger(i, i - 1)}><Icone nom="haut" /></button>}
            <button class="sec" onClick={() => montrer(() => <FicheCategorie categorie={c} />)} aria-label={`Modifier ${c.nom}`}>Modifier</button>
          </div>
        ))}</div>
        <button class="pri large" onClick={() => montrer(() => <FicheCategorie />)}>Ajouter une catégorie</button>
        {archivees.length > 0 && <><h2>Archivées</h2><div class="bulle liste">{archivees.map((c) => (
          <div class="row" key={c.id}><Pastille nom={c.icone} /><span><b>{c.nom}</b></span>
            <button class="sec" onClick={() => modifier([poser('Categories', c.id, { archivee: false })])}>Rétablir</button></div>
        ))}</div></>}
      </section>
    </>
  );
}

function FicheCategorie({ categorie: c }: { categorie?: Categorie }) {
  const [nom, setNom] = useState(c?.nom ?? '');
  const [icone, setIcone] = useState(c?.icone ?? 'divers');
  const [budgets, setBudgets] = useState([c?.budget, c?.budget_a, c?.budget_b].map((b) => montantSaisi(b ?? null)));
  const [erreur, setErreur] = useState<{ nom?: string; budget?: number }>({});
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const montants = budgets.map((b) => (b.trim() ? lireMontant(b) : null));
    const illisible = budgets.findIndex((b, i) => b.trim() && montants[i] === null);
    const err = { ...(!nom.trim() && { nom: 'Donne un nom à cette catégorie.' }), ...(illisible >= 0 && { budget: illisible }) };
    setErreur(err);
    if (Object.keys(err).length) return;
    const ordre = Math.max(0, ...etat.tables.Categories.map((x) => x.ordre)) + 1;
    const annuler = modifier([poser('Categories', c?.id ?? nouvelId(), { nom: nom.trim(), icone, budget: montants[0] || null, budget_a: montants[1] || null, budget_b: montants[2] || null, ...(!c && { ordre }) })]);
    fermerFeuille();
    annoncer(c ? 'Catégorie modifiée' : 'Catégorie ajoutée', annuler);
  };
  return (
    <Feuille titre={c ? 'Modifier la catégorie' : 'Ajouter une catégorie'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer}>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={20} erreur={erreur.nom} autoFocus={!c} />
        {(complet() ? ['Budget commun par mois, en euros', `Budget de ${nomDe('A')}`, `Budget de ${nomDe('B')}`] : ['Budget commun par mois, en euros']).map((titre, i) => (
          <Champ key={i} titre={titre} value={budgets[i]!} onInput={(b) => setBudgets(budgets.map((x, k) => (k === i ? b : x)))} inputMode="decimal" placeholder="Facultatif"
            erreur={erreur.budget === i ? 'Ce montant n’est pas lisible.' : undefined} />))}
        <div><small>Icône</small><div class="cg d6" role="group" aria-label="Icône">{ICONES_CATEGORIE.map((n) => (
          <button type="button" key={n} aria-pressed={n === icone} aria-label={n} onClick={() => setIcone(n)}><Icone nom={n} /></button>))}</div></div>
        <div class="act">
          {c && categoriesActives().length > 1 && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([poser('Categories', c.id, { archivee: true })]);
            fermerFeuille();
            annoncer('Catégorie archivée, dépenses conservées', annuler);
          }}>Archiver</button>}
          <button class="pri">Enregistrer</button>
        </div>
      </form>
    </Feuille>
  );
}

export const budgets: Module = { id: 'budgets', titre: 'Catégories et budgets', icone: 'bilan', tables: ['Categories'], routes: { categories: Categories }, onglet: 'accueil' };
