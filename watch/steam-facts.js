/* Ce que Steam dit d'un jeu, pour les regles d'ecart (2.128.0).
 *
 * Trois regles de gout -- une note minimale, le contenu adulte, des etiquettes a
 * eviter -- ont besoin des memes faits sur un jeu. Une seule requete publique,
 * sans cookie ni cle, les rend pour cinquante jeux d'un coup.
 *
 * CE QUI EST MESURE (2026-12-18, Cyberpunk 2077, Hades, Counter-Strike 2, Baldur's Gate 3,
 * Black Myth: Wukong) -- `IStoreBrowseService/GetItems` avec
 * `data_request: { include_tag_count: 20, include_reviews: true }` rend, par jeu :
 *
 *   - `reviews.summary_filtered: { review_count, percent_positive, review_score }` : 87 % sur 920 463 avis
 *     pour Cyberpunk, 97 % sur 289 240 pour Hades -- le pourcentage que la fiche affiche (le
 *     `summary_language_specific` voisin est celui de la langue demandee : on ne l'utilise pas) ;
 *   - `content_descriptorids` : la liste des descripteurs de contenu du magasin (absente chez
 *     Hades, [1, 2, 5] chez Baldur's Gate 3). Les numeros de Steam : 1 = quelques scenes de
 *     nudite ou de sexe, 2 = violence ou gore frequents, 3 = contenu sexuel reserve aux adultes,
 *     4 = nudite ou sexe frequents, 5 = contenu mature en general ;
 *   - `tagids` / `tags: [{ tagid, weight }]` : les vingt etiquettes des joueurs ;
 *   - un jeu inconnu (appid 99999999) : `success: 15`, `visible: false`, rien d'autre.
 *
 * Rien n'est devine : un jeu dont Steam ne dit rien, ou dont la note repose sur trop peu
 * d'avis, n'est JAMAIS ecarte (voir filters.ruleVerdict, qui porte les seuils). Ecarter un jeu qu'on
 * ne connait pas est la seule erreur qui coute -- un jeu offert perdu ne revient pas.
 *
 * Il n'y a pas de regle « IA generative » : cette information n'est pas dans cette reponse, et
 * la regle ne s'ecrit pas sur ce qu'on n'a pas mesure.
 *
 * Module pur, sauf `refreshFacts`, qui recoit son `fetch`.
 */
import { steamAppId, ratingKey } from './steam-ratings.js';

/** { [appid]: { at, percent, count, desc: [..], tags: [..] } | { at, none: true } }. Espace de la veille. */
export const KEY_FACTS = 'veille:fiches-steam';

const DAY_MS = 24 * 3600 * 1000;

/** Une fiche bouge lentement : une lecture toutes les deux semaines. */
export const FRESH_MS = 14 * DAY_MS;
/** Un jeu que Steam ne rend pas : on redemande dans trois jours, il peut y arriver. */
export const NONE_MS = 3 * DAY_MS;
/** Au-dela, les plus anciennes sortent. */
export const MAX_ENTRIES = 400;
/** Cinquante jeux par requete : la limite que Steam accepte (verifie avec taste.js). */
export const LOT = 50;
export const ITEMS_URL = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/';

export function factsUrl(appids, country = 'FR') {
  const input = {
    ids: appids.map((appid) => ({ appid: Number(appid) })),
    context: { language: 'english', country_code: /^[A-Z]{2}$/.test(country) ? country : 'FR' },
    data_request: { include_tag_count: 20, include_reviews: true },
  };
  return `${ITEMS_URL}?input_json=${encodeURIComponent(JSON.stringify(input))}`;
}

const ints = (list) => (Array.isArray(list) ? list.filter((n) => Number.isInteger(n) && n >= 0) : []);

/** La fiche compacte d'un element de la reponse de Steam, ou null si l'element n'est pas un jeu lu. */
export function readItem(item, now) {
  if (!item || typeof item !== 'object') return null;
  const appid = String(item.id ?? item.appid ?? '');
  if (!/^\d+$/.test(appid) || appid === '0') return null;
  if (item.success !== 1) return { appid, entry: { none: true, at: now } };
  /* Les avis sont dans `reviews.summary_filtered` (toutes langues, hors vagues d'avis hors-sujet) : mesure du 2026-12-18. */
  const rv = item.reviews && typeof item.reviews === 'object' ? item.reviews : null;
  const r = rv && rv.summary_filtered && typeof rv.summary_filtered === 'object' ? rv.summary_filtered : rv;
  const percent = r && Number.isFinite(r.percent_positive) && r.percent_positive >= 0 && r.percent_positive <= 100
    ? Math.round(r.percent_positive) : null;
  const count = r && Number.isFinite(r.review_count) && r.review_count >= 0 ? Math.floor(r.review_count) : 0;
  const tags = ints(item.tagids).length ? ints(item.tagids) : ints((Array.isArray(item.tags) ? item.tags : []).map((x) => x && x.tagid));
  return {
    appid,
    entry: { at: now, percent, count, desc: ints(item.content_descriptorids), tags: tags.slice(0, 20) },
  };
}

