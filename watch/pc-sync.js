/* La meme extension sur tous les ordinateurs (2.153.0).
 *
 * Deux PC associes par le relais (watch/relay.js) ne se disaient que leurs quinze derniers jeux, et seulement s'ils etaient
 * allumes a moins de douze heures l'un de l'autre. Chacun gardait ses filtres, ses exclusions, ses reglages et son bilan.
 *
 * Chaque PC publie maintenant un INSTANTANE de ce qui doit etre pareil partout. Il part par le meme sujet ntfy, chiffre avec la
 * meme cle, en message PROGRAMME (`X-Delay: 3d`) : ntfy le garde trois jours, puis douze heures, et un lecteur qui demande
 * `sched=1` le voit tout de suite. Un nouvel envoi portant le meme `X-Sequence-ID` remplace le precedent, rien ne s'accumule.
 * Au-dela de ces 84 heures, un dossier partage (OneDrive, Drive...) prend le relais : watch/sync-folder.js y depose le meme
 * instantane, chiffre pareil, un fichier par PC.
 *
 * CHAQUE PAQUET SE FUSIONNE SEUL : ni ordre, ni reassemblage. En perdre un ne casse rien, il revient au renouvellement ; en
 * relire un ne change rien. Et la fusion rend le meme resultat des deux cotes, sinon deux PC s'enverraient leurs differences
 * sans fin.
 *
 * CE QUI NE PART JAMAIS : un code de rachat (les historiques GOG en portent un comme cle, d'ou `secretStrings`), un cookie, un
 * identifiant de compte, une note de jeu, l'alerte du telephone, et les interrupteurs qui engagent un compte ou envoient
 * quelque chose a un tiers : recuperation automatique, Steam, jeux mobiles, prix des souhaits, relecture des collections. La
 * liste de ce qui voyage est une liste BLANCHE (`FIELDS`) : un reglage ajoute demain reste local tant qu'on ne l'y met pas.
 *
 * Module pur, sauf les fonctions qui recoivent leur `chrome` ou leur `fetch`.
 */

import { KEY_COVERS, coverFor, mergeCovers, safeImage } from './covers.js';
import { ACQUIRED, KEY_LIBRARY, PLATFORM_STORES, enrich, libraryKey, makeEntry, readHistory } from './library.js';
import { STORES, normaliseTitle } from './offer.js';
import { KEY_DEJA, mergeDeja, readDeja } from './deja.js';
import { KEY_OUTCOMES, MAX_OUTCOMES, OUTCOMES } from './outcomes.js';
import { KEY_WISHLIST } from './wishlist.js';
import { KEY_ANNOTATIONS } from './annotations.js';
import { KEY_SHARED, applyLibs, readShared, reconcile } from './shared-library.js';
import { KEY_CODES, parseCodes } from './backup.js';
import { DEFAULT_FILTERS } from './filters.js';
import { KEYS, normaliseSettings } from './storage.js';
import { alreadyYours } from './tally.js';
import {
  DEFAULT_SERVER, KEY_RELAY, MAX_AGE_MS, MAX_ENVELOPE, ROLES, TYPES, VERSION, fromB64url, lockKey, newDeviceId, newSecret, open, parsePairingCode, poll,
  publish, readRelay, stillPaired, syncRelay, toB64url,
} from './relay.js';

/** L'etat de la synchro. Local : jamais synchronise, jamais dans une sauvegarde (il n'est pas dans BACKUP_KEYS). */
export const KEY_SYNC = 'veille:synchro';
const KEY_UI = 'veille:ui';

/** Une enveloppe comprimee puis chiffree. L'appli Android ne lit que `fgc1.` : elle ignore celles-ci. */
export const SNAP_PREFIX = 'fgc2.';
export const TYPE_SNAP = 'snap';

/** Le plus long delai que ntfy accepte. */
export const DELAY = '3d';
/** Un paquet inchange repart au bout de douze heures : un PC eteint reste donc lisible entre 72 et 84 heures. */
export const RENEW_MS = 12 * 3600 * 1000;
/** ntfy.sh accepte 250 messages par jour et par adresse IP, alertes et telephone compris : ceci en laisse plus de la moitie. */
export const MAX_PER_DAY = 100;
export const MAX_PACKETS = 40;
/** Le clair d'un paquet au plus ; le chiffre, comprime, doit tenir dans MAX_ENVELOPE. */
const MAX_PACKET_PLAIN = 9000;
/** Ce qu'on accepte de decomprimer : un message ne doit pas pouvoir remplir la memoire. */
export const MAX_SNAP_PLAIN = 256 * 1024;
export const MAX_FILE_PLAIN = 8 * 1024 * 1024;
const MAX_FUTURE_MS = 5 * 60 * 1000;
const TOMBSTONE_MS = 30 * 24 * 3600 * 1000;
const MAX_LIBRARY = 20000;
const MAX_SET = 2000;
const SENT_OUTCOMES = 400;
/** Le meme titre, chez le meme magasin, a moins d'une semaine : une seule prise. Au-dela, un contenu redonne chaque mois en est une autre. */
export const SAME_CLAIM_MS = 7 * 24 * 3600 * 1000;
/** Un PC entendu depuis moins longtemps que cela peut etre en train de recuperer. */
const RIVAL_MS = 84 * 3600 * 1000;
/** ntfy.sh met une a deux secondes a rendre lisible ce qu'on vient d'envoyer (mesure du 31/12/2026). */
export const LOCK_SETTLE_MS = 3500;

const KNOWN_STORES = new Set(Object.values(STORES));
/** Les magasins pour lesquels un PC peut dire « ici, c'est un autre compte ». */
export const ACCOUNT_STORES = Object.freeze([STORES.EPIC, STORES.GOG, STORES.AMAZON, STORES.STEAM]);

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isTime = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

/* ------------------------------------------------------- ce qui se regle */

