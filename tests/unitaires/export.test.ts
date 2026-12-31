import { expect, it } from 'vitest';
import { csvDepenses } from '../../src/modules/reglages/export';
import { exemple } from '../outils/exemple';

it('exporte un CSV lisible par un tableur français, sans formule', () => {
  const t = exemple();
  t.Depenses[0]!.nom = '=1+1;"x"';
  const lignes = csvDepenses(t, (p) => (p === 'A' ? 'Alice' : 'Bob')).split('\r\n');
  expect(lignes).toHaveLength(t.Depenses.length + 2);
  expect(lignes[0]).toContain('"Part de Alice"');
  expect(lignes.find((l) => l.startsWith('2026-12-03'))).toBe(`2026-12-03;"'=1+1;""x""";"";"Logement";"Commun";"Alice";950,00;475,00;475,00;0,00;"";;"";""`);
  expect(lignes.find((l) => l.includes('Train'))).toContain(';84,00;84,00;0,00;84,00;');
});
