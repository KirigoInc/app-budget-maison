import { useState } from 'preact/hooks';
import { NavMois } from '../../composants/calendrier';
import { Icone } from '../../composants/icones';
import { Segment } from '../../composants/ui';
import { euros, somme } from '../../noyau/argent';
import { horsBudget, net } from '../../noyau/calculs';
import { aujourdhui, direJour, direMois, majuscule, moisDe } from '../../noyau/dates';
import { etat } from '../../noyau/magasin';
import { adresse, lireMois, memoriser } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Depense, Espace } from '../../noyau/types';
import { categorie, nomCategorie } from '../budgets';
import { Charges } from './Charges';
import { chercher, depensesDuMois } from './donnees';
import { optionsEspace } from './Formulaire';
import { LigneDepense } from './Ligne';
import { CarteSolde } from './Solde';

const RESULTATS_MAX = 100;

/** Adresse : depenses/<mois>/<espace ou tout>/<catégorie, ou « aucune »>. */
function Depenses({ suite }: { suite: string[] }) {
  const courant = moisDe(aujourdhui());
  const [mois, setMois] = useState(lireMois(suite[0]) ?? courant);
  const [espace, setEspace] = useState<Espace | ''>((['commun', 'A', 'B'] as const).find((e) => e === suite[1]) ?? '');
  const [cat, setCat] = useState(suite[2] ?? '');
  const [demande, setDemande] = useState('');
  const [tri, setTri] = useState<'date' | 'cat'>('date');

  const duMois = depensesDuMois(mois, espace || undefined);
  const filtrees = duMois.filter((d) => !cat || (cat === 'aucune' ? !categorie(d.categorie_id) : d.categorie_id === cat));
  // Comme dans les budgets et le bilan, une dépense de voyage ou payée avec l'épargne ne compte pas dans sa catégorie.
  const hors = (d: Depense) => horsBudget(etat.tables, d);
  const liste = cat ? filtrees.filter((d) => !hors(d)) : filtrees;
  const voyages = cat ? filtrees.filter((d) => hors(d) === 'voyages') : [];
  const epargnees = cat ? filtrees.filter((d) => hors(d) === 'epargne') : [];
  const cherche = demande.trim() !== '';
  const trouvees = cherche ? chercher(etat.tables, demande, espace || undefined) : [];
  const total = (l: Depense[]) => somme(l, (d) => net(etat.tables, d));
  const cle = (d: Depense) => (tri === 'cat' ? (hors(d) === 'voyages' ? 'Voyages' : hors(d) ? 'Payé avec l’épargne' : nomCategorie(d.categorie_id)) : direJour(d.date));
  const groupes = [...Map.groupBy(liste, cle)];
  if (tri === 'cat') groupes.sort((a, b) => total(b[1]) - total(a[1]));
  // Seules les catégories utiles ce mois-ci sont proposées.
  const presentes = etat.tables.Categories.filter((c) => c.id === cat || duMois.some((d) => d.categorie_id === c.id)).sort((a, b) => a.ordre - b.ordre);

  const compte = (l: Depense[]) => `${l.length} dépense${l.length > 1 ? 's' : ''}`;
  const lignes = (l: Depense[]) => <div class="bulle liste">{l.map((d) => <LigneDepense key={d.id} depense={d} />)}</div>;
  const titre = <div class="top"><h1>Dépenses</h1><a class="s" href={adresse('charges')}>Charges fixes</a></div>;
  const recherche = <input class="f" type="search" value={demande} onInput={(e) => setDemande(e.currentTarget.value)} maxLength={60}
    placeholder="Chercher dans tous les mois" aria-label="Chercher dans tous les mois" autoComplete="off" style={{ marginTop: '10px' }} />;
  const espaces = <Segment etiquette="Espace" valeur={espace} options={[['', 'Tout'], ...optionsEspace()]} onChange={setEspace} />;

  if (cherche) {
    const parMois = [...Map.groupBy(trouvees.slice(0, RESULTATS_MAX), (d) => moisDe(d.date))];
    return (
      <>
        <div class="head">{titre}{recherche}
          <p class="s" style={{ margin: '10px 0 14px' }} role="status">{trouvees.length ? <>{compte(trouvees)}, <b class="n">{euros(total(trouvees))}</b> après remboursements</> : 'Aucune dépense trouvée.'}</p>
          {espaces}</div>
        <section>
          {parMois.map(([m, l]) => <div key={m}><h2>{majuscule(direMois(m))}</h2>{lignes(l)}</div>)}
          {trouvees.length > RESULTATS_MAX && <p class="s aide">Seules les {RESULTATS_MAX} plus récentes sont affichées. Précise ta recherche pour voir les autres.</p>}
        </section>
      </>
    );
  }
  return (
    <>
      <div class="head">{titre}{recherche}
        <div style={{ marginTop: '8px' }}><NavMois mois={mois} max={courant} onChange={(m) => { setMois(m); memoriser('depenses', m, espace || 'tout', ...(cat ? [cat] : [])); }} /></div>
        <p class="s" style={{ margin: '2px 0 14px' }}>{compte(liste)}, <b class="n">{euros(total(liste))}</b> après remboursements{voyages.length > 0 && ', hors voyages'}{epargnees.length > 0 && ', hors épargne'}</p>
        {espaces}</div>
      {(presentes.length > 0 || cat) && <div class="chips roll" role="group" aria-label="Filtrer par catégorie">
        <button aria-pressed={!cat} onClick={() => setCat('')}>Toutes</button>
        {presentes.map((c) => <button key={c.id} aria-pressed={c.id === cat} onClick={() => setCat(c.id)}><Icone nom={c.icone} />{c.nom}</button>)}
        {(cat === 'aucune' || duMois.some((d) => !categorie(d.categorie_id))) && <button aria-pressed={cat === 'aucune'} onClick={() => setCat('aucune')}>Sans catégorie</button>}</div>}
      <section>
        {liste.length > 0 && <>
          <div class="top" style={{ marginTop: '12px' }}><span class="s">Classer par</span>
            <div style={{ width: '210px' }}><Segment etiquette="Classer par" valeur={tri} options={[['date', 'Date'], ['cat', 'Catégorie']]} onChange={setTri} /></div></div>
          {groupes.map(([t, l]) => <div key={t}><h2 class="top">{t}{tri === 'cat' && <span class="n">{euros(total(l))}</span>}</h2>{lignes(l)}</div>)}
        </>}
        {voyages.length > 0 && <><h2 class="top">En voyage, hors budget<span class="n">{euros(total(voyages))}</span></h2>{lignes(voyages)}</>}
        {epargnees.length > 0 && <><h2 class="top">Payé avec l’épargne, hors budget<span class="n">{euros(total(epargnees))}</span></h2>{lignes(epargnees)}</>}
        {!filtrees.length && <p style={{ marginTop: '28px' }}>Aucune dépense ici. Ajoute-en une avec le bouton +.</p>}
      </section>
    </>
  );
}

export const depenses: Module = {
  id: 'depenses', titre: 'Dépenses', icone: 'liste', tables: ['Depenses', 'Reglements', 'Recurrences'],
  routes: { depenses: Depenses, charges: Charges }, onglet: 'depenses', carteAccueil: CarteSolde,
};