const bool = (v) => typeof v === 'boolean';
const among = (...l) => (v) => l.includes(v);
const between = (a, b) => (v) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const storeList = (v) => Array.isArray(v) && v.length <= 30 && v.every((s) => KNOWN_STORES.has(s));
const word = (re) => (v) => typeof v === 'string' && re.test(v);
const hour = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Champ -> { key : la cle de stockage, ok : ce qu'on accepte de l'autre PC }. Rien d'autre ne voyage. */
export const FIELDS = Object.freeze({
  'settings.watchedStores': { key: KEYS.SETTINGS, ok: storeList },
  'settings.notifyMode': { key: KEYS.SETTINGS, ok: among('every', 'digest', 'off') },
  'settings.alertMode': { key: KEYS.SETTINGS, ok: among('on', 'off') },
  'settings.badgeMode': { key: KEYS.SETTINGS, ok: among('unseen', 'endingToday', 'off') },
  'settings.quiet': { key: KEYS.SETTINGS, ok: (v) => isObj(v) && bool(v.on) && hour(v.start) && hour(v.end) && Object.keys(v).length === 3 },
  'settings.reminderHours': { key: KEYS.SETTINGS, ok: between(0, 168) },
  'settings.weeklyRecap': { key: KEYS.SETTINGS, ok: bool },
  'settings.steamWeekends': { key: KEYS.SETTINGS, ok: bool },
  'settings.steamDlc': { key: KEYS.SETTINGS, ok: bool },
  'settings.tonight': { key: KEYS.SETTINGS, ok: bool },
  'settings.taste': { key: KEYS.SETTINGS, ok: bool },
  'settings.tasteQuiet': { key: KEYS.SETTINGS, ok: bool },
  'settings.sessionAuto': { key: KEYS.SETTINGS, ok: bool },
  'settings.steamRatings': { key: KEYS.SETTINGS, ok: bool },
  'settings.preflight': { key: KEYS.SETTINGS, ok: bool },
  'settings.breathe': { key: KEYS.SETTINGS, ok: bool },
  'settings.vacation': {
    key: KEYS.SETTINGS,
    ok: (v) => v === null || (isObj(v) && isTime(v.from) && isTime(v.until) && v.until >= v.from && Object.keys(v).length === 2),
  },
  'filters.minWorth': { key: KEYS.FILTERS, ok: between(0, 100000) },
  'filters.claimWithoutWorth': { key: KEYS.FILTERS, ok: bool },
  'filters.claimOnlyKeepable': { key: KEYS.FILTERS, ok: bool },
  'filters.claimExtraContent': { key: KEYS.FILTERS, ok: bool },
  'filters.skipNeedsBase': { key: KEYS.FILTERS, ok: bool },
  'filters.minScore': { key: KEYS.FILTERS, ok: between(0, 100) },
  'filters.skipAdult': { key: KEYS.FILTERS, ok: bool },
  'filters.skipAi': { key: KEYS.FILTERS, ok: bool },
  'filters.skipTags': { key: KEYS.FILTERS, ok: (v) => Array.isArray(v) && v.length <= 200 && v.every((n) => Number.isInteger(n) && n > 0) },
  'filters.allowedStores': { key: KEYS.FILTERS, ok: (v) => v === null || storeList(v) },
  'ui.theme': { key: KEY_UI, ok: word(/^[a-z]{1,20}$/) },
  'ui.density': { key: KEY_UI, ok: word(/^[a-z]{1,20}$/) },
  'ui.sort': { key: KEY_UI, ok: word(/^[a-zA-Z]{1,20}$/) },
  'ui.language': { key: KEY_UI, ok: word(/^[a-zA-Z]{2,4}([_-][a-zA-Z0-9]{2,4})?$/) },
  'ui.hideOwned': { key: KEY_UI, ok: bool },
});

/** Les listes ou chaque element compte seul : ajoute ici et retire la-bas ne se marchent pas dessus. */
export const SETS = Object.freeze({
  x: { key: KEYS.FILTERS, prop: 'excludedTitles', id: (v) => normaliseTitle(v) },
  d: { key: KEY_UI, prop: 'dismissed', id: (v) => v },
});

/** Cette cle « magasin:id » vise-t-elle un magasin ou ce PC utilise un autre compte ? */
const apart = (k, skip) => skip.includes(String(k).split(':')[0]);

/** JSON a cles triees : la meme valeur s'ecrit pareil sur tous les PC. */
export function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}

/* ---------------------------------------------------------------- l'etat */

/** L'etat stocke, relu avec la forme qu'il doit avoir. `on` : null tant que personne n'a choisi. */
export function readSync(raw) {
  const o = isObj(raw) ? raw : {};
  const reg = isObj(o.reg) ? o.reg : {};
  const peers = {};
  for (const [dev, p] of Object.entries(isObj(o.peers) ? o.peers : {}).slice(0, 20)) {
    if (/^[0-9a-f]{8}$/.test(dev) && isObj(p) && isTime(p.at)) peers[dev] = { name: text(p.name, 40), at: p.at };
  }
  return {
    on: typeof o.on === 'boolean' ? o.on : null,
    name: text(o.name, 40),
    skip: (Array.isArray(o.skip) ? o.skip : []).filter((s) => ACCOUNT_STORES.includes(s)),
    /* Ce PC vient de saisir le code d'un autre : ses propres reglages cedent. */
    fresh: o.fresh === true,
    reg: { init: reg.init === true, f: isObj(reg.f) ? reg.f : {}, s: isObj(reg.s) ? reg.s : {} },
    peers,
    seen: (Array.isArray(o.seen) ? o.seen : []).filter((s) => typeof s === 'string').slice(-400),
    sent: isObj(o.sent) ? o.sent : {},
    day: text(o.day, 10),
    n: Number.isInteger(o.n) ? o.n : 0,
    at: isTime(o.at) ? o.at : null,
    error: typeof o.error === 'string' ? o.error.slice(0, 200) : null,
    folder: isObj(o.folder)
      ? { name: text(o.folder.name, 100), at: isTime(o.folder.at) ? o.folder.at : null, need: o.folder.need === true, hash: text(o.folder.hash, 64) }
      : null,
  };
}

/* ------------------------------------------- le registre des heures de reglage */

function settingsOf(raw) {
  return {
    [KEYS.SETTINGS]: normaliseSettings(raw[KEYS.SETTINGS]),
    [KEYS.FILTERS]: { ...DEFAULT_FILTERS, ...(isObj(raw[KEYS.FILTERS]) ? raw[KEYS.FILTERS] : {}) },
    [KEY_UI]: { theme: 'system', density: 'cosy', language: 'auto', sort: 'ending', hideOwned: false, dismissed: [], ...(isObj(raw[KEY_UI]) ? raw[KEY_UI] : {}) },
  };
}

const propOf = (field) => field.slice(field.indexOf('.') + 1);

