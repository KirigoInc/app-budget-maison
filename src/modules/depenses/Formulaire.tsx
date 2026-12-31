import { useState } from 'preact/hooks';
import { Calendrier } from '../../composants/calendrier';
import { fermerFeuille } from '../../composants/feuilles';
import { GrandMontant } from '../../composants/montant';
import { Case, Champ, Feuille, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi } from '../../noyau/argent';
import { net, rembourse } from '../../noyau/calculs';
import { ajouterJours, aujourdhui, dire, majuscule } from '../../noyau/dates';
import { annoncer, autre, etat, moi, nomDe } from '../../noyau/magasin';
import type { Depense, Espace, Personne } from '../../noyau/types';
import { categoriesActives } from '../budgets';
import { ligneDeDepense } from '../divers/donnees';
import { epargnesPour, nomEpargne, totalEpargne } from '../epargne/donnees';
import { Mots } from '../mots';
import { lireTaux, nomDevise, versDevise, versEuros } from '../voyages/devises';
import { etatDe, nomVoyage, voyage, voyageLe, voyagesProposes } from '../voyages/donnees';
import { enregistrerDepense, nomsFrequents, partDefaut, recurrenceActive, supprimerDepense } from './donnees';
import { ChoixCategorie, ChoixPartage } from './Choix';
import { partA, reglageDe, reglageDefaut } from './partage';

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
  const [saisie, setSaisie] = useState(montantSaisi((d?.devise ? d.montant_devise : d?.montant) ?? null));
  const actives = categoriesActives();
  const [cat, setCat] = useState(d?.categorie_id ?? (actives.find((c) => c.id === 'courses') ?? actives[0])?.id ?? '');
  const [espace, setEspace] = useState<Espace>(d?.espace ?? depart?.espace ?? 'commun');
  const [payePar, setPayePar] = useState<Personne>(d?.paye_par || moi());
  const [reglage, setReglage] = useState(d?.espace === 'commun' ? reglageDe(d.montant, d.part_a ?? 0, partDefaut()) : reglageDefaut(partDefaut()));
  const [pro, setPro] = useState(d?.a_rembourser ?? false);
  // Prérempli si la date tombe pendant un voyage, tant que la personne n'a pas choisi elle-même.
  const [voyageChoisi, setVoyage] = useState<string | null>(d ? (voyage(d.voyage_id) ? d.voyage_id : '') : depart?.voyage_id ?? null);
  const voyageId = voyageChoisi ?? voyageLe(etat.tables, date);
  const [mensuel, setMensuel] = useState(!!active);
  const [suivants, setSuivants] = useState(true);
  const [cache, setCache] = useState(!!d?.cache_par);
  const [suppression, setSuppression] = useState(false);
  const [erreurs, setErreurs] = useState<{ nom?: string; reste?: string }>({});

  const v = voyage(voyageId);
  // Une dépense garde sa monnaie d'origine, même si elle quitte son voyage.
  const devise = d?.devise || v?.devise || '';
  const taux = v?.devise === devise ? lireTaux(v.taux) : d?.montant_devise ? d.montant_devise / d.montant : null;
  const [choixDevise, setChoixDevise] = useState<boolean | null>(d ? !!d.devise : null);
  // Sur place, on paie dans la monnaie du pays. Avant le départ, les réservations sont plutôt en euros.
  const enDevise = !!devise && (choixDevise ?? (!!v && etatDe(etat.tables, v) === 'cours'));
  const brut = lireMontant(saisie) ?? 0;
  const inchange = d?.devise === devise && d.montant_devise === brut;
  const montant = !enDevise ? brut : inchange ? d.montant : taux ? versEuros(brut, taux) : 0;
  const changerDevise = (oui: boolean) => {
    if (oui === enDevise) return;
    if (brut) setSaisie(montantSaisi(oui ? (taux ? versDevise(brut, taux) : null) : montant));
    setChoixDevise(oui);
  };
  const [epargneChoisie, setEpargne] = useState(d?.epargne_id ?? '');
  const epargnes = d?.cache_par ? [] : epargnesPour(espace, d?.epargne_id);
  const source = epargnes.find((e) => e.id === epargneChoisie);
  const disponible = source ? totalEpargne(source.id) + (d?.epargne_id === source.id ? net(etat.tables, d) : 0) : 0;
  const potCommun = espace === 'commun' && !!source && !source.personne;
  /** L'argent d'un compte personnel est avancé par son titulaire. */
  const payeurEffectif = espace === 'commun' ? source?.personne || payePar : espace;
  const part = partA(montant, reglage);
  const suggestions = d || nom ? [] : nomsFrequents();

  const enregistrer = (e: Event) => {
    e.preventDefault();
    const err: typeof erreurs = {};
    if (!nom.trim()) err.nom = 'Donne un nom à cette dépense.';
    if (!montant) err.reste = enDevise && brut && !taux ? 'Indique d’abord le taux de change dans la fiche du voyage.' : 'Indique un montant.';
    else if (espace === 'commun' && part === null) err.reste = `La part de ${nomDe('A')} dépasse le total.`;
    else if (source && montant > disponible) err.reste = `Il n’y a que ${euros(disponible)} sur « ${nomEpargne(source)} ».`;
    else if (d?.cache_par && cache && espace !== d.cache_par) err.reste = `Ce cadeau est caché : il doit rester dans l’espace de ${nomDe(d.cache_par)}.`;
    else if (d && d.espace !== 'commun' && espace === 'commun' && rembourse(etat.tables, d.id)) err.reste = `Cette dépense a été remboursée par l’entreprise : elle doit rester dans l’espace de ${nomDe(d.espace)}.`;
    setErreurs(err);
    if (Object.keys(err).length) {
      const champ = (e.currentTarget as HTMLFormElement).elements.namedItem(err.nom ? 'nom' : 'montant');
      if (champ instanceof HTMLElement) champ.focus();
      return;
    }
    const commun = espace === 'commun';
    const annuler = enregistrerDepense(d, {
      nom: nom.trim(), date, description: description.trim(), montant, categorie_id: cat, espace, voyage_id: voyageId,
      paye_par: payeurEffectif, part_a: commun ? part : 0, a_rembourser: !commun && pro,
      epargne_id: source?.id ?? '', devise: enDevise ? devise : '', montant_devise: enDevise ? brut : null,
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
      <div>{devise && <Segment etiquette="Monnaie" valeur={enDevise} options={[[false, 'Euros'], [true, majuscule(nomDevise(devise))]]} onChange={changerDevise} />}
        <GrandMontant valeur={saisie} onInput={setSaisie} devise={enDevise ? devise : undefined} />
        {enDevise && <p class="s centre" aria-live="polite">{!taux ? 'Indique le taux de change dans la fiche du voyage.' : montant ? `Soit ${euros(montant)}` : `1 € = ${String(Math.round(taux * 1e4) / 1e4).replace('.', ',')} ${devise}`}</p>}</div>
      <ChoixCategorie valeur={cat} ancienne={d?.categorie_id} onChange={setCat} />
      {etat.tables.Voyages.length > 0 && <div><small>Voyage</small>
        <div class="chips roll in" role="group" aria-label="Voyage">
          <button type="button" aria-pressed={!voyageId} onClick={() => setVoyage('')}>Aucun</button>
          {voyagesProposes(etat.tables).sort((a, b) => Number(b.id === voyageId) - Number(a.id === voyageId)).map((v) => (
            <button type="button" key={v.id} aria-pressed={v.id === voyageId} onClick={() => setVoyage(v.id)}>{nomVoyage(v)}</button>))}</div>
        {voyageChoisi === null && voyageId && <small class="aide">Choisi d’office, car la date tombe pendant ce voyage.</small>}</div>}
      <div><small>Pour qui ?</small><Segment etiquette="Pour qui" valeur={espace} options={optionsEspace()} onChange={setEspace} /></div>
      {epargnes.length > 0 && <div><small>Payé avec l’épargne ?</small>
        <div class="chips roll in" role="group" aria-label="Payé avec l’épargne">
          <button type="button" aria-pressed={!source} onClick={() => setEpargne('')}>Non</button>
          {epargnes.map((e) => <button type="button" key={e.id} aria-pressed={e === source} onClick={() => setEpargne(e.id)}>{nomEpargne(e)}, {euros(totalEpargne(e.id))}</button>)}</div>
        {source && <small class="aide">{potCommun ? 'L’argent vient de votre épargne commune : personne n’avance rien, et ce que vous vous devez ne change pas.'
          : 'Déjà mis de côté : cette somme ne réduit pas ce qu’il reste ce mois-ci.'}</small>}</div>}
      {potCommun ? null : espace === 'commun' ? <>
        <div><small>Payé par</small><Segment etiquette="Payé par" valeur={payeurEffectif as Personne} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={(p) => { setPayePar(p); if (source && source.personne !== p) setEpargne(''); }} /></div>
        <ChoixPartage montant={montant} reglage={reglage} onChange={setReglage} />
      </> : !d?.cache_par && <Case coche={pro} onChange={setPro}>À faire rembourser par l’entreprise</Case>}
      {d?.cache_par ? (ligneDeDepense(d.id)
        ? <p class="s">Caché à {nomDe(autre(d.cache_par))} jusqu’à ce que le cadeau soit marqué « Offert » dans son projet.</p>
        : <Case coche={cache} onChange={setCache}>Garder caché à {nomDe(autre(d.cache_par))}</Case>) : <>
        <Case coche={mensuel} onChange={setMensuel}>{active?.mois ? 'Revient chaque année' : 'Revient chaque mois'}</Case>
        {active && mensuel && <Case coche={suivants} onChange={setSuivants}>{active.mois ? 'Changer aussi les prochaines années' : 'Changer aussi les prochains mois'}</Case>}
      </>}
      <p class="err" role="alert">{erreurs.reste}</p>
      {suppression && <div class="encart"><p>Cette dépense revient {active?.mois ? 'chaque année' : 'chaque mois'}.</p>
        <button type="button" class="pri" onClick={() => supprimer(false)}>Supprimer seulement celle-ci</button>
        <button type="button" class="pri" onClick={() => supprimer(true)}>La supprimer et arrêter {active?.mois ? 'les prochaines années' : 'les prochains mois'}</button></div>}
      <div class="act">
        {d && !suppression && <button type="button" class="sec" onClick={() => (active ? setSuppression(true) : supprimer(false))}>Supprimer</button>}
        <button class="pri">Enregistrer</button>
      </div>
    </form>
  );
}

export const FicheDepense = ({ depense: d }: { depense: Depense }) => (
  <Feuille titre="Modifier la dépense" onFermer={fermerFeuille}><Mots depense={d} /><FormulaireDepense depense={d} /></Feuille>
);
