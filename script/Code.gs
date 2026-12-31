/**
 * Budget à deux : API entre l'appli et le classeur Google Sheets.
 *
 * Ce fichier se colle tel quel dans Extensions > Apps Script du classeur.
 * Propriétés à renseigner (Paramètres du projet > Propriétés du script) :
 *   CLIENT_ID, EMAIL_A, EMAIL_B. Les autres sont créées par le script.
 * Lancer ensuite une fois la fonction `installer`, puis déployer en application web.
 */

/** Forme des échanges avec l'appli. La changer oblige les deux côtés à se mettre à jour ensemble. */
const VERSION_SCHEMA = 1;
/** Ce que ce script sait faire. L'appli s'en sert pour ne montrer que les fonctions qu'il accepte. */
const VERSION_SCRIPT = 2;
const FUSEAU = 'Europe/Paris';
const PERSONNES = ['A', 'B'];
const DUREE_SESSION_MS = 180 * 24 * 3600 * 1000;
const MAX_OPERATIONS = 200;
const MAX_CORPS = 1000000;

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const texte = (max, requis) => ({ genre: 'texte', max: max, requis: !!requis });
const date = (requis) => ({ genre: 'date', requis: !!requis });
const montant = (requis) => ({ genre: 'montant', requis: !!requis });
const entier = (min, max, defaut) => ({ genre: 'entier', min: min, max: max, defaut: defaut });
const oui = () => ({ genre: 'oui' });
const choix = (valeurs, requis) => ({ genre: 'choix', valeurs: valeurs, requis: !!requis });
const ref = (table, requis) => ({ genre: 'ref', table: table, requis: !!requis });

/** Colonnes propres à chaque onglet. Les colonnes communes sont ajoutées à la suite. */
const SCHEMA = {
  Reglages: { cle: texte(40, true), valeur: texte(200) },
  Categories: { nom: texte(40, true), icone: texte(20), budget: montant(), ordre: entier(0, 9999, 0), archivee: oui(), budget_a: montant(), budget_b: montant() },
  Depenses: {
    date: date(true), nom: texte(60, true), description: texte(200), montant: montant(true),
    categorie_id: ref('Categories'), espace: choix(['commun', 'A', 'B'], true), paye_par: choix(PERSONNES),
    part_a: montant(), voyage_id: ref('Voyages'), a_rembourser: oui(), recurrence_id: ref('Recurrences'),
    cache_par: choix(PERSONNES), epargne_id: ref('Epargne'), devise: texte(3), montant_devise: montant(),
  },
  Mots: { depense_id: ref('Depenses', true), auteur: choix(PERSONNES, true), date: date(true), texte: texte(300, true), vu: oui() },
  Revenus: {
    date: date(true), personne: choix(PERSONNES, true), type: choix(['salaire', 'entreprise', 'cadeau', 'autre'], true),
    nom: texte(60), montant: montant(true), depense_id: ref('Depenses'), fixe_id: ref('Revenus_fixes'),
  },
  /** Revenus que le script ajoute chaque mois, comme les charges fixes. */
  Revenus_fixes: {
    nom: texte(60), personne: choix(PERSONNES, true), type: choix(['salaire', 'cadeau', 'autre'], true), montant: montant(true),
    jour: entier(1, 31, 1), debut: date(true), fin: date(),
  },
  Reglements: { date: date(true), de: choix(PERSONNES, true), montant: montant(true) },
  Recurrences: {
    nom: texte(60, true), description: texte(200), montant: montant(true), categorie_id: ref('Categories'),
    espace: choix(['commun', 'A', 'B'], true), paye_par: choix(PERSONNES), part_a: montant(), a_rembourser: oui(),
    jour: entier(1, 31, 1), debut: date(true), fin: date(),
    /** 0 : tous les mois. 1 à 12 : une fois par an, ce mois-là. */
    mois: entier(0, 12, 0),
  },
  /** taux : unités de la devise pour 1 euro, en texte pour garder toutes ses décimales. */
  Voyages: { nom: texte(60), depart: date(true), devise: texte(3), taux: texte(15) },
  Etapes: { voyage_id: ref('Voyages', true), ville: texte(60), jours: entier(1, 365, 1), ordre: entier(0, 9999, 0) },
  Voyage_lignes: {
    voyage_id: ref('Voyages', true), etape_id: ref('Etapes'), nom: texte(60), montant: montant(),
    mode: choix(['jour', 'fixe'], true), ordre: entier(0, 9999, 0),
  },
  Projets: { nom: texte(60, true), modele: choix(['cadeaux', 'liste'], true) },
  Projet_lignes: {
    projet_id: ref('Projets', true), pour_qui: texte(60), quoi: texte(80), prevu: montant(),
    etat: choix(['a_faire', 'achete', 'offert'], true), prix_hors_depenses: montant(), depense_id: ref('Depenses'),
    cache_par: choix(PERSONNES),
  },
  Epargne: { nom: texte(60, true), cible: montant(), voyage_id: ref('Voyages'), mensuel: montant(), personne: choix(PERSONNES) },
  Versements: { date: date(true), epargne_id: ref('Epargne', true), personne: choix(PERSONNES, true), montant: montant(true), sens: choix(['retrait', 'depart']) },
  Logements: {
    nom: texte(60, true), adresse: texte(150), contact: texte(150), debut: date(), fin: date(), preavis: entier(0, 12, 3),
    depot: montant(), recurrence_id: ref('Recurrences'), notes: texte(300),
  },
};
const COLONNES_COMMUNES = ['id', 'rev', 'modifie_le', 'modifie_par', 'supprime'];
const COLONNES_JOURNAL = ['op_id', 'date', 'personne', 'table', 'enregistrement', 'avant', 'apres'];

/** Ces champs changent toujours ensemble, pour qu'un partage reste cohérent avec son montant. */
const BLOC_PARTAGE = ['montant', 'espace', 'paye_par', 'part_a'];

const CATEGORIES_DEPART = [
  ['logement', 'Logement'], ['courses', 'Courses'], ['transport', 'Transport'], ['loisirs', 'Loisirs'],
  ['sante', 'Santé'], ['cadeaux', 'Cadeaux'], ['divers', 'Divers'],
];