/**
 * Met le registre au niveau de ce que ce PC a MAINTENANT : une valeur differente de la derniere vue vient d'etre changee ici.
 *
 * Trois cas pour une valeur jamais vue. Un PC qui vient de saisir un code (`fresh`) la date de zero, l'autre PC gagne donc
 * partout : sans cela, les reglages d'usine d'un PC neuf ecraseraient les bons. Le premier passage d'un PC deja regle la date
 * d'aujourd'hui. Et un champ apparu avec une version plus recente la date de un : ce n'est le choix de personne.
 */
export function noteLocal(reg, raw, now, fresh = false) {
  const lu = settingsOf(raw);
  const f = {};
  for (const [field, d] of Object.entries(FIELDS)) {
    const v = lu[d.key][propOf(field)];
    if (!d.ok(v)) { if (reg.f[field]) f[field] = reg.f[field]; continue; }
    const avant = reg.f[field];
    if (!isObj(avant) || !isTime(avant.at)) f[field] = { v, at: fresh ? 0 : reg.init ? 1 : now };
    else if (canon(avant.v) !== canon(v)) f[field] = { v, at: Math.max(now, avant.at + 1) };
    else f[field] = avant;
  }
  const s = {};
  for (const [kind, d] of Object.entries(SETS)) {
    const ici = new Map();
    const liste = lu[d.key][d.prop];
    for (const v of Array.isArray(liste) ? liste : []) {
      const id = typeof v === 'string' && v.length <= 240 ? d.id(v) : '';
      if (id && !ici.has(id)) ici.set(id, v);
    }
    const avant = isObj(reg.s[kind]) ? reg.s[kind] : {};
    // Sans prototype : un jeu peut s'appeler « Constructor ».
    const apres = Object.create(null);
    for (const [id, e] of Object.entries(avant)) {
      if (!isObj(e) || !isTime(e.at)) continue;
      if (ici.has(id)) apres[id] = e.del ? { v: ici.get(id), at: Math.max(now, e.at + 1) } : e;
      else if (!e.del) apres[id] = { v: e.v, at: Math.max(now, e.at + 1), del: 1 };
      else if (now - e.at < TOMBSTONE_MS) apres[id] = e;
    }
    for (const [id, v] of ici) if (!apres[id]) apres[id] = { v, at: fresh ? 1 : now };
    s[kind] = apres;
  }
  return { init: true, f, s };
}

/** L'entrant gagne s'il est plus recent ; a la meme heure, la plus grande ecriture gagne -- la meme sur tous les PC. */
function beats(v, at, avant) {
  if (!avant) return true;
  if (at !== avant.at) return at > avant.at;
  return canon(v) > canon(avant.v);
}

/** Integre les reglages d'un autre PC. Rend { reg, fields, sets } : ce qui a change, a ecrire. */
export function mergeChoices(reg, snaps, now) {
  const out = { init: reg.init, f: { ...reg.f }, s: Object.fromEntries(Object.keys(SETS).map((k) => [k, Object.assign(Object.create(null), reg.s[k])])) };
  const fields = new Set();
  const sets = new Set();
  const borne = (at) => Math.min(at, now + MAX_FUTURE_MS);
  for (const snap of snaps) {
    for (const e of Array.isArray(snap.set) ? snap.set : []) {
      if (!Array.isArray(e) || !Object.hasOwn(FIELDS, e[0]) || !isTime(e[2])) continue;
      const [field, v] = e;
      let bon = false;
      try { bon = FIELDS[field].ok(v) === true; } catch { bon = false; }
      const at = borne(e[2]);
      if (!bon || !beats(v, at, out.f[field])) continue;
      if (!out.f[field] || canon(out.f[field].v) !== canon(v)) fields.add(field);
      out.f[field] = { v, at };
    }
    for (const e of Array.isArray(snap.ens) ? snap.ens : []) {
      if (!Array.isArray(e) || !Object.hasOwn(SETS, e[0]) || typeof e[1] !== 'string' || !e[1] || e[1].length > 240 || !isTime(e[2])) continue;
      const [kind, v] = e;
      const id = SETS[kind].id(v);
      const at = borne(e[2]);
      const del = e[3] === 1;
      if (!id || id === '__proto__' || (del && now - at >= TOMBSTONE_MS)) continue;
      const avant = out.s[kind][id];
      // A la meme heure, garder l'emporte sur retirer.
      if (avant && (avant.at > at || (avant.at === at && (del || !avant.del)))) continue;
      if (!avant && Object.keys(out.s[kind]).length >= MAX_SET) continue;
      if (!avant ? !del : Boolean(avant.del) !== del) sets.add(kind);
      out.s[kind][id] = del ? { v, at, del: 1 } : { v, at };
    }
  }
  return { reg: out, fields: [...fields], sets: [...sets] };
}

/** Les objets de stockage a reecrire, champs non concernes intacts. */
export function choicesPatch(raw, reg, { fields, sets }) {
  const patch = {};
  const objet = (key) => (patch[key] = patch[key] || { ...(isObj(raw[key]) ? raw[key] : {}) });
  for (const field of fields) objet(FIELDS[field].key)[propOf(field)] = reg.f[field].v;
  for (const kind of sets) {
    const d = SETS[kind];
    const o = objet(d.key);
    const garde = (Array.isArray(o[d.prop]) ? o[d.prop] : []).filter((v) => { const e = reg.s[kind][d.id(v)]; return !e || !e.del; });
    const la = new Set(garde.map((v) => d.id(v)));
    for (const [id, e] of Object.entries(reg.s[kind])) if (!e.del && !la.has(id)) garde.push(e.v);
    o[d.prop] = garde;
  }
  return patch;
}

/* ----------------------------------------------------------- le registre des jeux */

/** Tout ce qui est un code de rachat, d'ou qu'il vienne. Aucune de ces chaines ne doit partir. */
export function secretStrings(raw) {
  const out = new Set();
  for (const c of parseCodes(raw[KEY_CODES])) if (c.code) out.add(String(c.code));
  for (const platform of Object.keys(PLATFORM_STORES)) {
    for (const k of Object.keys(readHistory(raw[`FGC_history_${platform}`]))) if (k.startsWith('code:')) out.add(k.slice(5));
  }
  return out;
}

/** Les entrees d'historique de ce PC, sous la cle que le registre leur donne. */
function historyIndex(raw) {
  const out = new Map();
  for (const [platform, store] of Object.entries(PLATFORM_STORES)) {
    for (const [k, e] of Object.entries(readHistory(raw[`FGC_history_${platform}`]))) {
      if (!e || !ACQUIRED.includes(e.status)) continue;
      out.set(libraryKey(store, k), { entry: e, code: k.startsWith('code:') });
    }
  }
  return out;
}

