import { useState } from 'preact/hooks';
import { Dossier } from '../../composants/dossier';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Champ, Feuille, Retour } from '../../composants/ui';
import { euros, lireMontant, montantSaisi, somme } from '../../noyau/argent';
import { parDate } from '../../noyau/calculs';
import { ajouterJours, ajouterMois, aujourdhui, dire, joursDuMois, moisDe } from '../../noyau/dates';
import { annoncer, complet, etat, modifier, nouvelId, poser, retirer, trouver } from '../../noyau/magasin';
import { adresse, aller } from '../../noyau/navigation';
import type { Module } from '../../noyau/registre';
import type { Logement } from '../../noyau/types';
import { FicheCharge } from '../depenses/Charges';
import { chargesFixes } from '../depenses/donnees';
import { LigneDepense } from '../depenses/Ligne';

const long = (j: string) => dire(j, { day: 'numeric', month: 'long', year: 'numeric' });
/** Le même jour, n mois plus tard. Un 31 devient le dernier jour du mois. */
export function dansMois(jour: string, n: number) {
  const m = ajouterMois(moisDe(jour), n);
  return `${m}-${String(Math.min(Number(jour.slice(8)), joursDuMois(m))).padStart(2, '0')}`;
}
/** Prochaine date anniversaire du bail, aujourd'hui compris. */
export function anniversaire(debut: string, auj: string) {
  let n = Math.max(12, (Number(auj.slice(0, 4)) - Number(debut.slice(0, 4))) * 12);
  if (dansMois(debut, n) < auj) n += 12;
  return dansMois(debut, n);
}

function Logements({ suite }: { suite: string[] }) {
  const choisi = trouver('Logements', suite[0] ?? '') ?? (etat.tables.Logements.length === 1 ? etat.tables.Logements[0] : undefined);
  if (choisi) return <Detail logement={choisi} />;
  return (
    <>
      <div class="head"><Retour vers={adresse('projets')}>Projets</Retour><h1>Logement</h1>
        <p class="s">Le bail, le loyer et le dépôt de garantie, au même endroit pour vous deux.</p></div>
      <section>
        {etat.tables.Logements.map((l) => <a class="carte" key={l.id} href={adresse('logement', l.id)}><b>{l.nom}</b>{l.adresse && <small>{l.adresse}</small>}</a>)}
        <button class="pri large" onClick={() => montrer(() => <FicheLogement />)}>Ajouter notre logement</button>
      </section>
    </>
  );
}

function Detail({ logement: l }: { logement: Logement }) {
  const auj = aujourdhui();
  const loyer = trouver('Recurrences', l.recurrence_id);
  const payes = loyer ? parDate(etat.tables.Depenses.filter((d) => d.recurrence_id === loyer.id)) : [];
  const annee = auj.slice(0, 4);
  const cetteAnnee = somme(payes.filter((d) => d.date.startsWith(annee)), (d) => d.montant);
  const lignes: [string, string][] = [];
  if (l.debut) lignes.push(['Début du bail', long(l.debut)]);
  if (l.fin) lignes.push(['Fin du bail', long(l.fin)]);
  if (l.debut && !(l.fin && l.fin < auj)) lignes.push(['Prochain anniversaire', long(anniversaire(l.debut, auj))]);
  if (l.depot) lignes.push(['Dépôt de garantie', euros(l.depot)]);
  if (l.contact) lignes.push(['Contact', l.contact]);
  return (
    <>
      <div class="hero commun"><Retour vers={adresse('projets')}>Projets</Retour><h1>{l.nom}</h1>{l.adresse && <p class="s">{l.adresse}</p>}
        <div class="bulle">{loyer ? <><p>Loyer par mois</p><p class="big n">{euros(loyer.montant)}</p>
          <small>{loyer.fin ? 'Charge fixe arrêtée.' : `Ajouté tout seul le ${loyer.jour === 1 ? '1er' : loyer.jour} du mois.`} {cetteAnnee > 0 && `${euros(cetteAnnee)} depuis janvier.`}</small>
          <button class="sec large" onClick={() => montrer(() => <FicheCharge charge={loyer} />)}>Modifier le loyer</button></>
          : <p class="s">Aucun loyer relié. Ajoute-le dans les <a href={adresse('charges')}>charges fixes</a>, puis choisis-le en modifiant ce logement.</p>}</div></div>
      <section>
        {lignes.length > 0 && <div class="bulle lines" style={{ marginTop: '14px' }}>{lignes.map(([t, v]) => <div key={t}><span>{t}</span><b class="droite">{v}</b></div>)}</div>}
        <div class="bulle" style={{ marginTop: '14px' }}><p><b>Si vous voulez partir</b></p>
          <p class="s">{l.preavis ? <>Préavis de {l.preavis} mois : si le propriétaire reçoit votre lettre aujourd’hui, le bail s’arrête le <b class="n">{long(dansMois(auj, l.preavis))}</b>.</> : 'Aucun préavis noté.'}</p>
          {l.debut && <p class="s" style={{ marginTop: '6px' }}>Si le bail le prévoit, le loyer peut être révisé une fois par an, souvent à sa date anniversaire.</p>}</div>
        {l.notes && <><h2>Notes</h2><div class="bulle"><p class="mot">{l.notes}</p></div></>}
        <button class="sec large" onClick={() => montrer(() => <FicheLogement logement={l} />)}>Modifier ce logement</button>
        {payes.length > 0 && <><h2 class="top">Derniers loyers</h2><div class="bulle liste">{payes.slice(0, 6).map((d) => <div key={d.id}><small class="dv">{long(d.date)}</small><LigneDepense depense={d} /></div>)}</div></>}
      </section>
    </>
  );
}