class ErreurApi extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Points d'entrée
// ---------------------------------------------------------------------------

function doGet() {
  const p = PropertiesService.getScriptProperties();
  const pret = ['CLIENT_ID', 'EMAIL_A', 'EMAIL_B', 'SECRET', 'ID_CLASSEUR'].every((cle) => p.getProperty(cle));
  return ContentService.createTextOutput(
    pret ? 'Le script Budget à deux répond.' : 'Le script répond, mais sa configuration est incomplète.');
}

function doPost(e) {
  let reponse;
  try {
    const corps = (e && e.postData && e.postData.contents) || '';
    if (corps.length > MAX_CORPS) throw new ErreurApi('INVALIDE', 'Demande trop volumineuse.');
    let demande;
    try { demande = JSON.parse(corps); } catch (_) { throw new ErreurApi('INVALIDE', 'Demande illisible.'); }
    if (!demande || typeof demande !== 'object') throw new ErreurApi('INVALIDE', 'Demande illisible.');
    const action = Object.prototype.hasOwnProperty.call(ACTIONS, demande.action) ? ACTIONS[demande.action] : null;
    if (!action) throw new ErreurApi('INVALIDE', 'Action inconnue.');
    reponse = Object.assign({ ok: true }, action(demande));
  } catch (err) {
    if (err instanceof ErreurApi) {
      reponse = { ok: false, erreur: { code: err.code, message: err.message } };
    } else {
      console.error(err && err.stack ? err.stack : String(err));
      reponse = { ok: false, erreur: { code: 'INTERNE', message: 'Le script a rencontré une erreur.' } };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(reponse)).setMimeType(ContentService.MimeType.JSON);
}

const ACTIONS = {
  connexion: actionConnexion,
  code_creer: actionCodeCreer,
  code_utiliser: actionCodeUtiliser,
  deconnexion: actionDeconnexion,
  appareils: actionAppareils,
  revoquer: actionRevoquer,
  sync: actionSync,
  taux: actionTaux,
};

function sousVerrou(travail) {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) throw new ErreurApi('OCCUPE', 'Le fichier est occupé, réessaie dans un instant.');
  try { return travail(); } finally { verrou.releaseLock(); }
}

// ---------------------------------------------------------------------------
// Connexion Google
// ---------------------------------------------------------------------------

function actionConnexion(d) {
  const contenu = verifierJetonGoogle(d.idToken, d.nonce);
  return sousVerrou(() => {
    const cache = CacheService.getScriptCache();
    const cle = 'jeton-' + empreinteTexte(d.idToken);
    if (cache.get(cle)) throw new ErreurApi('NON_CONNECTE', 'Cette connexion a déjà servi. Recommence.');
    const personne = personneAutorisee(contenu);
    cache.put(cle, '1', 3600);
    return ouvrirSession(personne, d.appareil);
  });
}

/** Vérifie un ID token Google. Les clés publiques viennent de Google, jamais du jeton. */
function verifierJetonGoogle(jeton, nonce) {
  const refus = () => new ErreurApi('NON_CONNECTE', 'La connexion Google n’a pas pu être vérifiée. Recommence.');
  if (typeof jeton !== 'string' || jeton.length > 5000) throw refus();
  const morceaux = jeton.split('.');
  if (morceaux.length !== 3 || !morceaux.every((m) => /^[A-Za-z0-9_-]+$/.test(m))) throw refus();
  let entete, contenu;
  try {
    entete = JSON.parse(texteDepuisBase64Web(morceaux[0]));
    contenu = JSON.parse(texteDepuisBase64Web(morceaux[1]));
  } catch (_) { throw refus(); }
  if (!entete || !contenu || entete.alg !== 'RS256' || typeof entete.kid !== 'string') throw refus();

  const cle = clePubliqueGoogle(entete.kid);
  if (!cle || !signatureValide(morceaux[0] + '.' + morceaux[1], morceaux[2], cle.n)) throw refus();

  const clientId = PropertiesService.getScriptProperties().getProperty('CLIENT_ID');
  const maintenant = Math.floor(Date.now() / 1000);
  if (!clientId || contenu.aud !== clientId) throw refus();
  if (contenu.iss !== 'accounts.google.com' && contenu.iss !== 'https://accounts.google.com') throw refus();
  if (!(contenu.exp > maintenant)) throw refus();
  if (!(contenu.iat <= maintenant + 60 && contenu.iat >= maintenant - 600)) throw refus();
  if (typeof nonce !== 'string' || nonce.length < 20 || contenu.nonce !== nonce) throw refus();
  if (contenu.email_verified !== true || !contenu.sub || !contenu.email) throw refus();
  return contenu;
}

function personneAutorisee(contenu) {
  const p = PropertiesService.getScriptProperties();
  for (const x of PERSONNES) if (p.getProperty('SUB_' + x) === String(contenu.sub)) return x;
  const adresse = String(contenu.email).trim().toLowerCase();
  for (const x of PERSONNES) {
    const attendue = (p.getProperty('EMAIL_' + x) || '').trim().toLowerCase();
    if (attendue && attendue === adresse && !p.getProperty('SUB_' + x)) {
      p.setProperty('SUB_' + x, String(contenu.sub));
      return x;
    }
  }
  throw new ErreurApi('NON_AUTORISE', 'Ce compte Google n’a pas accès à ce budget.');
}

function clePubliqueGoogle(kid) {
  const cache = CacheService.getScriptCache();
  const trouver = (cles) => (cles || []).find((c) => c.kid === kid && c.kty === 'RSA' && c.e === 'AQAB');
  const connues = cache.get('jwks');
  const cle = connues && trouver(JSON.parse(connues));
  if (cle) return cle;
  // Une clé inconnue ne doit pas permettre de déclencher des téléchargements en rafale.
  if (connues && cache.get('jwks-recent')) return null;
  const reponse = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/certs', { muteHttpExceptions: true });
  if (reponse.getResponseCode() !== 200) throw new ErreurApi('INTERNE', 'Google ne répond pas. Réessaie.');
  const cles = JSON.parse(reponse.getContentText()).keys;
  const entetes = reponse.getHeaders();
  const age = /max-age=(\d+)/.exec(entetes['Cache-Control'] || entetes['cache-control'] || '');
  cache.put('jwks', JSON.stringify(cles), Math.min(21600, Math.max(60, age ? Number(age[1]) : 3600)));
  cache.put('jwks-recent', '1', 60);
  return trouver(cles) || null;
}