/** [magasin, id, titre, date, statut, valeur, origine de la valeur, 1 si seulement constate « deja a vous »] */
export function libraryItems(raw, skip = []) {
  const secrets = secretStrings(raw);
  const histo = historyIndex(raw);
  const out = [];
  for (const [k, e] of Object.entries(isObj(raw[KEY_LIBRARY]) ? raw[KEY_LIBRARY] : {})) {
    if (!isObj(e) || !KNOWN_STORES.has(e.store) || skip.includes(e.store) || !isTime(e.ts)) continue;
    if (e.status && !ACQUIRED.includes(e.status)) continue;
    const h = histo.get(k);
    let id = String(e.id || '');
    /* L'echange d'un code : l'identifiant EST le code. Le jeu part sous son seul titre, que le moteur a range dans `reason`. */
    const code = e.status === 'redeemed' || (h && h.code) || secrets.has(id);
    const title = String(e.title || (h && h.code ? h.entry.reason : '') || '');
    if (code) id = '';
    if (!id && !normaliseTitle(title)) continue;
    const pris = e.taken === true || (h ? !alreadyYours(h.entry) : e.already !== true);
    const item = [e.store, id.slice(0, 200), title.slice(0, 140), e.ts, e.status || 'claimed', text(e.worth, 40), e.wsrc || '', pris ? 0 : 1];
    out.push(item);
  }
  return out.sort((a, b) => a[3] - b[3] || (canon(a) < canon(b) ? -1 : 1));
}

const WSRC_RANK = { store: 2, aggregator: 1 };
/** La meilleure des deux valeurs : celle du magasin d'abord ; a rang egal, la meme sur tous les PC. */
function bestWorth(a, b) {
  if (!a.worth || !b.worth) return a.worth ? a : b;
  const ra = WSRC_RANK[a.wsrc] || 0;
  const rb = WSRC_RANK[b.wsrc] || 0;
  if (ra !== rb) return ra > rb ? a : b;
  return a.worth <= b.worth ? a : b;
}

/** Integre les jeux des autres PC. Rend { library, added, changed }. */
export function mergeGames(library, items, { raw = {}, skip = [], now, imageFor = () => null }) {
  const lib = { ...(isObj(library) ? library : {}) };
  let added = 0;
  let changed = false;
  const parTitre = new Map();
  const range = (k, e) => {
    const n = e && e.title ? normaliseTitle(e.title) : '';
    if (!n) return;
    const t = lockKey(e.store, n);
    if (!parTitre.has(t)) parTitre.set(t, []);
    parTitre.get(t).push(k);
  };
  for (const [k, e] of Object.entries(lib)) range(k, e);
  // Un code echange ICI n'a pas de titre au registre : l'autre PC nous renvoie notre propre jeu sous son titre.
  const miens = new Set();
  for (const [k, h] of historyIndex(raw)) if (h.code && h.entry.reason) miens.add(lockKey(k.slice(0, k.indexOf(':')), normaliseTitle(h.entry.reason)));

  for (const it of items) {
    if (!Array.isArray(it)) continue;
    const [store, idBrut, titreBrut, ts, status, worth, wsrc, deja] = it;
    if (!KNOWN_STORES.has(store) || skip.includes(store) || !isTime(ts) || ts === 0 || ts > now + MAX_FUTURE_MS) continue;
    if (!ACQUIRED.includes(status)) continue;
    const title = text(titreBrut, 140);
    const norm = normaliseTitle(title);
    const id = text(idBrut, 200) || norm;
    if (!id || (!text(idBrut, 200) && miens.has(lockKey(store, norm)))) continue;
    const entrant = makeEntry({ store, id, title, worth: text(worth, 40), wsrc, ts, status });
    let k = libraryKey(store, id);
    if (!lib[k] && norm) {
      const proche = (parTitre.get(lockKey(store, norm)) || [])
        .find((c) => !text(idBrut, 200) || lib[c].id === norm || Math.abs(lib[c].ts - ts) < SAME_CLAIM_MS);
      if (proche) k = proche;
    }
    const avant = lib[k];
    if (!avant) {
      if (Object.keys(lib).length >= MAX_LIBRARY) continue;
      lib[k] = { ...entrant, image: imageFor(store, id, title) || null, via: 'pc', ...(deja === 1 ? { already: true } : { taken: true }) };
      range(k, lib[k]);
      added++;
      changed = true;
      continue;
    }
    const w = bestWorth(avant, entrant);
    const { already, wsrc: _w, ...reste } = avant;
    const pris = avant.taken === true || deja !== 1;
    const apres = {
      ...reste,
      title: avant.title || entrant.title,
      worth: w.worth || null,
      ts: Math.min(avant.ts, ts),
      ...(w.wsrc ? { wsrc: w.wsrc } : {}),
      ...(pris ? { taken: true } : already ? { already: true } : {}),
    };
    if (canon(apres) !== canon(avant)) { lib[k] = apres; changed = true; }
  }
  return { library: lib, added, changed };
}

/* ------------------------------------------------------------------ les issues */

const RANK = { [OUTCOMES.TAKEN]: 2, [OUTCOMES.UNKNOWN]: 1, [OUTCOMES.MISSED]: 0 };
const OUTCOME_KEY = /^[a-z0-9-]{1,24}:[^\u0000-\u001f]{1,220}$/;

export function outcomeItems(raw, skip = []) {
  const secrets = secretStrings(raw);
  const tous = Object.entries(isObj(raw[KEY_OUTCOMES]) ? raw[KEY_OUTCOMES] : {})
    .filter(([k, o]) => isObj(o) && OUTCOME_KEY.test(k) && KNOWN_STORES.has(o.store) && !skip.includes(o.store) && isTime(o.ts) && o.outcome in RANK)
    .filter(([k, o]) => ![...secrets].some((s) => k.includes(s) || String(o.id || '').includes(s)))
    .sort(([a, x], [b, y]) => x.ts - y.ts || (a < b ? -1 : 1));
  // On coupe par blocs de cinquante : chaque nouvelle issue ne doit pas decaler tous les paquets.
  const debut = Math.max(0, Math.ceil((tous.length - SENT_OUTCOMES) / 50) * 50);
  return tous.slice(debut).map(([k, o]) => [
    k, o.store, text(o.id, 200), text(o.title, 140), text(o.worth, 40), isTime(o.end) ? o.end : null,
    isTime(o.firstSeen) ? o.firstSeen : null, o.ts, text(o.state, 20), text(o.verdict, 40), o.outcome,
  ]);
}

