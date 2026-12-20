/* La bibliotheque commune PC <-> telephone (2.138.0) : les souhaits saisis a la main et les marques de jeu
 * (a essayer, en cours, fini, abandonne, pas pour moi) suivent l'utilisateur d'un appareil a l'autre.
 *
 * Le transport est le relais (watch/relay.js) : memes messages chiffres de bout en bout, meme sujet, aucun serveur a nous.
 * Un nouveau type, `lib`. Il est COUPE au depart et se coche A PART, des deux cotes : l'association au relais existait avant
 * ce partage, et la lier a une donnee que personne n'avait accepte de partager serait un changement de promesse. Un appareil
 * dont la case est decochee n'envoie rien et ignore ce qui arrive.
 *
 * Ce qui voyage : le titre d'un souhait (tel que saisi), la cle et l'etat d'une marque. JAMAIS une note (texte libre, reste
 * sur l'appareil), ni une liste importee de Steam ou de GOG (ce sont les comptes de CET appareil), ni rien d'autre.
 *
 * LA FUSION : le dernier qui a parle gagne, element par element. Aucune donnee ne porte d'heure de modification -- une liste
 * de titres, une table d'etats --, donc un registre a part (`veille:partage`) range, pour chaque element, l'heure a laquelle
 * CET appareil l'a vu changer pour la derniere fois. `reconcile` le met a jour en comparant ce que l'appareil a MAINTENANT
 * au registre : un souhait absent qui y figurait vivant est un retrait, un etat different est un changement. L'heure est
 * donc celle du passage de reconciliation (un cycle de la veille), pas celle du geste : la regle « le dernier gagne » vaut
 * a la precision du cycle, ce qui suffit pour une liste de souhaits qu'un humain modifie a la main.
 *
 * Un retrait est une PIERRE TOMBALE (`del`), gardee trente jours : sans elle, l'appareil qui n'a pas vu le retrait renverrait
 * le souhait et le ressusciterait. Passe ce delai elle s'oublie ; un appareil reste eteint plus de trente jours ressuscite
 * ce qu'il avait encore (et le retrait se refait d'un geste).
 *
 * Chaque instant est unique dans un passage (`at` = heure + rang) : c'est ce qui permet d'envoyer par paquets en notant
 * seulement « tout ce qui est au plus tard a tel instant est parti ».
 *
 * Module pur, sauf `applyIncoming`, qui recoit son `chrome`. Pas d'import du relais : le relais importe ce module.
 */

import { KEY_WISHLIST, MAX_WISHES, addWish, removeWish } from './wishlist.js';
import { KEY_ANNOTATIONS, STATUS, readAnnotation, setStatus } from './annotations.js';

/** Le registre des heures. Local : jamais synchronise, jamais dans une sauvegarde (il n'est pas dans BACKUP_KEYS). */
export const KEY_SHARED = 'veille:partage';

/** Un snapshot complet repart toutes les six heures : ntfy.sh ne garde les messages que douze heures. */
export const FULL_EVERY_MS = 6 * 3600 * 1000;
/** Une pierre tombale s'oublie au bout de trente jours. */
export const TOMBSTONE_MS = 30 * 24 * 3600 * 1000;
/** Une heure plus avancee que ceci est ramenee a maintenant : l'horloge de l'autre appareil peut deriver. */
export const MAX_FUTURE_MS = 5 * 60 * 1000;
/** Taille du clair d'un message : le chiffre tient alors sous MAX_ENVELOPE (4 000), avec de la marge. */
export const MAX_PLAIN = 2800;
/** Messages envoyes par passage au plus : le reste part au passage suivant. */
export const MAX_MESSAGES = 8;
export const MAX_MARKS = 3000;

const STATUSES = new Set(Object.values(STATUS));
const MARK_KEY = /^[a-z0-9_.-]{1,24}:.{1,200}$/;

/* ------------------------------------------------------------------ le registre */

/** Le registre stocke, relu avec la forme qu'il doit avoir. */
export function readShared(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const wishes = {};
  for (const [k, v] of Object.entries(o.wishes && typeof o.wishes === 'object' ? o.wishes : {})) {
    if (!k || !v || typeof v.t !== 'string' || typeof v.at !== 'number') continue;
    wishes[k] = v.del ? { t: v.t, at: v.at, del: 1 } : { t: v.t, at: v.at };
  }
  const marks = {};
  for (const [k, v] of Object.entries(o.marks && typeof o.marks === 'object' ? o.marks : {})) {
    if (!MARK_KEY.test(k) || !v || !STATUSES.has(v.s) || typeof v.at !== 'number') continue;
    marks[k] = { s: v.s, at: v.at };
  }
  return {
    wishes, marks,
    sentAt: typeof o.sentAt === 'number' ? o.sentAt : 0,
    fullAt: typeof o.fullAt === 'number' ? o.fullAt : 0,
  };
}

