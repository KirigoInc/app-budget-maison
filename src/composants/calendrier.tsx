import { useState } from 'preact/hooks';
import { ajouterMois, aujourdhui, dire, direMois, joursDuMois, majuscule, moisDe, rangSemaine } from '../noyau/dates';
import { Icone } from './icones';

export const NavMois = ({ mois, max, onChange }: { mois: string; max?: string; onChange: (m: string) => void }) => (
  <div class="cm">
    <button type="button" class="rond" aria-label="Mois précédent" onClick={() => onChange(ajouterMois(mois, -1))}><Icone nom="gauche" /></button>
    <b aria-live="polite">{majuscule(direMois(mois))}</b>
    <button type="button" class="rond" aria-label="Mois suivant" disabled={!!max && mois >= max} onClick={() => onChange(ajouterMois(mois, 1))}><Icone nom="droite" /></button>
  </div>
);

/** Calendrier intégré, semaine commençant le lundi. */
export function Calendrier({ jour, max, onChange }: { jour: string; max?: string; onChange: (j: string) => void }) {
  const [mois, setMois] = useState(moisDe(jour));
  const auj = aujourdhui();
  const jours = Array.from({ length: joursDuMois(mois) }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`);
  return (
    <div class="cal">
      <NavMois mois={mois} max={max && moisDe(max)} onChange={setMois} />
      <div class="cd">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <small aria-hidden="true" key={i}>{x}</small>)}
        {jours.map((j, i) => (
          <button type="button" key={j} class={j === auj ? 'auj' : ''} disabled={!!max && j > max} aria-pressed={j === jour}
            aria-label={dire(j, { weekday: 'long', day: 'numeric', month: 'long' })}
            style={i ? undefined : { gridColumnStart: rangSemaine(j) + 1 }} onClick={() => onChange(j)}>{i + 1}</button>
        ))}
      </div>
    </div>
  );
}