/** RSASSA-PKCS1-v1_5 avec SHA-256, exposant 65537. Tout le bourrage est comparé. */
function signatureValide(message, signatureWeb, moduleWeb) {
  const octetsModule = octets(Utilities.base64DecodeWebSafe(completerBase64(moduleWeb)));
  while (octetsModule.length && octetsModule[0] === 0) octetsModule.shift();
  const signature = octets(Utilities.base64DecodeWebSafe(completerBase64(signatureWeb)));
  const taille = octetsModule.length;
  if (taille < 256 || signature.length !== taille) return false;
  const n = BigInt('0x' + hexa(octetsModule));
  const s = BigInt('0x' + hexa(signature));
  if (s >= n) return false;
  let r = s;
  for (let i = 0; i < 16; i++) r = (r * r) % n;
  r = (r * s) % n;
  const obtenu = r.toString(16).padStart(taille * 2, '0');
  const condense = hexa(octets(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, message, Utilities.Charset.UTF_8)));
  const suffixe = '003031300d060960864801650304020105000420' + condense;
  const attendu = '0001' + 'f'.repeat(taille * 2 - 4 - suffixe.length) + suffixe;
  return egaux(obtenu, attendu);
}

function completerBase64(t) { return t + '='.repeat((4 - (t.length % 4)) % 4); }
function texteDepuisBase64Web(t) {
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(completerBase64(t))).getDataAsString('UTF-8');
}
function octets(signes) { return Array.from(signes, (o) => (o + 256) % 256); }
function hexa(o) { return o.map((x) => x.toString(16).padStart(2, '0')).join(''); }
function egaux(a, b) {
  if (a.length !== b.length) return false;
  let ecart = 0;
  for (let i = 0; i < a.length; i++) ecart |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return ecart === 0;
}
function empreinteTexte(t) {
  return hexa(octets(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8)));
}
function octetsAleatoires() {
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) throw new ErreurApi('INTERNE', 'Le script n’est pas installé : lance la fonction installer.');
  const graine = [1, 2, 3, 4].map(() => Utilities.getUuid()).join('') + Date.now();
  return octets(Utilities.computeHmacSha256Signature(graine, secret));
}

// ---------------------------------------------------------------------------
// Sessions d'appareil et codes d'appairage
// ---------------------------------------------------------------------------

function ouvrirSession(personne, appareil) {
  const p = PropertiesService.getScriptProperties();
  menage(p);
  const jeton = hexa(octetsAleatoires());
  const maintenant = Date.now();
  p.setProperty('session-' + empreinteTexte(jeton), JSON.stringify({
    personne: personne,
    appareil: String(appareil || 'Appareil').slice(0, 60),
    creee: maintenant,
    vue: maintenant,
  }));
  return { session: jeton, personne: personne };
}

function menage(p) {
  const toutes = p.getProperties();
  Object.keys(toutes).forEach((cle) => {
    const perime = (cle.startsWith('session-') && JSON.parse(toutes[cle]).vue + DUREE_SESSION_MS < Date.now()) ||
      (cle.startsWith('code-') && JSON.parse(toutes[cle]).expire < Date.now());
    if (perime) p.deleteProperty(cle);
  });
}

function exigerSession(d) {
  const refus = () => new ErreurApi('NON_CONNECTE', 'Reconnecte-toi pour continuer.');
  if (typeof d.session !== 'string' || !/^[0-9a-f]{64}$/.test(d.session)) throw refus();
  const p = PropertiesService.getScriptProperties();
  const cle = 'session-' + empreinteTexte(d.session);
  const brut = p.getProperty(cle);
  if (!brut) throw refus();
  const s = JSON.parse(brut);
  const maintenant = Date.now();
  if (s.vue + DUREE_SESSION_MS < maintenant) {
    p.deleteProperty(cle);
    throw refus();
  }
  if (maintenant - s.vue > 24 * 3600 * 1000) {
    s.vue = maintenant;
    p.setProperty(cle, JSON.stringify(s));
  }
  return { cle: cle, personne: s.personne };
}

function actionDeconnexion(d) {
  const s = exigerSession(d);
  PropertiesService.getScriptProperties().deleteProperty(s.cle);
  return {};
}

function actionAppareils(d) {
  const s = exigerSession(d);
  const toutes = PropertiesService.getScriptProperties().getProperties();
  const appareils = Object.keys(toutes)
    .filter((cle) => cle.startsWith('session-'))
    .map((cle) => ({ cle: cle, v: JSON.parse(toutes[cle]) }))
    .filter((x) => x.v.personne === s.personne)
    .map((x) => ({ id: x.cle.slice(8, 24), nom: x.v.appareil, creee: x.v.creee, vue: x.v.vue, actuel: x.cle === s.cle }))
    .sort((a, b) => b.vue - a.vue);
  return { appareils: appareils };
}

function actionRevoquer(d) {
  const s = exigerSession(d);
  if (typeof d.id !== 'string' || !/^[0-9a-f]{16}$/.test(d.id)) throw new ErreurApi('INVALIDE', 'Appareil inconnu.');
  const p = PropertiesService.getScriptProperties();
  const toutes = p.getProperties();
  Object.keys(toutes)
    .filter((cle) => cle.startsWith('session-' + d.id) && JSON.parse(toutes[cle]).personne === s.personne)
    .forEach((cle) => p.deleteProperty(cle));
  return actionAppareils(d);
}

const ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Code à usage unique, pour ouvrir une session dans l'appli installée depuis un navigateur déjà connecté. */
function actionCodeCreer(d) {
  const s = exigerSession(d);
  return sousVerrou(() => {
    const p = PropertiesService.getScriptProperties();
    menage(p);
    const code = octetsAleatoires().filter((o) => o < 248).slice(0, 8).map((o) => ALPHABET_CODE[o % 31]).join('');
    const expire = Date.now() + 5 * 60 * 1000;
    p.setProperty('code-' + empreinteTexte(code), JSON.stringify({ personne: s.personne, expire: expire }));
    CacheService.getScriptCache().remove('essais');
    return { code: code, expire: expire };
  });
}

function actionCodeUtiliser(d) {
  const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return sousVerrou(() => {
    const p = PropertiesService.getScriptProperties();
    menage(p);
    const cache = CacheService.getScriptCache();
    const cle = 'code-' + empreinteTexte(code);
    const brut = code.length === 8 && p.getProperty(cle);
    if (!brut) {
      const essais = Number(cache.get('essais') || 0) + 1;
      cache.put('essais', String(essais), 300);
      if (essais >= 5) {
        Object.keys(p.getProperties()).filter((c) => c.startsWith('code-')).forEach((c) => p.deleteProperty(c));
      }
      throw new ErreurApi('NON_AUTORISE', 'Ce code ne marche pas ou a expiré. Demandes-en un nouveau.');
    }
    p.deleteProperty(cle);
    return ouvrirSession(JSON.parse(brut).personne, d.appareil);
  });
}

// ---------------------------------------------------------------------------
// Lecture et écriture des onglets
// ---------------------------------------------------------------------------

/**
 * Google n'offre pas getActiveSpreadsheet() à une application web : le classeur est ouvert par son id,
 * mémorisé par `installer`. Le script n'en ouvre jamais d'autre.
 */
function classeur() {
  const id = PropertiesService.getScriptProperties().getProperty('ID_CLASSEUR');
  if (!id) throw new ErreurApi('INTERNE', 'Le script n’est pas installé : lance la fonction installer.');
  return SpreadsheetApp.openById(id);
}

function defaut(type) {
  if (type.genre === 'montant') return null;
  if (type.genre === 'entier') return type.defaut;
  if (type.genre === 'oui') return false;
  return '';
}

/** Cellule vers valeur. Lève une erreur en français si la cellule est inutilisable. */
function lireCellule(type, brut) {
  if (brut === '' || brut === null || brut === undefined) {
    if (type.requis) throw new Error('valeur manquante');
    return defaut(type);
  }
  if (type.genre === 'montant') {
    const c = centimes(brut);
    if (c === null) throw new Error('montant illisible');
    return c;
  }
  if (type.genre === 'date') {
    const j = brut instanceof Date ? Utilities.formatDate(brut, FUSEAU, 'yyyy-MM-dd') : dateSaisie(String(brut).trim());
    if (!dateValide(j)) throw new Error('date illisible');
    return j;
  }
  if (type.genre === 'entier') {
    const n = Number(brut);
    if (!Number.isInteger(n) || n < type.min || n > type.max) throw new Error('nombre illisible');
    return n;
  }
  if (type.genre === 'oui') return brut === true || String(brut).trim().toLowerCase() === 'oui';
  const t = brut instanceof Date ? Utilities.formatDate(brut, FUSEAU, 'yyyy-MM-dd') : String(brut).trim();
  if (type.genre === 'choix' && type.valeurs.indexOf(t) < 0) throw new Error('valeur inconnue « ' + t.slice(0, 20) + ' »');
  return t;
}

/** Accepte aussi 28/12/2026, tapé à la main dans une cellule au format texte. */
function dateSaisie(t) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : t;
}

function centimes(brut) {
  if (typeof brut === 'number') {
    const c = Math.round(brut * 100);
    return c >= 0 && c <= 1e11 ? c : null;
  }
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(String(brut).replace(/[\s\u00a0\u202f€]/g, ''));
  return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : null;
}

/** L'apostrophe force Sheets à garder du texte : ni formule injectée, ni conversion en date. */
function ecrireCellule(type, valeur) {
  if (valeur === '' || valeur === null || valeur === undefined || valeur === false) return '';
  if (type && type.genre === 'montant') return valeur / 100;
  if (type && type.genre === 'entier') return valeur;
  if (type && type.genre === 'oui') return 'oui';
  return "'" + valeur;
}

function dateValide(j) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(j);
  if (!m || Number(m[1]) < 2000 || Number(m[1]) > 2100) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === j;
}

function ouvrirOnglet(c, nom, colonnes) {
  const feuille = c.getSheetByName(nom);
  if (!feuille) throw new ErreurApi('INTERNE', 'L’onglet « ' + nom + ' » manque dans le classeur.');
  const valeurs = feuille.getDataRange().getValues();
  const entetes = valeurs[0].map((x) => String(x).trim());
  const position = {};
  colonnes.forEach((col) => {
    const i = entetes.indexOf(col);
    if (i < 0) throw new ErreurApi('INTERNE', 'La colonne « ' + col + ' » manque dans l’onglet « ' + nom + ' ».');
    position[col] = i;
  });
  return { feuille: feuille, valeurs: valeurs, largeur: entetes.length, position: position };
}

