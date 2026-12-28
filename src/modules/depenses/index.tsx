import { useState } from 'preact/hooks';
import { NavMois } from '../../composants/calendrier';
import { Icone } from '../../composants/icones';
import { Segment } from '../../composants/ui';
import { euros, somme } from '../../noyau/argent';
import { net } from '../../noyau/calculs';
import { aujourdhui, direJour, moisDe } from '../../noyau/dates';
import { etat } from '../../noyau/magasin';
import type { Module } from '../../noyau/registre';
import type { Depense, Espace } from '../../noyau/types';
import { nomCategorie } from '../budgets';
import { depensesDuMois } from './donnees';
import { optionsEspace } from './Formulaire';
import { LigneDepense } from './Ligne';
import { CarteSolde } from './Solde';

/** Adresse : depenses/<mois>/<espace ou tout>/<catégorie>. */
function Depenses({ suite }: { suite: string[] }) {
  const courant = moisDe(aujourdhui());
  const [mois, setMois] = useState(/^\d{4}-\d{2}$/.test(suite[0] ?? '') ? suite[0]! : courant);
  const [espace, setEspace] = useState<Espace | ''>((['commun', 'A', 'B'] as const).find((e) => e === suite[1]) ?? '');
  const [cat, setCat] = useState(suite[2] ?? '');
  const [tri, setTri] = useState<'date' | 'cat'>('date');

  const duMois = depensesDuMois(mois, espace || undefined);
  const liste = duMois.filter((d) => !cat || d.categorie_id === cat);
  const total = (l: Depense[]) => somme(l, (d) => net(etat.tables, d));
  const cle = (d: Depense) => (tri === 'cat' ? nomCategorie(d.categorie_id) : direJour(d.date));
  const groupes = [...Map.groupBy(liste, cle)];
  if (tri === 'cat') groupes.sort((a, b) => total(b[1]) - total(a[1]));
  // Seules les catégories utiles ce mois-ci sont proposées.
  const presentes = etat.tables.Categories.filter((c) => c.id === cat || duMois.some((d) => d.categorie_id === c.id)).sort((a, b) => a.ordre - b.ordre);

  return (
    <>
      <div class="head"><h1>Dépenses</h1>
        <div style={{ marginTop: '8px' }}><NavMois mois={mois} max={courant} onChange={setMois} /></div>
        <p class="s" style={{ margin: '2px 0 14px' }}>{liste.length} dépense{liste.length > 1 ? 's' : ''}, <b class="n">{euros(total(liste))}</b> après remboursements</p>
        <Segment etiquette="Espace" valeur={espace} options={[['', 'Tout'], ...optionsEspace()]} onChange={setEspace} /></div>
      {presentes.length > 0 && <div class="chips roll" role="group" aria-label="Filtrer par catégorie">
        <button aria-pressed={!cat} onClick={() => setCat('')}>Toutes</button>
        {presentes.map((c) => <button key={c.id} aria-pressed={c.id === cat} onClick={() => setCat(c.id)}><Icone nom={c.icone} />{c.nom}</button>)}</div>}
      <section>
        {liste.length ? <>
          <div class="top" style={{ marginTop: '12px' }}><span class="s">Classer par</span>
            <div style={{ width: '210px' }}><Segment etiquette="Classer par" valeur={tri} options={[['date', 'Date'], ['cat', 'Catégorie']]} onChange={setTri} /></div></div>
          {groupes.map(([titre, l]) => <div key={titre}><h2 class="top">{titre}{tri === 'cat' && <span class="n">{euros(total(l))}</span>}</h2>
            <div class="bulle liste">{l.map((d) => <LigneDepense key={d.id} depense={d} />)}</div></div>)}
        </> : <p style={{ marginTop: '28px' }}>Aucune dépense ici. Ajoute-en une avec le bouton +.</p>}
      </section>
    </>
  );
}

export const depenses: Module = {
  id: 'depenses', titre: 'Dépenses', icone: 'liste', tables: ['Depenses', 'Reglements', 'Recurrences'],
  routes: { depenses: Depenses }, onglet: 'depenses', carteAccueil: CarteSolde,
};
