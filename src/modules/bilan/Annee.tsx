import { useState } from 'preact/hooks';
import { Icone, Pastille, teinte } from '../../composants/icones';
import { Retour } from '../../composants/ui';
import { euros, eurosRonds } from '../../noyau/argent';
import { bilanAnnuel } from '../../noyau/calculs';
import { aujourdhui, direMois, majuscule, moisDe, nomMois } from '../../noyau/dates';
import { etat } from '../../noyau/magasin';
import { adresse, memoriser } from '../../noyau/navigation';
import { iconeCategorie, nomCategorie } from '../budgets';

const HORS = { voyages: ['carte', 'Voyages'], epargne: ['epargne', 'Payé avec l’épargne'] } as const;
const signe = (c: number) => (c < 0 ? '− ' : '') + euros(Math.abs(c));

/** Adresse : annee/<AAAA>. Une barre par mois ; en toucher une donne ses chiffres. */
export function Annee({ suite }: { suite: string[] }) {
  const courant = moisDe(aujourdhui());
  const derniere = Number(courant.slice(0, 4));
  const [annee, setAnnee] = useState(/^20\d\d$/.test(suite[0] ?? '') && Number(suite[0]) <= derniere ? Number(suite[0]) : derniere);
  const [choisi, setChoisi] = useState<string | null>(null);
  const b = bilanAnnuel(etat.tables, String(annee));
  const max = Math.max(1, ...b.mois.map((m) => m.depenses));
  // La moyenne porte sur les mois où l'on a noté quelque chose, sans le mois entamé qui la fausserait.
  const pleins = b.mois.map((m, i) => ({ ...m, i })).filter((m) => m.mois < courant && m.depenses > 0);
  const moyenne = (l: number[]) => (pleins.length ? Math.round(pleins.reduce((t, m) => t + l[m.i]!, 0) / pleins.length) : 0);
  const mois = b.mois.find((m) => m.mois === choisi);
  const vu = mois ?? b.total;
  const changer = (a: number) => { setAnnee(a); setChoisi(null); memoriser('annee', String(a)); };
  const nue = (x: string) => majuscule(nomMois(x)).slice(0, 1);
  return (
    <>
      <div class="head"><Retour vers={adresse('bilan')}>Bilan du mois</Retour>
        <div class="cm"><button type="button" class="rond" aria-label="Année précédente" onClick={() => changer(annee - 1)}><Icone nom="gauche" /></button>
          <h1 aria-live="polite">{annee}</h1>
          <button type="button" class="rond" aria-label="Année suivante" disabled={annee >= derniere} onClick={() => changer(annee + 1)}><Icone nom="droite" /></button></div></div>
      <section>
        {!b.total.depenses && !b.total.revenus ? <p class="s" style={{ marginTop: '20px' }}>Rien de noté cette année-là.</p> : <>
          <div class="bulle" style={{ marginTop: '14px' }}>
            <p class="s">Dépenses à deux, mois par mois</p>
            <p class="s">{moyenne(b.mois.map((m) => m.depenses)) > 0 && <>Moyenne : <b class="n">{eurosRonds(moyenne(b.mois.map((m) => m.depenses)))}</b> par mois complet</>}</p>
            <div class="colonnes" role="group" aria-label="Dépenses par mois">{b.mois.map((m) => (
              <button type="button" key={m.mois} aria-pressed={m.mois === choisi} disabled={m.mois > courant} title={`${majuscule(nomMois(m.mois))} : ${euros(m.depenses)}`}
                aria-label={`${majuscule(nomMois(m.mois))} : ${euros(m.depenses)}`} onClick={() => setChoisi(m.mois === choisi ? null : m.mois)}>
                <span><i style={{ height: (m.depenses / max) * 100 + '%' }} /></span><small aria-hidden="true">{nue(m.mois)}</small></button>))}</div>
            <div class="lines" aria-live="polite" style={{ marginTop: '14px' }}>
              <b>{mois ? majuscule(direMois(mois.mois)) : 'Toute l’année'}</b>
              <div><span>Revenus</span><b class="n">{euros(vu.revenus)}</b></div>
              <div><span>Dépenses</span><b class="n">{euros(vu.depenses)}</b></div>
              <div><span>Mis de côté</span><b class="n">{signe(vu.epargne)}</b></div>
              <div><span>Reste</span><b class="n">{signe(vu.reste)}</b></div>
              {mois && <a class="s" href={adresse('bilan', mois.mois)}>Voir ce mois en détail</a>}
            </div>
          </div>
          <h2>Par catégorie</h2>
          <div class="bulle liste">{b.postes.map((p) => {
            const icone = p.categorieId === null ? HORS[p.cle as keyof typeof HORS][0] : iconeCategorie(p.categorieId);
            const haut = Math.max(...p.parMois);
            const moy = moyenne(p.parMois);
            return (
              <div class={'cat' + teinte(icone)} key={p.cle}><Pastille nom={icone} /><div>
                <span><b>{p.categorieId === null ? HORS[p.cle as keyof typeof HORS][1] : nomCategorie(p.categorieId)}</b><b class="n">{euros(p.total)}</b></span>
                <div class="mini" aria-hidden="true">{p.parMois.map((x, i) => <i key={i} title={`${majuscule(nomMois(b.mois[i]!.mois))} : ${euros(x)}`} class={b.mois[i]!.mois === choisi ? 'choisi' : ''} style={{ height: (Math.max(0, x) / haut) * 100 + '%' }} />)}</div>
                <small>{mois ? `${euros(p.parMois[b.mois.indexOf(mois)]!)} en ${nomMois(mois.mois)}` : moy > 0 ? `${eurosRonds(moy)} par mois en moyenne` : `Le plus haut : ${euros(haut)} en ${nomMois(b.mois[p.parMois.indexOf(haut)]!.mois)}`}</small></div></div>);
          })}</div>
          <p class="s aide">Touche un mois pour voir ses chiffres, dans chaque catégorie.</p>
        </>}
      </section>
    </>
  );
}