/** Charge toutes les tables en mémoire. Une ligne abîmée est signalée, puis ignorée. */
function chargerTables(personne) {
  const c = classeur();
  const tables = {};
  const alertes = [];
  Object.keys(SCHEMA).forEach((nom) => {
    const types = SCHEMA[nom];
    const o = ouvrirOnglet(c, nom, Object.keys(types).concat(COLONNES_COMMUNES));
    const lignes = new Map();
    const abimees = new Set();
    for (let i = 1; i < o.valeurs.length; i++) {
      const brut = o.valeurs[i];
      const lire = (col) => brut[o.position[col]];
      if (Object.keys(types).every((col) => lire(col) === '')) continue;
      const v = {};
      let manuelle = false;
      try {
        Object.keys(types).forEach((col) => {
          try { v[col] = lireCellule(types[col], lire(col)); } catch (err) { throw new Error(col + ' : ' + err.message); }
        });
        v.id = String(lire('id')).trim();
        if (!v.id) { v.id = nom === 'Reglages' ? v.cle : Utilities.getUuid(); manuelle = true; }
        v.rev = Number(lire('rev')) || 1;
        v.modifie_le = lire('modifie_le') instanceof Date ? lire('modifie_le').toISOString() : String(lire('modifie_le'));
        v.modifie_par = String(lire('modifie_par'));
        v.supprime = String(lire('supprime')).trim().toLowerCase() === 'oui';
        completerPartage(nom, v);
        if (lignes.has(v.id)) throw new Error('id en double');
        const souci = regles(nom, v);
        if (souci) throw new Error(souci);
      } catch (err) {
        if (!lignes.has(v.id)) abimees.add(String(lire('id')).trim());
        const cache = types.cache_par ? String(lire('cache_par')).trim() : '';
        const supprimee = String(lire('supprime')).trim().toLowerCase() === 'oui';
        if (!supprimee && (!cache || cache === personne)) {
          alertes.push('Onglet ' + nom + ', ligne ' + (i + 1) + ', ' + err.message + '.');
        }
        continue;
      }
      lignes.set(v.id, { numero: i + 1, v: v, avant: manuelle ? { id: '' } : Object.assign({}, v), modifiee: manuelle });
    }
    tables[nom] = { feuille: o.feuille, position: o.position, largeur: o.largeur, lignes: lignes, abimees: abimees };
  });
  return { tables: tables, alertes: alertes, journal: [], maintenant: new Date().toISOString(), classeur: c };
}

function completerPartage(nom, v) {
  if (nom !== 'Depenses' && nom !== 'Recurrences') return;
  if (v.espace === 'commun') {
    if (v.part_a === null) v.part_a = Math.round(v.montant / 2);
  } else {
    v.paye_par = v.espace;
    v.part_a = 0;
  }
}

/** Règles qui portent sur un enregistrement entier. Renvoie un message, ou rien si tout va bien. */
function regles(nom, v) {
  if (nom === 'Depenses' || nom === 'Recurrences') {
    if (!(v.montant > 0)) return 'le montant doit être positif';
    if (v.espace === 'commun' && !v.paye_par) return 'il manque qui a payé';
    if (v.part_a > v.montant) return 'la part dépasse le montant';
    if (v.a_rembourser && v.espace === 'commun') return 'une dépense commune ne peut pas être remboursée par l’entreprise';
  }
  if (nom === 'Depenses' && v.cache_par) {
    if (v.espace !== v.cache_par) return 'une dépense cachée doit rester personnelle';
    if (v.a_rembourser || v.recurrence_id || v.epargne_id) return 'une dépense cachée doit rester simple';
  }
  if ((nom === 'Revenus' || nom === 'Reglements' || nom === 'Versements' || nom === 'Revenus_fixes') && !(v.montant > 0)) return 'le montant doit être positif';
  if (nom === 'Projet_lignes' && v.cache_par && v.etat === 'offert') return 'un cadeau offert n’est plus caché';
  return '';
}

function enregistrerTables(ctx) {
  Object.keys(ctx.tables).forEach((nom) => {
    const t = ctx.tables[nom];
    const colonnes = Object.keys(SCHEMA[nom]).concat(COLONNES_COMMUNES);
    const typeDe = (col) => SCHEMA[nom][col] || (col === 'rev' ? { genre: 'entier' } : col === 'supprime' ? { genre: 'oui' } : null);
    const nouvelles = [];
    t.lignes.forEach((l) => {
      if (!l.modifiee) return;
      if (!l.numero) {
        const rangee = new Array(t.largeur).fill('');
        colonnes.forEach((col) => { rangee[t.position[col]] = ecrireCellule(typeDe(col), l.v[col]); });
        nouvelles.push(rangee);
        return;
      }
      // Seules les cellules changées sont écrites : les colonnes ajoutées à la main sont préservées.
      colonnes.filter((col) => l.v[col] !== l.avant[col])
        .map((col) => ({ x: t.position[col], valeur: ecrireCellule(typeDe(col), l.v[col]) }))
        .sort((a, b) => a.x - b.x)
        .reduce((groupes, c) => {
          const dernier = groupes[groupes.length - 1];
          if (dernier && dernier.x + dernier.valeurs.length === c.x) dernier.valeurs.push(c.valeur);
          else groupes.push({ x: c.x, valeurs: [c.valeur] });
          return groupes;
        }, [])
        .forEach((g) => t.feuille.getRange(l.numero, g.x + 1, 1, g.valeurs.length).setValues([g.valeurs]));
    });
    ajouterLignes(t.feuille, nouvelles);
  });
  if (ctx.journal.length) ajouterLignes(ctx.feuilleJournal || ongletJournal(ctx).feuille, ctx.journal);
}

function ajouterLignes(feuille, lignes) {
  if (!lignes.length) return;
  const debut = feuille.getLastRow() + 1;
  const manque = debut + lignes.length - 1 - feuille.getMaxRows();
  if (manque > 0) feuille.insertRowsAfter(feuille.getMaxRows(), manque + 200);
  feuille.getRange(debut, 1, lignes.length, lignes[0].length).setValues(lignes);
}

function ongletJournal(ctx) {
  const feuille = ctx.classeur.getSheetByName('Journal');
  if (!feuille) throw new ErreurApi('INTERNE', 'L’onglet « Journal » manque dans le classeur.');
  ctx.feuilleJournal = feuille;
  return { feuille: feuille };
}

function noter(ctx, opId, personne, table, id, avant, apres) {
  ctx.journal.push([opId, ctx.maintenant, personne, table, id, JSON.stringify(avant), JSON.stringify(apres)].map((x) => (x ? "'" + x : '')));
}

// ---------------------------------------------------------------------------
// Synchronisation
// ---------------------------------------------------------------------------

