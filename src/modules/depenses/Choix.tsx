import { Icone } from '../../composants/icones';
import { Segment } from '../../composants/ui';
import { euros } from '../../noyau/argent';
import { nomDe } from '../../noyau/magasin';
import { categorie, categoriesActives } from '../budgets';
import { partDefaut } from './donnees';
import { changerMode, enPourcent, MOITIE, partA, RAPPORTS, reglageDefaut, saisieAffichee, type Reglage } from './partage';

/** Champs communs à une dépense et à une charge fixe. */

export function ChoixCategorie({ valeur, ancienne, onChange }: { valeur: string; ancienne?: string; onChange: (id: string) => void }) {
  const actives = categoriesActives();
  // Une catégorie archivée reste proposée là où elle sert déjà.
  const archivee = ancienne ? categorie(ancienne) : undefined;
  return (
    <div class="cg" role="group" aria-label="Catégorie">{(archivee?.archivee ? [...actives, archivee] : actives).map((c) => (
      <button type="button" key={c.id} aria-pressed={c.id === valeur} onClick={() => onChange(c.id)}><Icone nom={c.icone} />{c.nom}</button>))}</div>
  );
}

type Sorte = 'defaut' | 'moitie' | 'ajuste';
export function ChoixPartage({ montant, reglage, onChange }: { montant: number; reglage: Reglage; onChange: (r: Reglage) => void }) {
  const part = partA(montant, reglage);
  const pct = partDefaut();
  const sorte: Sorte = !reglage.ajuste ? 'moitie' : reglage.defaut ? 'defaut' : 'ajuste';
  const options: [Sorte, string][] = [['moitie', 'Moitié-moitié'], ['ajuste', 'Ajuster']];
  if (pct !== 50) options.splice(0, 1, ['defaut', `${enPourcent(pct / 100)} – ${enPourcent(1 - pct / 100)}`], ['moitie', 'Moitié']);
  const choisir = (s: Sorte) => onChange(s === 'moitie' ? { ...reglage, ajuste: false, defaut: false } : s === 'defaut' ? reglageDefaut(pct)
    : { ...(reglage.saisie || reglage.rapport !== null ? reglage : MOITIE), ajuste: true, defaut: false });
  return (
    <div><small>Partage</small>
      <Segment etiquette="Partage" valeur={sorte} options={options} onChange={choisir} />
      {sorte === 'ajuste' && <div class="adj">
        <small>{nomDe('A')} – {nomDe('B')}</small>
        <div class="rap" role="group" aria-label="Rapports">{RAPPORTS.map(([r, t]) => (
          <button type="button" key={t} aria-pressed={reglage.rapport === r} onClick={() => onChange({ ...reglage, rapport: r })}>{t}</button>))}</div>
        <div class="top"><label for="part">Part de {nomDe('A')}</label>
          <input class="f" id="part" inputMode="decimal" autoComplete="off" value={saisieAffichee(montant, reglage)}
            onInput={(e) => onChange({ ...reglage, rapport: null, saisie: e.currentTarget.value })} />
          <Segment etiquette="Unité" valeur={reglage.mode} options={[['pct', '%'], ['eur', '€']]} onChange={(m) => onChange(changerMode(montant, reglage, m))} /></div>
      </div>}
      <p class="n aide" style={{ whiteSpace: 'normal' }} aria-live="polite">{!montant ? <small>Indique le montant pour voir la part de chacun.</small>
        : part === null ? <span class="over">La part de {nomDe('A')} dépasse le total.</span>
          : <b>{nomDe('A')} {euros(part)}, {nomDe('B')} {euros(montant - part)}</b>}</p>
    </div>
  );
}
