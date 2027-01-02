import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adresseAppli } from '../../src/config';

const prod = 'https://script.google.com/macros/s/PRODUCTION-FICTIVE/exec', essai = 'https://script.google.com/macros/s/ESSAI-FICTIF/exec';
const dossiers: string[] = [];
const assembler = (urlTest: string) => {
  const sortie = mkdtempSync(join(tmpdir(), 'livraison-'));
  dossiers.push(sortie);
  // Sans le NODE_ENV des tests, sinon Vite construirait en mode développement. Le dépôt est déclaré sûr pour le conteneur de GitHub.
  const { NODE_ENV: _, ...env } = process.env;
  execFileSync('outils/assembler.sh', [sortie], {
    stdio: 'pipe', env: { ...env, VITE_API_URL: prod, VITE_API_URL_TEST: urlTest, VITE_GOOGLE_CLIENT_ID: 'client-test', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: '*' },
  });
  return sortie;
};
const fichiers = (d: string) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => !lstatSync(join(d, f)).isDirectory());
const contenu = (d: string) => fichiers(d).map((f) => readFileSync(join(d, f), 'utf8')).join('\n');
const lire = (d: string, f: string) => readFileSync(join(d, f), 'utf8');

afterAll(() => { for (const d of dossiers) rmSync(d, { recursive: true, force: true }); });

describe('adresse de redirection Google', () => {
  it('finit par la barre oblique à la racine d’un domaine', () => {
    vi.stubEnv('BASE_URL', '/');
    vi.stubGlobal('location', { origin: 'https://budget.kirigoinc.fr' });
    expect(adresseAppli()).toBe('https://budget.kirigoinc.fr/');
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});

describe('assembler.sh', () => {
  let s: string;
  beforeAll(() => { s = assembler(essai); }, 120_000);

  it('compose exactement ce qu’attend le serveur', () => {
    expect(readdirSync(s).sort()).toEqual(['SOMMES', 'VERSION', 'app-enligne', 'app-test', 'exploitation']);
    expect(lire(s, 'VERSION')).toMatch(/^\d{4}\.\d{2}\.\d{2}-[0-9a-f]{7,}\n$/);
    expect(fichiers(s).every((f) => lstatSync(join(s, f)).isFile())).toBe(true);
  });
  it('liste dans SOMMES tous les autres fichiers, triés', () => {
    const attendu = fichiers(s).filter((f) => f !== 'SOMMES').map((f) => './' + f).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
      .map((f) => `${createHash('sha256').update(readFileSync(join(s, f))).digest('hex')}  ${f}\n`).join('');
    expect(lire(s, 'SOMMES')).toBe(attendu);
  });
  it('sépare les deux variantes, à la racine', () => {
    const vraie = join(s, 'app-enligne'), test = join(s, 'app-test');
    expect(contenu(vraie)).toContain(prod);
    expect(contenu(vraie)).not.toMatch(/ESSAI-FICTIF|class="essai"|Budget essai/);
    expect(contenu(test)).toContain(essai);
    expect(contenu(test)).not.toContain('PRODUCTION-FICTIVE');
    expect(JSON.parse(lire(test, 'manifest.webmanifest'))).toMatchObject({ name: 'Budget essai', short_name: 'Budget essai', start_url: '/' });
    expect(JSON.parse(lire(vraie, 'manifest.webmanifest'))).toMatchObject({ name: 'Budget à deux', short_name: 'Budget', start_url: '/' });
    expect(readFileSync(join(test, 'icone-192.png')).equals(readFileSync(join(vraie, 'icone-192.png')))).toBe(false);
  });
  it('sans adresse d’essai, ne prend jamais celle de production', () => {
    expect(contenu(join(assembler(''), 'app-test'))).not.toContain('PRODUCTION-FICTIVE');
  }, 120_000);
  it('refuse un dossier non vide et une adresse d’essai égale à la production', () => {
    expect(spawnSync('outils/assembler.sh', [s]).status).toBe(1);
    expect(() => assembler(prod)).toThrow(/adresse de production/);
  });
});
