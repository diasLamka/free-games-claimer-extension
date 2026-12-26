/* « On joue a quoi ensemble ? » (2.145.0) : une liste des jeux A PLUSIEURS, en texte, qu'un ami colle chez lui. Des titres et
 * rien d'autre, aucun serveur ; le meme format que l'appli (data/Together.kt). Module pur. */
import { normaliseTitle } from './offer.js';

export const PREFIX = 'FGC-JEUX1:';
const MAX = 500;

export function encodeList(titles) {
  const bytes = new TextEncoder().encode(JSON.stringify(titles.slice(0, MAX)));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return PREFIX + btoa(bin);
}

/** La liste cachee dans un message colle, ou null : le reste du message est ignore. */
export function decodeList(text) {
  const at = typeof text === 'string' ? text.indexOf(PREFIX) : -1;
  if (at < 0) return null;
  const code = text.slice(at + PREFIX.length).split(/\s/)[0].slice(0, 200000);
  try {
    const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0));
    const list = JSON.parse(new TextDecoder().decode(bytes));
    const titles = (Array.isArray(list) ? list : []).filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 120)).slice(0, MAX);
    return titles.length ? titles : null;
  } catch {
    return null;
  }
}

/** Les jeux a plusieurs d'une pile (voir watch/tonight.js : `apps[appid].coop`). */
export function coopTitles(pile, apps) {
  return [...new Set((pile || []).filter((c) => c.appid && apps[c.appid] && apps[c.appid].coop === true).map((c) => c.title))].sort();
}

/** En commun, et les jeux de l'ami offerts en ce moment que vous n'avez pas. */
export function compareLists(mine, theirs, offers, owned = new Set()) {
  const own = new Set(mine.map(normaliseTitle));
  const his = new Set(theirs.map(normaliseTitle));
  const common = [...new Set(theirs.filter((t) => own.has(normaliseTitle(t))))].sort();
  const freeNow = [...new Set((offers || [])
    .filter((o) => his.has(normaliseTitle(o.title)) && !own.has(normaliseTitle(o.title)) && !owned.has(normaliseTitle(o.title)) && o.alreadyOwned !== true)
    .map((o) => o.title))];
  return { common, freeNow };
}