function actionSync(d) {
  const personne = exigerSession(d).personne;
  if (d.schema !== VERSION_SCHEMA) {
    throw new ErreurApi('VERSION', d.schema > VERSION_SCHEMA
      ? 'Le script Google doit être mis à jour.' : 'Une nouvelle version de l’appli est disponible. Ferme-la puis rouvre-la.');
  }
  const operations = d.operations === undefined ? [] : d.operations;
  if (!Array.isArray(operations) || operations.length > MAX_OPERATIONS) throw new ErreurApi('INVALIDE', 'Liste de modifications invalide.');
  return sousVerrou(() => {
    const ctx = chargerTables(personne);
    creerOccurrences(ctx, aujourdhui());
    const resultats = traiterOperations(ctx, personne, operations);
    // Une dépense mensuelle ajoutée à l'instant peut déjà avoir des mois à rattraper.
    creerOccurrences(ctx, aujourdhui());
    enregistrerTables(ctx);
    SpreadsheetApp.flush();
    const donnees = donneesPour(ctx, personne);
    const empreinte = empreinteTexte(VERSION_SCHEMA + '.' + VERSION_SCRIPT + JSON.stringify(donnees) + JSON.stringify(ctx.alertes));
    const reponse = { version: VERSION_SCRIPT, personne: personne, empreinte: empreinte, resultats: resultats };
    if (d.empreinte === empreinte) reponse.inchange = true;
    else { reponse.donnees = donnees; reponse.alertes = ctx.alertes; }
    return reponse;
  });
}

function aujourdhui() { return Utilities.formatDate(new Date(), FUSEAU, 'yyyy-MM-dd'); }

function visible(ligne, personne) {
  return !!ligne && (!ligne.v.cache_par || ligne.v.cache_par === personne);
}

/** Un élément rattaché d'office à un autre se cache avec lui : un mot sur une dépense cachée la révélerait. */
function accessible(ctx, nom, ligne, personne) {
  return visible(ligne, personne) && Object.keys(SCHEMA[nom]).every((col) => {
    const type = SCHEMA[nom][col];
    const cible = type.genre === 'ref' && type.requis && ctx.tables[type.table].lignes.get(ligne.v[col]);
    return !cible || visible(cible, personne);
  });
}

/** Tout ce que cette personne a le droit de voir. Les valeurs vides sont omises pour alléger la réponse. */
function donneesPour(ctx, personne) {
  const donnees = {};
  Object.keys(SCHEMA).forEach((nom) => {
    const liste = [];
    ctx.tables[nom].lignes.forEach((l) => {
      if (l.v.supprime || !accessible(ctx, nom, l, personne)) return;
      const r = { id: l.v.id, rev: l.v.rev };
      if (l.v.modifie_par) r.modifie_par = l.v.modifie_par;
      Object.keys(SCHEMA[nom]).forEach((col) => {
        const x = l.v[col];
        const type = SCHEMA[nom][col];
        if (x === '' || x === null || x === false) return;
        // Un lien vers un élément caché ne part pas : il révélerait son existence.
        if (type.genre === 'ref' && ctx.tables[type.table].lignes.has(x) && !visible(ctx.tables[type.table].lignes.get(x), personne)) return;
        r[col] = x;
      });
      liste.push(r);
    });
    donnees[nom] = liste;
  });
  return donnees;
}

function traiterOperations(ctx, personne, operations) {
  if (!operations.length) return [];
  const journal = ongletJournal(ctx).feuille;
  const n = journal.getLastRow() - 1;
  const dejaVues = new Set(n > 0 ? journal.getRange(2, 1, n, 1).getValues().map((r) => String(r[0])) : []);
  const resultats = [];
  for (let i = 0; i < operations.length;) {
    const groupe = operations[i] && operations[i].groupe;
    let fin = i + 1;
    while (groupe && fin < operations.length && operations[fin] && operations[fin].groupe === groupe) fin++;
    resultats.push.apply(resultats, traiterGroupe(ctx, personne, operations.slice(i, fin), dejaVues));
    i = fin;
  }
  return resultats;
}

/** Un groupe est accepté ou refusé en entier. */
function traiterGroupe(ctx, personne, ops, dejaVues) {
  const memoire = [];
  const tailleJournal = ctx.journal.length;
  const sortie = [];
  try {
    ops.forEach((op) => {
      if (!op || typeof op !== 'object' || !/^[A-Za-z0-9-]{8,64}$/.test(String(op.opId))) throw new ErreurApi('INVALIDE', 'Modification illisible.');
      if (dejaVues.has(op.opId)) { sortie.push({ opId: op.opId, etat: 'deja' }); return; }
      sortie.push(Object.assign({ opId: op.opId }, appliquer(ctx, personne, op, memoire)));
    });
  } catch (err) {
    if (!(err instanceof ErreurApi)) throw err;
    memoire.reverse().forEach((m) => {
      const lignes = ctx.tables[m.table].lignes;
      if (m.v) { const l = lignes.get(m.id); l.v = m.v; l.modifiee = m.modifiee; } else lignes.delete(m.id);
    });
    ctx.journal.length = tailleJournal;
    return ops.map((op) => ({ opId: String((op && op.opId) || ''), etat: 'refuse', message: err.message }));
  }
  sortie.forEach((r) => dejaVues.add(r.opId));
  return sortie;
}