/** Les etats qui comptent : un etat « none » n'est pas une marque, c'est l'absence de marque. */
function liveMarks(annotations) {
  const out = new Map();
  for (const k of Object.keys(annotations || {})) {
    const { status } = readAnnotation(annotations, k);
    if (status !== STATUS.NONE && MARK_KEY.test(k)) out.set(k, status);
  }
  return out;
}

/**
 * Met le registre au niveau de ce que l'appareil a MAINTENANT. Rend un NOUVEAU registre, et `changed` (combien d'elements
 * ont change depuis la derniere fois). Idempotent : deux appels de suite ne changent rien au second.
 *
 * `wishes` : la liste des souhaits saisis ([{ title, key }]) ; `annotations` : la table des marques.
 */
export function reconcile(shared, { wishes, annotations }, now) {
  const st = readShared(shared);
  let rang = 0;
  const at = () => now + (rang++);
  let changed = 0;

  const vivants = new Map();
  for (const w of Array.isArray(wishes) ? wishes : []) if (w && w.key && w.title) vivants.set(w.key, String(w.title));
  for (const [k, title] of vivants) {
    const s = st.wishes[k];
    if (!s || s.del) { st.wishes[k] = { t: title.slice(0, 140), at: at() }; changed++; }
  }
  /* Les retraits et les marques par ordre alphabetique de cle : l'instant de chacun ne depend pas de l'ordre de stockage. */
  for (const [k, s] of Object.entries(st.wishes).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!s.del && !vivants.has(k)) { st.wishes[k] = { t: s.t, at: at(), del: 1 }; changed++; }
  }

  const etats = liveMarks(annotations);
  for (const [k, status] of [...etats].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const s = st.marks[k];
    if (!s || s.s !== status) { st.marks[k] = { s: status, at: at() }; changed++; }
  }
  for (const [k, s] of Object.entries(st.marks).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (s.s !== STATUS.NONE && !etats.has(k)) { st.marks[k] = { s: STATUS.NONE, at: at() }; changed++; }
  }
  return { shared: forget(st, now), changed };
}

/** Les pierres tombales trop vieilles s'oublient. */
function forget(st, now) {
  const wishes = {};
  for (const [k, v] of Object.entries(st.wishes)) if (!v.del || now - v.at < TOMBSTONE_MS) wishes[k] = v;
  const marks = {};
  for (const [k, v] of Object.entries(st.marks)) if (v.s !== STATUS.NONE || now - v.at < TOMBSTONE_MS) marks[k] = v;
  return { ...st, wishes, marks };
}

/* ------------------------------------------------------------------ l'envoi */

/** Un element, tel qu'il voyage. `w` : [titre, instant, 1 si retire] ; `m` : [cle, etat, instant]. */
function wireWish(v) { return v.del ? [v.t, v.at, 1] : [v.t, v.at]; }
function wireMark(k, v) { return [k, v.s, v.at]; }

/**
 * Ce qui reste a envoyer : tout ce qui est plus recent que `sentAt`, du plus ancien au plus recent, decoupe en paquets dont
 * le clair tient sous `maxPlain`. Rend { batches: [{ lib: { w, m }, last }], complete } -- `last` : l'instant du dernier
 * element du paquet (a retenir une fois le paquet parti) ; `complete` : tout ce qui restait tient dans les
 * `maxMessages` paquets.
 */
