/* Les jaquettes de « Deja recupere » (2.81.0).
 *
 * La liste ne montrait une image que pour les jeux que le catalogue ou la
 * bibliotheque connaissaient encore -- deux sur huit, le jour ou on l'a
 * regardee. Les autres etaient une ligne de texte nue, et une liste de jeux
 * se reconnait a ses images bien avant ses titres.
 *
 * Quand ni l'un ni l'autre ne la connait, on la demande a la recherche du
 * magasin Steam, comme la note Steam (2.78.0) : `api/storesearch` rend pour
 * chaque application une petite image (`tiny_image`, 231 x 87), et on ne
 * garde que le resultat au titre normalise IDENTIQUE -- jamais une bande-son,
 * une demo ou une suite. Un jeu que Steam ne connait pas garde son initiale.
 *
 * Seuls les titres AFFICHES sont demandes, seize au plus par passage, une fois
 * pour toutes (un echec se redemande apres une semaine). Sans cookie.
 *
 * Module pur, sauf `fetchCover`, qui recoit son `fetch`.
 */
import { normaliseTitle } from './offer.js';
import { findSearchItem, searchUrl } from './steam-ratings.js';

/** { [titre normalise]: { image, appid, at } | { none: true, at, v } }. Espace de la veille. */
export const KEY_COVERS = 'veille:jaquettes';

const DAY_MS = 24 * 3600 * 1000;

/** Un jeu que Steam ne connaissait pas : on redemande une semaine plus tard. */
export const NONE_MS = 7 * DAY_MS;

/** La version de la recherche : un « introuvable » d'une version plus ancienne se redemande aussitot (2.153.6). */
export const SEARCH_V = 2;

/** Par demande du popup : ce que le tableau de bord affiche. */
export const PER_RUN = 16;

/** Au-dela, les plus anciennes sortent. */
export const MAX_ENTRIES = 2000;