/** Les fiches d'une reponse GetItems : [[appid, entree], ...]. Une reponse illisible ne rend rien. */
export function readFacts(json, now) {
  const items = json && json.response && Array.isArray(json.response.store_items) ? json.response.store_items : null;
  if (!items) return [];
  return items.map((i) => readItem(i, now)).filter(Boolean).map((r) => [r.appid, r.entry]);
}

/** L'appid d'une offre : le sien, ou celui que la recherche de sa note a trouve. */
export function appIdOf(offer, ratings) {
  const own = steamAppId(offer);
  if (own) return own;
  const k = ratingKey(offer);
  const r = k && ratings ? ratings[k] : null;
  return r && !r.none && /^\d+$/.test(String(r.appid || '')) ? String(r.appid) : null;
}

/** La fiche connue d'une offre, ou null (jeu inconnu de Steam, ou pas encore lu). */
export function factsFor(facts, offer, ratings) {
  const appid = appIdOf(offer, ratings);
  const e = appid && facts ? facts[appid] : null;
  return e && !e.none ? e : null;
}

/** La fonction que `judge` attend : une offre, sa fiche ou null. */
export function lookup(facts, ratings) {
  return (offer) => factsFor(facts, offer, ratings);
}

/** Faut-il (re)lire la fiche de cet appid ? */
export function needsFacts(facts, appid, now) {
  const e = facts ? facts[appid] : null;
  if (!e || typeof e.at !== 'number') return true;
  return now - e.at >= (e.none ? NONE_MS : FRESH_MS);
}

/** Range des fiches, et garde les MAX_ENTRIES plus recentes. */
export function storeFacts(facts, entries) {
  const out = { ...(facts && typeof facts === 'object' ? facts : {}) };
  for (const [k, v] of entries) if (k && v) out[k] = v;
  const cles = Object.keys(out);
  if (cles.length > MAX_ENTRIES) {
    cles.sort((a, b) => (out[b].at || 0) - (out[a].at || 0));
    for (const k of cles.slice(MAX_ENTRIES)) delete out[k];
  }
  return out;
}

/**
 * Lit les fiches manquantes ou vieillies de ces offres, cinquante au plus, en UNE requete. Ne jette
 * jamais : une reponse absente ou illisible ne change rien (on reessaiera au prochain passage), et
 * une offre dont l'appid reste inconnu n'a pas de fiche -- donc aucune regle ne la touche.
 */
export async function refreshFacts(facts, offers, ratings, {
  fetch: fetchImpl = fetch, now = Date.now(), country = 'FR', timeoutMs = 8000,
} = {}) {
  const vus = new Set();
  const aLire = [];
  for (const o of offers || []) {
    const appid = appIdOf(o, ratings);
    if (!appid || vus.has(appid) || !needsFacts(facts, appid, now)) continue;
    vus.add(appid);
    aLire.push(appid);
  }
  const lot = aLire.slice(0, LOT);
  if (!lot.length) return { facts: facts || {}, asked: 0, got: 0 };

  const arret = typeof AbortController === 'function' ? new AbortController() : null;
  const minuterie = arret ? setTimeout(() => arret.abort(), timeoutMs) : null;
  try {
    const r = await fetchImpl(factsUrl(lot, country), {
      credentials: 'omit', headers: { Accept: 'application/json' }, signal: arret ? arret.signal : undefined,
    });
    if (!r || !r.ok) return { facts: facts || {}, asked: lot.length, got: 0 };
    const lues = readFacts(await r.json(), now).filter(([appid]) => lot.includes(appid));
    return { facts: storeFacts(facts, lues), asked: lot.length, got: lues.length };
  } catch {
    return { facts: facts || {}, asked: lot.length, got: 0 };
  } finally {
    if (minuterie) clearTimeout(minuterie);
  }
}