function appliquer(ctx, personne, op, memoire) {
  const refus = (message) => new ErreurApi('INVALIDE', message);
  const types = Object.prototype.hasOwnProperty.call(SCHEMA, op.table) ? SCHEMA[op.table] : null;
  if (!types || typeof op.id !== 'string') throw refus('Modification illisible.');
  const table = ctx.tables[op.table];
  let ligne = table.lignes.get(op.id);
  if ((ligne && !accessible(ctx, op.table, ligne, personne)) || table.abimees.has(op.id)) throw refus('Cet élément n’existe plus.');

  if (op.supprimer) {
    if (!ligne || ligne.v.supprime) return { etat: 'ok' };
    return finir({ supprime: true }, []);
  }
  const champs = op.champs && typeof op.champs === 'object' ? op.champs : {};
  const base = op.base && typeof op.base === 'object' ? op.base : {};
  if (ligne && ligne.v.supprime && !op.restaurer) return { etat: 'supprime' };

  const nouveau = {};
  Object.keys(champs).forEach((col) => {
    if (!Object.prototype.hasOwnProperty.call(types, col)) throw refus('Champ inconnu.');
    nouveau[col] = validerValeur(ctx, personne, types[col], champs[col], col);
  });
  if (nouveau.cache_par && nouveau.cache_par !== personne) throw refus('Seule la personne qui offre peut cacher un cadeau.');
  if (ligne && types.part_a && BLOC_PARTAGE.some((c) => c in nouveau) && !BLOC_PARTAGE.every((c) => c in nouveau)) {
    throw refus('Le montant et le partage doivent changer ensemble.');
  }
  if (!ligne) {
    if (op.restaurer) throw refus('Cet élément n’existe plus.');
    if (op.table === 'Mots' && nouveau.auteur !== personne) throw refus('Un mot porte le nom de la personne qui l’écrit.');
    // Un id tapé à la main dans la feuille est accepté tel quel, mais l'appli n'en crée que de simples.
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(op.id)) throw refus('Modification illisible.');
    const v = { id: op.id, rev: 0, modifie_le: '', modifie_par: '', supprime: false };
    Object.keys(types).forEach((col) => { v[col] = defaut(types[col]); });
    ligne = { numero: 0, v: v, avant: {}, modifiee: false, creation: true };
  }
  const conflits = ligne.creation ? [] : Object.keys(nouveau).filter((col) =>
    col in base && ligne.v[col] !== base[col] && ligne.v[col] !== nouveau[col] && ligne.v.modifie_par !== personne);
  if (op.restaurer) nouveau.supprime = false;
  return finir(nouveau, conflits);

  function finir(changements, conflitsVus) {
    const apres = Object.assign({}, ligne.v, changements);
    if (!apres.supprime) {
      completerPartage(op.table, apres);
      Object.keys(types).forEach((col) => {
        if (types[col].requis && (apres[col] === '' || apres[col] === null)) throw refus('Il manque une information : ' + col + '.');
      });
      const souci = regles(op.table, apres);
      if (souci) throw refus(souci.charAt(0).toUpperCase() + souci.slice(1) + '.');
      if (op.table === 'Depenses' && apres.cache_par && Array.from(ctx.tables.Revenus.lignes.values()).some((r) => !r.v.supprime && r.v.depense_id === op.id)) {
        throw refus('Une dépense remboursée ne peut pas être cachée.');
      }
    }
    const touches = Object.keys(apres).filter((col) => apres[col] !== ligne.v[col]);
    if (!touches.length && !ligne.creation) return { etat: 'ok' };
    memoire.push({ table: op.table, id: op.id, v: ligne.creation ? null : ligne.v, modifiee: ligne.modifiee });
    const avant = {};
    const suite = {};
    touches.forEach((col) => { avant[col] = ligne.v[col]; suite[col] = apres[col]; });
    noter(ctx, op.opId, personne, op.table, op.id, ligne.creation ? {} : avant, suite);
    apres.rev = ligne.v.rev + 1;
    apres.modifie_le = ctx.maintenant;
    apres.modifie_par = personne;
    const auteur = ligne.v.modifie_par;
    ligne.v = apres;
    ligne.modifiee = true;
    if (ligne.creation) { delete ligne.creation; table.lignes.set(op.id, ligne); }
    return conflitsVus.length ? { etat: 'ok', conflit: { champs: conflitsVus, par: auteur } } : { etat: 'ok' };
  }
}

function validerValeur(ctx, personne, type, x, col) {
  const refus = () => new ErreurApi('INVALIDE', 'Valeur refusée pour « ' + col + ' ».');
  if (type.genre === 'oui') { if (typeof x !== 'boolean') throw refus(); return x; }
  if (type.genre === 'montant') {
    if (x === null && !type.requis) return null;
    if (!Number.isInteger(x) || x < 0 || x > 1e11) throw refus();
    return x;
  }
  if (type.genre === 'entier') { if (!Number.isInteger(x) || x < type.min || x > type.max) throw refus(); return x; }
  if (typeof x !== 'string') throw refus();
  if (x === '') { if (type.requis) throw refus(); return ''; }
  if (type.genre === 'date') { if (!dateValide(x)) throw refus(); return x; }
  if (type.genre === 'choix') { if (type.valeurs.indexOf(x) < 0) throw refus(); return x; }
  if (type.genre === 'ref') {
    const cible = ctx.tables[type.table].lignes.get(x);
    if (cible && !cible.v.supprime && visible(cible, personne)) return x;
    if (type.requis) throw new ErreurApi('INVALIDE', 'L’élément relié n’existe plus.');
    // Un lien facultatif vers un élément disparu est retiré, pour ne pas perdre la saisie.
    return '';
  }
  const t = x.trim();
  if (t.length > type.max || (type.requis && !t)) throw refus();
  return t;
}

// ---------------------------------------------------------------------------
// Taux de change
// ---------------------------------------------------------------------------

