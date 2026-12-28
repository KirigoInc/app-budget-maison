import { useState } from 'preact/hooks';
import { Calendrier } from '../../composants/calendrier';
import { fermerFeuille } from '../../composants/feuilles';
import { Icone } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Case, Champ, Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { ajouterJours, aujourdhui, dire } from '../../noyau/dates';
import { annoncer, autre, etat, moi, nomDe } from '../../noyau/magasin';
import type { Depense, Espace, Personne } from '../../noyau/types';
import { categorie, categoriesActives } from '../budgets';
import { ligneDeDepense } from '../divers/donnees';
import { nomVoyage, voyage, voyageLe, voyagesProposes } from '../voyages/donnees';
import { enregistrerDepense, nomsFrequents, recurrenceActive, supprimerDepense } from './donnees';
import { changerMode, MOITIE, partA, RAPPORTS, reglageDe, saisieAffichee } from './partage';

export const optionsEspace = (): [Espace, string][] => [['commun', 'Commun'], ['A', nomDe('A')], ['B', nomDe('B')]];

export function ChoixDate({ jour, onChange }: { jour: string; onChange: (j: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const auj = aujourdhui();
  const hier = ajouterJours(auj, -1);
  const choisir = (j: string) => { onChange(j); setOuvert(false); };
  return (
    <div>
      <small>Date</small>
      <div class="cg d3" role="group" aria-label="Date">
        <button type="button" aria-pressed={jour === auj} onClick={() => choisir(auj)}>Aujourd’hui</button>
        <button type="button" aria-pressed={jour === hier} onClick={() => choisir(hier)}>Hier</button>
        <button type="button" aria-pressed={jour !== auj && jour !== hier} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {jour !== auj && jour !== hier ? dire(jour, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Autre date'}</button>
      </div>
      {ouvert && <Calendrier jour={jour} max={auj} onChange={choisir} />}
    </div>
  );
}

export interface DepartDepense { espace?: Espace; voyage_id?: string }

/** Champs d'une dépense, sans la feuille qui les entoure. */
export function FormulaireDepense({ depense: d, depart }: { depense?: Depense; depart?: DepartDepense }) {
  const active = recurrenceActive(d);
  const [nom, setNom] = useState(d?.nom ?? '');
  const [date, setDate] = useState(d?.date ?? aujourdhui());
  const [description, setDescription] = useState(d?.description ?? '');
  const [saisie, setSaisie] = useState(montantSaisi(d?.montant ?? null));
  const actives = categoriesActives();
  const [cat, setCat] = useState(d?.categorie_id ?? (actives.find((c) => c.id === 'courses') ?? actives[0])?.id ?? '');
  const [espace, setEspace] = useState<Espace>(d?.espace ?? depart?.espace ?? 'commun');
  const [payePar, setPayePar] = useState<Personne>(d?.paye_par || moi());
  const [reglage, setReglage] = useState(d?.espace === 'commun' ? reglageDe(d.montant, d.part_a ?? 0) : MOITIE);
  const [pro, setPro] = useState(d?.a_rembourser ?? false);
  // Prérempli si la date tombe pendant un voyage, tant que la personne n'a pas choisi elle-même.
  const [voyageChoisi, setVoyage] = useState<string | null>(d ? (voyage(d.voyage_id) ? d.voyage_id : '') : depart?.voyage_id ?? null);
  const voyageId = voyageChoisi ?? voyageLe(etat.tables, date);
  const [mensuel, setMensuel] = useState(!!active);
  const [suivants, setSuivants] = useState(true);
  const [cache, setCache] = useState(!!d?.cache_par);
  const [suppression, setSuppression] = useState(false);
  const [erreurs, setErreurs] = useState<{ nom?: string; reste?: string }>({});

  const montant = lireMontant(saisie) ?? 0;
  const part = partA(montant, reglage);
  const suggestions = d || nom ? [] : nomsFrequents();
  // Une catégorie archivée reste proposée sur les dépenses qui l'utilisent déjà.
  const ancienneCat = d && categorie(d.categorie_id);
  const categories = ancienneCat?.archivee ? [...actives, ancienneCat] : actives;

  const enregistrer = (e: Event) => {
    e.preventDefault();
    const err: typeof erreurs = {};
    if (!nom.trim()) err.nom = 'Donne un nom à cette dépense.';
    if (!montant) err.reste = 'Indique un montant.';
    else if (espace === 'commun' && part === null) err.reste = `La part de ${nomDe('A')} dépasse le total.`;
    else if (d?.cache_par && cache && espace !== d.cache_par) err.reste = `Ce cadeau est caché : il doit rester dans l’espace de ${nomDe(d.cache_par)}.`;
    setErreurs(err);
    if (Object.keys(err).length) {
      const champ = (e.currentTarget as HTMLFormElement).elements.namedItem(err.nom ? 'nom' : 'montant');
      if (champ instanceof HTMLElement) champ.focus();
      return;
    }
    const commun = espace === 'commun';
    const annuler = enregistrerDepense(d, {
      nom: nom.trim(), date, description: description.trim(), montant, categorie_id: cat, espace, voyage_id: voyageId,
      paye_par: commun ? payePar : espace, part_a: commun ? part : 0, a_rembourser: !commun && pro,
      ...(d?.cache_par && !cache && { cache_par: '' as const }),
    }, { actif: mensuel, suivants });
    fermerFeuille();
    annoncer(d ? 'Dépense modifiée' : 'Dépense ajoutée', annuler);
  };
  const supprimer = (arreter: boolean) => {
    const annuler = supprimerDepense(d!, arreter);
    fermerFeuille();
    annoncer('Dépense supprimée', annuler);
  };

  return (
    <form onSubmit={enregistrer} noValidate>
      <div>
        <Champ titre="Nom" name="nom" value={nom} onInput={setNom} maxLength={40} placeholder="Boulangerie, plombier…" erreur={erreurs.nom} autoFocus={!d} />
        {suggestions.length > 0 && <div class="chips roll in" role="group" aria-label="Noms déjà utilisés">{suggestions.map((s) => (
          <button type="button" key={s.nom} onClick={() => { setNom(s.nom); if (actives.some((c) => c.id === s.categorie_id)) setCat(s.categorie_id); }}>{s.nom}</button>))}</div>}
      </div>
      <ChoixDate jour={date} onChange={setDate} />
      <Champ titre="Description" value={description} onInput={setDescription} maxLength={120} placeholder="Facultatif" />
      <GrandMontant valeur={saisie} onInput={setSaisie} />
      <div class="cg" role="group" aria-label="Catégorie">{categories.map((c) => (
        <button type="button" key={c.id} aria-pressed={c.id === cat} onClick={() => setCat(c.id)}><Icone nom={c.icone} />{c.nom}</button>))}</div>
      {etat.tables.Voyages.length > 0 && <div><small>Voyage</small>
        <div class="chips roll in" role="group" aria-label="Voyage">
          <button type="button" aria-pressed={!voyageId} onClick={() => setVoyage('')}>Aucun</button>
          {voyagesProposes(etat.tables).sort((a, b) => Number(b.id === voyageId) - Number(a.id === voyageId)).map((v) => (
            <button type="button" key={v.id} aria-pressed={v.id === voyageId} onClick={() => setVoyage(v.id)}>{nomVoyage(v)}</button>))}</div>
        {voyageChoisi === null && voyageId && <small class="aide">Choisi d’office, car la date tombe pendant ce voyage.</small>}</div>}
      <div><small>Pour qui ?</small><Segment etiquette="Pour qui" valeur={espace} options={optionsEspace()} onChange={setEspace} /></div>
      {espace === 'commun' ? <>
        <div><small>Payé par</small><Segment etiquette="Payé par" valeur={payePar} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPayePar} /></div>
        <div><small>Partage</small>
          <Segment etiquette="Partage" valeur={reglage.ajuste} options={[[false, 'Moitié-moitié'], [true, 'Ajuster']]} onChange={(ajuste) => setReglage({ ...reglage, ajuste })} />
          {reglage.ajuste && <div class="adj">
            <small>{nomDe('A')} – {nomDe('B')}</small>
            <div class="rap" role="group" aria-label="Rapports">{RAPPORTS.map(([r, t]) => (
              <button type="button" key={t} aria-pressed={reglage.rapport === r} onClick={() => setReglage({ ...reglage, rapport: r })}>{t}</button>))}</div>
            <div class="top"><label for="part">Part de {nomDe('A')}</label>
              <input class="f" id="part" inputMode="decimal" autoComplete="off" value={saisieAffichee(montant, reglage)}
                onInput={(e) => setReglage({ ...reglage, rapport: null, saisie: e.currentTarget.value })} />
              <Segment etiquette="Unité" valeur={reglage.mode} options={[['pct', '%'], ['eur', '€']]} onChange={(m) => setReglage(changerMode(montant, reglage, m))} /></div>
          </div>}
          <p class="n aide" style={{ whiteSpace: 'normal' }} aria-live="polite">{!montant ? <small>Indique le montant pour voir la part de chacun.</small>
            : part === null ? <span class="over">La part de {nomDe('A')} dépasse le total.</span>
              : <b>{nomDe('A')} {euros(part)}, {nomDe('B')} {euros(montant - part)}</b>}</p>
        </div>
      </> : !d?.cache_par && <Case coche={pro} onChange={setPro}>À faire rembourser par l’entreprise</Case>}
      {d?.cache_par ? (ligneDeDepense(d.id)
        ? <p class="s">Caché à {nomDe(autre(d.cache_par))} jusqu’à ce que le cadeau soit marqué « Offert » dans son projet.</p>
        : <Case coche={cache} onChange={setCache}>Garder caché à {nomDe(autre(d.cache_par))}</Case>) : <>
        <Case coche={mensuel} onChange={setMensuel}>Revient chaque mois</Case>
        {active && mensuel && <Case coche={suivants} onChange={setSuivants}>Changer aussi les prochains mois</Case>}
      </>}
      <p class="err" role="alert">{erreurs.reste}</p>
      {suppression && <div class="encart"><p>Cette dépense revient chaque mois.</p>
        <button type="button" class="pri" onClick={() => supprimer(false)}>Supprimer seulement celle-ci</button>
        <button type="button" class="pri" onClick={() => supprimer(true)}>La supprimer et arrêter les prochains mois</button></div>}
      <div class="act">
        {d && !suppression && <button type="button" class="sec" onClick={() => (active ? setSuppression(true) : supprimer(false))}>Supprimer</button>}
        <button class="pri">Enregistrer</button>
      </div>
    </form>
  );
}

export const FicheDepense = ({ depense: d }: { depense: Depense }) => (
  <Feuille titre="Modifier la dépense" onFermer={fermerFeuille}><FormulaireDepense depense={d} /></Feuille>
);
