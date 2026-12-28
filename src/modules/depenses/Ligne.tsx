import { montrer } from '../../composants/feuilles';
import { Icone } from '../../composants/icones';
import { Point } from '../../composants/ui';
import { euros } from '../../noyau/argent';
import { rembourse } from '../../noyau/calculs';
import { autre, etat, nomDe } from '../../noyau/magasin';
import type { Depense } from '../../noyau/types';
import { iconeCategorie } from '../budgets';
import { nomVoyage, voyage } from '../voyages/donnees';
import { recurrenceActive } from './donnees';
import { FicheDepense } from './Formulaire';

/** Une dépense dans une liste. La toucher ouvre sa fiche. */
export function LigneDepense({ depense: d, dansVoyage }: { depense: Depense; dansVoyage?: boolean }) {
  const recu = rembourse(etat.tables, d.id);
  const v = dansVoyage ? undefined : voyage(d.voyage_id);
  const details = [
    d.espace === 'commun' ? 'Commun' + (d.paye_par ? ', payé par ' + nomDe(d.paye_par) : '') : nomDe(d.espace),
    recurrenceActive(d) && 'chaque mois',
    recu >= d.montant ? 'remboursé' : recu ? `${euros(recu)} remboursés` : d.a_rembourser && 'remboursement attendu',
  ].filter(Boolean).join(', ');
  return (
    <button class="row" onClick={() => montrer(() => <FicheDepense depense={d} />)}>
      <span class="ic"><Icone nom={d.cache_par ? 'cache' : iconeCategorie(d.categorie_id)} /></span>
      <span><b>{d.nom}</b><small><Point espace={d.espace} />{details}</small>
        {v && <small>Voyage : {nomVoyage(v)}</small>}
        {d.cache_par && <small>Caché à {nomDe(autre(d.cache_par))}</small>}
        {d.description && <small class="ds">{d.description}</small>}</span>
      <b class="n">{euros(d.montant)}</b>
    </button>
  );
}
