import type { Module } from '../../noyau/registre';
import { MODULES } from '..';
import { ListeEpargne } from '../epargne';

const Projets = () => (
  <>
    <div class="head"><h1>Projets</h1></div>
    <section>
      <div class="dos">{MODULES.map((m) => m.carteProjets && <m.carteProjets key={m.id} />)}</div>
      <ListeEpargne />
    </section>
  </>
);

export const projets: Module = { id: 'projets', titre: 'Projets', icone: 'carte', tables: [], routes: { projets: Projets }, onglet: 'projets' };
