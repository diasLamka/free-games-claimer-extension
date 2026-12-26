/* Le passeport du jeu (2.131.0) : tout ce que l'extension sait d'UN jeu, au meme endroit.
 *
 * Ce qu'elle sait vit dans des cles de stockage qui ne se parlent pas : l'issue figee de l'offre (Historique), le registre
 * des acquisitions, le carnet, la note Steam, ce qui est revenu, le backlog et la note de l'utilisateur. Chacune repond a une
 * question differente ; aucune ne repond a « que sait-on de CE jeu ? ». Ce module les recoupe pour une ligne de l'Historique
 * et rend une liste de FAITS.
 *
 * Il rend des faits, jamais des phrases : composer la phrase ici melangerait ce qu'on sait et comment on le dit, et la page
 * ne pourrait plus choisir la langue ni la forme. Un fait absent n'est pas rendu -- un passeport n'a pas de ligne « inconnu ».
 *
 * Module PUR : aucune API d'extension, aucune horloge implicite.
 */
import { OUTCOMES } from './outcomes.js';
import { libraryKey } from './library.js';
import { annotationKey, readAnnotation, STATUS } from './annotations.js';
import { ratingFor } from './steam-ratings.js';

/** Les genres de faits, dans l'ordre ou le passeport les montre. */
export const FACT = Object.freeze({
  OFFERED: 'offered',
  WORTH: 'worth',
  OUTCOME: 'outcome',
  VERDICT: 'verdict',
  LEDGER: 'ledger',
  RATING: 'rating',
  TIMES: 'times',
  BACKLOG: 'backlog',
  NOTE: 'note',
});

/* Les mots d'un verdict, ECRITS EN TOUTES LETTRES : le build retrouve les cles citees, pas celles qu'on fabrique. Le meme
   vocabulaire que le popup ; un verdict qui n'y figure pas est montre tel quel plutot que cache. */
export const VERDICT_KEYS = Object.freeze({
  claimed: 'verdictClaimed',
  redeemed: 'verdictRedeemed',
  already_redeemed: 'verdictAlreadyRedeemed',
  code_pending_gog: 'verdictCodePending',
  code_copied: 'verdictCodeCopied',
  code_missing: 'verdictCodeMissing',
  needs_link: 'verdictNeedsLink',
  needs_login: 'verdictNeedsLogin',
  challenge: 'verdictChallenge',
  needs_teaching: 'verdictTeach',
  owned: 'verdictOwned',
  gone: 'verdictGone',
  skipped: 'verdictSkipped',
  bad_url: 'verdictBadUrl',
  failed: 'verdictFailed',
  expired: 'verdictExpired',
  upcoming: 'verdictUpcoming',
  undetermined: 'verdictUndetermined',
  quota: 'verdictQuota',
  needs_base_game: 'verdictNeedsBase',
});

/* Les etats du backlog, de meme : etat -> cle. */
export const BACKLOG_KEYS = Object.freeze({
  [STATUS.TO_TRY]: 'backlogToTry',
  [STATUS.PLAYING]: 'backlogPlaying',
  [STATUS.DONE]: 'backlogDone',
  [STATUS.DROPPED]: 'backlogDropped',
  [STATUS.NOT_FOR_ME]: 'backlogNotForMe',
});

const num = (v) => (Number.isFinite(v) ? v : null);
const bare = (id) => String(id || '').replace(/^(slug|offer|code):/, '');

/** La ligne du carnet qui note ce jeu (pris, ou deja au compte), ou null. */
function ledgerEntryFor(ledger, store, id) {
  const entries = ledger && Array.isArray(ledger.entries) ? ledger.entries : [];
  const cible = bare(id);
  if (!store || !cible) return null;
  return entries.find((e) => e && e.store === store && e.id === cible) || null;
}

/**
 * Le passeport d'une ligne de l'Historique.
 *
 * `row` est l'issue figee (watch/outcomes.js). Les autres sources sont facultatives : une source absente ne produit
 * simplement pas son fait. `times` est le nombre de passages deja compte par l'appelant (watch/recurrence.js).
 */
export function buildPassport({
  row,
  library = {},
  ledger = null,
  ratings = {},
  annotations = {},
  times = 0,
} = {}) {
  if (!row || typeof row !== 'object') return { title: '', store: null, facts: [] };

  const facts = [];
  const store = row.store || null;
  const id = row.id || null;
  const owned = store && id ? (library || {})[libraryKey(store, id)] || null : null;

  const from = num(row.firstSeen);
  const to = num(row.end);
  if (from !== null || to !== null) facts.push({ kind: FACT.OFFERED, from, to });

  if (row.worth) {
    const source = owned && (owned.wsrc === 'store' || owned.wsrc === 'aggregator') ? owned.wsrc : null;
    facts.push({ kind: FACT.WORTH, worth: row.worth, source });
  }

  const outcome = row.outcome || OUTCOMES.UNKNOWN;
  /* Le jour de la prise, c'est celui du registre : il date la reussite, alors que `ts` de l'issue date le moment ou la
     veille a FIGE la ligne, parfois bien plus tard. Un jeu rate n'a que la date du figement, qui n'est pas celle d'un fait. */
  facts.push({
    kind: FACT.OUTCOME,
    outcome,
    ts: outcome === OUTCOMES.TAKEN ? (num(owned && owned.ts) ?? num(row.ts)) : null,
  });

  if (row.verdict) facts.push({ kind: FACT.VERDICT, verdict: row.verdict, known: Object.hasOwn(VERDICT_KEYS, row.verdict) });

  const entry = outcome === OUTCOMES.TAKEN ? ledgerEntryFor(ledger, store, id) : null;
  if (entry) facts.push({ kind: FACT.LEDGER, n: entry.n, hash: String(entry.hash || '').slice(0, 8) });

  const rating = row.title ? ratingFor(ratings, { title: row.title, store, storeId: id, url: row.url }) : null;
  if (rating) facts.push({ kind: FACT.RATING, rating });

  if (Number.isInteger(times) && times > 1) facts.push({ kind: FACT.TIMES, count: times });

  if (store && id) {
    const mine = readAnnotation(annotations, annotationKey(store, bare(id)));
    if (mine.status !== STATUS.NONE) facts.push({ kind: FACT.BACKLOG, status: mine.status });
    if (mine.note) facts.push({ kind: FACT.NOTE, note: mine.note });
  }

  return { title: row.title || '', store, facts };
}