function FicheLogement({ logement: l }: { logement?: Logement }) {
  const [v, setV] = useState({
    nom: l?.nom ?? 'Notre logement', adresse: l?.adresse ?? '', contact: l?.contact ?? '', debut: l?.debut ?? '', fin: l?.fin ?? '', notes: l?.notes ?? '',
    recurrence_id: l?.recurrence_id ?? '', preavis: l?.preavis ?? 3,
  });
  const [depot, setDepot] = useState(montantSaisi(l?.depot ?? null));
  const [erreur, setErreur] = useState('');
  const poserChamp = (champ: keyof typeof v) => (x: string) => setV({ ...v, [champ]: x });
  const ancienne = trouver('Recurrences', l?.recurrence_id ?? '');
  const mensuelles = chargesFixes().filter((r) => !r.mois);
  const charges = ancienne && !mensuelles.includes(ancienne) ? [ancienne, ...mensuelles] : mensuelles;
  const enregistrer = (e: Event) => {
    e.preventDefault();
    const d = depot.trim() ? lireMontant(depot) : 0;
    if (!v.nom.trim()) return setErreur('Donne un nom à ce logement.');
    if (d === null) return setErreur('Le dépôt de garantie n’est pas lisible.');
    if (v.debut && v.fin && v.fin < v.debut) return setErreur('La fin du bail est avant son début.');
    const id = l?.id ?? nouvelId();
    const annuler = modifier([poser('Logements', id, { ...v, nom: v.nom.trim(), adresse: v.adresse.trim(), contact: v.contact.trim(), notes: v.notes.trim(), depot: d || null })]);
    fermerFeuille();
    aller('logement', id);
    annoncer(l ? 'Logement modifié' : 'Logement ajouté', annuler);
  };
  const jour = (champ: 'debut' | 'fin', titre: string) => (
    <div><label for={champ}><small>{titre}</small></label><input class="f" type="date" id={champ} min="2000-01-01" max="2100-12-31" value={v[champ]} onInput={(e) => poserChamp(champ)(e.currentTarget.value)} /></div>
  );
  return (
    <Feuille titre={l ? 'Modifier ce logement' : 'Ajouter notre logement'} onFermer={fermerFeuille}>
      <form onSubmit={enregistrer} noValidate>
        <Champ titre="Nom" value={v.nom} onInput={poserChamp('nom')} maxLength={40} />
        <Champ titre="Adresse" value={v.adresse} onInput={poserChamp('adresse')} maxLength={150} placeholder="Facultatif" />
        <div><label for="loyer"><small>Loyer</small></label>
          <select class="f" id="loyer" value={v.recurrence_id} onChange={(e) => poserChamp('recurrence_id')(e.currentTarget.value)}>
            <option value="">Pas encore noté</option>{charges.map((r) => <option key={r.id} value={r.id}>{r.nom}, {euros(r.montant)}</option>)}</select>
          <small class="aide">Choisi parmi vos charges fixes : il n’est compté qu’une fois.</small></div>
        {jour('debut', 'Début du bail')}
        {jour('fin', 'Fin du bail')}
        <div><label for="preavis"><small>Préavis</small></label>
          <select class="f" id="preavis" value={v.preavis} onChange={(e) => setV({ ...v, preavis: Number(e.currentTarget.value) })}>
            {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{i ? `${i} mois` : 'Aucun'}</option>)}</select>
          <small class="aide">En général 3 mois pour un logement vide, 1 mois s’il est meublé ou en zone tendue. Ton bail fait foi.</small></div>
        <Champ titre="Dépôt de garantie, en euros" value={depot} onInput={setDepot} inputMode="decimal" placeholder="Facultatif" aide="Il ne compte pas dans les dépenses : il vous revient à la sortie." />
        <Champ titre="Propriétaire ou agence" value={v.contact} onInput={poserChamp('contact')} maxLength={150} placeholder="Nom, téléphone…" />
        <Champ titre="Notes" value={v.notes} onInput={poserChamp('notes')} maxLength={300} placeholder="Facultatif" />
        <p class="err" role="alert">{erreur}</p>
        <div class="act">
          {l && <button type="button" class="sec" onClick={() => { const annuler = modifier([retirer('Logements', l.id)]); fermerFeuille(); aller('projets'); annoncer('Logement supprimé, loyers conservés', annuler); }}>Supprimer</button>}
          <button class="pri">Enregistrer</button></div>
      </form>
    </Feuille>
  );
}

function DossierLogement() {
  if (!complet()) return null;
  const l = etat.tables.Logements[0];
  const loyer = l && trouver('Recurrences', l.recurrence_id);
  const bientot = l?.fin && l.fin >= aujourdhui() && l.fin <= ajouterJours(aujourdhui(), 180);
  return <Dossier vers={adresse('logement')} icone="logement" titre="Logement" detail={!l ? 'Bail, loyer et dépôt de garantie' : bientot ? `Fin du bail le ${long(l.fin)}` : loyer ? `Loyer : ${euros(loyer.montant)}` : l.nom} />;
}

export const logement: Module = { id: 'logement', titre: 'Logement', icone: 'logement', tables: ['Logements'], routes: { logement: Logements }, onglet: 'projets', carteProjets: DossierLogement };