/** « Pris » l'emporte sur « on ne sait pas », qui l'emporte sur « rate » : il suffit qu'un PC l'ait eu. */
export function mergeOutcomes(outcomes, items, { skip = [], now }) {
  const out = { ...(isObj(outcomes) ? outcomes : {}) };
  let changed = 0;
  for (const it of items) {
    if (!Array.isArray(it)) continue;
    const [k, store, id, title, worth, end, firstSeen, ts, state, verdict, outcome] = it;
    if (typeof k !== 'string' || !OUTCOME_KEY.test(k) || !KNOWN_STORES.has(store) || skip.includes(store)) continue;
    if (!isTime(ts) || ts > now + MAX_FUTURE_MS || !Object.hasOwn(RANK, outcome)) continue;
    const avant = out[k];
    if (!avant) {
      out[k] = {
        store, id: text(id, 200) || null, source: null, title: text(title, 140) || null, url: null, image: null, worth: text(worth, 40) || null,
        end: isTime(end) ? end : null, firstSeen: isTime(firstSeen) ? firstSeen : null, ts, state: text(state, 20) || null,
        verdict: text(verdict, 40) || null, outcome,
      };
      changed++;
    } else {
      const mieux = RANK[outcome] > (RANK[avant.outcome] ?? -1);
      const apres = {
        ...avant, ts: Math.min(avant.ts || ts, ts),
        ...(mieux ? { outcome, verdict: text(verdict, 40) || null, state: text(state, 20) || null } : {}),
      };
      if (canon(apres) !== canon(avant)) { out[k] = apres; changed++; }
    }
  }
  const cles = Object.keys(out);
  if (cles.length > MAX_OUTCOMES) {
    for (const k of cles.sort((a, b) => (out[a].ts || 0) - (out[b].ts || 0)).slice(0, cles.length - MAX_OUTCOMES)) delete out[k];
  }
  return { outcomes: out, changed };
}

/* ---------------------------------------------------------------- l'instantane */

/** Tout ce que la synchro lit. */
export const SYNC_KEYS = Object.freeze([
  KEY_SYNC, KEY_LIBRARY, KEY_DEJA, KEY_OUTCOMES, KEY_WISHLIST, KEY_ANNOTATIONS, KEY_SHARED, KEY_CODES,
  KEYS.SETTINGS, KEYS.FILTERS, KEY_UI, KEY_COVERS, ...Object.keys(PLATFORM_STORES).map((p) => `FGC_history_${p}`),
]);

/** Celles dont un changement merite un envoi. */
export const WATCHED_KEYS = Object.freeze([
  KEY_LIBRARY, KEY_DEJA, KEY_OUTCOMES, KEY_WISHLIST, KEY_ANNOTATIONS, KEYS.SETTINGS, KEYS.FILTERS, KEY_UI,
]);

/** Les lignes de l'instantane, dans un ordre stable : ce qui change peu d'abord, ce qui grandit ensuite, par la fin. */
export function snapshotItems(raw, st, shared, now) {
  const out = [];
  for (const field of Object.keys(FIELDS)) if (st.reg.f[field]) out.push(['set', [field, st.reg.f[field].v, st.reg.f[field].at]]);
  const parHeure = (a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1);
  for (const kind of Object.keys(SETS)) {
    for (const [, e] of Object.entries(st.reg.s[kind] || {}).sort(parHeure)) if (kind !== 'd' || !apart(e.v, st.skip)) out.push(['ens', e.del ? [kind, e.v, e.at, 1] : [kind, e.v, e.at]]);
  }
  const s = readShared(shared);
  for (const [, v] of Object.entries(s.wishes).sort(parHeure)) out.push(['w', v.del ? [v.t, v.at, 1] : [v.t, v.at]]);
  for (const [k, v] of Object.entries(s.marks).sort(parHeure)) if (!apart(k, st.skip)) out.push(['m', [k, v.s, v.at]]);
  for (const it of libraryItems(raw, st.skip)) out.push(['lib', it]);
  const deja = Object.entries(readDeja(raw[KEY_DEJA], now)).map(([k, v]) => [k.slice(0, k.indexOf('|')), v.title || k.slice(k.indexOf('|') + 1), v.ts, v.via]);
  for (const it of deja.filter((d) => !st.skip.includes(d[0])).sort((a, b) => a[2] - b[2] || (a[1] < b[1] ? -1 : 1))) out.push(['deja', it]);
  for (const it of outcomeItems(raw, st.skip)) out.push(['iss', it]);
  /* Les jaquettes de ces memes jeux, et d'eux seuls (2.153.3). En dernier : si la place manque, ce sont elles qui attendent. */
  const vues = new Set();
  for (const e of [...Object.values(isObj(raw[KEY_LIBRARY]) ? raw[KEY_LIBRARY] : {}), ...Object.values(isObj(raw[KEY_OUTCOMES]) ? raw[KEY_OUTCOMES] : {})]
    .filter((x) => isObj(x) && x.title && KNOWN_STORES.has(x.store) && !st.skip.includes(x.store))
    .sort((a, b) => a.ts - b.ts || (a.title < b.title ? -1 : 1))) {
    const n = normaliseTitle(e.title);
    const image = safeImage(e.image) || coverFor(raw[KEY_COVERS], e.title);
    if (!n || !image || vues.has(n)) continue;
    vues.add(n);
    out.push(['img', [text(e.title, 140), image]]);
  }
  /* Dernier filet : aucune ligne, quelle qu'elle soit, ne part avec un code de rachat dedans. */
  const secrets = [...secretStrings(raw)].filter((c) => c.length >= 5);
  return secrets.length ? out.filter(([, it]) => { const j = JSON.stringify(it); return !secrets.some((c) => j.includes(c)); }) : out;
}

function snapOf(items, name) {
  const snap = { name };
  for (const [sec, it] of items) (snap[sec] = snap[sec] || []).push(it);
  return snap;
}

/** Decoupe en paquets dont le chiffre tient dans un message ntfy. Le meme contenu donne toujours les memes paquets. */
export async function packItems(items, name, size) {
  const packets = [];
  const queue = [];
  let lot = [];
  let n = 0;
  for (const it of items) {
    const t = JSON.stringify(it).length;
    if (lot.length && n + t > MAX_PACKET_PLAIN) { queue.push(lot); lot = []; n = 0; }
    lot.push(it);
    n += t;
  }
  queue.push(lot);
  while (queue.length && packets.length < MAX_PACKETS) {
    const l = queue.shift();
    const snap = snapOf(l, name);
    if ((await size(snap)) <= MAX_ENVELOPE) packets.push(snap);
    else if (l.length > 1) { const m = Math.ceil(l.length / 2); queue.unshift(l.slice(0, m), l.slice(m)); }
    // Une ligne seule trop grosse n'existe pas : chaque champ est borne.
  }
  return { packets, complete: queue.length === 0 };
}

