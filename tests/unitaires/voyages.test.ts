import { describe, expect, it } from 'vitest';
import { etatDe, finDe, joursDe, mensualite, moisAvant, periode, totalPrevu, totalReel, voyageLe, voyagesPar } from '../../src/modules/voyages/donnees';
import { exemple } from '../outils/exemple';

const t = exemple();
const v = (id: string) => t.Voyages.find((x) => x.id === id)!;

describe('voyages', () => {
  it('retrouve les totaux de la spécification', () => {
    expect([totalPrevu(t, 'v4'), joursDe(t, 'v4')]).toEqual([196000, 7]);
    expect([totalPrevu(t, 'v3'), totalReel(t, 'v3')]).toEqual([67000, 46600]);
    expect([totalPrevu(t, 'v2'), totalReel(t, 'v2')]).toEqual([94000, 105200]);
  });
  it('déduit la fin et l’état des dates', () => {
    expect(finDe(t, v('v3'))).toBe('2026-12-30');
    expect(['2026-12-25', '2026-12-26', '2026-12-30', '2026-12-31'].map((j) => etatDe(t, v('v3'), j))).toEqual(['venir', 'cours', 'cours', 'fini']);
    expect(voyagesPar(t, 'venir', '2026-01-01').map((x) => x.nom)).toEqual(['Lisbonne', 'Annecy', 'Italie']);
    expect([voyageLe(t, '2026-12-28'), voyageLe(t, '2026-12-01')]).toEqual(['v3', '']);
  });
  it('un voyage sans étape dure un jour', () => {
    const seul = { ...t, Etapes: [] };
    expect(finDe(seul, v('v3'))).toBe('2026-12-26');
    expect(periode(seul, v('v3'))).toBe('26 décembre 2026');
  });
  it('écrit la période', () => {
    expect(periode(t, v('v4'))).toBe('12 au 18 juin 2027');
    expect(periode({ ...t, Etapes: t.Etapes.map((e) => ({ ...e, jours: 10 })) }, v('v3'))).toBe('26 décembre 2026 au 4 janvier 2027');
  });
  it('calcule l’épargne mensuelle, arrondie au-dessus', () => {
    expect(moisAvant('2027-06-12', '2026-12-28')).toBe(6);
    expect(moisAvant('2026-12-30', '2026-12-28')).toBe(1);
    expect(mensualite(196000, 6)).toBe(16400);
    expect(mensualite(196000, 6) * 12).toBeGreaterThanOrEqual(196000);
  });
});
