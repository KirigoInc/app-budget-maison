// Doubles des services Google, pour exécuter le vrai script/Code.gs dans Node.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash, createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto';

/** Extrait du fichier quotidien de la Banque centrale européenne, dans sa forme exacte. */
const TAUX_BCE = "<Cube><Cube time='2026-12-24'><Cube currency='USD' rate='1.0662'/><Cube currency='THB' rate='36.224'/></Cube></Cube>";

const signes = (tampon) => Array.from(tampon, (o) => (o > 127 ? o - 256 : o));

class FausseFeuille {
  constructor(nom) { this.nom = nom; this.cellules = [['']]; this.max = 1000; this.colonnes = 26; }
  getLastRow() {
    for (let i = this.cellules.length; i > 0; i--) if (this.cellules[i - 1]?.some((x) => x !== '' && x !== undefined)) return i;
    return 0;
  }
  getLastColumn() { return Math.max(0, ...this.cellules.map((r) => r.reduce((m, x, i) => (x !== '' && x !== undefined ? i + 1 : m), 0))); }
  getMaxRows() { return this.max; }
  getMaxColumns() { return this.colonnes; }
  insertRowsAfter(_, n) { this.max += n; }
  insertColumnsAfter(_, n) { this.colonnes += n; }
  setFrozenRows() {}
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getRange(l, c, nl = 1, nc = 1) {
    if (l < 1 || c < 1 || nl < 1 || nc < 1 || l + nl - 1 > this.max || c + nc - 1 > this.colonnes) throw new Error('Plage hors de la feuille');
    const plage = {
      getValues: () => Array.from({ length: nl }, (_, i) => Array.from({ length: nc }, (_, j) => this.cellules[l - 1 + i]?.[c - 1 + j] ?? '')),
      setValues: (v) => {
        if (v.length !== nl || v.some((r) => r.length !== nc)) throw new Error('Dimensions incorrectes');
        v.forEach((r, i) => r.forEach((x, j) => {
          while (this.cellules.length < l + i) this.cellules.push([]);
          const ligne = this.cellules[l - 1 + i];
          while (ligne.length < c + j) ligne.push('');
          // Comme Sheets : une apostrophe initiale est retirée, un « = » devient une formule.
          if (typeof x === 'string' && x.startsWith("'")) ligne[c - 1 + j] = x.slice(1);
          else if (typeof x === 'string' && /^[=+]/.test(x)) ligne[c - 1 + j] = '#FORMULE!';
          else ligne[c - 1 + j] = x;
        }));
        return plage;
      },
      setFontWeight: () => plage,
      setNumberFormat: () => plage,
    };
    return plage;
  }
}

export function creerFauxGoogle({ clientId = 'client-test', emailA = 'alice@example.com', emailB = 'bob@example.com' } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = 'cle-test';
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
  const proprietes = new Map([['CLIENT_ID', clientId], ['EMAIL_A', emailA], ['EMAIL_B', emailB]]);
  const cache = new Map();
  const feuilles = new Map([['Feuille 1', new FausseFeuille('Feuille 1')]]);
  const etat = { decalage: 0, telechargements: 0, verrouPris: false, editeur: false };
  class FausseDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(Date.now() + etat.decalage); }
    static now() { return Date.now() + etat.decalage; }
  }
  const magasin = {
    getProperty: (k) => proprietes.get(k) ?? null,
    setProperty: (k, v) => { proprietes.set(k, String(v)); },
    deleteProperty: (k) => { proprietes.delete(k); },
    getProperties: () => Object.fromEntries(proprietes),
  };
  const classeur = {
    getId: () => 'id-du-classeur',
    getSheetByName: (n) => feuilles.get(n) ?? null,
    insertSheet: (n) => { const f = new FausseFeuille(n); feuilles.set(n, f); return f; },
    setSpreadsheetTimeZone() {},
  };
  const depuisEditeur = (code) => { etat.editeur = true; try { return vm.runInContext(code, contexte); } finally { etat.editeur = false; } };
  const contexte = vm.createContext({
    console: { log() {}, error: (...a) => { etat.derniereErreur = a.join(' '); } },
    Date: FausseDate,
    SpreadsheetApp: {
      // Comme chez Google : disponible depuis l'éditeur, absent d'une application web.
      getActiveSpreadsheet: () => (etat.editeur ? classeur : null),
      openById: (id) => { if (id !== 'id-du-classeur') throw new Error('Classeur inconnu'); return classeur; },
      flush() {},
    },
    LockService: { getScriptLock: () => ({ tryLock: () => !etat.verrouPris, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => magasin },
    CacheService: { getScriptCache: () => ({
      get: (k) => { const x = cache.get(k); return x && x.fin > FausseDate.now() ? x.v : null; },
      put: (k, v, s) => { cache.set(k, { v, fin: FausseDate.now() + s * 1000 }); },
      remove: (k) => { cache.delete(k); },
    }) },
    UrlFetchApp: { fetch: (url) => { etat.telechargements++; if (url.includes('ecb.europa.eu')) return { getResponseCode: () => 200, getContentText: () => TAUX_BCE }; return {
      getResponseCode: () => 200, getContentText: () => JSON.stringify({ keys: [jwk] }), getHeaders: () => ({ 'Cache-Control': 'public, max-age=20000' }),
    }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ t, setMimeType() { return this; }, getContent() { return t; } }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' }, getUuid: randomUUID,
      base64DecodeWebSafe: (t) => signes(Buffer.from(t, 'base64url')),
      computeDigest: (_, t) => signes(createHash('sha256').update(t, 'utf8').digest()),
      computeHmacSha256Signature: (t, k) => signes(createHmac('sha256', k).update(t).digest()),
      newBlob: (o) => ({ getDataAsString: () => Buffer.from(o.map((x) => (x + 256) % 256)).toString('utf8') }),
      formatDate: (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    },
  });
  vm.runInContext(readFileSync(new URL('../../script/Code.gs', import.meta.url), 'utf8'), contexte);

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  function jeton(contenu = {}, { entete = {}, cle = privateKey } = {}) {
    const s = Math.floor(FausseDate.now() / 1000);
    const email = contenu.email ?? emailA;
    const corps = b64({ alg: 'RS256', typ: 'JWT', kid, ...entete }) + '.' + b64({
      iss: 'https://accounts.google.com', aud: clientId, sub: 'sub-' + email, email, email_verified: true, iat: s, exp: s + 3600, nonce: 'n'.repeat(32), ...contenu,
    });
    return corps + '.' + createSign('RSA-SHA256').update(corps).sign(cle).toString('base64url');
  }
  const appeler = (demande) => JSON.parse(contexte.doPost({ postData: { contents: typeof demande === 'string' ? demande : JSON.stringify(demande) } }).getContent());
  /** Contenu d'un onglet, sous forme d'objets. */
  const lignes = (nom) => {
    const [tetes, ...reste] = feuilles.get(nom).cellules;
    return reste.filter((r) => r.some((x) => x !== '')).map((r) => Object.fromEntries(tetes.map((t, i) => [t, r[i] ?? ''])));
  };
  return { contexte, proprietes, feuilles, etat, jeton, appeler, lignes, classeur, installer: () => depuisEditeur('installer()'),
    connecter: (email = emailA) => appeler({ action: 'connexion', idToken: jeton({ email, jti: randomUUID() }), nonce: 'n'.repeat(32), appareil: 'Test' }) };
}
