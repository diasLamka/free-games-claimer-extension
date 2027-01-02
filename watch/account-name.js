/* Sur quel compte ? (2.164.0)
 *
 * Le pseudo que la page du magasin montre (content/account-name.js), et celui du moment ou un jeu a ete pris. Deux cles a
 * part, et non un champ du registre : le registre voyage (relais, autres PC, sauvegardes), ces noms-la non.
 */
import { gameKey } from './claimed.js';

export const ACCOUNT_STORES = Object.freeze(['epic', 'gog', 'steam']);
export const accountKey = (store) => `veille:compte:${store}`;
export const ACCOUNT_KEYS = Object.freeze(ACCOUNT_STORES.map(accountKey));
export const KEY_TAKEN_ON = 'veille:comptes-prises';

/** Au-dela, le nom lu n'est plus forcement celui de la page ou le jeu a ete pris. */
export const FRESH_MS = 30 * 60 * 1000;
export const MAX_TAKEN = 600;

/** Un pseudo montrable, ou null : jamais une adresse. */
export function cleanName(raw) {
  const s = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  return s && s.length <= 40 && !s.includes('@') ? s : null;
}

/** Le pseudo connu d'un magasin, ou null. `all` : ce que le stockage rend. */
export function accountName(all, store) {
  const e = all && all[accountKey(store)];
  return e && typeof e === 'object' ? cleanName(e.name) : null;
}

/** Le pseudo du compte sur lequel CE jeu a ete pris par cet ordinateur, ou null. */
export function takenOn(map, store, title) {
  const e = map && map[gameKey(store, title)];
  return e && typeof e === 'object' ? cleanName(e.name) : null;
}

/**
 * Note le compte des jeux qui viennent d'entrer au registre. Une prise d'ici et de maintenant seulement : ni un jeu deja
 * a vous, ni une ligne ancienne rejouee, ni un nom lu il y a trop longtemps. Rend la table, ou null si rien ne change.
 */
export function noteTakenOn(map, touched, all, now) {
  const next = { ...(map && typeof map === 'object' ? map : {}) };
  let changed = false;
  for (const t of touched || []) {
    const e = t && t.entry;
    if (!e || !t.isNew || t.already || e.via || !e.title || !(now - e.ts < FRESH_MS)) continue;
    const seen = all && all[accountKey(e.store)];
    const name = accountName(all, e.store);
    if (!name || !(now - seen.at < FRESH_MS)) continue;
    next[gameKey(e.store, e.title)] = { name, ts: e.ts };
    changed = true;
  }
  if (!changed) return null;
  const rows = Object.entries(next);
  return rows.length <= MAX_TAKEN ? next
    : Object.fromEntries(rows.sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0)).slice(0, MAX_TAKEN));
}
