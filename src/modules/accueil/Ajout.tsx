import { useState } from 'preact/hooks';
import { fermerFeuille, montrer } from '../../composants/feuilles';
import { Feuille, Segment } from '../../composants/ui';
import { FormulaireDepense, type DepartDepense } from '../depenses/Formulaire';
import { FormulaireRevenu } from '../revenus';

function Ajout({ depart }: { depart: DepartDepense }) {
  const [sorte, setSorte] = useState<'depense' | 'revenu'>('depense');
  return (
    <Feuille titre="Ajouter" onFermer={fermerFeuille}
      entete={<Segment etiquette="Type" valeur={sorte} options={[['depense', 'Dépense'], ['revenu', 'Revenu']]} onChange={setSorte} />}>
      {sorte === 'depense' ? <FormulaireDepense depart={depart} /> : <FormulaireRevenu personne={depart.espace === 'commun' ? undefined : depart.espace} />}
    </Feuille>
  );
}
export const ouvrirAjout = (depart: DepartDepense = {}) => montrer(() => <Ajout depart={depart} />);