/** Taux de référence de la Banque centrale européenne : unités de la devise pour 1 euro. */
function actionTaux(d) {
  exigerSession(d);
  if (typeof d.devise !== 'string' || !/^[A-Z]{3}$/.test(d.devise)) throw new ErreurApi('INVALIDE', 'Devise inconnue.');
  const cache = CacheService.getScriptCache();
  let brut = cache.get('taux-bce');
  if (!brut) {
    const reponse = UrlFetchApp.fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { muteHttpExceptions: true });
    if (reponse.getResponseCode() !== 200) throw new ErreurApi('INTERNE', 'La Banque centrale européenne ne répond pas. Saisis le taux toi-même.');
    const xml = reponse.getContentText();
    const taux = {};
    for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) taux[m[1]] = m[2];
    brut = JSON.stringify({ date: (/time=['"]([\d-]{10})['"]/.exec(xml) || [])[1] || '', taux: taux });
    if (Object.keys(taux).length) cache.put('taux-bce', brut, 6 * 3600);
  }
  const lus = JSON.parse(brut);
  if (!Object.prototype.hasOwnProperty.call(lus.taux, d.devise)) throw new ErreurApi('INVALIDE', 'Pas de taux officiel pour cette monnaie. Saisis-le toi-même.');
  return { taux: lus.taux[d.devise], date: lus.date };
}

// ---------------------------------------------------------------------------
// Dépenses et revenus qui reviennent
// ---------------------------------------------------------------------------

function creerOccurrences(ctx, jourCourant) {
  repeter(ctx, 'Recurrences', 'Depenses', 'rec-', jourCourant, (r) => ({
    nom: r.nom, description: r.description, montant: r.montant, categorie_id: r.categorie_id, espace: r.espace, paye_par: r.paye_par,
    part_a: r.part_a, a_rembourser: r.a_rembourser, recurrence_id: r.id,
  }));
  repeter(ctx, 'Revenus_fixes', 'Revenus', 'rev-', jourCourant, (r) => ({
    nom: r.nom, personne: r.personne, type: r.type, montant: r.montant, fixe_id: r.id,
  }));
}

/** L'id est déterministe : deux téléphones ne peuvent pas créer deux fois le même mois. */
function repeter(ctx, modeles, cible, prefixe, jourCourant, valeurs) {
  const table = ctx.tables[cible];
  ctx.tables[modeles].lignes.forEach((l) => {
    const r = l.v;
    if (r.supprime) return;
    let mois = r.debut.slice(0, 7);
    for (let garde = 0; garde < 240 && mois <= jourCourant.slice(0, 7); garde++, mois = moisSuivant(mois)) {
      if (r.mois && Number(mois.slice(5, 7)) !== r.mois) continue;
      const jour = mois + '-' + String(Math.min(r.jour, joursDuMois(mois))).padStart(2, '0');
      if (jour < r.debut || jour > jourCourant || (r.fin && jour > r.fin)) continue;
      const id = prefixe + r.id + '-' + mois;
      if (table.lignes.has(id) || table.abimees.has(id)) continue;
      const v = { id: id, rev: 1, modifie_le: ctx.maintenant, modifie_par: '', supprime: false };
      Object.keys(SCHEMA[cible]).forEach((col) => { v[col] = defaut(SCHEMA[cible][col]); });
      Object.assign(v, { date: jour }, valeurs(r));
      table.lignes.set(id, { numero: 0, v: v, avant: {}, modifiee: true });
      noter(ctx, id, '', cible, id, {}, v);
    }
  });
}

function joursDuMois(mois) { return new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0)).getUTCDate(); }
function moisSuivant(mois) {
  const a = Number(mois.slice(0, 4));
  const m = Number(mois.slice(5, 7));
  return m === 12 ? a + 1 + '-01' : a + '-' + String(m + 1).padStart(2, '0');
}

// ---------------------------------------------------------------------------
// Installation, à lancer une fois depuis l'éditeur
// ---------------------------------------------------------------------------

function installer() {
  const actif = SpreadsheetApp.getActiveSpreadsheet();
  if (!actif) throw new Error('Crée ce script depuis le classeur, menu Extensions > Apps Script.');
  const p = PropertiesService.getScriptProperties();
  p.setProperty('ID_CLASSEUR', actif.getId());
  const c = classeur();
  c.setSpreadsheetTimeZone(FUSEAU);
  Object.keys(SCHEMA).forEach((nom) => preparerOnglet(c, nom, Object.keys(SCHEMA[nom]).concat(COLONNES_COMMUNES), SCHEMA[nom]));
  preparerOnglet(c, 'Journal', COLONNES_JOURNAL, {});
  if (!p.getProperty('SECRET')) {
    p.setProperty('SECRET', [1, 2, 3, 4, 5, 6].map(() => Utilities.getUuid()).join(''));
  }
  semer(c, 'Reglages', [['nom_a', 'Personne A'], ['nom_b', 'Personne B']].map((x) => ({ cle: x[0], valeur: x[1], id: x[0] })));
  semer(c, 'Categories', CATEGORIES_DEPART.map((x, i) => ({ nom: x[1], icone: x[0], ordre: i + 1, id: x[0] })));
  // Télécharge les clés publiques une fois, pour que l'autorisation d'accès externe soit demandée maintenant.
  clePubliqueGoogle('installation');
  const manquantes = ['CLIENT_ID', 'EMAIL_A', 'EMAIL_B'].filter((cle) => !p.getProperty(cle));
  const bilan = manquantes.length ? 'Il reste à renseigner : ' + manquantes.join(', ') : 'Installation terminée.';
  console.log(bilan);
  return bilan;
}

/** À lancer si l'une des adresses autorisées change : oublie les comptes mémorisés et ferme toutes les sessions. */
function oublierComptes() {
  const p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties())
    .filter((cle) => /^(SUB_|session-|code-)/.test(cle))
    .forEach((cle) => p.deleteProperty(cle));
}

function preparerOnglet(c, nom, colonnes, types) {
  const feuille = c.getSheetByName(nom) || c.insertSheet(nom);
  const largeur = feuille.getLastColumn();
  const entetes = largeur ? feuille.getRange(1, 1, 1, largeur).getValues()[0].map((x) => String(x).trim()) : [];
  const absentes = colonnes.filter((col) => entetes.indexOf(col) < 0);
  if (!absentes.length) return;
  const fin = entetes.length + absentes.length - feuille.getMaxColumns();
  if (fin > 0) feuille.insertColumnsAfter(feuille.getMaxColumns(), fin);
  feuille.getRange(1, entetes.length + 1, 1, absentes.length).setValues([absentes]).setFontWeight('bold');
  absentes.forEach((col, i) => {
    const genre = types[col] ? types[col].genre : col === 'rev' ? 'entier' : 'texte';
    feuille.getRange(2, entetes.length + 1 + i, feuille.getMaxRows() - 1, 1)
      .setNumberFormat(genre === 'montant' ? '#,##0.00' : genre === 'entier' ? '0' : '@');
  });
  feuille.setFrozenRows(1);
}

function semer(c, nom, lignes) {
  const colonnes = Object.keys(SCHEMA[nom]).concat(COLONNES_COMMUNES);
  const o = ouvrirOnglet(c, nom, colonnes);
  if (o.valeurs.length > 1) return;
  ajouterLignes(o.feuille, lignes.map((l) => {
    const rangee = new Array(o.largeur).fill('');
    Object.keys(l).forEach((col) => { rangee[o.position[col]] = ecrireCellule(SCHEMA[nom][col], l[col]); });
    rangee[o.position.rev] = 1;
    return rangee;
  }));
}
