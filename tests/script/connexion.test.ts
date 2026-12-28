import { generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { creerFauxGoogle } from '../outils/faux-google.mjs';

let g: ReturnType<typeof creerFauxGoogle>;
beforeEach(() => { g = creerFauxGoogle(); g.installer(); });
const nonce = 'n'.repeat(32);
const essayer = (idToken: unknown, n = nonce) => g.appeler({ action: 'connexion', idToken, nonce: n, appareil: 'iPhone' });

describe('connexion Google', () => {
  it('ouvre une session pour les deux adresses autorisées', () => {
    expect(essayer(g.jeton())).toMatchObject({ ok: true, personne: 'A' });
    expect(essayer(g.jeton({ email: 'Bob@Example.com' }))).toMatchObject({ ok: true, personne: 'B' });
  });
  it('refuse une troisième adresse', () => {
    expect(essayer(g.jeton({ email: 'eve@example.com' })).erreur.code).toBe('NON_AUTORISE');
  });
  it.each([
    ['expiré', { exp: 1 }], ['autre application', { aud: 'autre' }], ['autre émetteur', { iss: 'https://evil.example' }],
    ['ancien', { iat: Math.floor(Date.now() / 1000) - 3000 }], ['adresse non vérifiée', { email_verified: false }], ['autre nonce', { nonce: 'x'.repeat(32) }],
  ])('refuse un jeton %s', (_, contenu) => {
    expect(essayer(g.jeton(contenu)).erreur.code).toBe('NON_CONNECTE');
  });
  it('refuse une signature altérée, un contenu modifié ou une autre clé', () => {
    const [h, c, s] = g.jeton().split('.');
    const faux = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(c!, 'base64url').toString()), email: 'bob@example.com' })).toString('base64url');
    expect(essayer([h, faux, s].join('.')).ok).toBe(false);
    expect(essayer([h, c, (s![0] === 'A' ? 'B' : 'A') + s!.slice(1)].join('.')).ok).toBe(false);
    expect(essayer(g.jeton({}, { cle: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey })).ok).toBe(false);
  });
  it('refuse alg none et HS256', () => {
    const [, c] = g.jeton().split('.');
    const none = Buffer.from(JSON.stringify({ alg: 'none', kid: 'cle-test' })).toString('base64url');
    expect(essayer(`${none}.${c}.`).ok).toBe(false);
    expect(essayer(`${none}.${c}.AAAA`).ok).toBe(false);
    expect(essayer(g.jeton({}, { entete: { alg: 'HS256' } })).ok).toBe(false);
  });
  it('refuse les demandes illisibles sans planter', () => {
    for (const x of [undefined, 12, 'a.b.c', 'a.b', '..', {}]) expect(essayer(x).erreur.code).toBe('NON_CONNECTE');
    expect(g.appeler('pas du json').erreur.code).toBe('INVALIDE');
    expect(g.appeler({ action: 'toString' }).erreur.code).toBe('INVALIDE');
    expect(g.appeler('null').erreur.code).toBe('INVALIDE');
  });
  it('ne laisse pas rejouer un jeton', () => {
    const j = g.jeton();
    expect(essayer(j).ok).toBe(true);
    expect(essayer(j).erreur.code).toBe('NON_CONNECTE');
  });
  it('se fie ensuite à l’identifiant Google, pas à l’adresse', () => {
    essayer(g.jeton());
    expect(essayer(g.jeton({ sub: 'un-autre-compte' })).erreur.code).toBe('NON_AUTORISE');
    expect(essayer(g.jeton({ sub: 'sub-alice@example.com', email: 'nouvelle@example.com' })).personne).toBe('A');
  });
  it('ne télécharge pas les clés de Google à chaque clé inconnue', () => {
    essayer(g.jeton());
    const avant = g.etat.telechargements;
    for (let i = 0; i < 10; i++) essayer(g.jeton({}, { entete: { kid: 'inconnue' + i } }));
    expect(g.etat.telechargements - avant).toBeLessThanOrEqual(1);
  });
});

describe('sessions et codes', () => {
  const jour = 24 * 3600 * 1000;
  const sync = (session: string) => g.appeler({ action: 'sync', session, schema: 1 });
  it('prolonge une session utilisée, puis la laisse expirer', () => {
    const { session } = g.connecter();
    g.etat.decalage = 170 * jour;
    expect(sync(session).ok).toBe(true);
    g.etat.decalage = 340 * jour;
    expect(sync(session).ok).toBe(true);
    g.etat.decalage = 530 * jour;
    expect(sync(session).erreur.code).toBe('NON_CONNECTE');
  });
  it('ne garde jamais le jeton de session en clair', () => {
    const { session } = g.connecter();
    expect(session).toMatch(/^[0-9a-f]{64}$/);
    expect([...g.proprietes].flat().join()).not.toContain(session);
  });
  it('liste et révoque seulement ses propres appareils', () => {
    const a1 = g.connecter().session, a2 = g.connecter().session, b = g.connecter('bob@example.com').session;
    const liste = g.appeler({ action: 'appareils', session: a1 }).appareils;
    expect(liste).toHaveLength(2);
    const autre = liste.find((x: { actuel: boolean }) => !x.actuel);
    g.appeler({ action: 'revoquer', session: b, id: autre.id });
    expect(sync(a2).ok).toBe(true);
    expect(g.appeler({ action: 'revoquer', session: a1, id: autre.id }).appareils).toHaveLength(1);
    expect(sync(a2).erreur.code).toBe('NON_CONNECTE');
  });
  it('déconnecte', () => {
    const { session } = g.connecter();
    g.appeler({ action: 'deconnexion', session });
    expect(sync(session).erreur.code).toBe('NON_CONNECTE');
  });
  it('échange un code une seule fois', () => {
    const { code } = g.appeler({ action: 'code_creer', session: g.connecter('bob@example.com').session });
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    const saisi = code.slice(0, 4).toLowerCase() + ' ' + code.slice(4);
    const r = g.appeler({ action: 'code_utiliser', code: saisi, appareil: 'iPhone' });
    expect(r).toMatchObject({ ok: true, personne: 'B' });
    expect(sync(r.session).ok).toBe(true);
    expect(g.appeler({ action: 'code_utiliser', code }).erreur.code).toBe('NON_AUTORISE');
  });
  it('fait expirer un code après cinq minutes ou cinq erreurs', () => {
    const { session } = g.connecter();
    const c1 = g.appeler({ action: 'code_creer', session }).code;
    g.etat.decalage = 6 * 60 * 1000;
    expect(g.appeler({ action: 'code_utiliser', code: c1 }).ok).toBe(false);
    const c2 = g.appeler({ action: 'code_creer', session }).code;
    for (let i = 0; i < 5; i++) g.appeler({ action: 'code_utiliser', code: 'AAAAAAAA' });
    expect(g.appeler({ action: 'code_utiliser', code: c2 }).ok).toBe(false);
  });
});
