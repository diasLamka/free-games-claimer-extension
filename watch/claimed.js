/**
 * « Deja recupere » (2.154.0) : chaque jeu a vous une seule fois, avec ce qu'on SAIT de sa date.
 *
 * La date avait quitte la liste en 2.60.0 : pour un jeu deja possede, c'etait le jour ou la page avait ete lue, pas celui
 * ou le jeu avait ete pris. On garde donc les deux faits separes :
 *   - PRIS : quelqu'un l'a recupere ce jour-la -- cet ordinateur (`by` null), le telephone ou un autre ordinateur ;
 *   - VU   : il etait deja a vous quand l'extension l'a croise. La date est celle du constat, et le texte le dit.
 */
import { ACQUIRED_STATUSES, claimsMade } from './tally.js';
import { normaliseTitle } from './offer.js';

export const HOW = Object.freeze({ TAKEN: 'taken', SEEN: 'seen' });

/** La cle d'un jeu chez un magasin, celle que cherche une carte d'offre. */
export const gameKey = (store, title) => `${store}|${normaliseTitle(title || '')}`;

/** Ce que les autres appareils disent avoir pris eux-memes : cle du jeu -> { by, ts }, la plus ancienne prise. */
function takenElsewhere(library) {
  const out = new Map();
  for (const e of Object.values(library || {})) {
    if (!e || !e.via || !e.ts || !e.title || e.already === true || !ACQUIRED_STATUSES.includes(e.status || 'claimed')) continue;
    const k = gameKey(e.store, e.title);
    const vu = out.get(k);
    if (!vu || e.ts < vu.ts) out.set(k, { by: e.via, ts: e.ts });
  }
  return out;
}

function fact(row, ailleurs) {
  if (!row.already) return { how: HOW.TAKEN, by: row.via, ts: row.ts };
  // Vu « deja a vous » ici, mais un autre appareil dit l'avoir pris : c'est lui qui a la vraie date.
  if (ailleurs) return { how: HOW.TAKEN, by: ailleurs.by, ts: ailleurs.ts };
  return { how: HOW.SEEN, by: null, ts: row.firstSeen };
}

/** Entre deux faits sur le meme jeu : une prise vaut mieux qu'un constat, puis le plus ancien. */
function better(a, b) {
  if (a.how !== b.how) return a.how === HOW.TAKEN ? a : b;
  return b.ts < a.ts ? b : a;
}

/** Les jeux a vous, le plus recent d'abord : { key, store, title, image, worth, how, by, ts }. */
export function claimedGames(histories, catalog, library) {
  const games = new Map();
  const ailleurs = takenElsewhere(library);
  for (const row of claimsMade(histories, catalog, { library })) {
    const nom = row.title ? normaliseTitle(row.title) : '';
    // Sans titre, rien ne dit que deux lignes sont le meme jeu.
    const k = nom ? `${row.store}|${nom}` : `${row.store}#${row.key}`;
    const f = fact(row, nom ? ailleurs.get(k) : null);
    const vu = games.get(k);
    const garde = vu ? better(vu, f) : f;
    games.set(k, {
      key: (vu && vu.key) || row.key,
      store: row.store,
      title: (vu && vu.title) || row.title,
      image: (vu && vu.image) || row.image || null,
      worth: (vu && vu.worth) || row.price || null,
      how: garde.how, by: garde.by, ts: garde.ts,
    });
  }
  return [...games.values()].sort((a, b) => b.ts - a.ts);
}

/** Les memes jeux, ranges par mois du calendrier local : [{ id: '2026-12', ts, games }], le mois le plus recent d'abord. */
export function byMonth(games) {
  const mois = new Map();
  for (const g of games) {
    const d = new Date(g.ts);
    const id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!mois.has(id)) mois.set(id, { id, ts: g.ts, games: [] });
    mois.get(id).games.push(g);
  }
  return [...mois.values()];
}

/** La phrase qui dit la date, sans jamais faire passer un constat pour une prise. */
export function claimedLine(game) {
  if (game.how === HOW.SEEN) return 'gotSeenOn';
  if (game.by === 'telephone') return 'gotByPhoneOn';
  return game.by ? 'gotByPcOn' : 'gotOn';
}