/** Une image servie en https par Steam, Epic, GOG, Amazon ou GamerPower -- d'ou viennent nos jaquettes (2.153.3) : rien d'autre ne s'affiche. */
export function safeImage(u) {
  return typeof u === 'string'
    && /^https:\/\/([a-z0-9-]+\.)*(steamstatic\.com|akamaihd\.net|steampowered\.com|epicgames\.com|unrealengine\.com|gamerpower\.com|gog-statics\.com|gog\.com|media-amazon\.com|ssl-images-amazon\.com)\/[^\s"'<>]{1,400}$/i.test(u)
    ? u : null;
}

/* Les editions qui gardent la jaquette du jeu : mesure du 2026-09-26, Steam ne
   connait plus « The Witcher 3: Wild Hunt » que sous « ... - Complete
   Edition ». Pour une image, l'edition vaut le jeu ; pour la note Steam, non
   -- elle garde le titre exact. */
const EDITIONS = /^(complete|definitive|enhanced|game of the year|goty|deluxe|ultimate|anniversary|remastered|director s cut|pocket|master crafted|(the )?(\w+ ){0,3}official( video)? game)( edition)?$/;

/** Le resultat « <titre> - <edition> », quand le titre exact manque. */
export function findEditionItem(data, title) {
  const cible = normaliseTitle(title);
  if (!cible) return null;
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  return items.find((i) => {
    if (!i || (i.type && i.type !== 'app') || !/^\d+$/.test(String(i.id))) return false;
    const nom = normaliseTitle(i.name);
    return nom.startsWith(`${cible} `) && EDITIONS.test(nom.slice(cible.length + 1));
  }) || null;
}

/** La jaquette connue pour ce titre, ou null. */
export function coverFor(covers, title) {
  const k = normaliseTitle(title);
  const c = k && covers ? covers[k] : null;
  return c && !c.none ? safeImage(c.image) : null;
}

/**
 * Range les jaquettes recues d'un autre ordinateur : [[titre, adresse]]. Seulement celles qui manquent ici, et d'un hote connu.
 * Sans elles, un jeu pris la-bas n'avait ici que son initiale, et pour toujours si Steam ne le connait pas (2.153.3).
 */
export function mergeCovers(covers, items, now) {
  const out = { ...(covers && typeof covers === 'object' ? covers : {}) };
  let added = 0;
  for (const it of items) {
    if (!Array.isArray(it) || typeof it[0] !== 'string' || it[0].length > 140) continue;
    const k = normaliseTitle(it[0]);
    const image = safeImage(it[1]);
    if (!k || k === '__proto__' || !image || (out[k] && !out[k].none) || Object.keys(out).length >= MAX_ENTRIES) continue;
    out[k] = { image, at: now };
    added++;
  }
  return { covers: out, added };
}

/** Faut-il la demander ? Jamais demandee, ou introuvable il y a plus d'une semaine. */
export function needsCover(covers, title, now) {
  const k = normaliseTitle(title);
  if (!k) return false;
  const c = covers ? covers[k] : null;
  if (!c || typeof c.at !== 'number') return true;
  return Boolean(c.none) && (c.v !== SEARCH_V || now - c.at >= NONE_MS);
}

/**
 * Cherche la jaquette d'un titre. Rend l'entree a ranger, `{ none: true }` si
 * Steam ne connait pas ce jeu, ou null si Steam n'a pas repondu.
 */
export async function fetchCover(title, { fetch: fetchImpl = fetch, now = Date.now(), country = 'US', timeoutMs = 8000 } = {}) {
  const arret = typeof AbortController === 'function' ? new AbortController() : null;
  const minuterie = arret ? setTimeout(() => arret.abort(), timeoutMs) : null;
  try {
    /* Le titre tel quel, puis sans sa ponctuation (2.153.6) : « Werewolf: The Apocalypse – Earthblood™ » ne rend rien a la
       recherche de Steam, « werewolf the apocalypse earthblood » si. */
    let item = null;
    const sansSignes = normaliseTitle(title);
    for (const terme of sansSignes === String(title).trim().toLowerCase() ? [title] : [title, sansSignes]) {
      const r = await fetchImpl(searchUrl(terme, country), {
        credentials: 'omit', headers: { Accept: 'application/json' }, signal: arret ? arret.signal : undefined,
      });
      if (!r.ok) return null;
      const data = await r.json();
      item = findSearchItem(data, title) || findEditionItem(data, title);
      if (item) break;
    }
    const image = item ? safeImage(item.tiny_image) : null;
    return image ? { image, appid: String(item.id), at: now } : { none: true, at: now, v: SEARCH_V };
  } catch {
    return null;
  } finally {
    if (minuterie) clearTimeout(minuterie);
  }
}

/** L'image de la fiche Steam elle-meme, quand son numero est connu : aucun titre a deviner. */
async function fetchByAppid(appid, { fetch: fetchImpl, now, timeoutMs = 8000 }) {
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), timeoutMs);
  try {
    const r = await fetchImpl(`https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic`, {
      credentials: 'omit', headers: { Accept: 'application/json' }, signal: arret.signal,
    });
    if (!r.ok) return null;
    const fiche = (await r.json())?.[appid];
    const image = safeImage(fiche && fiche.data && fiche.data.header_image);
    return image ? { image, appid, at: now } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Ce que le registre doit apprendre (2.153.7) : `known`, les images que les magasins ont donnees -- gardees ici pour de bon,
 * le catalogue, lui, est purge -- ; `missing`, les titres sans image nulle part, avec leur numero Steam quand il est connu.
 */
export function coverPlan(covers, groups, now) {
  const known = [];
  const missing = [];
  const avec = new Set();
  const jeux = groups.flatMap((g) => Object.values(g && typeof g === 'object' ? g : {})).filter((e) => e && typeof e.title === 'string' && normaliseTitle(e.title));
  for (const e of jeux) {
    const image = safeImage(e.image);
    if (!image) continue;
    avec.add(normaliseTitle(e.title));
    known.push([e.title, image]);
  }
  for (const e of jeux) {
    const k = normaliseTitle(e.title);
    if (avec.has(k) || !needsCover(covers, e.title, now)) continue;
    avec.add(k);
    const m = /^https:\/\/store\.steampowered\.com\/app\/(\d+)/.exec(e.url || '');
    missing.push({ title: e.title, appid: m ? m[1] : null });
  }
  return { known, missing };
}

/**
 * Les jaquettes manquantes de ces titres, `limit` au plus, une apres l'autre.
 * Un titre, ou { title, appid }. Rend le registre suivant et ce qui a ete demande.
 */
export async function refreshCovers(covers, titles, { fetch: fetchImpl = fetch, now = Date.now(), country, limit = PER_RUN, timeoutMs } = {}) {
  const vus = new Set();
  const aFaire = [];
  for (const t of titles || []) {
    const title = typeof t === 'string' ? t : t && t.title;
    const k = normaliseTitle(title);
    if (!k || vus.has(k) || !needsCover(covers, title, now)) continue;
    vus.add(k);
    aFaire.push([k, String(title).slice(0, 120), typeof t === 'string' ? null : t.appid]);
  }
  const out = { ...(covers && typeof covers === 'object' ? covers : {}) };
  let got = 0;
  for (const [k, title, appid] of aFaire.slice(0, limit)) {
    const c = (appid && await fetchByAppid(appid, { fetch: fetchImpl, now, timeoutMs })) || await fetchCover(title, { fetch: fetchImpl, now, country, timeoutMs });
    if (c) { out[k] = c; got++; }
  }
  const cles = Object.keys(out);
  if (cles.length > MAX_ENTRIES) {
    // Les « introuvables » sortent d'abord : une image trouvee ne se perd pas.
    cles.sort((a, b) => Boolean(out[a].none) - Boolean(out[b].none) || (out[b].at || 0) - (out[a].at || 0));
    for (const k of cles.slice(MAX_ENTRIES)) delete out[k];
  }
  return { covers: out, asked: Math.min(aFaire.length, limit), got };
}
