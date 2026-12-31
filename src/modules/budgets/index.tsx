import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Icone, ICONES_CATEGORIE, Pastille, teinte } from '../../composants/icones';
import { Barre, Champ, Feuille, Retour } from '../../composants/ui';
import { euros, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { annoncer, etat, modifier, nouvelId, poser } from '../../noyau/magasin';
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

function Categories() {
  const actives = categoriesActives();
  const archivees = etat.tables.Categories.filter((c) => c.archivee);
  const echanger = (i: number, j: number) => modifier(actives.map((c, k) =>
    poser('Categories', c.id, { ordre: (k === i ? j : k === j ? i : k) + 1 })));
  return (
    <>
      <div class="head"><Retour vers={adresse('accueil')}>Accueil</Retour><h1>Catégories et budgets</h1>
        <p class="s">Le budget est mensuel et concerne les dépenses communes, hors voyages. Total : <b class="n">{euros(somme(actives, (c) => c.budget ?? 0))}</b></p></div>
      <section>
        <div class="bulle liste">{actives.map((c, i) => (
          <div class="row" key={c.id}>
            <Pastille nom={c.icone} />
            <span><b>{c.nom}</b><small>{c.budget ? euros(c.budget) + ' par mois' : 'Sans budget'}</small></span>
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
  const [budget, setBudget] = useState(montantSaisi(c?.budget ?? null));
  const [erreur, setErreur] = useState<{ nom?: string; budget?: string }>({});
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const montant = budget.trim() ? lireMontant(budget) : null;
    const err = { ...(!nom.trim() && { nom: 'Donne un nom à cette catégorie.' }), ...(budget.trim() && montant === null && { budget: 'Ce montant n’est pas lisible.' }) };
    setErreur(err);
    if (Object.keys(err).length) return;
    const ordre = Math.max(0, ...etat.tables.Categories.map((x) => x.ordre)) + 1;
    const annuler = modifier([poser('Categories', c?.id ?? nouvelId(), { nom: nom.trim(), icone, budget: montant || null, ...(!c && { ordre }) })]);
    fermerFeuille();
    annoncer(c ? 'Catégorie modifiée' : 'Catégorie ajoutée', annuler);
  };
  return (
    <Feuille titre={c ? 'Modifier la catégorie' : 'Ajouter une catégorie'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer}>
        <Champ titre="Nom" value={nom} onInput={setNom} maxLength={20} erreur={erreur.nom} autoFocus={!c} />
        <Champ titre="Budget par mois, en euros" value={budget} onInput={setBudget} inputMode="decimal" placeholder="Facultatif" erreur={erreur.budget} />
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