/* ---------------------------------------------------- comprimer et chiffrer */

async function pipe(bytes, stream, max = Infinity) {
  const w = stream.writable.getWriter();
  const ecrit = (async () => { await w.write(bytes); await w.close(); })();
  ecrit.catch(() => {});
  const r = stream.readable.getReader();
  const morceaux = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) { r.cancel().catch(() => {}); throw new Error('trop gros'); }
    morceaux.push(value);
  }
  await ecrit;
  const out = new Uint8Array(n);
  let p = 0;
  for (const m of morceaux) { out.set(m, p); p += m.length; }
  return out;
}

export async function sealSnap(message, { key, topic }, { subtle = globalThis.crypto.subtle } = {}) {
  const clair = await pipe(new TextEncoder().encode(JSON.stringify(message)), new CompressionStream('deflate-raw'));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(topic), tagLength: 128 }, key, clair));
  const tout = new Uint8Array(12 + chiffre.length);
  tout.set(iv, 0);
  tout.set(chiffre, 12);
  return SNAP_PREFIX + toB64url(tout);
}

/** Ouvre un instantane, ou rend null. `max` borne ce qu'on accepte de decomprimer. */
export async function openSnap(envelope, { key, topic }, { subtle = globalThis.crypto.subtle, max = MAX_SNAP_PLAIN } = {}) {
  const t = String(envelope || '').trim();
  if (!t.startsWith(SNAP_PREFIX)) return null;
  try {
    const tout = fromB64url(t.slice(SNAP_PREFIX.length));
    if (tout.length < 28) return null;
    const z = await subtle.decrypt({ name: 'AES-GCM', iv: tout.slice(0, 12), additionalData: new TextEncoder().encode(topic), tagLength: 128 }, key, tout.slice(12));
    const m = JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(z), new DecompressionStream('deflate-raw'), max)));
    if (!isObj(m) || m.v !== VERSION || m.type !== TYPE_SNAP || !isObj(m.snap) || !isTime(m.ts)) return null;
    return typeof m.dev === 'string' && /^[0-9a-f]{8}$/.test(m.dev) ? m : null;
  } catch {
    return null;
  }
}