export function pending(shared, { maxMessages = MAX_MESSAGES, maxPlain = MAX_PLAIN } = {}) {
  const st = readShared(shared);
  const items = [];
  for (const [k, v] of Object.entries(st.wishes)) if (v.at > st.sentAt) items.push({ at: v.at, kind: 'w', id: k, wire: wireWish(v) });
  for (const [k, v] of Object.entries(st.marks)) if (v.at > st.sentAt) items.push({ at: v.at, kind: 'm', id: k, wire: wireMark(k, v) });
  /* Un instant, puis les souhaits avant les marques, puis la cle : le meme ordre sur les deux appareils. */
  items.sort((a, b) => a.at - b.at || (a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const enc = new TextEncoder();
  const batches = [];
  let cur = null;
  let taille = 0;
  let complete = true;
  for (const it of items) {
    const n = enc.encode(JSON.stringify(it.wire)).length + 1;
    if (cur && taille + n > maxPlain) {
      batches.push(cur);
      cur = null;
    }
    if (!cur) {
      if (batches.length >= maxMessages) { complete = false; break; }
      cur = { lib: { w: [], m: [] }, last: it.at };
      taille = 16; // l'enveloppe {"w":[],"m":[]} et une marge
    }
    cur.lib[it.kind].push(it.wire);
    cur.last = it.at;
    taille += n;
  }
  if (cur) batches.push(cur);
  return { batches, complete };
}

/**
 * Apres un envoi reussi : retient jusqu'ou c'est parti. Quand tout est parti et que le dernier snapshot complet date de
 * plus de six heures, le prochain passage repart de zero (c'est ce qui rattrape un appareil reste eteint).
 */
export function markSent(shared, last, complete, now) {
  const st = readShared(shared);
  st.sentAt = Math.max(st.sentAt, last);
  if (complete) {
    if (!st.fullAt) st.fullAt = now; // le premier passage complet EST le premier snapshot
    else if (now - st.fullAt >= FULL_EVERY_MS) { st.sentAt = 0; st.fullAt = now; }
  }
  return st;
}

/* ---------------------------------------------------------------- la reception */

function cleanTitle(t) {
  return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
}

/**
 * Integre des messages `lib` ouverts : pour chaque element, le plus recent gagne. Rend les souhaits, les marques et le
 * registre mis a jour, et ce qui a vraiment change. Ne touche que ce qui doit changer ; une note n'est jamais effacee.
 *
 * `libs` : les champs `lib` des messages ({ w, m }), dans l'ordre. `normalise` : la normalisation de titre de CET appareil.
 */
export function applyLibs({ shared, wishes, annotations }, libs, { now, normalise }) {
  const st = readShared(shared);
  let list = Array.isArray(wishes) ? [...wishes] : [];
  let ann = annotations && typeof annotations === 'object' ? { ...annotations } : {};
  const out = { addedWishes: 0, removedWishes: 0, marksSet: 0 };
  const borne = (at) => Math.min(at, now + MAX_FUTURE_MS);

  for (const lib of libs) {
    if (!lib || typeof lib !== 'object') continue;
    for (const e of Array.isArray(lib.w) ? lib.w : []) {
      if (!Array.isArray(e)) continue;
      const title = cleanTitle(e[0]);
      if (!title || typeof e[1] !== 'number' || !Number.isFinite(e[1])) continue;
      const at = borne(e[1]);
      const k = normalise(title);
      if (!k) continue;
      const s = st.wishes[k];
      if (s && s.at >= at) continue;
      if (e[2] === 1) {
        st.wishes[k] = { t: title, at, del: 1 };
        if (list.some((w) => w.key === k)) { list = removeWish(list, title, normalise); out.removedWishes++; }
      } else {
        st.wishes[k] = { t: title, at };
        if (!list.some((w) => w.key === k)) { list = addWish(list, title, normalise); out.addedWishes++; }
      }
    }
    for (const e of Array.isArray(lib.m) ? lib.m : []) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || !MARK_KEY.test(e[0]) || !STATUSES.has(e[1])) continue;
      if (typeof e[2] !== 'number' || !Number.isFinite(e[2])) continue;
      const at = borne(e[2]);
      const s = st.marks[e[0]];
      if (s && s.at >= at) continue;
      st.marks[e[0]] = { s: e[1], at };
      if (readAnnotation(ann, e[0]).status !== e[1]) { ann = setStatus(ann, e[0], e[1]); out.marksSet++; }
    }
  }
  if (Object.keys(st.marks).length > MAX_MARKS) {
    const gardees = Object.entries(st.marks).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_MARKS);
    st.marks = Object.fromEntries(gardees);
  }
  return { shared: forget(st, now), wishes: list.slice(0, MAX_WISHES), annotations: ann, ...out };
}

/**
 * Avec le stockage : reconcilie, integre ce qui est arrive, ecrit. Les souhaits et les marques sont RELUS juste avant
 * d'ecrire (une page de l'extension a pu les changer pendant que le message etait ouvert).
 */
export async function applyIncoming({ chrome, libs, now, normalise }) {
  const lire = async () => (await chrome.storage.local.get([KEY_WISHLIST, KEY_ANNOTATIONS, KEY_SHARED]));
  const raw = await lire();
  const base = reconcile(raw[KEY_SHARED], { wishes: raw[KEY_WISHLIST], annotations: raw[KEY_ANNOTATIONS] }, now);
  const r = applyLibs({ shared: base.shared, wishes: raw[KEY_WISHLIST], annotations: raw[KEY_ANNOTATIONS] }, libs, { now, normalise });
  const patch = { [KEY_SHARED]: r.shared };
  if (r.addedWishes || r.removedWishes) patch[KEY_WISHLIST] = r.wishes;
  if (r.marksSet) patch[KEY_ANNOTATIONS] = r.annotations;
  await chrome.storage.local.set(patch);
  return { ...r, localChanges: base.changed };
}
