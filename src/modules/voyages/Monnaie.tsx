import { useState } from 'preact/hooks';
import { ChampDirect } from '../../composants/direct';
import { dire } from '../../noyau/dates';
import { complet, modifier, poser } from '../../noyau/magasin';
import type { Voyage } from '../../noyau/types';
import { DEVISES, lireTaux, nomDevise, tauxDuJour } from './devises';

/** Monnaie du pays et taux de change, dans la fiche d'un voyage. */
export function Monnaie({ voyage: v }: { voyage: Voyage }) {
  const [info, setInfo] = useState('');
  if (!complet()) return null;
  const demander = (devise: string) => {
    setInfo('Recherche du taux…');
    tauxDuJour(devise).then((r) => {
      modifier([poser('Voyages', v.id, { taux: r.taux.replace('.', ',') })]);
      setInfo(`Taux de la Banque centrale européenne${r.date ? ' du ' + dire(r.date, { day: 'numeric', month: 'long' }) : ''}. Ta banque peut appliquer un autre taux.`);
    }, (e: Error) => setInfo(e.message));
  };
  return (
    <>
      <h2>Monnaie sur place</h2>
      <div class="bulle top">
        <select class="f" aria-label="Monnaie sur place" value={v.devise} onChange={(e) => {
          const devise = e.currentTarget.value;
          modifier([poser('Voyages', v.id, { devise, taux: '' })]);
          setInfo('');
          if (devise) demander(devise);
        }}><option value="">Euro</option>{DEVISES.map((d) => [nomDevise(d), d] as const).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([nom, d]) => <option key={d} value={d}>{nom} ({d})</option>)}</select>
        {v.devise && <button type="button" class="sec" onClick={() => demander(v.devise)}>Taux du jour</button>}
      </div>
      {v.devise && <div class="taux"><span>1 € =</span>
        <ChampDirect key={v.taux} etiquette="Taux de change" placeholder="0" decimal max={12} valeur={v.taux} onChange={(t) => {
          if (lireTaux(t)) modifier([poser('Voyages', v.id, { taux: t.trim() })]);
          else setInfo('Ce taux n’est pas lisible.');
        }} /><span>{v.devise}</span></div>}
      <p class="s aide" role="status">{info || (v.devise ? 'Tu saisis les dépenses dans cette monnaie, l’appli les convertit en euros.' : '')}</p>
    </>
  );
}