async function digest(s) {
  const b = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...b.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const envelope = (ctx, snap, now) => sealSnap({ v: VERSION, dev: ctx.cfg.dev, role: ROLES.PC, type: TYPE_SNAP, ts: now, snap }, ctx);

/* ------------------------------------------------------------ avec le stockage */

/** Une seule synchro a la fois : le worker en est le seul auteur, mais un cycle et une alarme peuvent se croiser. */
let queue = Promise.resolve();
function inTurn(job) {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

async function patchSync(chrome, patch) {
  const raw = (await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC];
  await chrome.storage.local.set({ [KEY_SYNC]: { ...(isObj(raw) ? raw : {}), ...patch } });
}

/**
 * Integre des instantanes ouverts, en UNE ecriture. Rend { changed, games } -- `games` : les jeux nouveaux.
 *
 * Tout est lu, calcule puis ecrit d'un trait : entre la lecture et l'ecriture il n'y a aucune attente reseau, donc presque
 * aucune chance qu'une page ait change un reglage entre-temps.
 */
export async function applySnapshots({ chrome, messages, now, seen = [], imageFor = () => null }) {
  const raw = await chrome.storage.local.get([...SYNC_KEYS]);
  const st = readSync(raw[KEY_SYNC]);
  const sans = (l, garde) => (Array.isArray(l) ? l.filter((e) => Array.isArray(e) && garde(e)) : []);
  const snaps = messages.map(({ snap }) => (st.skip.length ? {
    ...snap, m: sans(snap.m, (e) => !apart(e[0], st.skip)), ens: sans(snap.ens, (e) => e[0] !== 'd' || !apart(e[1], st.skip)),
  } : snap));
  const patch = {};

  const local = noteLocal(st.reg, raw, now, st.fresh);
  const choix = mergeChoices(local, snaps, now);
  Object.assign(patch, choicesPatch(raw, choix.reg, choix));

  const jeux = mergeGames(raw[KEY_LIBRARY], snaps.flatMap((s) => (Array.isArray(s.lib) ? s.lib : [])), { raw, skip: st.skip, now, imageFor });
  if (jeux.changed) patch[KEY_LIBRARY] = jeux.library;

  const recus = {};
  for (const e of snaps.flatMap((s) => (Array.isArray(s.deja) ? s.deja : []))) {
    if (!Array.isArray(e) || !KNOWN_STORES.has(e[0]) || st.skip.includes(e[0]) || !isTime(e[2]) || e[2] > now + MAX_FUTURE_MS) continue;
    const n = normaliseTitle(text(e[1], 120));
    if (n) recus[`${e[0]}|${n}`] = { ts: e[2], via: e[3], title: text(e[1], 120) };
  }
  const deja = mergeDeja(raw[KEY_DEJA], recus, now);
  if (deja.added) patch[KEY_DEJA] = deja.value;

  const issues = mergeOutcomes(raw[KEY_OUTCOMES], snaps.flatMap((s) => (Array.isArray(s.iss) ? s.iss : [])), { skip: st.skip, now });
  if (issues.changed) patch[KEY_OUTCOMES] = issues.outcomes;

  const jaquettes = mergeCovers(raw[KEY_COVERS], snaps.flatMap((s) => (Array.isArray(s.img) ? s.img : [])), now);
  if (jaquettes.added) patch[KEY_COVERS] = jaquettes.covers;

  const base = reconcile(raw[KEY_SHARED], { wishes: raw[KEY_WISHLIST], annotations: raw[KEY_ANNOTATIONS] }, now);
  const listes = applyLibs({ shared: base.shared, wishes: raw[KEY_WISHLIST], annotations: raw[KEY_ANNOTATIONS] },
    snaps.map((s) => ({ w: s.w, m: s.m })), { now, normalise: normaliseTitle });
  if (listes.addedWishes || listes.removedWishes) patch[KEY_WISHLIST] = listes.wishes;
  if (listes.marksSet) patch[KEY_ANNOTATIONS] = listes.annotations;
  const changed = Object.keys(patch).length > 0;
  patch[KEY_SHARED] = listes.shared;

  const peers = { ...st.peers };
  for (const m of messages) if (!peers[m.dev] || peers[m.dev].at <= m.ts) peers[m.dev] = { name: text(m.snap.name, 40), at: Math.min(m.ts, now) };
  patch[KEY_SYNC] = {
    ...(isObj(raw[KEY_SYNC]) ? raw[KEY_SYNC] : {}),
    reg: choix.reg, fresh: false, peers, seen: [...st.seen, ...seen].slice(-400),
  };
  await chrome.storage.local.set(patch);
  return { changed, games: jeux.added, library: jeux.changed ? jeux.library : null };
}

/** Ce que ce PC sait, pret a partir : { st, items }. Note au passage ce qui vient de changer ici. */
async function collect(chrome, now) {
  await applySnapshots({ chrome, messages: [], now });
  const raw = await chrome.storage.local.get([...SYNC_KEYS]);
  const st = readSync(raw[KEY_SYNC]);
  return { st, items: snapshotItems(raw, st, raw[KEY_SHARED], now) };
}

/** Publie les paquets qui ont change, ou qui ont douze heures. Rend { sent, left }. */
export async function publishSnapshot({ chrome, fetch: fetchImpl, ctx, now, record = () => {} }) {
  const { st, items } = await collect(chrome, now);
  const name = st.name || `PC ${ctx.cfg.dev.slice(0, 4)}`;
  const { packets, complete } = await packItems(items, name, async (snap) => (await envelope(ctx, snap, now)).length);
  if (!complete) record('warn', 'synchro : trop de donnees pour le relais, les plus recentes attendent (le dossier partage les porte toutes)');
  const day = new Date(now).toISOString().slice(0, 10);
  let n = st.day === day ? st.n : 0;
  const sent = { ...st.sent };
  let partis = 0;
  let reste = 0;
  let error = null;
  for (let i = 0; i < packets.length; i++) {
    const h = await digest(canon(packets[i]));
    const avant = sent[i];
    if (isObj(avant) && avant.h === h && now - avant.at < RENEW_MS && now >= avant.at) continue;
    if (error || n >= MAX_PER_DAY) { reste++; continue; }
    if (!await stillPaired(chrome, ctx)) return { sent: partis, left: 0 };
    const r = await publish({
      fetch: fetchImpl, server: ctx.cfg.server, topic: ctx.topic, envelope: await envelope(ctx, packets[i], now),
      headers: { 'X-Delay': DELAY, 'X-Sequence-ID': (await digest(`fgc-synchro/${ctx.cfg.secret}/${ctx.cfg.dev}/${i}`)).slice(0, 24) },
    });
    if (!r.ok) { error = `envoi ${r.status || r.note || '?'}`; reste++; continue; }
    n++;
    partis++;
    sent[i] = { h, at: now };
  }
  for (const i of Object.keys(sent)) if (Number(i) >= packets.length) delete sent[i];
  await patchSync(chrome, { sent, day, n, error, ...(error ? {} : { at: now }) });
  if (error) record('warn', `synchro : ${error}`);
  else if (reste) record('warn', `synchro : ${reste} paquet(s) attendent demain, le plafond du jour est atteint`);
  return { sent: partis, left: reste };
}

/** Ouvre et integre les instantanes lus sur le relais. */
async function receive({ chrome, ctx, snaps, now, record, imageFor }) {
  const st = readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]);
  // Relier se demande : avoir le telephone en commun avec un autre PC ne suffit pas a recevoir ses reglages.
  if (st.on !== true || !await stillPaired(chrome, ctx)) return null;
  const vus = new Set(st.seen);
  const ouverts = [];
  const ids = [];
  for (const s of snaps) {
    if (s.id && vus.has(s.id)) continue;
    const m = await openSnap(s.message, ctx);
    if (s.id) ids.push(s.id);
    if (m && m.dev !== ctx.cfg.dev && now - m.ts <= MAX_AGE_MS && m.ts - now <= MAX_FUTURE_MS) ouverts.push(m);
  }
  if (!ouverts.length) { if (ids.length) await patchSync(chrome, { seen: [...st.seen, ...ids].slice(-400) }); return null; }
  const r = await applySnapshots({ chrome, messages: ouverts, now, seen: ids, imageFor });
  if (r.changed) record('info', `synchro : donnees d'un autre ordinateur integrees${r.games ? `, ${r.games} jeu(x) en plus` : ''}`);
  return r;
}

/**
 * Lit le relais : les messages du telephone et des autres PC, puis les instantanes. Rend ce que rend `syncRelay`, avec le
 * registre a jour -- ou null sans association. Une panne ici n'arrete jamais un cycle.
 */
export function syncAll({ chrome, fetch: fetchImpl, now, record = () => {}, catalog = null, keepHelp = false }) {
  return inTurn(async () => {
    const st = readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]);
    const r = await syncRelay({ chrome, fetch: fetchImpl, now, record, catalog, skip: st.skip, keepHelp });
    if (!r) return null;
    let lu = null;
    try {
      lu = r.snaps.length ? await receive({ chrome, ctx: r.ctx, snaps: r.snaps, now, record, imageFor: r.imageFor }) : null;
    } catch (e) {
      record('warn', `synchro : instantane non integre -- ${(e && e.message) || e}`);
    }
    return { ...r, library: (lu && lu.library) || r.library };
  });
}

/** Envoie l'instantane si la synchro entre PC est active. */
export function shareAll({ chrome, fetch: fetchImpl, ctx, now, record = () => {} }) {
  return inTurn(async () => {
    if (!ctx || !await stillPaired(chrome, ctx)) return null;
    const st = readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]);
    if (st.on !== true) return null;
    try {
      return await publishSnapshot({ chrome, fetch: fetchImpl, ctx, now, record });
    } catch (e) {
      record('warn', `synchro : envoi impossible -- ${(e && e.message) || e}`);
      return null;
    }
  });
}

/* -------------------------------------------------------------- relier des PC */

/**
 * Relie ce PC. Sans `code`, il montre le sien : l'association du telephone sert telle quelle, ou il en nait une. Avec `code`,
 * il rejoint un autre PC : il en prend le secret, et ses propres reglages cedent (`fresh`).
 *
 * Rend { ok: true } ou { ok: false, why }. Remplacer une association existante demande `replace` : le telephone associe ici
 * cesserait d'etre entendu.
 */
