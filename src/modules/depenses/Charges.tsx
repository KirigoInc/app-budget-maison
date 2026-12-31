import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Pastille } from '../../composants/icones';
import { GrandMontant } from '../../composants/montant';
import { Champ, Feuille, Point, Retour, Segment } from '../../composants/ui';
import { euros, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { annuellesProches, attendusDe, aVenir, prochaineDate } from '../../noyau/calculs';
import { aujourdhui, dire, majuscule, nomMois } from '../../noyau/dates';
import { annoncer, complet, etat, modifier, moi, nomDe, nouvelId, poser } from '../../noyau/magasin';
import { adresse } from '../../noyau/navigation';
import type { Espace, Personne, Recurrence } from '../../noyau/types';
import { categoriesActives, iconeCategorie } from '../budgets';
import { LigneFixe, RevenusFixes } from '../revenus/Fixes';
import { ChoixCategorie, ChoixPartage } from './Choix';
import { chargesFixes, moisAnnuel, partDefaut } from './donnees';
import { optionsEspace } from './Formulaire';
import { partA, reglageDe, reglageDefaut } from './partage';

const nomEspace = (e: Espace) => (e === 'commun' ? 'Commun' : nomDe(e));
const direRang = (jour: number) => (jour === 1 ? 'le 1er' : `le ${jour}`);
const ouvrir = (charge?: Recurrence) => montrer(() => <FicheCharge charge={charge} />);

function LigneCharge({ charge: r, quand }: { charge: Recurrence; quand: string }) {
  return (
    <button class="row" onClick={() => ouvrir(r)}><Pastille nom={iconeCategorie(r.categorie_id)} />
      <span><b>{r.nom}</b><small><Point espace={r.espace} />{quand}{r.espace === 'commun' && r.paye_par && `, payé par ${nomDe(r.paye_par)}`}</small></span>
      <b class="n">{euros(r.montant)}</b></button>
  );
}

/** Bloc de l'accueil : ce qui tombera encore d'ici la fin du mois. */
export function ListeAVenir({ espace }: { espace: Espace }) {
  const auj = aujourdhui();
  const liste = aVenir(etat.tables, auj).filter((x) => x.charge.espace === espace);
  const attendus = espace === 'commun' ? [] : attendusDe(etat.tables, espace, auj);
  const annuelles = annuellesProches(etat.tables, auj).filter((x) => x.charge.espace === espace);
  if (!liste.length && !attendus.length && !annuelles.length) return null;
  const quand = (date: string) => dire(date, { weekday: 'long', day: 'numeric' });
  return (
    <>
      <h2 class="top">Encore à venir<a class="s" href={adresse('charges')}>Charges fixes</a></h2>
      <div class="bulle liste">
        {attendus.map(({ fixe, date }) => <LigneFixe key={fixe.id} fixe={fixe} quand={quand(date)} />)}
        {liste.map(({ charge, date }) => <LigneCharge key={charge.id} charge={charge} quand={quand(date)} />)}
        {annuelles.map(({ charge, date }) => <LigneCharge key={charge.id} charge={charge} quand={'le ' + dire(date, { day: 'numeric', month: 'long' })} />)}</div>
    </>
  );
}

export function Charges() {
  const toutes = chargesFixes();
  const charges = toutes.filter((r) => !r.mois);
  const annuelles = toutes.filter((r) => r.mois);
  const auj = aujourdhui();
  const total = (l: Recurrence[]) => somme(l, (r) => r.montant);
  return (
    <>
      <div class="head"><Retour vers={adresse('depenses')}>Dépenses</Retour><h1>Charges fixes</h1>
        <p class="s">{charges.length ? <>Chaque mois : <b class="n">{euros(total(charges))}</b> à deux. L’appli ajoute ces dépenses toute seule, le jour prévu.</>
          : 'Loyer, internet, abonnements : note-les une fois, l’appli les ajoute chaque mois.'}</p></div>
      <section>
        {(['commun', 'A', 'B'] as const).map((e) => {
          const liste = charges.filter((r) => r.espace === e);
          return liste.length > 0 && <div key={e}><h2 class="top">{nomEspace(e)}<span class="n">{euros(total(liste))}</span></h2>
            <div class="bulle liste">{liste.map((r) => <LigneCharge key={r.id} charge={r} quand={direRang(r.jour) + ' du mois'} />)}</div></div>;
        })}
        {annuelles.length > 0 && <><h2 class="top">Une fois par an<span class="n">{euros(total(annuelles))}</span></h2>
          <div class="bulle liste">{annuelles.map((r) => <LigneCharge key={r.id} charge={r} quand={`${nomEspace(r.espace)}, le ${dire(prochaineDate(r.jour, auj, r.mois), { day: 'numeric', month: 'long', year: 'numeric' })}`} />)}</div>
          <p class="s aide">Pour ne pas être surpris, prévoyez <b class="n">{euros(Math.ceil(total(annuelles) / 1200) * 100)}</b> par mois.</p></>}
        <button class="pri large" onClick={() => ouvrir()}>Ajouter une charge fixe</button>
        {complet() && <RevenusFixes />}
      </section>
    </>
  );
}

export function FicheCharge({ charge: r }: { charge?: Recurrence }) {
  const auj = aujourdhui();
  const [nom, setNom] = useState(r?.nom ?? '');
  const [saisie, setSaisie] = useState(montantSaisi(r?.montant ?? null));
  const [jour, setJour] = useState(r?.jour ?? 1);
  const [mois, setMois] = useState(r?.mois ?? 0);
  const [cat, setCat] = useState(r?.categorie_id ?? categoriesActives()[0]?.id ?? '');
  const [espace, setEspace] = useState<Espace>(r?.espace ?? 'commun');
  const [payePar, setPayePar] = useState<Personne>(r?.paye_par || moi());
  const [reglage, setReglage] = useState(r?.espace === 'commun' ? reglageDe(r.montant, r.part_a ?? 0, partDefaut()) : reglageDefaut(partDefaut()));
  const [erreurs, setErreurs] = useState<{ nom?: string; reste?: string }>({});
  const montant = lireMontant(saisie) ?? 0;
  const part = partA(montant, reglage);
  const commun = espace === 'commun';

  const enregistrer = (e: Event) => {
    e.preventDefault();
    const err: typeof erreurs = {};
    if (!nom.trim()) err.nom = 'Donne un nom à cette charge.';
    if (!montant) err.reste = 'Indique un montant.';
    else if (commun && part === null) err.reste = `La part de ${nomDe('A')} dépasse le total.`;
    setErreurs(err);
    if (Object.keys(err).length) return;
    const annuler = modifier([poser('Recurrences', r?.id ?? nouvelId(), {
      nom: nom.trim(), montant, jour, categorie_id: cat, espace, paye_par: commun ? payePar : espace, part_a: commun ? part : 0,
      ...(commun && { a_rembourser: false }), ...(r ? moisAnnuel(r, mois) : { mois, debut: auj, fin: '' }),
    })]);
    fermerFeuille();
    annoncer(r ? 'Charge fixe modifiée' : 'Charge fixe ajoutée', annuler);
  };
  return (
    <Feuille titre={r ? 'Modifier la charge fixe' : 'Ajouter une charge fixe'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <Champ titre="Nom" name="nom" value={nom} onInput={setNom} maxLength={40} placeholder="Loyer, internet…" erreur={erreurs.nom} autoFocus={!r} />
        <GrandMontant valeur={saisie} onInput={setSaisie} />
        {complet() && <><Segment etiquette="Rythme" valeur={mois > 0} options={[[false, 'Chaque mois'], [true, 'Chaque année']]} onChange={(an) => setMois(an ? r?.mois || Number(auj.slice(5, 7)) : 0)} />
          {mois > 0 && <div><label for="mois"><small>Mois de l’année</small></label>
            <select class="f" id="mois" value={mois} onChange={(e) => setMois(Number(e.currentTarget.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{majuscule(nomMois(`2026-${String(i + 1).padStart(2, '0')}`))}</option>)}</select></div>}</>}
        <div><label for="jour"><small>Jour du mois</small></label>
          <select class="f" id="jour" value={jour} onChange={(e) => setJour(Number(e.currentTarget.value))}>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i === 0 ? '1er' : i + 1}</option>)}</select>
          <small class="aide">{r ? 'Les changements valent pour les prochaines fois. Les dépenses déjà ajoutées ne bougent pas.'
            : `Première dépense ajoutée le ${dire(prochaineDate(jour, auj, mois), { day: 'numeric', month: 'long', ...(mois > 0 && { year: 'numeric' }) })}.`}</small></div>
        <ChoixCategorie valeur={cat} ancienne={r?.categorie_id} onChange={setCat} />
        <div><small>Pour qui ?</small><Segment etiquette="Pour qui" valeur={espace} options={optionsEspace()} onChange={setEspace} /></div>
        {commun && <><div><small>Payé par</small><Segment etiquette="Payé par" valeur={payePar} options={[['A', nomDe('A')], ['B', nomDe('B')]]} onChange={setPayePar} /></div>
          <ChoixPartage montant={montant} reglage={reglage} onChange={setReglage} /></>}
        <p class="err" role="alert">{erreurs.reste}</p>
        <div class="act">
          {r && <button type="button" class="sec" onClick={() => {
            const annuler = modifier([poser('Recurrences', r.id, { fin: auj })]);
            fermerFeuille();
            annoncer('Charge arrêtée, dépenses passées gardées', annuler);
          }}>Arrêter</button>}
          <button class="pri">Enregistrer</button>
        </div>
      </form>
    </Feuille>
  );
}