export function pairPcs({ chrome, code = null, replace = false, now, random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)) }) {
  return inTurn(async () => {
    const raw = await chrome.storage.local.get([KEY_RELAY, KEY_SYNC, KEY_SHARED]);
    const avant = readRelay(raw[KEY_RELAY]);
    const st = isObj(raw[KEY_SYNC]) ? raw[KEY_SYNC] : {};
    const neuf = (secret, server) => ({ secret, server, dev: newDeviceId(random(4)), pairedAt: now, pcs: true });
    if (!code) {
      await chrome.storage.local.set({
        ...(avant ? {} : { [KEY_RELAY]: neuf(newSecret(random(32)), DEFAULT_SERVER) }),
        [KEY_SYNC]: { ...st, on: true },
      });
      return { ok: true };
    }
    const lu = parsePairingCode(code);
    if (!lu) return { ok: false, why: 'code' };
    const meme = avant && avant.secret === lu.secret && avant.server === lu.server;
    if (avant && !meme && !replace) return { ok: false, why: 'replace' };
    await chrome.storage.local.set({
      ...(meme ? {} : { [KEY_RELAY]: neuf(lu.secret, lu.server) }),
      // Nom et comptes a part : ils parlent de CE PC. Le reste appartenait a l'ancienne association.
      [KEY_SYNC]: { on: true, fresh: true, name: st.name, skip: st.skip, folder: st.folder },
      // Tout est a renvoyer : le nouveau groupe n'a rien recu de ce PC.
      ...(isObj(raw[KEY_SHARED]) ? { [KEY_SHARED]: { ...raw[KEY_SHARED], sentAt: 0, fullAt: 0 } } : {}),
    });
    return { ok: true };
  });
}

/** Le nom de ce PC, et les magasins ou il utilise un autre compte. */
export function setSync(chrome, { name, skip }) {
  return inTurn(() => patchSync(chrome, {
    ...(typeof name === 'string' ? { name: name.replace(/\s+/g, ' ').trim().slice(0, 40) } : {}),
    ...(Array.isArray(skip) ? { skip: skip.filter((s) => ACCOUNT_STORES.includes(s)) } : {}),
  }));
}

/** Arrete la synchro. L'association reste si un telephone s'en sert ; les donnees deja recues restent. */
export function stopSync(chrome) {
  return inTurn(async () => {
    const relais = readRelay((await chrome.storage.local.get(KEY_RELAY))[KEY_RELAY]);
    if (relais && relais.pcs && !relais.phoneAt) await chrome.storage.local.remove([KEY_RELAY, KEY_SYNC]);
    else await patchSync(chrome, { on: false, folder: null, peers: {} });
  });
}

/* ------------------------------------------------------------------ la course */

/**
 * Deux PC reveilles par la meme ouverture posent chacun leur verrou sans voir celui de l'autre. Apres avoir pose le sien, on
 * laisse a ntfy le temps de l'inscrire et on relit : le PREMIER verrou de la file, la meme pour tous, garde le jeu.
 *
 * Rend false si un autre appareil l'a. Au moindre doute -- panne, liste vide -- rend true : ouvrir un onglet de trop vaut mieux
 * que rater un jeu.
 */
export async function holdsLock({ chrome, fetch: fetchImpl, ctx, offer, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  try {
    const st = readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]);
    if (st.on !== true || st.skip.includes(offer.store)) return true;
    if (!Object.values(st.peers).some((p) => Date.now() - p.at < RIVAL_MS)) return true;
    await wait(LOCK_SETTLE_MS);
    const p = await poll({ fetch: fetchImpl, server: ctx.cfg.server, topic: ctx.topic, since: ctx.cfg.since });
    if (!p.ok) return true;
    const mien = lockKey(offer.store, normaliseTitle(offer.title));
    const now = Date.now();
    for (const e of p.messages) {
      const m = await open(e, ctx);
      if (!m || (m.type !== TYPES.LOCK && m.type !== TYPES.CLAIMED) || !Array.isArray(m.games)) continue;
      const g = m.games.find((x) => x && typeof x.t === 'string' && lockKey(x.s, normaliseTitle(x.t)) === mien);
      if (!g || (m.type === TYPES.LOCK && !(g.until > now))) continue;
      return m.dev === ctx.cfg.dev;
    }
    return true;
  } catch {
    return true;
  }
}

/* --------------------------------------------------------- le dossier partage */

/** Un fichier par PC : chacun n'ecrit que le sien, un service de fichiers n'a donc jamais de conflit a regler. */
export const FILE_RE = /^fgc-synchro-([0-9a-f]{8})\.txt$/;
export const fileName = (dev) => `fgc-synchro-${dev}.txt`;

/**
 * Integre les fichiers des autres PC et rend le contenu du notre : { name, text, hash }, ou null si la synchro est coupee.
 * Pas de limite d'age ici : c'est tout l'interet du dossier. Qui a acces aux fichiers est l'affaire de l'appelant.
 */
export function exchangeFiles({ chrome, ctx, texts, now, record = () => {} }) {
  return inTurn(async () => {
    const st = readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]);
    if (st.on !== true || !await stillPaired(chrome, ctx)) return null;
    const ouverts = [];
    for (const t of (Array.isArray(texts) ? texts : []).slice(0, 20)) {
      const m = await openSnap(t, ctx, { max: MAX_FILE_PLAIN });
      if (m && m.dev !== ctx.cfg.dev && m.ts - now <= MAX_FUTURE_MS) ouverts.push(m);
    }
    if (ouverts.length) {
      const catalog = (await chrome.storage.local.get(KEYS.OFFERS))[KEYS.OFFERS] || {};
      const r = await applySnapshots({ chrome, messages: ouverts, now, imageFor: (s, i) => { const o = enrich(s, i, catalog); return (o && o.image) || null; } });
      if (r.changed) record('info', `synchro : dossier partage integre${r.games ? `, ${r.games} jeu(x) en plus` : ''}`);
    }
    const { st: apres, items } = await collect(chrome, now);
    const snap = snapOf(items, apres.name || `PC ${ctx.cfg.dev.slice(0, 4)}`);
    return { name: fileName(ctx.cfg.dev), text: await envelope(ctx, snap, now), hash: await digest(canon(snap)) };
  });
}

/** Retient ce que le dossier a donne : { name, at, need, hash }. */
export function noteFolder(chrome, folder) {
  return inTurn(() => patchSync(chrome, { folder }));
}
