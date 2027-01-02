/* Popup: the product's face.
 *
 * It reads the same storage the content script writes and IMPORTS the watch
 * modules instead of copying their rules, so a worth threshold or a drop reason
 * cannot drift between what the interface shows and what the service worker
 * does.
 *
 * Two divisions of labour worth knowing before editing:
 *
 *   - The CATALOGUE HAS ONE WRITER, the service worker. Anything here that
 *     would change an offer goes through a message, never a direct write. What
 *     the popup owns outright: pending codes, filters, settings, and its own
 *     presentation preferences.
 *
 *   - TEXT COMES FROM _locales, never from a literal in this file. `t('key')`
 *     everywhere; the build refuses a key that does not exist in both locales,
 *     which is the only way a missing translation shows up before shipping.
 */
import { t, translateDocument, setLocale, intlLocale, currentLocale } from '../lib/i18n.js';
import { STORE_LABELS, STORES, normaliseTitle, displayTitle as plainTitle, mysteryNumber, sizedImage } from '../watch/offer.js';
import {
  preview, judge, REASONS, readWorth, isExtraContent, baseGameMissing, TAG_PRESETS,
} from '../watch/filters.js';
import { KEY_FACTS, lookup as factsLookup } from '../watch/steam-facts.js';
import { KEY_RATES, toBase, baseOf } from '../watch/rates.js';
import { money, moneyInBase, worthLabel as worthLabelIn } from '../lib/money.js';
import { KEY_COUNTRY, KEY_LANG, COUNTRIES, currencyFor, normaliseCountry, normaliseLang } from '../watch/locale.js';
import { installLinkLocalizer } from '../watch/localizer.js';
import { claimsMade, tally, mainStore, exportFileName, alreadyYours } from '../watch/tally.js';
import { band24h, isTrustworthy } from '../watch/schedule/prediction.js';
import { claimableStoresFor } from '../watch/sources/index.js';
import { INDIEGALA_HOST } from '../watch/indiegala.js';
import { DEFAULT_SETTINGS, normaliseSettings } from '../watch/storage.js';
import { SUPPORT_URL } from '../lib/support.js';

import { ACCOUNT_KEYS, KEY_TAKEN_ON, accountName, takenOn } from '../watch/account-name.js';
import { HOW, byMonth, claimedGames, claimedLine, gameKey } from '../watch/claimed.js';
import { ACQUIRED, KEY_LIBRARY, ownedTitles, ownedKeys } from '../watch/library.js';
import { KEY_COLLECTION, offerStoreKeys, ownedStoreKeys } from '../watch/collection.js';
import { readPage, scanGames, classify, knownTitles } from '../watch/page-scan.js';
import { factLines } from '../watch/lookup.js';
import { KEY_OUTCOMES } from '../watch/outcomes.js';
import { KEY_STEAM_DLC, pendingFreeDlc } from '../watch/steam-dlc.js';
import { KEY_ODDS, KEY_GIVERS, LEVELS as ODDS, rankWishes, wishTargets } from '../watch/odds.js';
import { KEY_PRICES, KEY_ITAD, cleanKey, sourceLabel } from '../watch/prices.js';
import { recurrenceIndex, secondChance } from '../watch/recurrence.js';
import { KEY_TONIGHT, TIMES, PICK_KEEP_MS, buildPile, pickTonight, playLinks, keptPick, tonightImage } from '../watch/tonight.js';
import { KEY_PLAYTIME } from '../watch/playtime.js';
import { KEY_ANNOTATIONS, STATUS as BACKLOG, setStatus } from '../watch/annotations.js';
import { yearRecap, yearsOf, yearFileName } from '../watch/year.js';
import { drawYearCard, loadFonts, cardBlob } from '../lib/year-card.js';
import { sumWorths } from '../lib/money.js';
import { buildCalendar, calendarFileName, codeEvents, endingEvents, upcomingEvents } from '../watch/calendar.js';
import { KEY_CANARY, alerts as canaryAlerts } from '../watch/canary.js';
import { KEY_INCIDENTS, KINDS as INCIDENT_KINDS, openIncidents } from '../watch/incidents.js';
import { KEY_WISHLIST, KEY_STEAM_WISHLIST, KEY_GOG_WISHLIST, WISH_ORIGIN, wishOrigin } from '../watch/wishlist.js';
import { DECK } from '../watch/deck.js';
import { CODE_STATUS, REDEEM_URLS, addCodes, codeStatus, deadlineDay, parseCodes, redeemUrlFor } from '../watch/codes.js';
import { OPTIONAL, asksDataConsent, declaresOptional, declaresOptionalOrigin, describeBackground, withSecretConsent } from '../watch/permissions.js';
import {
  KEY_PHONE, KEY_PHONE_STATE, SERVICES, newTopicUrl, originPattern, readPhone, serviceUrl, topicUrl,
} from '../watch/phone.js';
import {
  KEY_HOME, KEY_HOME_STATE, homeUrl, originPattern as homeOriginPattern, readHome,
} from '../watch/homeassistant.js';
import { KEY_SEASONS, readSeasons, seasonStatus } from '../watch/schedule/seasons.js';
import { KEY_HOTTE, readHotte, shelve, setGiven, takeOut, qrText, ownedForCodes, duplicateCodes } from '../watch/hotte.js';
import { assessPage, officialDomains, shieldLines, LEVELS as SHIELD_LEVELS, BRANDS as SHIELD_BRANDS, SHIELD_SCRIPT_ID, SHIELD_ORIGINS } from '../watch/shield.js';
import { KEY_LATEST, newerPublished, updateMessage } from '../watch/self-update.js';
import { KEY_NEWS, NEWS_FILE, NEWS_URL, newsPending, newsText, readNews } from '../watch/news.js';
import { KEY_ROLL, ROLL_STALE_MS, readRoll, rollView } from '../watch/roll-call.js';
import { paintRoll } from './appel.js';
import { coopTitles, compareLists, decodeList, encodeList } from '../watch/together.js';
import { DASHBOARD_PAGE, isDashboard } from '../lib/dashboard.js';
import { ALL, byStore, storeChips } from '../lib/store-chips.js';
import { fillStore } from '../lib/store-logos.js';
import { barHeight, labelledMonths, monthlySeries, worthDrawing } from '../lib/month-chart.js';
import { DRY, DRY_ERRORS, KEY_DRY_RUN, recognised, storesToTest } from '../watch/dry-run.js';
import { welcome, welcomeFlags, STEPS as WELCOME_STEPS } from '../watch/welcome.js';
import { announcedWindows } from '../watch/recap.js';
import { KEY_WEEKENDS, openWeekends } from '../watch/steam-weekends.js';
import { KEY_RATINGS, percent, ratingFor, scoreLabel, steamAppId, tone } from '../watch/steam-ratings.js';
import { KEY_BOT, botBlocked, readBotState } from '../watch/bot.js';
import { KEY_LEDGER, exportLedger, readExport, readLedger, shortHead, verifyLedger } from '../watch/ledger.js';
import { KEY_LIBWATCH, readWatchState } from '../watch/library-watch.js';
import { KEY_CHECKS, certify, checkAppId, collectionFacts, gradeTone, verdictFor, verdictTitle } from '../watch/bargain.js';
import { KEY_TASTE, readTasteState, tasteFor, tasteNames } from '../watch/taste.js';
import { composeShareList } from '../watch/share-list.js';
import { KEY_COVERS, coverFor, needsCover } from '../watch/covers.js';
import { onVacation, readVacation } from '../watch/notify-policy.js';
import { VACATION_CHOICES, planVacation } from '../watch/vacation.js';
import { HISTORY_KEYS as HISTORY_BACKUP_KEYS, MAX_BACKUP_BYTES } from '../watch/full-backup.js';
import {
  EXPORT_KEYS, KEY_AUTO_BACKUP, PERMISSION as AUTO_BACKUP_PERMISSION, describeAutoBackup, exportFromStorage,
} from '../watch/auto-backup.js';
import { KEY_TAUGHT, SURFACES, wouldAccept } from '../watch/teaching.js';
import { KEY_SYNC_CODES } from '../watch/backup.js';
import {
  KEY_RELAY, DEFAULT_SERVER as RELAY_SERVER, readRelay, newSecret, newDeviceId, pairingCode, relayContext, maybeAlive, shareSync, parsePairingCode,
} from '../watch/relay.js';
import { ACCOUNT_STORES, KEY_SYNC, readSync } from '../watch/pc-sync.js';
import { askFolder, folderAllowed, folderRound, forgetFolder, loadFolder, saveFolder } from '../watch/sync-folder.js';
import qrcodegen from './vendor/qrcodegen.js';
import { GUARD_SITES, guardScriptId } from '../watch/owned-guard.js';
import { readLibraryMirror } from '../watch/library-sync.js';
import { failingSources, reasonText } from '../watch/sentinel.js';
import { buildReport, issueUrl } from '../watch/failure-report.js';
import { calm, flipChanged, playStamp, wonCards } from './tampon.js';
import { KEY_REFERENCES, diffLines, explainFailure, readReferences } from '../watch/failure-diff.js';
import {
  KEY_SESSIONS, SESSION, PROBED_STORES, LOGIN_URLS, readSession, summarise, isStale,
} from '../watch/session.js';

/* Le titre tel que le popup le montre. Le jeu mystere d'Epic arrive avec un
   titre de marketing en anglais (« Mystery Game 3 - Holiday Sale 2026 ») : on
   le dit dans la langue choisie, et plus court, pour qu'il tienne sur la ligne. */
const displayTitle = (title) => plainTitle(title, (n) => t('mysteryGame', n));

const api = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;
/* Les liens vers les magasins s'ouvrent dans la langue du reglage (watch/localize.js). */
const localizeLink = installLinkLocalizer(api, document);

/* ------------------------------------------------------- le tableau de bord */

/* Ce popup s'ouvre aussi en grand, dans un onglet (2.58.0) : voir
   lib/dashboard.js. Le marqueur est pose avant tout rendu, pour que la page
   ne se dessine jamais d'abord a 328 px. */
const EN_ONGLET = isDashboard(location.search, (() => {
  try { return api.extension && api.extension.getViews ? api.extension.getViews({ type: 'tab' }) : null; } catch { return null; }
})(), window);
if (EN_ONGLET) document.documentElement.dataset.vue = 'onglet';

/** Assez large pour poser les volets cote a cote (meme seuil que les styles). */
const LARGE = window.matchMedia('(min-width: 760px)');
const enColonnes = () => EN_ONGLET && LARGE.matches;

/* ------------------------------------------------------------------- stores */

/**
 * The four the product is actually about. Everything else is opt-in.
 *
 * `claim` says whether the extension claims there WITHOUT being asked. Steam
 * does not: its subscriber agreement forbids scripted interaction with its
 * services (4.C), with termination and no notice (4.D). It is detected, shown,
 * put one click away -- and claimed only if the user turns on `steamAutoClaim`
 * after reading the warning, in which case its row says so.
 */
const PRIMARY = [
  { id: STORES.EPIC, tag: 'EPIC', claim: true, mode: 'FGC_epic_auto_mode', history: 'FGC_history_Epic Games', url: 'https://store.epicgames.com/free-games' },
  { id: STORES.GOG, tag: 'GOG', claim: true, mode: null, history: 'FGC_history_GOG', url: 'https://www.gog.com/redeem' },
  { id: STORES.AMAZON, tag: 'LUNA', claim: true, mode: 'FGC_luna_auto_mode', history: 'FGC_history_Amazon Luna', url: 'https://luna.amazon.com/claims/home?filter=Game&g=s' },
  { id: STORES.STEAM, tag: 'STEAM', claim: false, mode: null, history: null, url: 'https://store.steampowered.com/search/?maxprice=free&specials=1' },
];

/**
 * Watched only if asked. None of these has a claim module, so checking one means
 * "show it and tell me", never "take it for me" -- and the label in the panel
 * says exactly that rather than implying more.
 */
const SECONDARY = [
  /* The weekly free MOBILE games (2.57.0). Claimed in the Epic app on the
     phone, never by the extension -- "watched and notified" is exactly it. */
  { id: STORES.EPIC_MOBILE, tag: 'EPIC MOBILE' },
  /* The free Fab assets (2.108.0): 3D models, plugins, Unreal and Unity assets.
     Detected and notified, never claimed -- the card opens the listing. Fab is
     not in the manifest hosts: its access is asked when the box is ticked. */
  { id: STORES.FAB, tag: 'FAB', host: 'https://www.fab.com/' + '*' },
  { id: STORES.MICROSOFT, tag: 'MS' },
  { id: STORES.UBISOFT, tag: 'UBI' },
  { id: STORES.EA, tag: 'EA' },
  { id: STORES.BLIZZARD, tag: 'BNET' },
  { id: STORES.INDIEGALA, tag: 'IG' },
  { id: STORES.FANATICAL, tag: 'FAN' },
  { id: STORES.HUMBLE, tag: 'HUMBLE' },
  { id: STORES.LEGACY, tag: 'LEGACY' },
];

const TAGS = Object.fromEntries([...PRIMARY, ...SECONDARY].map((s) => [s.id, s.tag]));
const DEFAULT_WATCHED = PRIMARY.map((s) => s.id);

const HISTORY_KEYS = {
  'Epic Games': 'FGC_history_Epic Games',
  GOG: 'FGC_history_GOG',
  'Amazon Luna': 'FGC_history_Amazon Luna',
  Steam: 'FGC_history_Steam',
  IndieGala: 'FGC_history_IndieGala',
};

/* Engine verdicts, and the technical reasons it sometimes files under `reason`.
   Without a translation the reason showed up verbatim IN PLACE OF the game's
   title -- "ALREADY_OWNED" as a name. These are statuses, not titles. */
const VERDICT_KEYS = {
  claimed: ['verdictClaimed', 'ok'],
  redeemed: ['verdictRedeemed', 'ok'],
  already_redeemed: ['verdictAlreadyRedeemed', 'wait'],
  code_pending_gog: ['verdictCodePending', 'wait'],
  code_copied: ['verdictCodeCopied', 'wait'],
  code_missing: ['verdictCodeMissing', 'wait'],
  needs_link: ['verdictNeedsLink', 'wait'],
  needs_login: ['verdictNeedsLogin', 'wait'],
  challenge: ['verdictChallenge', 'wait'],
  needs_teaching: ['verdictTeach', 'wait'],
  owned: ['verdictOwned', 'ok'],
  gone: ['verdictGone', 'wait'],
  skipped: ['verdictSkipped', 'wait'],
  bad_url: ['verdictBadUrl', 'ko'],
  failed: ['verdictFailed', 'ko'],
  expired: ['verdictExpired', 'wait'],
  upcoming: ['verdictUpcoming', 'wait'],
  undetermined: ['verdictUndetermined', 'wait'],
  quota: ['verdictQuota', 'wait'],
  needs_base_game: ['verdictNeedsBase', 'wait'],
};

/* Pourquoi une offre ne sera pas prise pour vous. Les motifs viennent de
   judge(), la meme fonction que la veille utilise : la puce ne peut donc pas
   dire quelque chose que le moteur contredirait. */
const DROP_KEYS = {
  [REASONS.STORE_UNSUPPORTED]: 'dropUnsupported',
  [REASONS.STORE_UNKNOWN]: 'dropUnknownStore',
  [REASONS.STORE_DISABLED]: 'dropDisabled',
  [REASONS.BELOW_THRESHOLD]: 'dropBelow',
  [REASONS.NO_WORTH]: 'dropNoWorth',
  [REASONS.NOTHING_TO_KEEP]: 'dropNothingToKeep',
  [REASONS.ALREADY_OWNED]: 'dropAlreadyOwned',
  [REASONS.EXTRA_CONTENT]: 'dropExtra',
  [REASONS.TITLE_EXCLUDED]: 'dropExcluded',
  [REASONS.NO_DESTINATION]: 'dropNoPage',
  [REASONS.NEEDS_BASE]: 'dropNeedsBase',
  [REASONS.LOW_SCORE]: 'dropLowScore',
  [REASONS.ADULT]: 'dropAdult',
  [REASONS.TAG_SKIPPED]: 'dropTag',
  [REASONS.AI_DECLARED]: 'dropAi',
};

const SOURCE_LABELS = { 'epic-api': 'Epic Games', 'epic-mobile': 'Epic Games (mobile)', fab: 'Fab (Epic)', gamerpower: 'GamerPower', gog: 'GOG', indiegala: 'IndieGala', steam: 'Steam' };

/* ------------------------------------------------------------------ storage */

const KEY_UI = 'veille:ui';
const KEY_SETTINGS = 'veille:reglages';
const KEY_FILTERS = 'veille:filtres';
const KEY_CATALOG = 'veille:offres';
const KEY_STATE = 'veille:etat';
const KEY_SOURCES = 'veille:sources';
const KEY_STATS = 'veille:stats';
const KEY_CODES = 'FGC_pending_codes';
/* Arret d'urgence. Espace FGC_* parce que le MOTEUR doit le lire de facon
   synchrone avant chaque clic, et il ne connait que cet espace. */
const KEY_STOP = 'FGC_kill_switch';

/* Ce que le moteur a vu et refuse, par surface. Ecrit par lui, lu ici.
   Declaree AVANT KEYS_READ : une const lue avant sa ligne est une erreur de
   chargement, et le popup entier restait vide depuis la 2.36.0. */
const KEY_SEEN = 'FGC_seen_labels';

/* Enumerated, not storage.local.get(null): the latter would also drag in the
   whole offer catalogue and the hourly histograms just to draw three toggles. */
const KEYS_READ = [
  KEY_CODES,
  KEY_HOTTE,
  'FGC_epic_auto_mode',
  'FGC_luna_auto_mode',
  'FGC_luna_claim_dlc',
  'FGC_auto_state',
  ...Object.values(HISTORY_KEYS),
  KEY_STATE, KEY_SOURCES, KEY_SETTINGS, KEY_CATALOG, KEY_FILTERS, KEY_STATS, KEY_UI, KEY_STOP, KEY_LIBRARY,
  KEY_RATES,
  KEY_CANARY,
  KEY_COUNTRY, KEY_LANG,
  KEY_SESSIONS,
  ...ACCOUNT_KEYS,
  KEY_TAKEN_ON,
  KEY_INCIDENTS,
  KEY_WISHLIST,
  KEY_STEAM_WISHLIST,
  KEY_GOG_WISHLIST,
  KEY_PHONE,
  KEY_PHONE_STATE,
  KEY_HOME,
  KEY_HOME_STATE,
  KEY_SEASONS,
  KEY_TAUGHT,
  KEY_SEEN,
  KEY_COLLECTION,
  KEY_DRY_RUN,
  KEY_WEEKENDS,
  KEY_AUTO_BACKUP,
  KEY_RATINGS,
  KEY_FACTS,
  KEY_CHECKS,
  KEY_BOT,
  KEY_LEDGER,
  KEY_LIBWATCH,
  KEY_COVERS,
  KEY_RELAY,
  KEY_SYNC,
  KEY_STEAM_DLC,
  KEY_ODDS,
  KEY_GIVERS,
  KEY_OUTCOMES,
  KEY_TONIGHT,
  KEY_PLAYTIME,
  KEY_ANNOTATIONS,
  KEY_REFERENCES,
  KEY_TASTE,
  KEY_PRICES, KEY_ITAD,
];

const readAll = () => api.storage.local.get(KEYS_READ);

const get = (all, key, fallback) => {
  const raw = all[key];
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try { return JSON.parse(raw); } catch { return fallback; }
};

const setValue = (key, value) => api.storage.local.set({ [key]: value });

/**
 * Du MAGASIN dont le canari se plaint, a la SURFACE dont le moteur lit les
 * libelles.
 *
 * Les deux ne coincident pas : le canari raisonne par magasin de destination,
 * le moteur par parcours. Une offre Luna destinee a GOG casse sur la page
 * Luna, donc c'est le libelle Luna qu'il faut apprendre.
 */
const TEACH_SURFACES = Object.freeze({
  amazon: SURFACES.LUNA,
  gog: SURFACES.GOG,
});

/** Presentation preferences. Never read by the service worker. */
const DEFAULT_UI = {
  theme: 'system',
  density: 'cosy',
  language: 'auto',
  sort: 'ending',
  hideOwned: false,
  pinned: [],
  dismissed: [],
  onboarded: false,
  syncSettings: false,
  /** Les plis de Jeux et de Codes qu'on a ouverts ou refermes (2.81.1) : { id: ouvert }. */
  foldsPopup: {},
  foldsTab: {},
  /** Les groupes d'echeance refermes dans la liste des jeux (2.125.0) : { today: true, week: true... }. */
  horizonsOff: {},
};

/* Behaviour the service worker reads too. Imported, never re-declared: a
   default that exists in two places drifts, and then the interface shows one
   thing while the worker applies another. */
const DEFAULT_BEHAVIOUR = DEFAULT_SETTINGS;

let ui = { ...DEFAULT_UI };

/* ------------------------------------------------------------- it's working */

/* Deferred reveal: a 50 ms read does not deserve a flicker, a ten-second check
   deserves to be announced. A counter, because two jobs can overlap and the
   first to finish must not switch off the second one's indicator. */
let workCount = 0;
let workTimer = null;

function showWorking(immediate) {
  workCount++;
  if (workCount > 1) return;
  const reveal = () => { document.getElementById('working').hidden = false; };
  if (immediate) reveal();
  else workTimer = setTimeout(reveal, 180);
}

function hideWorking() {
  workCount = Math.max(0, workCount - 1);
  if (workCount > 0) return;
  clearTimeout(workTimer);
  workTimer = null;
  document.getElementById('working').hidden = true;
}

async function withWorking(job, { immediate = false } = {}) {
  showWorking(immediate);
  try { return await job(); } finally { hideWorking(); }
}

/* L'appel des magasins (2.142.0) : montre tant qu'un cycle interroge, puis le compte, le temps de le lire. Il dit plus que la
   bande de travail, et prend sa place. Un cycle parti sans le popup s'y voit aussi : c'est le meme. */
let rollTimer = null;
const ROLL_READ_MS = 1600;

async function showRoll() {
  const host = document.getElementById('roll');
  const view = rollView(await readRoll(api), Date.now());
  clearTimeout(rollTimer);
  // L'appel prend la place de la bande de travail et de la ligne d'etat : la page ne grandit presque pas.
  const replace = (on) => { for (const id of ['working', 'status']) document.getElementById(id).classList.toggle('replaced', on); };
  const hide = () => { host.hidden = true; replace(false); };
  if (!view || (!view.active && host.hidden)) { hide(); return; }
  document.getElementById('roll-say').textContent = view.active ? t('rollAsking') : t('rollAnswered', String(view.ok), String(view.total));
  document.getElementById('roll-count').textContent = `${view.said}/${view.total}`;
  paintRoll(document.getElementById('roll-cells'), view, { t });
  host.hidden = false;
  replace(true);
  rollTimer = view.active ? setTimeout(showRoll, ROLL_STALE_MS + 1000) : setTimeout(hide, ROLL_READ_MS);
}

/* ------------------------------------------------------------------ formats */

const DAY_MS = 86400000;

/* "12 min", "3 h 20", "2 j 4 h" -- never seconds: nobody reopens a popup for
   them. The units go through the tables like every other piece of text: the
   day used to be a hardcoded "d", so a French reader was told "2 d 4 h" in an
   interface that was French everywhere else. */
function readableDelay(ms) {
  const abs = Math.max(0, ms);
  const d = Math.floor(abs / DAY_MS);
  const h = Math.floor((abs % DAY_MS) / 3600000);
  const m = Math.floor((abs % 3600000) / 60000);
  if (d) return t('durationDaysHours', String(d), String(h));
  if (h) return t('durationHoursMinutes', String(h), String(m).padStart(2, '0'));
  return t('durationMinutes', String(m));
}

function since(instant, now = Date.now()) {
  if (typeof instant !== 'number') return null;
  const d = now - instant;
  // « il y a 0 min » se lisait partout juste apres un geste.
  if (d >= 0 && d < 60000) return t('justNow');
  return d >= 0 ? t('ago', readableDelay(d)) : t('inFuture', readableDelay(-d));
}

/* Ce que le differentiel d'echec dit sous une ligne de « Ce qui vous attend » : [classe, texte]. Rien tant qu'il n'y a rien
   a comparer, et jamais plus de quelques lignes -- le rapport complet, lui, est dans « Copier le rapport ». */
function diffRows(diff, reference) {
  if (!diff || diff.state === 'none' || !reference) return [];
  const rows = [['head', t('diffHead', since(reference.at))]];
  if (diff.state === 'recovered') rows.push(['same', t('diffRecovered')]);
  else if (diff.state === 'same') rows.push(['same', t('diffSame')]);
  else {
    for (const c of diff.changes.slice(0, 3)) {
      if (c.kind === 'where') rows.push(['chg', t('diffWhere', c.before, c.after)]);
      else if (c.kind === 'title') rows.push(['chg', t('diffTitle', c.before, c.after)]);
      else if (c.kind === 'gone') rows.push(['chg', t('diffGone', c.text)]);
      else if (c.kind === 'new') rows.push(['chg', t('diffNew', c.text)]);
    }
  }
  return rows;
}

function shortDateTime(ms) {
  const d = new Date(ms);
  const loc = intlLocale();
  return `${d.toLocaleDateString(loc, { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}`;
}

function openTab(url) {
  api.tabs.create({ url: localizeLink(url), active: true });
  // Le tableau de bord, lui, reste : on y revient, on ne le traverse pas.
  if (!EN_ONGLET) window.close();
}

/** "together-after-dark" -> "Together After Dark" */
function prettySlug(slug) {
  return String(slug || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

/* Deadline text on a pending code. The engine stores it as the store printed
   it, in words, so it is parsed rather than assumed to be a timestamp. */
function daysUntil(deadline) {
  const d = deadlineDay(deadline);
  if (!d) return null;
  return Math.ceil((new Date(d.year, d.month, d.day) - Date.now()) / DAY_MS);
}

/* --------------------------------------------------------------- the ring */

/**
 * How much of the offer's window is left, as a percentage.
 *
 * The first attempt measured runway against a fixed two-week horizon, on the
 * argument that it needed no second rule. Rendered, it was useless: a 39-minute
 * offer and a nine-hour offer both landed on the 3% floor, so the ring said the
 * same thing about the two cards that differed most. One rule that says nothing
 * is worse than two rules that say something.
 *
 * Share of the window uses the whole range and empties towards the deadline
 * whatever the window was. Urgency is carried by the chip's colour and digits;
 * the ring carries how far through the window we are.
 */
const NOMINAL_WINDOW_MS = 7 * DAY_MS;

function ringShare(offer, now) {
  const total = typeof offer.start === 'number' && offer.end > offer.start
    ? offer.end - offer.start
    // No start: the aggregator often omits it. A week is what a store promotion
    // usually runs for, so the ring still degrades sensibly.
    : NOMINAL_WINDOW_MS;
  // Never quite zero: an empty ring is indistinguishable from a missing one.
  return Math.max(3, Math.min(100, ((offer.end - now) / total) * 100));
}

/** calm / warm / hot: the colour IS the message. */
function tier(remaining) {
  if (remaining < 3600000) return 'hot final';
  if (remaining < DAY_MS) return 'hot';
  if (remaining < 3 * DAY_MS) return 'warm';
  return 'calm';
}

/* ---------------------------------------------------------------- elements */

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

/* ------------------------------------------------------------------- plis */

/* Un pli ferme ne doit rien avaler d'important.
 *
 * Replier Magasins et Veille a un cout precis : ce sont les deux seuls
 * endroits ou l'extension crie -- le canari qui signale un selecteur mort,
 * la source mise en repli, la session perdue. Un chevron par-dessus, et
 * l'alerte n'existe plus.
 *
 * D'ou deux regles, et la seconde compte autant que la premiere.
 *
 *   `foldSay`  garde la ligne de verdict VISIBLE sur le pli ferme. On lit
 *              « 4 suivis » ou « autonome » sans rien ouvrir.
 *   `foldOpen` ouvre le pli quand il a une alerte a montrer -- UNE FOIS par
 *              ouverture du popup. `render()` retourne apres chaque clic ;
 *              sans ce souvenir, un pli que l'utilisateur vient de refermer
 *              se rouvrirait sous ses doigts, et l'interface discuterait avec
 *              lui. Il a ferme, c'est une reponse. */
const PLIS_OUVERTS = new Set();

function foldSay(id, texte) {
  const n = document.getElementById(`${id}-say`);
  if (n) n.textContent = texte || '';
}

/* Les plis de Jeux et de Codes (2.81.1) : tous repliables, et retenus.
 *
 * Depuis la 2.88.0, le POPUP les ouvre tous fermes -- les titres et leurs
 * comptes tiennent sur un ecran, on deplie ce qu'on veut voir -- et le
 * TABLEAU DE BORD tous ouverts, sauf « Deja recupere » : il a la place.
 * Chaque vue retient ses plis a part (`ui.foldsPopup`, `ui.foldsTab`) ; le
 * souvenir d'avant (`ui.folds`, commun aux deux) est laisse de cote, pour
 * que le popup reparte replie. Relu UNE fois, a la premiere lecture des
 * preferences : un rendu suivant ne rouvre pas sous les doigts ce qu'on vient
 * de fermer. Le compte de chaque section reste dans son titre. */
const REMEMBERED_FOLDS = Object.freeze(['fold-waiting', 'fold-free', 'fold-weekends', 'fold-tonight', 'fold-dlc', 'fold-nobase', 'fold-wishes', 'fold-upcoming', 'fold-claimed', 'fold-codes']);
const FOLDS_KEY = EN_ONGLET ? 'foldsTab' : 'foldsPopup';

function applyFolds() {
  const memo = (ui && ui[FOLDS_KEY]) || {};
  for (const id of REMEMBERED_FOLDS) {
    const pli = document.getElementById(id);
    if (!pli || pli.dataset.init) continue;
    pli.dataset.init = '1';
    // Les jeux a prendre sont ouverts d'entree (2.144.0) : c'est ce qu'on vient voir. Un repli choisi reste retenu.
    pli.open = typeof memo[id] === 'boolean' ? memo[id] : id === 'fold-free' || (EN_ONGLET && id !== 'fold-claimed' && id !== 'fold-nobase');
  }
}

/* « Tout replier / Tout deplier » (2.125.0) : un bouton par volet, en tete, qui agit sur les sections VISIBLES du volet. Il dit ce
   qu'il fera : « Tout replier » tant qu'une section est ouverte, « Tout deplier » quand toutes sont fermees. Les plis retenus
   (REMEMBERED_FOLDS) le restent : le meme `toggle` que pour un geste a la main. */
const FOLD_PANES = ['pane-games', 'pane-codes', 'pane-settings'];
// Dans la popup, la barre ne sert qu'aux Reglages : sur Jeux et Codes elle repoussait le contenu (2.151.0).
const foldsBarWanted = (id) => EN_ONGLET || id === 'pane-settings';

function visibleFolds(pane) {
  // Une section masquee (rien a montrer) ne compte pas ; le volet, lui, est masque quand son onglet n'est pas choisi.
  return [...pane.querySelectorAll('details.fold')].filter((f) => { const sec = f.closest('section'); return !(sec && sec.hidden); });
}

function updateFoldsBars() {
  for (const id of FOLD_PANES) {
    const pane = document.getElementById(id);
    if (!pane || !foldsBarWanted(id)) continue;
    let bar = pane.querySelector(':scope > .folds-bar');
    if (!bar) {
      bar = el('div', 'folds-bar');
      const bouton = el('button', 'btn-sm');
      bouton.type = 'button';
      bouton.addEventListener('click', () => {
        const plis = visibleFolds(pane);
        const ouvrir = !plis.some((f) => f.open);
        for (const f of plis) f.open = ouvrir;
      });
      bar.append(bouton);
      pane.insertBefore(bar, pane.querySelector(':scope > section'));
      // `toggle` ne remonte pas : on l'ecoute a la descente.
      pane.addEventListener('toggle', updateFoldsBars, true);
    }
    const plis = visibleFolds(pane);
    bar.hidden = plis.length < 2;
    bar.firstChild.textContent = t(plis.some((f) => f.open) ? 'foldsCollapseAll' : 'foldsExpandAll');
  }
}

function foldOpen(id, alerte) {
  if (!alerte || PLIS_OUVERTS.has(id)) return;
  const pli = document.getElementById(id);
  if (!pli) return;
  PLIS_OUVERTS.add(id);
  pli.open = true;
  // Une alerte rangee dans « Avance » doit se voir.
  const groupe = pli.closest('details.advanced');
  if (groupe) groupe.open = true;
}

function storeTag(store) {
  const nom = STORE_LABELS[store] || store;
  const n = fillStore(el('span', `store-tag ${store}`), store, nom, TAGS[store] || nom.toUpperCase());
  n.title = nom;
  return n;
}

/* Thumbnails come from the stores' CDNs: no referrer, and a letter tile if the
   request fails. A broken image icon in a list of games reads as a bug. */
function artwork(offer, secours = null) {
  const box = el('div', 'art');
  if (offer.image) {
    const img = el('img');
    /* L'image d'Epic a la taille de la vignette (2.126.0), l'original si elle echoue, l'initiale ensuite. */
    img.src = sizedImage(offer.image, 480);
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    let original = img.src === offer.image;
    img.addEventListener('error', () => {
      if (!original) { original = true; img.src = offer.image; return; }
      if (secours && img.src !== secours) { const s = secours; secours = null; img.src = s; return; }
      img.replaceWith(letterTile(offer));
    });
    box.append(img);
    fillAround(box, img);
  } else {
    box.append(letterTile(offer));
  }
  return box;
}

/* La meme image, agrandie et floue, derriere l'image entiere (2.155.0) : le cadre est plein sans que rien soit coupe.
   Posee une fois l'image chargee : elle sort du cache, et une image morte n'en a pas. */
function fillAround(box, img) {
  img.addEventListener('load', () => {
    let fond = box.querySelector('.fond');
    if (!fond) {
      fond = el('img', 'fond');
      fond.alt = '';
      fond.referrerPolicy = 'no-referrer';
      box.prepend(fond);
    }
    fond.src = img.src;
  });
}

function letterTile(offer) {
  // Le titre entier, pas une initiale (2.153.7) : sans image nulle part, la carte dit quand meme quel jeu c'est.
  return el('div', 'letter', displayTitle(offer.title) || '?');
}

function thumb(src, largeur = 160) {
  const img = el('img', 'mini');
  img.src = sizedImage(src, largeur);
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  let original = img.src === src;
  img.addEventListener('error', () => {
    if (!original) { original = true; img.src = src; return; }
    img.remove();
  });
  return img;
}

/* -------------------------------------------------------------------- undo */

let undoAction = null;
let undoTimer = null;

/** A lost code is a lost game, so removing one is undoable for twelve seconds. */
function offerUndo(message, action) {
  undoAction = action;
  document.getElementById('undo-text').textContent = message;
  document.getElementById('undo').hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(dismissUndo, 12000);
}

function dismissUndo() {
  undoAction = null;
  clearTimeout(undoTimer);
  document.getElementById('undo').hidden = true;
}

/* ------------------------------------------------------------------- games */

let searchQuery = '';

/* La recherche arrive parfois toute faite : Entree dans la barre d'adresse
   apres « fg hades » ouvre le tableau de bord avec ?q=hades (2.85.0). */
{
  const demande = new URLSearchParams(location.search).get('q');
  if (demande) {
    searchQuery = demande.trim().slice(0, 100).toLowerCase();
    document.getElementById('search').value = demande.trim().slice(0, 100);
  }
}
/* Le magasin choisi dans les puces (2.61.0). En memoire seulement, comme la
   recherche : voir lib/store-chips.js. */
let storeFilter = ALL;

/* Les offres affichees, dans l'ordre affiche : ce que « Copier la liste »
   copie (2.80.0). La recherche et la puce de magasin comptent. */
let shownOffers = [];

function openOffers(catalog, behaviour, now) {
  const watched = behaviour.watchedStores || DEFAULT_WATCHED;
  return Object.entries(catalog)
    .filter(([, o]) => o && o.state !== 'expired' && o.state !== 'resolved')
    .filter(([, o]) => o.end === null || o.end === undefined || o.end > now)
    .filter(([, o]) => watched.includes(o.store))
    .filter(([key]) => !ui.dismissed.includes(key))
    .filter(([, o]) => !(ui.hideOwned && o.alreadyOwned === true))
    .map(([key, o]) => ({ key, offer: o }));
}

/** « EPIC MOBILE » -> « Epic mobile » ; un sigle court (« GOG ») reste un sigle. */
function chipLabel(store) {
  const tag = String(TAGS[store] || STORE_LABELS[store] || store);
  return tag.length <= 3 ? tag : tag.charAt(0).toUpperCase() + tag.slice(1).toLowerCase();
}

/**
 * Les puces de magasin au-dessus des jeux (2.61.0) : « Tous », puis un
 * magasin par puce avec son nombre d'offres. Cachees quand il n'y a qu'une
 * boutique -- elles ne distingueraient rien.
 */
function renderStoreChips(puces) {
  const host = document.getElementById('store-chips');
  host.textContent = '';
  host.hidden = !puces.useful;
  if (!puces.useful) return;
  const puce = (valeur, libelle, n, actif) => {
    const b = el('button', 'chip');
    b.setAttribute('aria-pressed', String(actif));
    const nom = STORE_LABELS[valeur] || libelle;
    b.title = nom;
    b.append(fillStore(el('span'), valeur, nom, libelle), el('span', 'n', String(n)));
    b.addEventListener('click', async () => {
      // Un second clic sur la puce active revient a tout.
      storeFilter = actif ? ALL : valeur;
      renderGames(await readAll(), behaviourCache);
    });
    return b;
  };
  host.append(puce(ALL, t('chipAll'), puces.total, puces.active === ALL));
  for (const c of puces.chips) host.append(puce(c.store, chipLabel(c.store), c.count, c.active));
}

function matchesQuery(offer) {
  if (!searchQuery) return true;
  const hay = `${offer.title || ''} ${STORE_LABELS[offer.store] || ''} ${TAGS[offer.store] || ''}`.toLowerCase();
  return hay.includes(searchQuery);
}

function sortOffers(rows, now) {
  /* readWorth rather than a local parse: stripping everything but digits and
     dots turns "23,99 EUR" into 2399, so the cheapest French offer sorted
     above the most expensive one. The watch module already knows both decimal
     separators, and the filters compare against the same reading. */
  const worthOf = (o) => {
    const n = readWorth(o.worth);
    return typeof n === 'number' ? n : -1;
  };
  const runway = (o) => (o.end == null ? -1 : o.end - now);

  /* La priorite se lit sur l'OFFRE depuis la 2.29.0, plus dans les preferences
     d'affichage. Elle y etait purement decorative : le service worker ne lit
     jamais `veille:ui`, donc l'etoile ordonnait la liste et ne changeait rien
     a ce qui etait reclame en premier. Le popup et le worker trient desormais
     sur le meme champ, ce qui est la seule facon qu'ils s'accordent. */
  const pinnedFirst = (a, b) => {
    const pa = a.offer.priority === true ? 0 : 1;
    const pb = b.offer.priority === true ? 0 : 1;
    return pa - pb;
  };

  const by = {
    // Unknown end first, then nearest deadline: the order the scheduler would
    // work them in. A date we do not know is not a distant one.
    ending: (a, b) => runway(a.offer) - runway(b.offer),
    added: (a, b) => (b.offer.updatedAt || 0) - (a.offer.updatedAt || 0),
    worth: (a, b) => worthOf(b.offer) - worthOf(a.offer),
    store: (a, b) => String(a.offer.store).localeCompare(String(b.offer.store)) || runway(a.offer) - runway(b.offer),
  }[ui.sort] || ((a, b) => runway(a.offer) - runway(b.offer));

  return rows.slice().sort((a, b) => pinnedFirst(a, b) || by(a, b));
}

/** Titles free on more than one store at once, so the card can say so. */
function crossStore(rows) {
  const byTitle = new Map();
  for (const { offer } of rows) {
    const k = offer.normalisedTitle || String(offer.title || '').toLowerCase();
    if (!k) continue;
    if (!byTitle.has(k)) byTitle.set(k, new Set());
    byTitle.get(k).add(offer.store);
  }
  return byTitle;
}

/* ------------------------------------------------------------- horizons */

/**
 * Where an offer sits on the calendar.
 *
 * The thresholds are the ones `tier()` already uses for the ring and the chip:
 * the list gets the structure the cards were carrying one by one.
 *
 * "No end date" is deliberately FIRST, not last. Eight of twenty aggregator
 * offers have no announced end, and the scheduler puts them at the front of the
 * queue on purpose -- a date we do not know is not a distant one. A section
 * relegated to the bottom would contradict the order the watcher actually works
 * in.
 */
const HORIZONS = [
  { key: 'unknown', label: 'horizonUnknown', holds: (r) => r === null },
  { key: 'today', label: 'horizonToday', holds: (r) => r < DAY_MS },
  { key: 'week', label: 'horizonWeek', holds: (r) => r < 7 * DAY_MS },
  { key: 'later', label: 'horizonLater', holds: () => true },
];

function horizonOf(offer, now) {
  const remaining = offer.end == null ? null : offer.end - now;
  return HORIZONS.find((h) => h.holds(remaining)) || HORIZONS[HORIZONS.length - 1];
}

/* ------------------------------------------------------- what needs you */

/** Verdicts that stopped on something only a person can resolve. */
const NEEDS_YOU = new Set(['needs_login', 'needs_link', 'code_missing', 'challenge', 'needs_teaching', 'quota', 'failed', 'needs_base_game']);

/**
 * Offers whose last autonomous attempt stopped on a human.
 *
 * Without this lane they were indistinguishable from offers nobody had touched
 * yet: the extension knew it was blocked and had no way to say so.
 */
function waitingOnYou(rows) {
  return rows.filter(({ offer }) => (
    offer.verdict && NEEDS_YOU.has(offer.verdict) && (offer.attempts || 0) > 0
  ));
}

/* ---------------------------------------------------------- what changed */

/* Frozen ONCE per popup opening, not per render.
 *
 * Opening the Games tab sends 'fgc-mark-seen', which flips every offer to seen
 * at the very moment the news becomes visible. Taking the snapshot per render
 * would erase the mark on the first tab switch -- and taking it later is not an
 * option, because openTab() closes the popup and a message from a closing popup
 * is not guaranteed to arrive. */
let freshSnapshot = null;

function markFresh(rows) {
  if (freshSnapshot === null) {
    freshSnapshot = new Set(rows.filter(({ offer }) => offer.seen !== true).map(({ key }) => key));
  }
  return freshSnapshot;
}

/* ------------------------------------------------------------------ cards */

/* La note Steam (2.78.0) : courte a 328 px, entiere quand la page est large ;
   l'infobulle dit toujours tout. La couleur dit le sens, le chiffre combien. */
function ratingTag(r) {
  const pct = String(percent(r));
  const tag = el('span', `rating ${tone(r)}`, LARGE.matches ? t('ratingLong', scoreLabel(r), pct) : t('ratingShort', pct));
  tag.title = t('ratingTitle', scoreLabel(r), pct, r.total.toLocaleString(intlLocale()));
  return tag;
}

/** La note d'une offre, si le reglage le veut et que Steam l'a donnee. */
function ratingOf(ctx, offer) {
  return ctx.ratingsOn ? ratingFor(ctx.ratings, offer) : null;
}

/* Piege ou bonne affaire ? (2.103.0) : la lettre A-D, ses raisons en infobulle.
   Une offre deja a vous n'a rien a juger ; une offre sans donnee garde un « ? »
   discret plutot qu'une absence qu'on prendrait pour un oubli. */
function bargainTag(ctx, offer) {
  if (!ctx.ratingsOn || offer.alreadyOwned === true) return null;
  // Un asset de Fab n'est pas un jeu Steam : ni note, ni verdict qui parle de jeu (2.108.0).
  if (offer.store === STORES.FAB) return null;
  const v = verdictFor(offer, { ratings: ctx.ratings, checks: ctx.checks, facts: ctx.facts });
  const tag = el('span', `bargain ${gradeTone(v.grade) || 'none'}`, v.grade || '?');
  // Les montants de la comparaison sont en dollars : ils se lisent en euros quand un taux sert.
  tag.title = verdictTitle(v, t, { money: moneyInBase(ratesCache, Date.now()), number: (n) => n.toLocaleString(intlLocale()) });
  return tag;
}

function gameCard({ key, offer }, ctx) {
  const { now, alsoOn, owned, fresh, filters, behaviour } = ctx;
  const link = offer.url || offer.resolveUrl;

  const card = el(link ? 'button' : 'div', 'game');
  card.dataset.key = key;
  if (fresh.has(key)) card.classList.add('fresh');
  if (link) {
    card.title = t('openOfferTitle');
    card.addEventListener('click', (e) => {
      if (e.target.closest('.pin')) return;
      openTab(link);
    });
  }

  /* Luna ne donne pas d'image (2.153.6) : celle que Steam connait, demandee une fois si elle manque. */
  const nomSteam = displayTitle(offer.title);
  const trouvee = coverFor(ctx.covers, nomSteam);
  if (!offer.image && !trouvee && !COVERS_ASKED.has(nomSteam) && needsCover(ctx.covers, nomSteam, now)) {
    COVERS_ASKED.add(nomSteam);
    tell('fgc-covers', { titles: [nomSteam] });
  }
  const art = artwork(offer.image || !trouvee ? offer : { ...offer, image: trouvee }, trouvee);
  const ring = el('span', 'ring');
  if (offer.end == null) {
    ring.classList.add('unknown');
  } else {
    ring.classList.add(tier(offer.end - now).split(' ')[0]);
    ring.style.setProperty('--p', ringShare(offer, now).toFixed(1));
  }
  art.append(ring);

  const body = el('div', 'game-body');
  // Sans « (Steam) Key Giveaway » : l'etiquette dit deja le magasin.
  body.append(el('span', 'game-title', displayTitle(offer.title)));

  const meta = el('span', 'game-meta');
  meta.append(storeTag(offer.store));
  /* Un DLC se dit (2.62.0) : sans l'etiquette, le pack d'armes de Dying Light
     se lisait comme un jeu, et se cherchait comme tel. */
  if (isExtraContent(offer)) meta.append(el('span', 'kind-tag', t('tagDlc')));
  /* Deuxieme chance (2.98.0) : un jeu deja offert sans que vous l'ayez eu. */
  const chance = ctx.recurrence ? secondChance(ctx.recurrence, offer, normaliseTitle, now) : null;
  if (chance) {
    const quand = new Date(chance.ts).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' });
    const ou = STORE_LABELS[chance.store] || chance.store;
    const puce = el('span', 'kind-tag second-chance', t('tagSecondChance'));
    puce.title = t('notifySecondChanceLine', quand, ou);
    meta.append(puce);
  }
  /* Vos gouts (2.99.0) : une offre qui ressemble a ce que vous aimez. */
  if (ctx.taste && ctx.taste.profile) {
    const appid = steamAppId(offer) || (ratingFor(ctx.ratings, offer) || {}).appid || null;
    const gout = tasteFor(ctx.taste, appid);
    if (gout) {
      const noms = tasteNames(ctx.taste, gout.top);
      const puce = el('span', 'kind-tag for-you', t('tagForYou'));
      puce.title = noms.length ? t('tasteLine', noms.join(', ')) : t('tasteLineBare');
      meta.append(puce);
    }
  }
  /* Verifie ou jouable sur Steam Deck : ce qui aide a choisir. « Non pris en
     charge » ne s'affiche pas ici -- a 328 px, une mauvaise nouvelle n'a pas
     la place d'un fait utile, et la fiche Steam le dit mieux. */
  if (offer.deck === DECK.VERIFIED || offer.deck === DECK.PLAYABLE) {
    const deck = el('span', `deck ${offer.deck}`, t(offer.deck === DECK.VERIFIED ? 'deckVerifiedShort' : 'deckPlayableShort'));
    deck.title = t(offer.deck === DECK.VERIFIED ? 'deckVerified' : 'deckPlayable');
    meta.append(deck);
  }

  /* One aside, in order of what a person most needs to know: already yours,
     free elsewhere too, or what it is worth. Three lines would not fit at
     328 px, and stacking them would push the countdown off the row. */
  const twins = alsoOn.get(offer.normalisedTitle || String(offer.title || '').toLowerCase());
  const mine = owned.get(offer.normalisedTitle || String(offer.title || '').toLowerCase());

  // Deja a vous : au popup, une ligne compacte (2.153.6). La grande image va aux jeux a prendre.
  if (mine || offer.alreadyOwned === true) card.classList.add('mine');
  let quandPris = null;
  const pris = ctx.claimed && ctx.claimed.get(gameKey(offer.store, offer.title));
  if (pris) {
    // Chez CE magasin, on sait quand et par quel appareil (2.154.0).
    card.classList.add('mine');
    quandPris = el('span', 'got-when', claimedText(pris));
  } else if (mine) {
    /* Le registre le sait, donc on le dit -- meme magasin ou non. La question
       que se pose un joueur avec trois cents jeux est « est-ce que je l'ai
       deja », pas « est-ce que je l'ai deja ailleurs ». */
    const quand = new Date(mine.ts).toLocaleDateString(intlLocale(), { month: 'short', year: 'numeric' });
    meta.append(el('span', 'worth own', t('alreadyYours', STORE_LABELS[mine.store] || mine.store, quand)));
  } else if (offer.alreadyOwned === true) {
    meta.append(el('span', 'worth own', t('alreadyOwned')));
  } else if (twins && twins.size > 1) {
    const others = [...twins].filter((s) => s !== offer.store).map((s) => TAGS[s] || s);
    meta.append(el('span', 'worth', t('alsoFreeOn', others.join(', '))));
  } else if (offer.worth) {
    const shown = worthLabel(offer.worth, now);
    const tag = el('span', shown.approx ? 'worth approx' : 'worth', shown.text);
    if (shown.title) tag.title = shown.title;
    meta.append(tag);
  }

  const left = el('span', 'left');
  if (offer.end == null) {
    left.classList.add('unknown');
    left.textContent = t('noEndDate');
  } else {
    for (const c of tier(offer.end - now).split(' ')) left.classList.add(c);
    left.textContent = readableDelay(offer.end - now);
  }
  meta.append(left);

  /* Mise de cote, avec son echeance. Une pause se voit, sinon elle ressemble a
     une offre qu'on a oubliee. */
  if (typeof offer.snoozedUntil === 'number' && offer.snoozedUntil > now) {
    meta.append(el('span', 'aside', t('snoozedFor', readableDelay(offer.snoozedUntil - now))));
  }

  /* Les actions ont leur propre rangee depuis la 2.35.0.
   *
   * Elles vivaient dans la ligne d'information, a cote du magasin, de la
   * valeur et du compte a rebours. Deux suffisaient a l'etroit ; cinq -- le
   * souhait, la priorite, la reclamation, le report, le refus -- ne laissaient
   * plus rien se lire a 328 px de large.
   *
   * Separer les deux rangees separe aussi deux natures : ce que l'offre EST,
   * et ce qu'on peut en FAIRE. */
  const actions = el('span', 'game-actions');

  /* L'etoile ecrit sur le CATALOGUE, via le worker qui en est seul ecrivain.
     Elle vivait dans `veille:ui`, que le worker ne lit jamais : elle ordonnait
     la liste et ne changeait rien a ce qui etait reclame en premier. */
  /* Le souhait porte sur le TITRE, pas sur cette offre : c'est ce qui lui
     permet de reconnaitre le meme jeu quand il repassera sur un autre magasin,
     dans six mois. Un coeur accroche a l'offre disparaitrait avec elle. */
  const origin = wishOrigin(ctx.wishlist, offer, normaliseTitle, ctx.steamWishlist, ctx.gogWishlist);
  const wished = origin !== null;
  const heart = el('button', `pin${wished ? ' on' : ''}`, wished ? '♥' : '♡');
  if (origin === WISH_ORIGIN.STEAM || origin === WISH_ORIGIN.GOG) {
    /* Un souhait IMPORTE ne se retire pas d'ici : il reviendrait a la
       prochaine importation. Le coeur le dit par son infobulle, et le clic
       ne fait rien d'autre que ne pas ouvrir la carte. Pas desactive : un
       bouton desactive perd son infobulle, et l'opacite de .pin:disabled le
       ferait passer pour un coeur vide. */
    heart.title = t(origin === WISH_ORIGIN.GOG ? 'wishGogTitle' : 'wishSteamTitle');
    heart.setAttribute('aria-label', heart.title);
    heart.addEventListener('click', (e) => e.stopPropagation());
  } else {
    heart.title = t(wished ? 'unwishTitle' : 'wishTitle');
    heart.addEventListener('click', async (e) => {
      e.stopPropagation();
      await tell('fgc-wish', { title: offer.title, on: !wished });
      await load();
    });
  }
  actions.append(heart);

  const pinned = offer.priority === true;
  const pin = el('button', `pin${pinned ? ' on' : ''}`, pinned ? '★' : '☆');
  pin.title = t(pinned ? 'unpinTitle' : 'pinTitle');
  pin.addEventListener('click', async (e) => {
    e.stopPropagation();
    await tell('fgc-prioritise', { catalogKey: key, on: !pinned });
    await load();
  });
  actions.append(pin);

  /* « Celle-ci, maintenant. »
   *
   * Le bouton passe par le meme chemin que « Tout recuperer » : memes filtres,
   * meme canari, meme registre, meme plafond horaire. Il n'apparait donc que
   * si l'offre est reellement reclamable -- un bouton qui ne ferait rien
   * apprendrait a s'en mefier. */
  const verdictNow = judge(offer, filters, {
    supportedStores: claimableStoresFor(behaviour),
    ...ctx.judging,
  });
  /* Un jeu ecarte par une REGLE DE GOUT (note, contenu adulte, etiquette) garde son bouton : le motif est affiche, et le
     dernier mot reste a celui qui clique (2.128.0). Les autres ecarts sont des faits -- le bouton ne ferait rien. */
  const surDemande = !verdictNow.claimable && verdictNow.soft === true && judge(offer, filters, {
    supportedStores: claimableStoresFor(behaviour),
    ...ctx.judging,
    ignoreRules: true,
  }).claimable;
  const claimable = verdictNow.claimable || surDemande;

  if (claimable) {
    // Le mot, pas un « ▸ » de 13 px qui n'apparaissait qu'au survol (2.144.0).
    const takeIt = el('button', 'pin go', t('notifyActionClaim'));
    takeIt.title = t(surDemande ? 'claimAnywayTitle' : 'claimThisTitle');
    takeIt.addEventListener('click', async (e) => {
      e.stopPropagation();
      takeIt.disabled = true;
      const answer = await withWorking(() => tell('fgc-claim-one', { catalogKey: key }), { immediate: true });
      // Recharger effacerait la phrase : la recuperation en cours rechargera la liste.
      if (!sayIfBusy(answer)) await load();
    });
    actions.append(takeIt);

    /* « Plus tard », qui n'est pas « jamais ». La croix exclut le TITRE pour
       toujours ; ceci pose une echeance qui se perime toute seule. Les deux
       gestes voisinent parce qu'on les confond, et la difference tient dans
       leur libelle. */
    if (!(typeof offer.snoozedUntil === 'number' && offer.snoozedUntil > now)) {
      const later = el('button', 'pin', '⏾');
      later.title = t('snoozeTitle');
      later.addEventListener('click', async (e) => {
        e.stopPropagation();
        await tell('fgc-snooze', { catalogKey: key });
        await load();
      });
      actions.append(later);
    }
  }

  /* Un seul geste pour « je n'en veux pas ».
   *
   * Masquer l'offre et exclure son titre sont la MEME intention exprimee a deux
   * echelles : l'une vaut pour cette offre, l'autre pour la fois ou le meme jeu
   * repassera sur un autre magasin. Les separer en deux boutons obligerait a
   * comprendre la difference avant de pouvoir agir ; les fusionner et rendre le
   * geste annulable donne le meme pouvoir sans la lecon.
   *
   * `dismissed` et `excludedTitles` existaient dans le modele depuis le debut,
   * et rien ne savait les ecrire. */
  const drop = el('button', 'pin drop', '✕');
  drop.title = t('neverThis');
  drop.addEventListener('click', async (e) => {
    e.stopPropagation();
    const filters = ctx.filters;
    const titre = offer.title;

    const avantUi = { dismissed: [...ui.dismissed] };
    const avantFiltres = [...(filters.excludedTitles || [])];

    await writeFilters({ excludedTitles: [...avantFiltres, titre] });
    await writeUi({ dismissed: [...ui.dismissed, key] });

    offerUndo(t('undoNever', titre), async () => {
      await writeFilters({ excludedTitles: avantFiltres });
      await writeUi(avantUi);
    });
  });
  actions.append(drop);

  /* Au bout de la rangee des gestes : elle a de la place, la ligne du dessus
     n'en a plus a 328 px. */
  const note = ratingOf(ctx, offer);
  if (note) actions.append(ratingTag(note));
  const verdict = ctx.owned.get(offer.normalisedTitle || String(offer.title || '').toLowerCase()) ? null : bargainTag(ctx, offer);
  if (verdict) actions.append(verdict);

  // Deja a vous : le tampon est sur l'image (2.153.8), le detail (« A vous sur Epic depuis... ») dans son infobulle.
  const aVous = quandPris || meta.querySelector('.own');
  if (aVous) {
    // Le meme mot que dans « Deja recupere » : pris, ou seulement deja a vous.
    const recu = pris && pris.how === HOW.TAKEN;
    const tampon = el('span', `stamp ${recu ? 'ok' : 'own'} on-art`, t(recu ? 'stampClaimed' : 'stampOwned'));
    tampon.title = aVous.textContent;
    art.append(tampon);
  }

  if (quandPris) body.append(quandPris);
  body.append(meta);
  body.append(actions);

  /* Why this one will not be taken for you.
   *
   * The chip comes from judge(), the same function the watcher uses, so it can
   * never say something the engine would contradict. Without it a filtered
   * offer sat in the list looking exactly like one that was about to be
   * claimed, and the only way to find out was to wait and see nothing happen. */
  if (behaviour.autonomousClaim !== false) {
    const verdict = judge(offer, filters, { supportedStores: claimableStoresFor(behaviour), ...ctx.judging });
    if (!verdict.claimable) {
      /* Dans la rangee des actions, a droite, et non sur une ligne a elle :
         la rangee est vide tant qu'on ne survole pas, et chaque carte Steam
         portait une ligne de plus pour le dire. Le survol la cede aux
         boutons (voir .game:hover .why). */
      // A mobile game is not "open it yourself": it is claimed in the Epic app.
      const cle = offer.store === STORES.EPIC_MOBILE ? 'mobileInApp' : DROP_KEYS[verdict.reason];
      if (cle) actions.append(el('span', 'why', t(cle)));
    }
  }

  card.append(art, body);
  return card;
}

/* ---------------------------------------------------------------- timecode */

/* La prochaine fin d'offre, en chiffres qui defilent (2.88.0). Une seule
   horloge pour tout le popup ; elle ne touche qu'a trois noeuds de texte. */
let timecodeEnd = null;
let timecodeTimer = null;

/* Au-dela d'une heure, pas de secondes : la minuterie ne se reveille alors qu'a la minute. */
function timecodeText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s >= 3600) {
    const d = Math.floor(s / 86400);
    const hm = t('durationHoursMinutes', String(Math.floor((s % 86400) / 3600)), String(Math.floor((s % 3600) / 60)).padStart(2, '0'));
    return d ? `${t('timecodeDays', String(d))} ${hm}` : hm;
  }
  return ['00', Math.floor(s / 60), s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

/** Dans combien de temps le texte changera : la seconde sous une heure, sinon la minute suivante. */
function timecodeWait(ms) {
  return ms < 3600000 ? (ms % 1000) + 1 : (ms % 60000) + 1;
}

function tickTimecode() {
  clearTimeout(timecodeTimer);
  timecodeTimer = null;
  const n = document.getElementById('timecode-digits');
  if (!n || timecodeEnd === null) return;
  const reste = timecodeEnd - Date.now();
  if (reste <= 0) { document.getElementById('timecode').hidden = true; return; }
  n.textContent = timecodeText(reste);
  timecodeTimer = setTimeout(tickTimecode, timecodeWait(reste));
}

function renderTimecode(offers, now) {
  const box = document.getElementById('timecode');
  if (!box) return;
  const prochaine = offers.filter((o) => typeof o.end === 'number' && o.end > now && o.end - now < DAY_MS)
    .sort((a, b) => a.end - b.end)[0];
  box.hidden = !prochaine;
  if (!prochaine) { timecodeEnd = null; return; }
  timecodeEnd = prochaine.end;
  const titre = displayTitle(prochaine.title);
  document.getElementById('timecode-title').textContent = titre;
  box.title = titre;
  box.classList.toggle('hot', prochaine.end - now < DAY_MS);
  tickTimecode();
}

/* ------------------------------------------------------------------ liste */

/* Le parcours d'accueil (2.129.0) : trois etapes, chacune branchee sur le geste qui existe deja
   (la sonde de session, l'essai a blanc, « Tout recuperer »). Le calcul est dans watch/welcome.js. */
function welcomeStep(step, n, current) {
  const li = el('li', `step${step.done ? ' done' : ''}${current ? ' current' : ''}`);
  li.append(el('span', 'mark', step.done ? '\u2713' : String(n)));
  const side = el('div');
  const body = el('div', 'step-body');
  body.id = `welcome-${step.id}`;
  /* Dans la popup, un titre ouvre son etape et ferme les autres. Le tableau de bord a la place : tout y reste ouvert. */
  const title = (cle) => {
    if (EN_ONGLET) return el('strong', null, t(cle));
    const b = el('button', 'step-title');
    b.append(el('strong', null, t(cle)));
    b.setAttribute('aria-controls', body.id);
    b.addEventListener('click', () => { welcomeOpen = welcomeOpen === step.id ? null : step.id; openWelcomeStep(); });
    return b;
  };
  li.dataset.step = step.id;
  // Ce qu'une etape a donne reste lisible, meme repliee.
  const verdicts = [];
  const buttons = el('div', 'btns');
  const bouton = (cle, action, disabled = false) => {
    const b = el('button', 'btn-sm', t(cle));
    b.disabled = disabled;
    b.addEventListener('click', () => action(b));
    return b;
  };

  if (step.id === WELCOME_STEPS.STORES) {
    side.append(title('welcomeStoresTitle'));
    body.append(el('p', null, t('welcomeStoresHint')));
    for (const r of step.rows) {
      const row = el('div', 'store-row');
      const ok = r.status === SESSION.OK;
      row.append(
        el('span', null, STORE_LABELS[r.store] || r.store),
        el('span', `who ${ok ? 'ok' : r.status === SESSION.OUT ? 'out' : ''}`.trim(), ok ? t('sessionIn') : r.status === SESSION.OUT ? t('sessionOut') : t('sessionUnknown')),
      );
      if (!ok && LOGIN_URLS[r.store]) {
        const lien = el('button', 'btn-sm', t('sessionSignIn'));
        lien.addEventListener('click', () => openTab(LOGIN_URLS[r.store]));
        row.append(lien);
      }
      body.append(row);
    }
    buttons.append(bouton('sessionsCheck', runSessionProbe));
  } else if (step.id === WELCOME_STEPS.TEST) {
    side.append(title('welcomeTestTitle'));
    body.append(el('p', null, t('welcomeTestHint')));
    if (step.done) {
      verdicts.push(el('p', 'verdict', step.total
        ? t('welcomeTestResult', String(step.ready.length), String(step.total))
        : t('welcomeTestNone')));
      if (step.attention.length) {
        verdicts.push(el('p', 'verdict', t('welcomeTestAttention', step.attention.map((s) => STORE_LABELS[s] || s).join(', '))));
      }
    }
    buttons.append(step.running
      ? bouton('dryRunRunning', runDryRun, true)
      : bouton('dryRunButton', runDryRun));
  } else {
    side.append(title('welcomeFirstTitle'));
    if (step.done) verdicts.push(el('p', 'verdict', t('welcomeFirstDone', step.title || '\u2014')));
    else {
      body.append(el('p', null, t('welcomeFirstHint')));
      buttons.append(bouton('claimAll', runClaimAll));
    }
  }
  body.append(buttons);
  side.append(...verdicts, body);
  li.append(side);
  return li;
}

/* L'etape ouverte : celle a faire, ou celle que l'utilisateur vient de choisir. Quand le parcours avance, il reprend la main. */
let welcomeOpen = null;
let welcomeCurrent = null;

function openWelcomeStep() {
  for (const li of document.querySelectorAll('#welcome .step')) {
    const open = EN_ONGLET || li.dataset.step === welcomeOpen;
    li.classList.toggle('open', open);
    const b = li.querySelector('.step-title');
    if (b) b.setAttribute('aria-expanded', String(open));
  }
}

function renderWelcome(all, behaviour) {
  const host = document.getElementById('welcome');
  if (!host) return;
  const w = welcome({
    ui,
    sessions: get(all, KEY_SESSIONS, {}),
    behaviour,
    dryRun: get(all, KEY_DRY_RUN, null),
    library: get(all, KEY_LIBRARY, {}),
  });
  host.hidden = !w.visible;
  host.textContent = '';
  // Le parcours fini, la page revient entiere : il ne reste que son dernier mot.
  document.documentElement.toggleAttribute('data-guide', w.visible && !w.complete && !EN_ONGLET);
  if (!w.visible) return;
  if (w.current !== welcomeCurrent) { welcomeCurrent = w.current; welcomeOpen = w.current; }

  const head = el('div', 'head');
  head.append(el('h3', null, t('welcomeTitle')), el('span', 'count', t('welcomeProgress', String(w.done), String(w.total))));
  host.append(head);
  const liste = el('ol', 'steps');
  w.steps.forEach((step, i) => liste.append(welcomeStep(step, i + 1, w.current === step.id)));
  host.append(liste);
  if (w.complete) host.append(el('p', 'verdict', t('welcomeAllDone')));
  /* « Passer le guide » : une croix dans l'en-tete de la popup, ou une ligne de plus ferait defiler ; un bouton ailleurs. */
  const croix = !w.complete && !EN_ONGLET;
  const fermer = el('button', croix ? 'icon-button' : 'btn-sm', croix ? '\u2715' : t(w.complete ? 'welcomeFinish' : 'welcomeClose'));
  fermer.addEventListener('click', () => writeUi({ onboarded: true }));
  if (croix) {
    fermer.title = t('welcomeClose');
    fermer.setAttribute('aria-label', t('welcomeClose'));
    head.append(fermer);
  } else {
    const pied = el('div', 'foot');
    pied.append(fermer);
    host.append(pied);
  }
  openWelcomeStep();
}

function renderGames(all, behaviour) {
  const catalog = get(all, KEY_CATALOG, {});
  const library = get(all, KEY_LIBRARY, {});
  const filters = get(all, KEY_FILTERS, {});
  const now = Date.now();

  /* Les DLC dont on n'a pas le jeu de base, l'option active (2.113.0) : masques de la liste, des comptes et de « Vous attendent ». */
  const possedes = ownedStoreKeys(get(all, KEY_COLLECTION, null));
  const ouvertes = openOffers(catalog, behaviour, now);
  const rows = ouvertes.filter(({ offer }) => !baseGameMissing(offer, possedes));
  /* Sans l'option, ils ont leur section, repliee, sous les autres (2.153.4) : on ne peut rien en faire sans le jeu de base, ils
     n'ont pas a passer devant les jeux a prendre, ni a revenir chaque jour dans « Vous attendent ». */
  const aPart = filters.skipNeedsBase === true ? [] : sortOffers(ouvertes.filter(({ offer }) => baseGameMissing(offer, possedes)), now);
  const puces = storeChips(rows, storeFilter, [...PRIMARY, ...SECONDARY].map((s) => s.id));
  // Peu de jeux : ni recherche, ni tri, ni puces -- tout se voit d'un coup (2.151.0).
  const peu = !EN_ONGLET && rows.length < 6 && !searchQuery;
  document.querySelector('.toolbar').hidden = peu;
  storeFilter = peu ? ALL : puces.active;
  renderStoreChips(puces);
  if (peu) document.getElementById('store-chips').hidden = true;
  const visible = sortOffers(byStore(rows.filter(({ offer }) => matchesQuery(offer)), storeFilter), now);
  shownOffers = visible.map(({ offer }) => offer);
  document.getElementById('free-count').textContent = visible.length ? String(visible.length) : '';
  document.getElementById('share-row').hidden = !visible.length;
  renderTimecode(visible.map(({ offer }) => offer), now);

  const ctx = {
    now,
    filters,
    behaviour,
    alsoOn: crossStore(rows),
    owned: ownedTitles(library, normaliseTitle),
    // Le meme fait date que « Deja recupere », pour les offres deja a vous.
    claimed: new Map(claimedGames(historiesOf(all), get(all, KEY_CATALOG, {}), library).filter((g) => g.title).map((g) => [gameKey(g.store, g.title), g])),
    /* Ce que la veille sait deja posseder, sous la forme que judge() lit.
       Sans eux, la puce et le bouton « celle-ci » promettaient une
       reclamation que la veille ecarte. */
    judging: {
      owned: ownedKeys(library, normaliseTitle),
      ownedIds: possedes,
      // Les regles de gout (2.128.0) : la fiche Steam que la veille a lue, pas une autre.
      facts: factsLookup(get(all, KEY_FACTS, {}), get(all, KEY_RATINGS, {})),
    },
    covers: get(all, KEY_COVERS, {}),
    fresh: markFresh(rows),
    // Ce que l'histoire de l'utilisateur sait de chaque titre (2.98.0) : la deuxieme chance s'en deduit.
    recurrence: recurrenceIndex({ outcomes: get(all, KEY_OUTCOMES, {}), library, normalise: normaliseTitle }),
    wishlist: get(all, KEY_WISHLIST, []),
    steamWishlist: get(all, KEY_STEAM_WISHLIST, null),
    gogWishlist: get(all, KEY_GOG_WISHLIST, null),
    ratings: get(all, KEY_RATINGS, {}),
    ratingsOn: behaviour.steamRatings !== false,
    // Piege ou bonne affaire ? (2.103.0) : les fiches de prix Steam et ce que la collection dit du jeu de base.
    checks: get(all, KEY_CHECKS, {}),
    facts: collectionFacts(get(all, KEY_COLLECTION, null)),
    // Vos gouts (2.99.0) : le profil et les etiquettes deja lues, ou rien quand c'est coupe.
    taste: behaviour.taste !== false ? readTasteState(get(all, KEY_TASTE, null)) : null,
  };
  if (behaviour.taste !== false && !tasteAsked) { tasteAsked = true; tell('fgc-taste'); }

  document.getElementById('n-games').textContent = rows.length || '';

  const claimableStores = claimableStoresFor(behaviour);
  const claimable = rows.filter(({ offer }) => claimableStores.includes(offer.store)).length;
  document.getElementById('claim-all-row').hidden = claimable < 2 || behaviour.autonomousClaim === false;

  /* --- ce qui vous attend --- */

  const bloques = waitingOnYou(rows);
  // Le resume du jour (2.143.0) : seulement quand il y a quelque chose a dire.
  const minuit = new Date(now).setHours(0, 0, 0, 0);
  const prisAujourdhui = Object.values(library).filter((e) => e && ACQUIRED.includes(e.status) && e.ts >= minuit).length;
  const today = document.getElementById('today');
  today.hidden = !prisAujourdhui && !bloques.length;
  today.textContent = today.hidden ? '' : t('todayLine', String(prisAujourdhui), String(bloques.length));
  const laneSection = document.getElementById('waiting-section');
  const lane = document.getElementById('waiting');
  lane.textContent = '';
  laneSection.hidden = bloques.length === 0;
  document.getElementById('waiting-count').textContent = bloques.length || '';

  /* Les pages de reussite gardees par magasin (2.131.0) : de quoi dire ce qui a change depuis. */
  const references = readReferences(get(all, KEY_REFERENCES, {}));

  for (const { key, offer } of bloques) {
    const link = offer.url || offer.resolveUrl;
    const row = el(link ? 'button' : 'div', 'row');
    if (link) row.addEventListener('click', () => openTab(link));
    /* Le nom du jeu d'abord, en entier (2.133.0) : les trois boutons l'ecrasaient (« Ha… »). Il passe sur deux lignes au
       besoin, le titre complet en infobulle ; les boutons ont leur propre ligne (div.lane-acts), au-dessous. */
    const nom = el('span', 'label', offer.title);
    nom.title = offer.title;
    row.append(nom);

    const [cle] = VERDICT_KEYS[offer.verdict] || [];
    const aside = el('span', 'aside hi', cle ? t(cle) : offer.verdict);
    aside.title = offer.details || '';
    row.append(aside);
    const acts = el('div', 'lane-acts');

    /* Reessayer maintenant : efface le recul, sans toucher au compteur
       d'essais. Se reconnecter est exactement le genre de chose qu'on vient de
       faire avant d'appuyer ici, et attendre douze heures pour le verifier
       n'aurait aucun sens. */
    const retry = el('button', 'btn-sm', t('retryNow'));
    retry.addEventListener('click', async (e) => {
      e.stopPropagation();
      retry.disabled = true;
      await tell('fgc-retry', { catalogKey: key });
      await withWorking(requestCycle, { immediate: true });
      await load();
    });
    acts.append(retry);

    /* Ce qui a change depuis la derniere reussite du magasin (2.131.0) : une indication, pas un diagnostic. */
    const reference = references[offer.store] || null;
    const diff = offer.failure ? explainFailure(offer.failure, reference, { game: plainTitle(offer.title), now: Date.now() }) : null;
    const extra = diff ? diffLines(diff, reference) : [];

    /* Le rapport d'echec (2.111.0) : ce que la page montrait, a coller dans un message. */
    if (offer.failure || offer.details) {
      const report = el('button', 'btn-sm', t('copyReport'));
      report.title = t('copyReportHint');
      report.addEventListener('click', async (e) => {
        e.stopPropagation();
        try { await navigator.clipboard.writeText(buildReport(offer, { version: api.runtime.getManifest().version, now: Date.now(), extra })); } catch { return; }
        report.textContent = t('reportCopied');
        setTimeout(() => { report.textContent = t('copyReport'); }, 2000);
      });
      acts.append(report);

      /* Le signalement en un geste (2.118.0) : le meme rapport, dans un ticket GitHub deja rempli. Rien ne part
         d'ici : le formulaire s'ouvre dans un onglet, et c'est l'utilisateur qui l'envoie, apres relecture. */
      const signaler = el('button', 'btn-sm', t('reportIssue'));
      signaler.title = t('reportIssueHint');
      signaler.addEventListener('click', (e) => {
        e.stopPropagation();
        api.tabs.create({ url: issueUrl(offer, { version: api.runtime.getManifest().version, now: Date.now(), extra }), active: true });
      });
      acts.append(signaler);
    }
    row.append(acts);
    lane.append(row);
    const lines = diff ? diffRows(diff, reference) : [];
    if (lines.length) {
      const note = el('div', 'lane-diff');
      for (const [className, text] of lines) note.append(el('div', className, text));
      lane.append(note);
    }
  }

  /* --- ce qui a change --- */

  const nouvelles = visible.filter(({ key }) => ctx.fresh.has(key)).length;
  const state = get(all, KEY_STATE, {});
  const change = document.getElementById('changed');
  change.textContent = nouvelles
    ? t('changedSome', String(nouvelles))
    : (state.lastCycle ? t('changedNone', since(state.lastCycle)) : '');
  change.hidden = !change.textContent;

  document.getElementById('nobase-section').hidden = aPart.length === 0;
  document.getElementById('nobase-count').textContent = aPart.length || '';
  document.getElementById('nobase').replaceChildren(...aPart.map((ligne) => gameCard(ligne, ctx)));

  /* --- la liste --- */

  const host = document.getElementById('games');
  host.textContent = '';

  if (!visible.length) {
    host.append(el('p', 'empty', t(rows.length ? 'emptyGamesFiltered' : 'emptyGames')));
    return;
  }

  /* Les separateurs d'echeance n'ont de sens QUE sous le tri par echeance :
     sous « par magasin » ou « valeur », ils decriraient un ordre que la liste
     ne suit pas. Les epinglees restent au-dessus du premier separateur, sinon
     l'epinglage cesse de vouloir dire quelque chose. */
  const grouper = ui.sort === 'ending';
  let horizonCourant = null;
  const fermes = (ui.horizonsOff && typeof ui.horizonsOff === 'object') ? ui.horizonsOff : {};
  // Les groupes refermes se cachent par une classe sur la liste : replier ou deplier ne redessine rien, le focus reste.
  for (const x of HORIZONS) host.classList.toggle(`off-${x.key}`, grouper && fermes[x.key] === true);

  for (const ligne of visible) {
    const epingle = ui.pinned.includes(ligne.key);
    if (grouper && !epingle) {
      const h = horizonOf(ligne.offer, now);
      if (h.key !== horizonCourant) {
        horizonCourant = h.key;
        const compte = visible.filter(
          (r) => !ui.pinned.includes(r.key) && horizonOf(r.offer, now).key === h.key,
        ).length;
        host.append(horizonHeader(host, h, compte, fermes[h.key] === true));
      }
    }
    const carte = gameCard(ligne, ctx);
    if (grouper && !epingle) carte.classList.add(`h-${horizonCourant}`);
    host.append(carte);
  }
}

/* Un groupe d'echeance qui se replie (2.125.0) : « Fini aujourd'hui », « Cette semaine »... Un toucher, ou Entree, ou Espace. Le
   choix est retenu (`ui.horizonsOff`). Le compte reste affiche : replie, on sait ce qu'il cache. */
function horizonHeader(host, h, compte, ferme) {
  const sep = el('div', `horizon${ferme ? ' off' : ''}`);
  sep.setAttribute('role', 'button');
  sep.tabIndex = 0;
  sep.setAttribute('aria-expanded', String(!ferme));
  sep.title = t(ferme ? 'horizonUnfold' : 'horizonFold', t(h.label));
  sep.append(el('span', null, t(h.label)), el('span', 'n', String(compte)));
  const basculer = () => {
    const replie = !sep.classList.contains('off');
    sep.classList.toggle('off', replie);
    sep.setAttribute('aria-expanded', String(!replie));
    sep.title = t(replie ? 'horizonUnfold' : 'horizonFold', t(h.label));
    host.classList.toggle(`off-${h.key}`, replie);
    saveUi({ horizonsOff: { ...(ui.horizonsOff || {}), [h.key]: replie } });
  };
  sep.addEventListener('click', basculer);
  sep.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer(); }
  });
  return sep;
}

/* ---------------------------------------------------------------- upcoming */

/* Les offres annoncees, la plus proche d'abord, une fois par jeu. Lue par la
   section « Bientot » et par l'agenda : deux lectures de la meme liste
   finiraient par ne plus montrer les memes jeux. */
/* La meme liste que le recap du jeudi (2.65.0) : elle vit desormais dans
   watch/recap.js, pour que les deux ne divergent pas. */
const upcomingWindows = announcedWindows;

/* Les week-ends gratuits de Steam (2.75.0). La meme grammaire que « Bientot » :
   la jaquette, le titre, le magasin, et a droite jusqu'a quand. En dessous,
   le prix si l'on veut le garder -- souvent en promotion ce week-end-la. */
function renderWeekends(all, behaviour) {
  const section = document.getElementById('weekends-section');
  const host = document.getElementById('weekends');
  if (!section || !host) return;
  host.textContent = '';
  const watched = (behaviour && behaviour.watchedStores) || DEFAULT_WATCHED;
  const liste = (behaviour && behaviour.steamWeekends === false) || !watched.includes(STORES.STEAM)
    ? [] : openWeekends(get(all, KEY_WEEKENDS, null), Date.now());
  section.hidden = !liste.length;
  document.getElementById('weekends-count').textContent = liste.length ? String(liste.length) : '';
  const notes = { ratings: get(all, KEY_RATINGS, {}), ratingsOn: (behaviour || {}).steamRatings !== false };
  for (const w of liste) {
    const row = el('button', 'row go');
    row.title = t('weekendsOpen', w.title);
    row.addEventListener('click', () => openTab(w.url));
    const art = el('span', 'soon-art');
    if (w.image) art.append(thumb(w.image));
    else art.append(el('span', 'letter', (w.title || '?').trim().charAt(0).toUpperCase()));
    row.append(art);
    const body = el('span', 'soon-body');
    body.append(el('span', 'label', displayTitle(w.title)));
    const prix = w.price
      ? (w.discount ? t('weekendsPriceDiscount', String(w.discount), w.price) : t('weekendsPrice', w.price))
      : null;
    const note = ratingOf(notes, w);
    if (prix) {
      const ligne = el('span', 'soon-price', prix);
      // Sur la ligne du prix : essayer, puis garder -- les deux questions vont ensemble.
      if (note) { ligne.append(' · '); ligne.append(ratingTag(note)); }
      body.append(ligne);
    } else {
      body.append(storeTag(STORES.STEAM));
      if (note) body.append(ratingTag(note));
    }
    row.append(body);
    // Le temps qui reste, comme sur les cartes : la date exacte est dans l'infobulle.
    const reste = el('span', 'aside hi', readableDelay(w.end - Date.now()));
    reste.title = t('weekendsUntil', shortDateTime(w.end));
    row.append(reste);
    row.append(el('span', 'soon-go', '↗'));
    host.append(row);
  }
}

/* Les DLC gratuits de vos jeux Steam (2.92.0). Trouves par le service worker
   (watch/steam-dlc.js), ajoutes par Steam lui-meme : la fiche propose
   « Telecharger », qui passe par l'application Steam. « Masquer » est une
   preference d'affichage : elle vit dans les reglages du popup. */
/* « Ce soir je joue a... » (2.95.0) : UN jeu de la pile jamais lancee, pour
   le temps qu'on a (watch/tonight.js). Le choix tient la soiree : rouvrir le
   popup ne le change pas ; « Un autre » si. Les reglages et le choix vivent
   dans les preferences du popup ; « J'y joue » et « Pas pour moi » ecrivent
   l'etat du jeu dans Ma collection. */
const TONIGHT_TIMES = [[TIMES.HOUR, 'tonightHour'], [TIMES.EVENING, 'tonightEvening'], [TIMES.WEEKEND, 'tonightWeekend'], [TIMES.ANY, 'tonightAny']];
let tonightNote = '';

function tonightReason(r) {
  return t(r.key, ...(r.args || []).map((x) => String(x ?? '')));
}

/* Le jeu montre n'a pas encore sa fiche Steam : le worker la lit tout de
   suite, une fois par ouverture du popup. */
let tonightAsked = false;
/* Vos gouts (2.99.0) : une demande de passage par ouverture ; le worker, lui, borne le rythme. */
let tasteAsked = false;

function tonightPrefs() {
  const p = ui.tonight && typeof ui.tonight === 'object' ? ui.tonight : {};
  const time = TONIGHT_TIMES.some(([v]) => v === p.time) ? p.time : TIMES.EVENING;
  const playing = p.playing && typeof p.playing === 'object' && typeof p.playing.at === 'number' && Date.now() - p.playing.at < PICK_KEEP_MS ? p.playing : null;
  return { time, deckOnly: p.deckOnly === true, coop: p.coop === true, key: p.key || null, at: p.at || null, shown: Array.isArray(p.shown) ? p.shown : [], playing };
}

/* Sans recharger tout le popup : l'appelant redessine la section. */
async function saveTonight(patch) {
  await saveUi({ tonight: { ...tonightPrefs(), ...patch } });
}

/** Tire un jeu et le retient pour la soiree. */
async function rerollTonight(all, { keepShown = true } = {}) {
  const prefs = tonightPrefs();
  const pile = tonightPile(all);
  const exclude = keepShown ? [...prefs.shown, prefs.key].filter(Boolean) : [];
  const r = pickTonight(pile, { apps: (get(all, KEY_TONIGHT, {}) || {}).apps || {}, time: prefs.time, deckOnly: prefs.deckOnly, coop: prefs.coop, taste: tonightTaste(all), exclude });
  if (r.wrapped) tonightNote = t('tonightWrapped');
  await saveTonight({ key: r.pick ? r.pick.key : null, at: Date.now(), shown: r.wrapped ? [] : exclude.slice(-200) });
  renderTonight(await readAll());
}

/** Le profil de vos gouts pour departager le soir, ou rien quand c'est coupe. */
function tonightTaste(all) {
  return behaviourCache.taste !== false ? readTasteState(get(all, KEY_TASTE, null)) : null;
}

function tonightPile(all) {
  return buildPile({
    collection: get(all, KEY_COLLECTION, null),
    library: get(all, KEY_LIBRARY, {}),
    playtime: (get(all, KEY_PLAYTIME, {}) || {}).games || null,
    annotations: get(all, KEY_ANNOTATIONS, {}),
    state: get(all, KEY_TONIGHT, null),
    covers: get(all, KEY_COVERS, {}),
  });
}

/** Pose l'etat du jeu dans Ma collection, en relisant la cle juste avant. */
async function markTonight(key, status) {
  const brut = await api.storage.local.get(KEY_ANNOTATIONS);
  await setValue(KEY_ANNOTATIONS, setStatus(brut[KEY_ANNOTATIONS] || {}, key, status));
}

/* « Lancer dans Steam » : un bouton comme les autres, qui suit un lien
   steam:// -- le navigateur demande alors s'il faut ouvrir Steam. */
function launchButton(url) {
  const b = el('button', 'btn-sm primary', t('tonightLaunch'));
  b.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = url;
    a.click();
  });
  return b;
}

/** Le jeu choisi ce soir : bonne partie, et de quoi le lancer. */
function renderTonightPlaying(host, p) {
  const carte = el('div', 'tonight-card tonight-on');
  const corps = el('div', 'tonight-body');
  corps.append(el('p', 'tonight-kicker', t('tonightKicker')));
  corps.append(el('p', 'tonight-name', displayTitle(p.title || '')));
  corps.append(el('p', 'soon-price', t('tonightStarted')));
  carte.append(corps);
  host.append(carte);
  const actions = el('div', 'tonight-actions');
  if (typeof p.launch === 'string' && /^steam:\/\/run\/\d+$/.test(p.launch)) {
    actions.append(launchButton(p.launch));
  } else if (typeof p.page === 'string' && /^https:\/\//.test(p.page)) {
    const b = el('button', 'btn-sm primary', t('tonightOpen'));
    b.addEventListener('click', () => openTab(p.page));
    actions.append(b);
  }
  const autre = el('button', 'btn-sm', t('tonightOther'));
  autre.addEventListener('click', async () => {
    autre.disabled = true;
    await saveTonight({ playing: null, key: null, shown: [] });
    renderTonight(await readAll());
  });
  actions.append(autre);
  host.append(actions);
}

/* « On joue a quoi ensemble ? » (2.145.0) : voir watch/together.js. Rien ne part sans un geste : la liste va au presse-papiers. */
let togetherSeen = { mine: [], offers: [] };

document.getElementById('together-share').addEventListener('click', async () => {
  const out = document.getElementById('together-result');
  if (!togetherSeen.mine.length) { out.textContent = t('togetherEmpty'); return; }
  await navigator.clipboard.writeText(encodeList(togetherSeen.mine));
  out.textContent = t('togetherCopied');
});
document.getElementById('together-compare').addEventListener('click', () => {
  const zone = document.getElementById('together-paste');
  zone.hidden = !zone.hidden;
  document.getElementById('together-result').textContent = '';
  if (!zone.hidden) zone.focus();
});
document.getElementById('together-paste').addEventListener('input', (e) => {
  const out = document.getElementById('together-result');
  if (!e.target.value.trim()) { out.textContent = ''; return; }
  const theirs = decodeList(e.target.value);
  if (!theirs) { out.textContent = t('togetherBad'); return; }
  const r = compareLists(togetherSeen.mine, theirs, togetherSeen.offers);
  out.textContent = [
    r.common.length ? `${t('togetherCommon', String(r.common.length))}\n${r.common.slice(0, 30).join('\n')}` : t('togetherNone'),
    r.freeNow.length ? t('togetherFree', r.freeNow.join(', ')) : '',
  ].filter(Boolean).join('\n\n');
});

function renderTonight(all) {
  const section = document.getElementById('tonight-section');
  const host = document.getElementById('tonight-card');
  if (!section || !host) return;
  const prefs = tonightPrefs();
  const pile = tonightPile(all);
  section.hidden = !pile.length && !prefs.playing;
  document.getElementById('tonight-count').textContent = pile.length ? String(pile.length) : '';
  for (const b of document.querySelectorAll('#tonight-section [data-time]')) b.setAttribute('aria-pressed', String(b.dataset.time === prefs.time));
  document.getElementById('tonight-deck').checked = prefs.deckOnly;
  document.getElementById('tonight-coop').checked = prefs.coop;
  const note = document.getElementById('tonight-note');
  note.textContent = tonightNote;
  host.textContent = '';
  if (prefs.playing) { renderTonightPlaying(host, prefs.playing); return; }
  if (!pile.length) return;

  const apps = (get(all, KEY_TONIGHT, {}) || {}).apps || {};
  togetherSeen = { mine: coopTitles(pile, apps), offers: shownOffers };
  let jeu = keptPick(prefs, pile, prefs, Date.now());
  let tire = null;
  const gouts = tonightTaste(all);
  if (jeu) tire = pickTonight([jeu], { apps, time: prefs.time, deckOnly: prefs.deckOnly, coop: prefs.coop, taste: gouts }).pick;
  if (!tire) {
    // Rien de retenu (ou plus valable) : un tirage, retenu lui aussi.
    const r = pickTonight(pile, { apps, time: prefs.time, deckOnly: prefs.deckOnly, coop: prefs.coop, taste: gouts, exclude: prefs.shown });
    tire = r.pick;
    jeu = tire;
    if (tire && tire.key !== prefs.key) saveTonight({ key: tire.key, at: Date.now() });
  }
  if (!tire) {
    host.append(el('p', 'hint', t('tonightEmptyFilter')));
    return;
  }

  const carte = el('div', 'tonight-card');
  const info = tire.info || {};
  /* L'image : la fiche Steam, l'en-tete deduit de l'appid, la jaquette du
     registre ; l'initiale seulement si aucune ne se charge. */
  const art = el('div', 'tonight-art');
  const lettre = () => el('span', 'letter', tire.title.trim().charAt(0).toUpperCase());
  const src = tonightImage(tire, tire.info);
  if (src) {
    const img = thumb(src);
    img.addEventListener('error', () => {
      // L'en-tete deduit n'existe pas toujours : on essaie la jaquette du registre avant l'initiale.
      if (tire.image && img.src !== tire.image) { img.src = tire.image; return; }
      art.textContent = '';
      art.append(lettre());
    });
    art.append(img);
  } else art.append(lettre());
  carte.append(art);
  const corps = el('div', 'tonight-body');
  corps.append(el('p', 'tonight-kicker', t('tonightKicker')));
  corps.append(el('p', 'tonight-name', displayTitle(tire.title)));
  const magasins = ['steam', 'gog', 'epic', 'amazon'].filter((m) => tire.stores && tire.stores[m]);
  if (magasins.length) {
    const ligne = el('p', 'tonight-stores');
    ligne.append(...magasins.map(storeTag));
    corps.append(ligne);
  }
  // Ce que le jeu est, en deux lignes : la description courte de sa fiche Steam.
  if (info.description) corps.append(el('p', 'tonight-desc', info.description));
  const raisons = (tire.reasons || []).map(tonightReason).filter(Boolean);
  if (raisons.length) {
    const ul = el('ul', 'tonight-why');
    for (const r of raisons) ul.append(el('li', null, r));
    corps.append(ul);
  }
  carte.append(corps);
  host.append(carte);

  const actions = el('div', 'tonight-actions');
  const liens = playLinks(tire);
  if (liens.launch) {
    actions.append(launchButton(liens.launch));
  } else if (liens.page) {
    const b = el('button', 'btn-sm primary', t('tonightOpen'));
    b.addEventListener('click', () => openTab(liens.page));
    actions.append(b);
  }
  const joue = el('button', 'btn-sm', t('tonightPlaying'));
  joue.title = t('tonightPlayingTitle');
  joue.addEventListener('click', async () => {
    joue.disabled = true;
    // Retenu d'abord : l'ecriture de l'etat redessine le popup, et le jeu n'est plus dans la pile.
    await saveTonight({ key: null, playing: { key: tire.key, title: tire.title, at: Date.now(), ...liens } });
    tonightNote = '';
    await markTonight(tire.key, BACKLOG.PLAYING);
    renderTonight(await readAll());
  });
  const autre = el('button', 'btn-sm', t('tonightAnother'));
  autre.addEventListener('click', async () => { autre.disabled = true; tonightNote = ''; await rerollTonight(await readAll()); });
  const non = el('button', 'btn-sm', t('tonightNotForMe'));
  non.title = t('tonightNotForMeTitle');
  non.addEventListener('click', async () => {
    non.disabled = true;
    await markTonight(tire.key, BACKLOG.NOT_FOR_ME);
    tonightNote = t('tonightDropped', displayTitle(tire.title));
    await rerollTonight(await readAll());
  });
  actions.append(joue, autre, non);
  host.append(actions);
  if (!tire.info) {
    const cherche = (get(all, KEY_TONIGHT, {}) || {}).titles || {};
    const introuvable = !tire.appid && (cherche[normaliseTitle(tire.title)] || {}).none;
    if (!introuvable) {
      host.append(el('p', 'hint', t('tonightReading')));
      if (!tonightAsked) { tonightAsked = true; tell('fgc-tonight'); }
    }
  }
}

function renderDlc(all) {
  const section = document.getElementById('dlc-section');
  const host = document.getElementById('dlc-list');
  if (!section || !host) return;
  host.textContent = '';
  const masques = Array.isArray(ui.hiddenDlc) ? ui.hiddenDlc : [];
  const etat = get(all, KEY_STEAM_DLC, null);
  const liste = pendingFreeDlc(etat ? { ...etat, hidden: [...(etat.hidden || []), ...masques] } : null, (get(all, KEY_COLLECTION, {}) || {}).items || {});
  section.hidden = !liste.length;
  document.getElementById('dlc-count').textContent = liste.length ? String(liste.length) : '';
  for (const d of liste) {
    const row = el('div', 'row dlc-row');
    const art = el('span', 'soon-art');
    if (d.image) art.append(thumb(d.image));
    else art.append(el('span', 'letter', (d.name || '?').trim().charAt(0).toUpperCase()));
    row.append(art);
    const body = el('span', 'soon-body');
    body.append(el('span', 'label', displayTitle(d.short || d.name)));
    if (d.parentName) body.append(el('span', 'soon-price', t('dlcFor', d.parentName)));
    body.title = d.name;
    row.append(body);
    const ouvrir = el('button', 'btn-sm', t('dlcOpen'));
    ouvrir.title = t('dlcOpenTitle');
    ouvrir.addEventListener('click', () => openTab(d.url));
    const masquer = el('button', 'icon-button dlc-hide', '\u2715');
    masquer.title = t('dlcHide');
    masquer.setAttribute('aria-label', `${t('dlcHide')} : ${d.name}`);
    masquer.addEventListener('click', () => {
      saveUi({ hiddenDlc: [...masques, d.id].slice(-2000) });
      renderDlc(all);
    });
    row.append(ouvrir, masquer);
    host.append(row);
  }
}

/* Vos souhaits (2.94.0), chacun avec ses chances de passer gratuit
   (watch/odds.js) -- une ESTIMATION, en trois niveaux, avec ses raisons. */
const ODDS_LABELS = { high: 'oddsHigh', medium: 'oddsMedium', low: 'oddsLow', unknown: 'oddsUnknown', f2p: 'oddsF2p' };
const MAX_WISHES_SHOWN = EN_ONGLET ? 2000 : 60;

function oddsReason(r) {
  const [a, b, c] = r.args || [];
  const prix = (n, cur) => (typeof n === 'number' ? money(n, cur || null) : '');
  if (r.key === 'oddsGivenBefore') {
    const quand = typeof b === 'number' ? new Date(b).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' }) : '';
    return quand ? t('oddsGivenBeforeOn', a, quand, STORE_LABELS[c] || c || '?') : t('oddsGivenBefore', a);
  }
  if (r.key === 'oddsExpensive' || r.key === 'oddsCheap') return t(r.key, prix(a, b));
  return t(r.key, ...(r.args || []).map((x) => String(x ?? '')));
}

/**
 * La ligne de prix d'un souhait, ou null : "Meilleur prix : 4,99 EUR chez Steam - 50 % - plus bas : 3,99 EUR". Les montants
 * passent par moneyInBase : un prix en dollars (CheapShark) se lit en euros, avec le signe "environ".
 */
function wishPriceLine(p) {
  if (!p || p.found === false || !p.best || !Number.isFinite(p.best.amount)) return null;
  const fmt = moneyInBase(ratesCache, Date.now());
  const parts = [t('priceBest', fmt(p.best.amount, p.currency), String(p.best.shop || ''))];
  if (Number.isFinite(p.best.cut) && p.best.cut > 0) parts.push(`−${Math.round(p.best.cut)} %`);
  if (Number.isFinite(p.low)) parts.push(t('priceLow', fmt(p.low, p.currency)));
  const autres = (Array.isArray(p.deals) ? p.deals : []).slice(0, 5)
    .filter((d) => d && Number.isFinite(d.amount))
    .map((d) => `${d.shop} : ${fmt(d.amount, p.currency)}`);
  const title = [...autres, t('priceVia', sourceLabel(p))].join('\n');
  const url = p.best.url && /^https:\/\//i.test(p.best.url) ? p.best.url : null;
  return { text: parts.join(' · '), title, url };
}

function renderWishes(all) {
  const section = document.getElementById('wishes-section');
  const host = document.getElementById('wishes-list');
  if (!section || !host) return;
  host.textContent = '';
  const targets = wishTargets({
    wishlist: get(all, KEY_WISHLIST, []), steamWishlist: get(all, KEY_STEAM_WISHLIST, null), gogWishlist: get(all, KEY_GOG_WISHLIST, null),
  });
  section.hidden = !targets.length;
  document.getElementById('wishes-count').textContent = targets.length ? String(targets.length) : '';
  if (!targets.length) return;
  const index = recurrenceIndex({ outcomes: get(all, KEY_OUTCOMES, {}), library: get(all, KEY_LIBRARY, {}), normalise: normaliseTitle });
  const rangs = rankWishes(targets, { cache: get(all, KEY_ODDS, {}), givers: get(all, KEY_GIVERS, {}), index, now: Date.now() });
  for (const w of rangs.slice(0, MAX_WISHES_SHOWN)) {
    const row = el('div', `row wish-row o-${w.level}`);
    const body = el('span', 'soon-body');
    const tete = el('span', 'label', displayTitle(w.title));
    body.append(tete);
    const raisons = (w.reasons || []).map(oddsReason).filter(Boolean);
    if (raisons.length) body.append(el('span', 'soon-price wish-why', raisons.join(' · ')));
    // Le prix du moment (2.124.0) : seulement si la case est cochee, et seulement ce que la source a vraiment rendu.
    const prix = behaviourCache.wishPrices === true ? wishPriceLine(get(all, KEY_PRICES, {})[w.key]) : null;
    if (prix) {
      const ligne = el('span', 'soon-price wish-price', prix.text);
      ligne.title = prix.title;
      body.append(ligne);
    }
    row.append(body);
    const badge = el('span', 'wish-odds', t(ODDS_LABELS[w.level]));
    badge.title = t('oddsHint');
    row.append(badge);
    if (prix && prix.url) {
      const offre = el('button', 'btn-sm', t('priceOpenDeal'));
      offre.addEventListener('click', () => openTab(prix.url));
      row.append(offre);
    }
    if (w.info && w.info.appid) {
      const fiche = el('button', 'btn-sm', t('scanOpen'));
      fiche.addEventListener('click', () => openTab(`https://store.steampowered.com/app/${w.info.appid}/`));
      row.append(fiche);
    }
    if (w.origin === 'manual') {
      const retirer = el('button', 'icon-button', '\u2715');
      retirer.title = t('wishRemove');
      retirer.setAttribute('aria-label', `${t('wishRemove')} : ${w.title}`);
      retirer.addEventListener('click', async () => { retirer.disabled = true; await tell('fgc-wish', { title: w.title, on: false }); });
      row.append(retirer);
    }
    host.append(row);
  }
  if (rangs.length > MAX_WISHES_SHOWN) host.append(el('p', 'hint', t('wishesMore', String(rangs.length - MAX_WISHES_SHOWN))));
}

/* Les prix des souhaits (2.124.0) : la case, la cle (jamais affichee : on dit seulement qu'elle existe), la source, la mention.
   Le dernier message d'une action (cle enregistree, essai) reste jusqu'au prochain rendu qui n'a rien de plus urgent a dire. */
let itadNote = '';
let itadNoteTimer = null;
function sayItad(text) {
  itadNote = text;
  clearTimeout(itadNoteTimer);
  itadNoteTimer = setTimeout(() => { itadNote = ''; scheduleRefresh(); }, 10000);
}

let itadKept = false;

function renderWishPrices(all) {
  const box = document.getElementById('wish-prices-on');
  if (!box) return;
  const on = behaviourCache.wishPrices === true;
  box.checked = on;
  document.getElementById('wish-prices-fields').hidden = !on;
  const stored = get(all, KEY_ITAD, null);
  const hasKey = !!(stored && typeof stored.key === 'string' && stored.key);
  itadKept = hasKey;
  document.getElementById('itad-key').placeholder = hasKey ? t('itadKeyStored') : t('itadKeyPlaceholder');
  document.getElementById('itad-clear').hidden = !hasKey;
  document.getElementById('itad-test').hidden = !hasKey;
  const refused = hasKey && Number.isFinite(stored.refused);
  let state = itadNote;
  if (!state) state = refused ? t('priceKeyRefused') : t(hasKey ? 'priceSourceItad' : 'priceSourceShark');
  document.getElementById('itad-state').textContent = state;

  // La mention des sources : celles dont on affiche vraiment un prix.
  const prix = get(all, KEY_PRICES, {});
  const sources = new Set();
  for (const [k, v] of Object.entries(prix)) {
    if (k.startsWith('__') || !v || v.found === false || !v.best) continue;
    sources.add(sourceLabel(v));
  }
  const credit = document.getElementById('wish-prices-credit');
  credit.hidden = !on || !sources.size;
  credit.textContent = sources.size ? t('priceCredit', [...sources].join(' / ')) : '';
}

function renderUpcoming(all) {
  const next = upcomingWindows(get(all, KEY_SOURCES, {}), Date.now());

  const section = document.getElementById('upcoming-section');
  const host = document.getElementById('upcoming');
  host.textContent = '';

  if (!next.length) { section.hidden = true; return; }
  section.hidden = false;
  document.getElementById('upcoming-count').textContent = String(Math.min(next.length, 6));

  for (const w of next.slice(0, 6)) {
    /* La ligne mene a la fiche quand l'adresse existe.
     *
     * C'est ce qu'on veut faire en lisant « Cardpocalypse, jeudi 17:00 » :
     * aller voir de quoi il s'agit. La section l'annoncait depuis des versions
     * sans jamais y mener, parce que la source ne gardait pas l'adresse -- ce
     * que la 2.35.0 corrige en amont.
     *
     * Sans adresse, la ligne reste un div : un bouton qui n'ouvre rien
     * apprendrait a se mefier de tous les autres. */
    const row = el(w.url ? 'button' : 'div', `row${w.url ? ' go' : ''}`);
    if (w.url) {
      row.title = t('upcomingOpen', displayTitle(w.title || ''));
      row.addEventListener('click', () => openTab(w.url));
    }
    /* La meme grammaire qu'une carte de jeu, en plus sobre : la jaquette,
       le titre, le magasin -- puis la date et, quand la ligne mene quelque
       part, une fleche qui le dit sans avoir a survoler. */
    const art = el('span', 'soon-art');
    if (w.image) art.append(thumb(w.image));
    else art.append(el('span', 'letter', mysteryNumber(w.title) !== null ? '?' : (w.title || '?').trim().charAt(0).toUpperCase()));
    row.append(art);
    const body = el('span', 'soon-body');
    body.append(el('span', 'label', w.title ? displayTitle(w.title) : t('upcomingUnannounced')));
    if (w.store) body.append(storeTag(w.store));
    row.append(body);
    row.append(el('span', 'aside hi', shortDateTime(w.start)));
    if (w.url) row.append(el('span', 'soon-go', '↗'));
    host.append(row);
  }
}

/* -------------------------------------------------------------------- log */

/* --------------------------------------------------- deja recupere (2.81.0) */

/** La jaquette, ou l'initiale du jeu si elle manque ou ne se charge pas. */
function coverTile(src, title) {
  const art = el('span', 'soon-art');
  const lettre = () => el('span', 'letter', String(title || '?').trim().charAt(0).toUpperCase() || '?');
  if (!src) { art.append(lettre()); return art; }
  const img = thumb(src, 480);
  fillAround(art, img);
  img.addEventListener('error', () => img.replaceWith(lettre())); // le tampon pose dessus reste
  art.append(img);
  return art;
}

/* Les titres deja demandes au worker pendant cette ouverture du popup : une
   demande par titre, pas une par rendu. */
const COVERS_ASKED = new Set();

/** Les historiques du moteur, ranges par nom de plateforme. */
const historiesOf = (all) => Object.fromEntries(Object.entries(HISTORY_KEYS).map(([nom, cle]) => [nom, get(all, cle, {})]));

/** « Recupere le 24 dec. », « Deja a vous, vu le... » : la date, et ce qu'elle veut dire. L'annee seulement si ce n'est pas celle-ci. */
function claimedText(game) {
  const jour = new Date(game.ts);
  const annee = jour.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return t(claimedLine(game), jour.toLocaleDateString(intlLocale(), { day: 'numeric', month: 'short', ...annee }));
}

/** Le nom a montrer. Un identifiant opaque ou un code ne se deguise pas en titre : on nomme le magasin. */
function claimedName(game) {
  if (game.title) return displayTitle(game.title);
  const nu = game.key.replace(/^(slug|offer):/, '').replace(/^card:/, '');
  const opaque = /^code:/.test(nu) || /^amzn1\./i.test(nu) || /^[0-9a-f]{16,}$/i.test(nu);
  return opaque ? (STORE_LABELS[game.store] || game.store) : prettySlug(nu);
}

/* Les mois que l'utilisateur a ouverts ou fermes : un nouveau rendu ne les remet pas en place. */
const MONTHS_OPEN = new Map();

/** Une carte de « Deja recupere » : l'image et son tampon, le nom entier, la date et ce qu'elle dit, le magasin, le prix. */
function claimedCard(game, covers, now, aDemander, comptes = {}) {
  const nom = claimedName(game);
  const li = el('li', 'got');
  const image = game.image || (game.title ? coverFor(covers, nom) : null);
  if (!image && game.title && !COVERS_ASKED.has(nom) && needsCover(covers, nom, now)) {
    COVERS_ASKED.add(nom);
    aDemander.push(nom);
  }
  const vignette = coverTile(image, nom);
  const vu = game.how === HOW.SEEN;
  vignette.append(el('span', `stamp ${vu ? 'own' : 'ok'} on-art`, t(vu ? 'stampOwned' : 'stampClaimed')));
  const corps = el('div', 'got-body');
  const compte = game.how === HOW.TAKEN && !game.by && game.title ? takenOn(comptes, game.store, game.title) : null;
  corps.append(el('span', 'what', nom), el('span', 'got-when', claimedText(game)));
  if (compte) corps.append(el('span', 'got-when', t('gotAccount', compte)));
  const bas = el('span', 'got-foot');
  bas.append(storeTag(game.store));
  if (game.worth) {
    const prix = worthLabel(game.worth, now);
    const n = el('span', prix.approx ? 'worth approx' : 'worth', prix.text);
    if (prix.title) n.title = prix.title;
    bas.append(n);
  }
  corps.append(bas);
  li.append(vignette, corps);
  return li;
}

/* Range par mois (2.154.0) : le plus recent ouvert, les autres a un clic. Un mois ferme ne construit pas ses cartes. */
function renderLog(all) {
  const host = document.getElementById('log');
  host.textContent = '';
  const histories = historiesOf(all);
  const covers = get(all, KEY_COVERS, {});
  const comptes = get(all, KEY_TAKEN_ON, {});
  const games = claimedGames(histories, get(all, KEY_CATALOG, {}), get(all, KEY_LIBRARY, {}));
  const now = Date.now();

  // Vider n'efface que l'historique de CE PC : le bouton suit ses lignes, pas celles des autres appareils.
  document.getElementById('reset-log').hidden = !Object.values(histories).some((h) => Object.keys(h || {}).length);
  // Replie, le pli dit encore combien : « 24 », comme les autres sections.
  document.getElementById('claimed-count').textContent = games.length ? String(games.length) : '';
  if (!games.length) {
    host.append(el('p', 'empty', t('emptyLog')));
    return;
  }

  byMonth(games).forEach((mois, i) => {
    const pli = el('details', 'got-month');
    const titre = el('summary');
    titre.append(
      el('span', 'got-month-name', new Date(mois.ts).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' })),
      el('span', 'count', String(mois.games.length)),
    );
    const grille = el('ul', 'got-grid');
    const remplir = () => {
      if (grille.childElementCount) return;
      const aDemander = [];
      for (const g of mois.games) grille.append(claimedCard(g, covers, now, aDemander, comptes));
      // Le worker cherche, ecrit ; le changement de stockage redessine la liste.
      if (aDemander.length) tell('fgc-covers', { titles: aDemander });
    };
    pli.open = MONTHS_OPEN.has(mois.id) ? MONTHS_OPEN.get(mois.id) : i === 0;
    if (pli.open) remplir();
    titre.addEventListener('click', () => { MONTHS_OPEN.set(mois.id, !pli.open); remplir(); });
    pli.append(titre, grille);
    host.append(pli);
  });
}

/* ------------------------------------------------------------------- codes */

/**
 * Ajoute a la main les cles recues ailleurs.
 *
 * Humble Choice, IndieGala, Fanatical : rien de tout cela ne passe par Luna, et
 * ces cles n'avaient donc aucun endroit ou entrer. Le champ accepte un COLLAGE
 * entier -- titres, puces, lignes vides -- parce qu'une expression reguliere
 * sait ignorer ce bruit, et que demander a l'utilisateur de nettoyer serait lui
 * faire faire le travail de la machine.
 */
async function addCodesByHand(texte, store) {
  const trouves = parseCodes(texte);
  if (!trouves.length) { flashCodes(t('codesNoneFound')); return; }

  const avant = get(await readAll(), KEY_CODES, []);
  const apres = addCodes(avant, trouves.map((code) => ({
    store,
    code,
    title: null,
    ts: Date.now(),
    attempts: 0,
    manual: true,
  })));

  const ajoutes = apres.length - avant.length;
  await setValue(KEY_CODES, JSON.stringify(apres));
  flashCodes(ajoutes ? t('codesAdded', String(ajoutes)) : t('codesAllKnown'));
  await load();
}

function flashCodes(message) {
  const zone = document.getElementById('codes-flash');
  if (!zone) return;
  zone.textContent = message;
  setTimeout(() => { zone.textContent = ''; }, 4000);
}

function renderCodes(codes, all) {
  const host = document.getElementById('codes');
  host.textContent = '';
  document.getElementById('codes-count').textContent = codes.length ? String(codes.length) : '';
  document.getElementById('n-codes').textContent = codes.length || '';

  if (!codes.length) {
    host.append(el('p', 'empty', t('emptyCodes')));
    return;
  }

  /* Les doublons probables : le jeu du code est deja au compte du MEME magasin (registre, collection importee). */
  const doublons = duplicateCodes(codes, ownedForCodes(all && all[KEY_LIBRARY], all && all[KEY_COLLECTION], normaliseTitle), normaliseTitle);

  codes.forEach((entry, i) => {
    const ticket = el('div', 'ticket');
    ticket.style.animationDelay = `${i * 45}ms`;

    const head = el('div', 'ticket-head');
    head.append(el('span', 'ticket-title', entry.title || t('untitledGame')));
    head.append(storeTag(entry.store));
    ticket.append(head);

    const row = el('div', 'code-row');
    row.append(el('code', 'code', entry.code));
    const copy = el('button', 'copy', t('copy'));
    copy.addEventListener('click', async () => {
      // Refusee si le popup n'a pas le focus : pas de « copie » affiche a tort.
      try { await navigator.clipboard.writeText(entry.code); } catch { return; }
      copy.textContent = t('copied');
      copy.classList.add('done');
      setTimeout(() => { copy.textContent = t('copy'); copy.classList.remove('done'); }, 1400);
    });
    row.append(copy);
    ticket.append(row);

    if (entry.deadline) {
      const left = daysUntil(entry.deadline);
      const line = el('div', `deadline${left !== null && left <= 7 ? ' urgent' : ''}`);
      line.textContent = left === null ? t('deadlineBefore', entry.deadline)
        : left < 0 ? t('deadlineExpired', entry.deadline)
        : left === 0 ? t('deadlineLastDay', entry.deadline)
        : t('deadlineDaysLeft', String(left), entry.deadline);
      ticket.append(line);
    }

    if (doublons.has(entry.code)) ticket.append(el('div', 'deadline urgent', t('hotteDuplicate')));

    const actions = el('div', 'code-row');
    actions.style.marginTop = '8px';

    /* La destination vient de la TABLE, plus d'un ternaire binaire.
     *
     * Jusqu'a la 2.33.0, tout ce qui n'etait pas GOG ouvrait la page de
     * Microsoft : un code Ubisoft, EA ou Battle.net menait donc a un formulaire
     * qui le refuse. Un magasin dont l'adresse n'a pas ete mesuree n'a plus de
     * bouton du tout -- ne rien promettre vaut mieux que promettre a cote. */
    const cible = redeemUrlFor(entry.store);
    const go = el('button', null, t(entry.store === 'gog' ? 'redeemOnGog' : 'openRedeemPage'));
    go.style.flex = '1';
    go.disabled = !cible;
    if (!cible) go.title = t('redeemUnknownHint');
    go.addEventListener('click', () => { if (cible) openTab(cible); });

    const drop = el('button', 'btn-sm danger', t('remove'));
    drop.addEventListener('click', async () => {
      const before = get(await readAll(), KEY_CODES, []);
      await setValue(KEY_CODES, JSON.stringify(before.filter((c) => c.code !== entry.code)));
      offerUndo(t('undoRemovedCode', entry.title || entry.code), () => setValue(KEY_CODES, JSON.stringify(before)));
      await load();
    });

    /* A offrir : le code quitte la liste a echanger (le moteur ne l'echangera donc plus) et rejoint la hotte. */
    const give = el('button', 'btn-sm', t('hotteGive'));
    give.title = t('hotteGiveHint');
    give.addEventListener('click', () => giveCode(entry));

    actions.append(go, give, drop);
    ticket.append(actions);
    host.append(ticket);
  });
}

/* --------------------------------------------------------------- la hotte */

/* Les QR codes ouverts : l'etat d'un rendu, jamais enregistre. */
const hotteQrOpen = new Set();

async function giveCode(entry) {
  const all = await readAll();
  const avantCodes = get(all, KEY_CODES, []);
  const avantHotte = all[KEY_HOTTE] || null;
  await setValue(KEY_CODES, JSON.stringify(avantCodes.filter((c) => c.code !== entry.code)));
  await setValue(KEY_HOTTE, shelve(readHotte(avantHotte), entry, Date.now()));
  offerUndo(t('hotteShelved', entry.title || t('untitledGame')), async () => {
    await setValue(KEY_CODES, JSON.stringify(avantCodes));
    await setValue(KEY_HOTTE, readHotte(avantHotte));
  });
  await load();
}

async function writeHotte(next) {
  await setValue(KEY_HOTTE, next);
  await load();
}

function renderHotte(all) {
  const host = document.getElementById('hotte');
  const hotte = readHotte(all[KEY_HOTTE]);
  host.textContent = '';
  document.getElementById('hotte-count').textContent = hotte.items.length ? String(hotte.items.length) : '';
  if (!hotte.items.length) {
    host.append(el('p', 'empty', t('hotteEmpty')));
    return;
  }

  // Ceux qui attendent un ami d'abord, ceux deja donnes ensuite.
  const items = [...hotte.items].sort((a, b) => (a.given ? 1 : 0) - (b.given ? 1 : 0) || b.at - a.at);
  for (const it of items) {
    const ticket = el('div', `ticket${it.given ? ' given' : ''}`);
    const head = el('div', 'ticket-head');
    head.append(el('span', 'ticket-title', it.title || t('untitledGame')));
    head.append(storeTag(it.store));
    ticket.append(head);

    const row = el('div', 'code-row');
    row.append(el('code', 'code', it.code));
    const copy = el('button', 'copy', t('copy'));
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(it.code); } catch { return; }
      copy.textContent = t('copied');
      setTimeout(() => { copy.textContent = t('copy'); }, 1400);
    });
    row.append(copy);
    ticket.append(row);

    if (it.given) ticket.append(el('div', 'deadline', t('hotteGivenOn', shortDateTime(it.given))));
    else if (it.deadline) ticket.append(el('div', 'deadline', t('deadlineBefore', it.deadline)));

    // Le QR code ne se dessine que sur demande, et disparait au rendu suivant du popup.
    if (hotteQrOpen.has(it.code)) {
      const box = el('div', 'hotte-qr');
      box.append(qrSvg(qrText(it.code)));
      ticket.append(box);
    }

    const actions = el('div', 'code-row');
    actions.style.marginTop = '8px';
    actions.style.flexWrap = 'wrap'; // quatre boutons : ils passent a la ligne plutot que de deborder du ticket
    const qr = el('button', 'btn-sm', t(hotteQrOpen.has(it.code) ? 'hotteQrHide' : 'hotteQrShow'));
    qr.addEventListener('click', () => {
      if (hotteQrOpen.has(it.code)) hotteQrOpen.delete(it.code); else hotteQrOpen.add(it.code);
      renderHotte(all);
    });
    const given = el('button', 'btn-sm', t(it.given ? 'hotteNotGiven' : 'hotteGiven'));
    given.addEventListener('click', () => writeHotte(setGiven(hotte, it.code, it.given ? null : Date.now())));
    const back = el('button', 'btn-sm', t('hotteTakeBack'));
    back.title = t('hotteTakeBackHint');
    back.addEventListener('click', async () => {
      const sorti = takeOut(hotte, it.code);
      if (sorti.entry) {
        const codes = get(await readAll(), KEY_CODES, []);
        await setValue(KEY_CODES, JSON.stringify(addCodes(codes, [sorti.entry])));
      }
      hotteQrOpen.delete(it.code);
      await writeHotte(sorti.hotte);
    });
    const drop = el('button', 'btn-sm danger', t('remove'));
    drop.addEventListener('click', async () => {
      const avant = readHotte(all[KEY_HOTTE]);
      hotteQrOpen.delete(it.code);
      await writeHotte(takeOut(hotte, it.code).hotte);
      offerUndo(t('undoRemovedCode', it.title || t('untitledGame')), () => setValue(KEY_HOTTE, avant));
    });
    actions.append(qr, given, back, drop);
    ticket.append(actions);
    host.append(ticket);
  }
}

/* ------------------------------------------------------------------ status */

function renderStatus(all) {
  const state = get(all, KEY_STATE, {});
  const zone = document.getElementById('status');
  zone.textContent = '';

  // By nodes, never innerHTML: lastError can carry text from a third-party API.
  const strong = (text) => el('b', null, text);

  if (!state.lastCycle) {
    zone.append(t('statusNeverRan'));
  } else {
    zone.append(t('statusChecked', ''), strong(since(state.lastCycle)));
    if (state.nextCycle) zone.append(' · ', t('statusNext', ''), strong(since(state.nextCycle)));
  }
  if (state.lastError) {
    zone.append(el('span', 'ko', ` · ${state.lastError}`));
  }
}

/* ------------------------------------------------------------------ stores */

/* Le canari, en tete des magasins.
 *
 * Il n'apparait que lorsqu'il a quelque chose a dire : deux echecs de
 * selecteur d'affilee sur un magasin qui marchait. Le motif technique est
 * recopie tel quel -- c'est lui qui nomme le bouton manquant, et une capture
 * de cette ligne a suffi a corriger la 2.13.2. */
function renderCanary(all) {
  const host = document.getElementById('canary');
  host.textContent = '';

  const alertes = canaryAlerts(get(all, KEY_CANARY, {}));
  // Un canari sous un pli ferme ne sert a rien : le pli s'ouvre.
  foldOpen('fold-stores', alertes.length > 0);

  for (const a of alertes) {
    const bloc = el('div', 'canary');
    const titre = el('div', 'canary-head');
    titre.append(el('span', 'canary-store', STORE_LABELS[a.store] || a.store));
    titre.append(el('span', 'canary-count', t('canaryStreak', String(a.streak))));

    const seen = el('button', 'btn-sm', t('canaryAck'));
    seen.addEventListener('click', () => {
      // L'etat n'a qu'un ecrivain, le service worker. Le popup demande.
      api.runtime.sendMessage({ type: 'fgc-canary-ack', store: a.store }, () => {
        void api.runtime.lastError;
        load();
      });
    });
    titre.append(seen);
    bloc.append(titre);

    if (a.lastDetails) bloc.append(el('p', 'canary-why', a.lastDetails));
    bloc.append(el('p', 'hint', t('canaryHint')));

    /* « Voici les boutons que j'ai vus. Lequel fallait-il cliquer ? »
     *
     * C'est le seul endroit du produit ou l'utilisateur REPARE l'extension.
     * Quand un magasin refait sa page, le moteur ne reconnait plus son bouton
     * et il n'y a plus rien a faire jusqu'a la version suivante. Ici, un clic
     * suffit -- parce que le moteur reconnait les boutons par leur TEXTE, et
     * qu'il a garde ceux qu'il a refuses.
     *
     * Le libelle propose n'est jamais accepte aveuglement : `learn` refuse
     * tout ce qui parle d'argent, et le moteur refuse une seconde fois au
     * moment du clic. Il faut que les deux cedent pour qu'un achat parte. */
    const surface = TEACH_SURFACES[a.store];
    const vus = surface ? (get(all, KEY_SEEN, {})[surface] || []) : [];

    if (surface && vus.length) {
      bloc.append(el('p', 'hint', t('teachAsk')));
      for (const libelle of vus.slice(0, 5)) {
        const essai = wouldAccept(surface, libelle);
        const choix = el('button', 'btn-sm choice', `« ${libelle} »`);
        choix.disabled = !essai.ok;
        if (!essai.ok) choix.title = t('teachRefused');
        choix.addEventListener('click', async () => {
          await tell('fgc-teach', { surface, label: libelle });
          await load();
        });
        bloc.append(choix);
      }
    }

    /* Ce qui a ete appris se voit, et se retire. Un apprentissage invisible
       serait une regle secrete appliquee a chaque clic. */
    const appris = surface ? (get(all, KEY_TAUGHT, {})[surface] || []) : [];
    for (const libelle of appris) {
      const ligne = el('p', 'hint', t('teachLearned', libelle));
      const oubli = el('button', 'btn-sm', t('teachForget'));
      oubli.addEventListener('click', async () => {
        await tell('fgc-teach', { surface, label: libelle, on: false });
        await load();
      });
      ligne.append(' ');
      ligne.append(oubli);
      bloc.append(ligne);
    }
    host.append(bloc);
  }
}

/**
 * Une ligne d'etat de session.
 *
 * Trois etats, trois traitements, et la nuance compte :
 *   - connecte  : discret, avec la date de la mesure. Une mesure sans date ne
 *                 dit rien d'aujourd'hui, et le dire vaut mieux que se taire.
 *   - deconnecte: en rouge, avec un lien pour aller se reconnecter. C'est le
 *                 seul etat qui appelle un geste.
 *   - inconnu   : neutre. On n'envoie PAS se reconnecter quelqu'un qui l'est
 *                 peut-etre deja : c'est exactement l'erreur de la 2.22.2.
 */
function renderSessionsHead(sessions, watched) {
  const quand = document.getElementById('sessions-when');
  if (!quand) return;
  const bilan = summarise(sessions, { watchedStores: watched });
  const dates = bilan.rows.map((r) => r.at).filter((x) => typeof x === 'number');
  /* La plus ANCIENNE des mesures, pas la plus recente : c'est elle qui dit
     depuis quand le tableau peut mentir. */
  const plusAncienne = dates.length ? Math.min(...dates) : null;
  quand.textContent = plusAncienne
    ? t('sessionsChecked', since(plusAncienne) || '')
    : t('sessionsNever');
  /* Passe six heures, la mesure ne dit plus rien d'aujourd'hui. Le dire vaut
     mieux que laisser croire que le tableau est a jour. */
  quand.classList.toggle('hi', isStale({ at: plusAncienne }, Date.now()));
}

function sessionLine(entry, storeId, name = null) {
  const line = el('div', 'session');
  const etat = entry.status === SESSION.OK ? (name ? `${t('sessionIn')} : ${name}` : t('sessionIn'))
    : entry.status === SESSION.OUT ? t('sessionOut')
    : t('sessionUnknown');
  const teinte = entry.status === SESSION.OK ? 'ok' : entry.status === SESSION.OUT ? 'out' : '';
  line.append(el('span', `who ${teinte}`.trim(), etat));

  if (entry.at) line.append(el('span', null, since(entry.at)));
  else line.append(el('span', null, t('sessionNever')));

  /* Pourquoi, quand ce n'est pas « connecte » (2.99.6) : la note de la sonde,
     que personne ne voyait. C'est elle qui dit si une page a ete chargee et ce
     qu'elle a montre -- de quoi comprendre un « inconnu » sans ouvrir le journal. */
  if (entry.status !== SESSION.OK && entry.note) line.append(el('span', 'why', entry.note));

  if (entry.status === SESSION.OUT && LOGIN_URLS[storeId]) {
    const lien = el('button', 'btn-sm', t('sessionSignIn'));
    lien.addEventListener('click', () => openTab(LOGIN_URLS[storeId]));
    line.append(lien);
  }
  return line;
}

/* L'essai a blanc (2.64.0), sous les sessions.
 *
 * Une ligne par magasin teste : un point, le nom, l'etat en un mot, puis la
 * phrase qui dit ce que la page a montre. Quand aucun bouton n'est reconnu,
 * les boutons VUS suivent -- ce sont eux qui disent quel libelle a change,
 * comme la ligne du canari. */
const DRY_TEXTS = Object.freeze({
  [DRY.READY]: ['dryStateReady', 'ok'],
  [DRY.OWNED]: ['dryStateOwned', 'ok'],
  [DRY.LOGIN]: ['dryStateLogin', 'paused'],
  [DRY.CHALLENGE]: ['dryStateChallenge', 'paused'],
  [DRY.NO_BUTTON]: ['dryStateNoButton', 'bad'],
  [DRY.REFUSED]: ['dryStateRefused', 'bad'],
  [DRY.WRONG_PAGE]: ['dryStateWrongPage', 'bad'],
  [DRY.NOTHING]: ['dryStateNothing', 'off'],
  [DRY.ERROR]: ['dryStateError', 'bad'],
  [DRY.RUNNING]: ['dryStateRunning', 'paused'],
});

/* Un essai qui n'a pas abouti dit pourquoi dans la langue du popup. Sans code
   -- une exception, ou un resultat ecrit avant la 2.66.1 --, la phrase
   technique s'affiche telle quelle. */
const DRY_ERROR_TEXTS = Object.freeze({
  [DRY_ERRORS.NO_ANSWER]: 'dryErrorNoAnswer',
  [DRY_ERRORS.LOAD]: 'dryErrorLoad',
  [DRY_ERRORS.STEAM_AGE]: 'dryErrorSteamAge',
  [DRY_ERRORS.ENGINE_ABSENT]: 'dryErrorEngineAbsent',
  [DRY_ERRORS.ENGINE_SILENT]: 'dryErrorEngineSilent',
});

function dryText(r) {
  const titre = r.title || '';
  switch (r.status) {
    case DRY.READY: return t('dryTextReady', r.label || '', titre);
    case DRY.OWNED: return t('dryTextOwned', titre);
    case DRY.LOGIN: return t('dryTextLogin');
    case DRY.CHALLENGE: return t('dryTextChallenge');
    case DRY.NO_BUTTON: return t('dryTextNoButton', titre);
    case DRY.REFUSED: return t('dryTextRefused', r.label || '');
    case DRY.WRONG_PAGE: return t('dryTextWrongPage', titre);
    case DRY.NOTHING: return t('dryTextNothing');
    case DRY.ERROR: return t('dryTextError', DRY_ERROR_TEXTS[r.reason] ? t(DRY_ERROR_TEXTS[r.reason]) : r.details || '');
    default: return '';
  }
}

/** Ce que le dernier clic a appris sans rien ecrire : arret d'urgence, ou aucun magasin. */
let dryNotice = null;

function renderDryRun(all, behaviour) {
  const quand = document.getElementById('dry-run-when');
  const host = document.getElementById('dry-run-results');
  const bouton = document.getElementById('dry-run');
  if (!quand || !host) return;
  const etat = get(all, KEY_DRY_RUN, null);
  host.textContent = '';

  const enCours = Boolean(etat && etat.running);
  bouton.disabled = enCours;
  bouton.textContent = t(enCours ? 'dryRunRunning' : 'dryRunButton');
  quand.textContent = dryNotice && !enCours ? dryNotice
    : etat && etat.at && !enCours ? t('dryRunWhen', since(etat.at) || '')
      : enCours ? '' : t('dryRunNever');

  if (!etat || !etat.results) return;
  const ordre = storesToTest(behaviour || {});
  const stores = Object.keys(etat.results).sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));
  for (const store of stores) {
    const r = etat.results[store] || {};
    const [cle, teinte] = DRY_TEXTS[r.status] || DRY_TEXTS[DRY.ERROR];
    const row = el('div', 'row');
    row.append(el('span', `dot ${teinte === 'ok' ? '' : teinte}`.trim()));
    row.append(el('span', 'label', STORE_LABELS[store] || store));
    row.append(el('span', `aside ${recognised(r.status) ? 'ok' : teinte === 'bad' ? 'bad' : ''}`.trim(), t(cle)));
    host.append(row);
    const phrase = dryText(r);
    if (phrase) host.append(el('p', 'dry-text', phrase));
    if (Array.isArray(r.visible) && r.visible.length && !recognised(r.status)) {
      host.append(el('p', 'dry-text', t('drySeen', r.visible.join(' · '))));
    }
  }
}

function renderStores(all, behaviour) {
  const host = document.getElementById('stores');
  host.textContent = '';
  const cooldowns = get(all, 'FGC_auto_state', {});
  const watched = behaviour.watchedStores || DEFAULT_WATCHED;
  const sessions = get(all, KEY_SESSIONS, {});
  renderSessionsHead(sessions, watched);

  foldSay('fold-stores', t('foldStoresCount', String(watched.length)));
  /* Une session perdue ouvre le pli -- et SEULEMENT elle. `actionable` ne
     compte que les `logged_out` : un `inconnu` n'appelle aucun geste, et
     ouvrir le pli pour lui ferait passer une ignorance pour une alerte. */
  foldOpen('fold-stores', summarise(sessions, { watchedStores: watched }).actionable.length > 0);

  for (const store of PRIMARY) {
    const row = el('div', 'row');

    const on = watched.includes(store.id);
    const autoOff = store.mode ? all[store.mode] === false : false;
    const remaining = Math.max(0, (cooldowns[store.id] || 0) - Date.now());

    row.append(el('span', `dot ${!on ? 'off' : autoOff || remaining ? 'paused' : 'ready'}`));

    const name = el('button', 'label', STORE_LABELS[store.id] || store.id);
    name.style.cssText = 'background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit;font:inherit;';
    name.addEventListener('click', () => openTab(store.url));
    row.append(name);

    const claimed = store.history
      ? Object.values(get(all, store.history, {})).filter((e) => e && (e.status === 'claimed' || e.status === 'redeemed') && !alreadyYours(e)).length
      : 0;

    // The risky opt-in shows on the row itself: nobody should have to open
    // the settings to learn that Steam is being clicked.
    const steamAuto = store.id === STORES.STEAM && behaviour.steamAutoClaim === true;
    const state = !on ? t('storeOff')
      : steamAuto ? t('storeSteamAuto')
      : !store.claim || (store.id === STORES.GOG && behaviour.gogAutoClaim !== true) ? t('storeDetectOnly')
      : autoOff ? t('storeAutoOff')
      : remaining ? t('storePaused', readableDelay(remaining))
      : claimed ? t('storeReadyCount', String(claimed))
      : t('storeReady');

    row.append(el('span', 'aside', state));
    host.append(row);

    /* L'etat de session, sous la ligne du magasin.
     *
     * C'est la reponse a la question que l'extension ne savait pas poser, et
     * qui a coute trois versions en septembre : « suis-je connecte ? ». Elle
     * ne s'affiche que pour les magasins qu'on sait sonder, et seulement s'ils
     * sont suivis -- afficher l'etat d'un magasin decoche reviendrait a avoir
     * lu un compte que personne n'a demande. */
    if (on && PROBED_STORES.includes(store.id)) {
      host.append(sessionLine(readSession(sessions, store.id), store.id, accountName(all, store.id)));
    }
  }

  /* Secondary stores. The label says "watched and notified, never claimed",
     because none of them has a claim module -- promising more would be a lie
     the first autonomous night would expose. */
  const grid = document.getElementById('extra-stores');
  const say = document.getElementById('extra-stores-say');
  grid.textContent = '';
  let count = 0;

  for (const store of SECONDARY) {
    const on = watched.includes(store.id);
    if (on) count++;

    const label = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = on;
    box.addEventListener('change', async () => {
      /* Un magasin hors du manifeste (Fab, 2.108.0) : son acces se demande ICI,
         dans le geste, AVANT toute lecture -- et se retire en decochant. */
      if (store.host) {
        if (box.checked) {
          if (!await askStoreHost(store.host)) {
            box.checked = false;
            say.textContent = t('storeHostDenied');
            return;
          }
          say.textContent = '';
        } else {
          try { await api.permissions.remove({ origins: [store.host] }); } catch { /* deja retiree */ }
        }
      }
      const next = box.checked
        ? [...new Set([...watched, store.id])]
        : watched.filter((s) => s !== store.id);
      await writeBehaviour({ watchedStores: next });
    });
    label.append(box, el('span', 'box'), el('span', null, STORE_LABELS[store.id] || store.id));
    grid.append(label);
  }

  document.getElementById('more-stores-count').textContent = count ? t('moreStoresCount', String(count)) : '';
}

/* ----------------------------------------------------------------- sources */

/**
 * Les deux incidents que rien d'autre ne sait dire.
 *
 * Trois des cinq genres ont deja leur bandeau, avec leur geste propre : le
 * selecteur mort s'acquitte, la source en repli ouvre la sentinelle, la
 * session perdue mene a la page de connexion. Les repeter ici ferait deux
 * alertes pour une panne, et la seconde userait la premiere.
 *
 * Restent les deux qui parlent de l'extension ELLE-MEME, et qui n'avaient
 * aucune voix : la veille arretee, et le systeme qui bloque nos
 * notifications. Le second est le seul cas ou ce bandeau est la DERNIERE
 * chose capable d'expliquer le silence.
 */
/**
 * La veille survit-elle a la fermeture de la derniere fenetre ?
 *
 * Trois etats, et le troisieme est celui qu'on refuse de maquiller : une
 * plateforme qui ignore la permission n'obtient AUCUNE case. Cocher sans effet
 * ferait croire que la veille tourne pendant que le navigateur est ferme, ce
 * qui est pire que de ne rien proposer.
 *
 * La demande elle-meme exige un geste utilisateur : elle vit dans l'ecouteur
 * du bas, jamais dans un rendu.
 */
/* Les raccourcis clavier (2.69.0).
 *
 * Lus dans le navigateur, pas recopies du manifeste : ceux du manifeste ne
 * sont que SUGGERES. Chrome n'en attribue pas un qui entre en conflit, et
 * l'utilisateur peut les changer. Afficher la suggestion comme un fait
 * montrerait une touche qui ne fait rien. */
const SHORTCUT_LABELS = Object.freeze({
  _execute_action: 'cmdOpenPopup',
  'open-dashboard': 'cmdOpenDashboard',
  'check-now': 'cmdCheckNow',
});

/** Firefox gere les raccourcis dans about:addons, qu'une extension ne peut pas ouvrir. */
const SHORTCUTS_PAGE = api.runtime.getURL('').startsWith('moz-extension:') ? null : 'chrome://extensions/shortcuts';

async function renderShortcuts() {
  const host = document.getElementById('shortcuts');
  if (!host || !api.commands || typeof api.commands.getAll !== 'function') return;
  let commandes = [];
  try { commandes = await api.commands.getAll(); } catch { return; }
  host.textContent = '';
  let actifs = 0;
  for (const nom of Object.keys(SHORTCUT_LABELS)) {
    const c = commandes.find((x) => x && x.name === nom);
    if (!c) continue;
    const row = el('div', 'row');
    row.append(el('span', 'label', t(SHORTCUT_LABELS[nom])));
    const touche = el('span', 'aside');
    if (c.shortcut) {
      actifs++;
      touche.append(el('kbd', null, c.shortcut));
    } else {
      touche.textContent = t('shortcutNone');
    }
    row.append(touche);
    host.append(row);
  }
  foldSay('fold-keys', t('shortcutsCount', String(actifs)));
  document.getElementById('shortcuts-edit').hidden = !SHORTCUTS_PAGE;
}

async function renderBackground() {
  const supported = Boolean(api.permissions)
    && declaresOptional(api.runtime.getManifest(), OPTIONAL.BACKGROUND);

  let granted = false;
  if (supported) {
    try {
      granted = await api.permissions.contains({ permissions: [OPTIONAL.BACKGROUND] });
    } catch { granted = false; }
  }

  const vue = describeBackground({ granted, supported });
  document.getElementById('background-row').hidden = !vue.toggle;
  document.getElementById('background-permission').checked = granted;
  document.getElementById('watch-note').textContent = t(vue.note);
}

/* La sauvegarde automatique (2.77.0). Comme la permission de fond : c'est
   la permission `downloads` qui fait l'interrupteur, et l'etat dit ce qui a
   VRAIMENT ete depose -- relu dans le registre du worker. */
async function renderAutoBackup(all) {
  const supported = Boolean(api.permissions)
    && declaresOptional(api.runtime.getManifest(), AUTO_BACKUP_PERMISSION);
  const zone = document.getElementById('auto-backup-state');
  const montrer = document.getElementById('auto-backup-show');
  document.getElementById('auto-backup-row').hidden = !supported;
  let granted = false;
  if (supported) {
    try { granted = await api.permissions.contains({ permissions: [AUTO_BACKUP_PERMISSION] }); } catch { granted = false; }
  }
  document.getElementById('auto-backup').checked = granted;
  const vue = describeAutoBackup(get(all, KEY_AUTO_BACKUP, null));
  zone.hidden = !granted;
  montrer.hidden = !granted || !vue.last || !api.downloads;
  if (!granted) return;
  montrer.dataset.id = vue.last ? String(vue.last.id) : '';
  zone.textContent = vue.kind === 'failed' ? t('autoBackupFailed', vue.error || '?')
    : vue.kind === 'ok' ? t('autoBackupState', since(vue.last.at), String(vue.count))
      : t('autoBackupNone');
}

function renderHealth(all) {
  const host = document.getElementById('health-banner');
  host.textContent = '';

  const propres = new Set([INCIDENT_KINDS.STALLED, INCIDENT_KINDS.MUTED]);
  const ouverts = openIncidents(get(all, KEY_INCIDENTS, {})).filter((i) => propres.has(i.kind));

  host.hidden = ouverts.length === 0;
  if (!ouverts.length) return;

  for (const i of ouverts) {
    if (i.kind === INCIDENT_KINDS.MUTED) {
      host.append(el('span', null, t('healthMuted')));
      continue;
    }
    host.append(el('span', null, t('healthStalled', since(i.openedAt) || '')));
  }

  /* Le journal plutot qu'un bouton de reparation : le chien de garde aboie, il
     ne repare pas. Ce qui s'est passe avant l'arret y est ecrit, et c'est cela
     qu'il faut lire. */
  const voir = el('button', null, t('openJournal'));
  voir.addEventListener('click', () => openTab(api.runtime.getURL('pages/journal.html')));
  host.append(voir);
}

/* Le repli, propose et jamais impose.
 *
 * Trois echecs consecutifs endorment une source pendant des heures : c'est le
 * bon comportement quand personne ne regarde, et le mauvais quand quelqu'un
 * vient justement de l'ouvrir. Le bouton mene a l'onglet qui reessaie sous
 * surveillance -- il ne lance rien d'ici. */
function renderFallback(all) {
  const host = document.getElementById('fallback');
  host.textContent = '';

  const casse = failingSources(get(all, KEY_SOURCES, {}));
  foldOpen('fold-watch', casse.length > 0);
  if (!casse.length) return;

  const bloc = el('div', 'canary');
  const tete = el('div', 'canary-head');
  tete.append(el('span', 'canary-store', t('sentinelBanner', casse.map((s) => s.name).join(', '))));

  const ouvrir = el('button', 'btn-sm', t('openSentinel'));
  ouvrir.addEventListener('click', () => openTab(api.runtime.getURL('pages/sentinel.html')));
  tete.append(ouvrir);
  bloc.append(tete);

  const pourquoi = reasonText(casse);
  if (pourquoi) bloc.append(el('p', 'canary-why', pourquoi));
  bloc.append(el('p', 'hint', t('sentinelBannerHint')));
  host.append(bloc);
}

function renderSources(all, behaviour) {
  const sources = get(all, KEY_SOURCES, {});
  const host = document.getElementById('sources');
  host.textContent = '';

  const names = Object.keys(sources);
  foldSay('fold-watch', names.length ? t('foldSourcesCount', String(names.length)) : '');
  if (!names.length) host.append(el('p', 'empty', t('emptySources')));

  for (const name of names) {
    const s = sources[name];
    const row = el('div', 'row');
    row.append(el('span', 'label', SOURCE_LABELS[name] || name));
    const aside = el('span', `aside${s.lastError ? ' ko' : ''}`);
    aside.textContent = s.lastError ? String(s.lastError).slice(0, 36) : (since(s.lastSuccess) || t('never'));
    row.append(aside);
    host.append(row);
  }

  const floor = Number.isFinite(behaviour.floorPerDay) ? behaviour.floorPerDay : 3;
  document.getElementById('floor').value = String(floor);
  document.getElementById('floor-value').textContent = String(floor);
  // Le souffle (2.121.0) : actif sauf refus explicite.
  document.getElementById('breathe-on').checked = behaviour.breathe !== false;
}

/* -------------------------------------------------------------- prediction */

function renderPrediction(all) {
  const stats = get(all, KEY_STATS, {});
  const host = document.getElementById('prediction');
  host.textContent = '';

  const names = Object.keys(stats).filter((n) => isTrustworthy(stats[n]));
  if (!names.length) {
    host.append(el('p', 'hint', t('predictionLearning')));
    return;
  }

  const now = Date.now();
  for (const name of names) {
    const { bands } = band24h(stats[name], now);

    const block = el('div', 'pred');
    const head = el('div', 'pred-name', SOURCE_LABELS[name] || name);

    // A uniformly dull band is accurate -- nothing is expected before tomorrow
    // -- but it looks like a bug. So it says so.
    const peak = bands.reduce((a, b) => (b.intensity > a.intensity ? b : a), bands[0]);
    // Rounded to the hour: a cell is an hour wide, showing minutes would be
    // false precision ("peak around 17:53").
    const peakHour = new Date(Math.floor(peak.instant / 3600000) * 3600000);
    head.append(el('span', 'peak', peak.intensity > 0.35
      ? t('predictionPeak', peakHour.toLocaleTimeString(intlLocale(), { hour: '2-digit' }))
      : t('predictionNothing')));

    const band = el('div', 'pred-band');
    band.title = t('predictionBandTitle');
    for (const b of bands) {
      const bar = el('i');
      bar.style.opacity = String(0.1 + b.intensity * 0.9);
      // A marker every six hours: without it there is no telling which bar is when.
      if (b.hour % 6 === 0) bar.classList.add('mark');
      band.append(bar);
    }

    const axis = el('div', 'pred-axis');
    axis.append(el('span', null, t('now')), el('span', null, t('plus24h')));

    block.append(head, band, axis);
    host.append(block);
  }
}

/* ------------------------------------------------------------------- tally */

/* Le graphique du Bilan (2.72.0) : les jeux recuperes, mois par mois, sur
   douze mois. Une seule serie -- le titre la nomme, pas de legende --, la
   valeur economisee dans l'infobulle et le tableau, jamais sur un second axe.
   Tout passe par textContent : les titres viennent des magasins. */
function monthName(aaaaMm, style) {
  const [an, m] = aaaaMm.split('-').map(Number);
  return new Date(Date.UTC(an, m - 1, 1)).toLocaleDateString(intlLocale(), { ...style, timeZone: 'UTC' });
}

function monthGames(n) {
  return t(n === 1 ? 'chartOne' : 'chartMany', String(n));
}

function renderMonthChart(rows) {
  const figure = document.getElementById('tally-chart');
  if (!figure) return;
  const series = monthlySeries(rows, Date.now());
  figure.hidden = !worthDrawing(series);
  if (figure.hidden) return;

  const plot = document.getElementById('tally-chart-plot');
  const mois = document.getElementById('tally-chart-months');
  const tip = document.getElementById('tally-chart-tip');
  const table = document.getElementById('tally-chart-table');
  plot.textContent = '';
  mois.textContent = '';
  table.textContent = '';
  tip.hidden = true;

  const max = Math.max(...series.map((p) => p.count));
  const ecrits = labelledMonths(series);
  const valeur = (p) => (Object.keys(p.totals).length ? moneyTotals(p.totals) : null);

  const montrer = (col, barre, p) => {
    tip.textContent = '';
    tip.append(el('b', null, monthGames(p.count)), ' ', el('span', null, monthName(p.month, { month: 'long', year: 'numeric' })));
    const v = valeur(p);
    if (v) { tip.append(document.createElement('br'), el('span', null, t('chartWorth', v))); }
    tip.hidden = false;
    const cadre = figure.getBoundingClientRect();
    // Au-dessus du chiffre quand le baton en porte un : l'infobulle ne le cache pas.
    const cible = (col.querySelector('.mval') || barre || col).getBoundingClientRect();
    const demi = tip.offsetWidth / 2;
    const x = Math.min(Math.max(cible.left + cible.width / 2 - cadre.left, demi), cadre.width - demi);
    tip.style.left = `${Math.round(x)}px`;
    tip.style.top = `${Math.round((barre ? cible.top : cible.bottom) - cadre.top - 6)}px`;
  };
  const cacher = () => { tip.hidden = true; };

  series.forEach((p, i) => {
    const col = el('div', 'mcol');
    col.setAttribute('role', 'listitem');
    col.tabIndex = 0;
    const v = valeur(p);
    col.setAttribute('aria-label', `${monthName(p.month, { month: 'long', year: 'numeric' })} : ${monthGames(p.count)}${v ? `, ${v}` : ''}`);
    let barre = null;
    if (p.count > 0) {
      if (ecrits.has(i)) col.append(el('span', 'mval', String(p.count)));
      barre = el('div', 'mbar');
      barre.style.height = `calc((100% - 16px) * ${barHeight(p.count, max).toFixed(3)})`;
      col.append(barre);
    }
    col.addEventListener('pointerenter', () => montrer(col, barre, p));
    col.addEventListener('focus', () => montrer(col, barre, p));
    col.addEventListener('pointerleave', cacher);
    col.addEventListener('blur', cacher);
    plot.append(col);
    mois.append(el('span', null, monthName(p.month, { month: 'narrow' })));
  });

  // Le tableau : tout ce que l'infobulle dit, sans pointeur. Le plus recent d'abord.
  const tete = el('tr');
  for (const cle of ['chartMonth', 'chartGames', 'chartValue']) tete.append(el('th', null, t(cle)));
  table.append(tete);
  for (const p of [...series].reverse()) {
    if (!p.count) continue;
    const ligne = el('tr');
    ligne.append(el('td', null, monthName(p.month, { month: 'long', year: 'numeric' })), el('td', null, String(p.count)), el('td', null, valeur(p) || '—'));
    table.append(ligne);
  }
}

/* Le chiffre du tableau de bord (2.76.0). Ce que les jeux pris par
   l'extension auraient coute -- converti comme partout ailleurs, « ≈ » quand
   une devise a du l'etre --, combien de jeux, combien a prix connu, et ce que
   le mois en cours a ajoute. Rien tant qu'aucun prix n'est connu : « 0 € »
   en grand dirait une panne, pas un fait. */
function renderHero(rows, b, all) {
  const hero = document.getElementById('hero');
  if (!hero) return;
  hero.hidden = !EN_ONGLET || !b.priced;
  if (hero.hidden) return;
  renderHeroVerified(rows, all);
  document.getElementById('hero-value').textContent = moneyTotals(b.totals);
  document.getElementById('hero-games').textContent = b.priced < b.count
    ? t('heroGamesPriced', String(b.count), String(b.priced))
    : t(b.count === 1 ? 'heroGamesOne' : 'heroGamesMany', String(b.count));
  // Le mois en cours, en UTC comme le graphique et « meilleur mois ».
  const mois = new Date().toISOString().slice(0, 7);
  const ceMois = tally(rows.filter((r) => new Date(r.ts).toISOString().slice(0, 7) === mois));
  document.getElementById('hero-delta').textContent = ceMois.priced ? t('heroThisMonth', moneyTotals(ceMois.totals)) : '';
}

/* Ce que ce chiffre vaut vraiment (2.103.0) : le prix donne par le magasin ou
   recoupe avec Steam d'un cote, ce qu'un site tiers annonce sans preuve de
   l'autre, et ce qu'une valeur gonflee depasse. Rien d'autre n'est arrondi. */
function renderHeroVerified(rows, all) {
  const zone = document.getElementById('hero-verify');
  if (!zone) return;
  const ratings = get(all, KEY_RATINGS, {});
  const c = certify(rows.filter((r) => !r.already).map((r) => ({ ...r, appid: checkAppId({ title: r.title, store: r.store }, ratings) })), get(all, KEY_CHECKS, {}));
  const morceaux = [];
  if (Object.keys(c.verified).length) morceaux.push(t('heroVerified', moneyTotals(c.verified)));
  if (Object.keys(c.unverified).length) morceaux.push(t('heroUnverified', moneyTotals(c.unverified)));
  if (Object.keys(c.trimmed).length) morceaux.push(t('heroTrimmed', moneyTotals(c.trimmed)));
  if (c.excluded) morceaux.push(t('heroExcluded', String(c.excluded)));
  zone.textContent = morceaux.join(' \u00b7 ');
  zone.title = morceaux.length ? t('heroVerifiedTitle') : '';
  zone.hidden = !morceaux.length;
}

function renderTally(all) {
  const histories = Object.fromEntries(
    Object.entries(HISTORY_KEYS).map(([label, key]) => [label, get(all, key, {})]),
  );
  const rows = claimsMade(histories, get(all, KEY_CATALOG, {}), { library: get(all, KEY_LIBRARY, {}) });
  const b = tally(rows);
  const zone = document.getElementById('tally');
  zone.textContent = '';
  renderMonthChart(rows);
  renderHero(rows, b, all);
  renderLedger(all);
  document.getElementById('year-open').hidden = !yearsOf(get(all, KEY_LIBRARY, {})).length;

  foldSay('fold-tally', b.count ? t('foldTallyCount', String(b.count))
    : b.already ? t('foldTallyAlready', String(b.already)) : '');

  if (!b.count && !b.already) {
    zone.className = 'empty';
    zone.textContent = t('tallyNone');
    document.getElementById('tally-stores').textContent = '';
    return;
  }
  zone.className = 'tally';
  zone.textContent = b.count ? t(b.count > 1 ? 'tallyMany' : 'tallyOne', String(b.count)) : t('tallyNoneTaken');

  // Honest about what it ignores: many claims predate the watcher and never had
  // a known worth.
  if (b.priced) {
    zone.append(t('tallyValued', String(b.priced), moneyTotals(b.totals)));
  }
  // And about what it did not do: a game you already had is counted apart.
  if (b.already) zone.append(t('tallyAlready', String(b.already)));

  /* Le mois le plus riche et le magasin dominant.
   *
   * `byMonth` et `mainStore()` etaient calcules depuis la V2 et n'ont jamais
   * ete affiches nulle part. C'est pourtant la seule forme sous laquelle des
   * annees d'accumulation deviennent visibles : « 8 jeux recuperes » ne dit
   * rien du rythme, « votre meilleur mois : mars 2026, 6 jeux » si. */
  const mois = Object.entries(b.byMonth || {}).sort((a, c) => c[1] - a[1])[0];
  const dominant = mainStore(b);
  const lignes = [];

  if (mois && mois[1] > 1) {
    const [aaaaMm, combien] = mois;
    const [an, m] = aaaaMm.split('-');
    const nom = new Date(Date.UTC(Number(an), Number(m) - 1, 1))
      .toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' });
    lignes.push(t('tallyBestMonth', nom, String(combien)));
  }
  if (dominant && Object.keys(b.byStore).length > 1) {
    // mainStore rend un objet : l'indexer dans STORE_LABELS affichait
    // « [object Object] » des qu'il y avait deux magasins.
    lignes.push(t('tallyMainStore', dominant.libelle));
  }
  document.getElementById('tally-extra').textContent = lignes.join(' · ');

  const host = document.getElementById('tally-stores');
  host.textContent = '';
  for (const [store, stats] of Object.entries(b.byStore).sort((a, c) => c[1].count - a[1].count)) {
    const row = el('div', 'row');
    row.append(el('span', 'label', STORE_LABELS[store] || store));
    const somme = moneyTotals(stats.totals);
    row.append(el('span', 'aside', somme ? `${stats.count} · ${somme}` : String(stats.count)));
    host.append(row);
  }
}

/* La mise en forme et la conversion des montants vivent dans money.js,
   partage avec l'Historique. Seul le bilan, qui part de totaux par devise,
   reste ici.

   Tout s'affiche dans la devise du pays -- l'euro en France -- et ce qui est
   converti le dit : Epic publie deja le prix du compte, l'agregateur ne connait
   que le dollar. */
const worthLabel = (raw, now) => worthLabelIn(raw, ratesCache, now);

/**
 * Le bilan, en euros.
 *
 * Les totaux restent tenus PAR DEVISE en amont (watch/tally.js) : additionner
 * des devises produirait un nombre qui ne designe rien. C'est ici, et
 * seulement ici, qu'on les ramene a l'euro pour les montrer -- et ce qui n'a
 * pas pu etre converti garde sa devise, a cote, plutot que de disparaitre.
 */
function moneyTotals(totals = {}, now = Date.now()) {
  const target = baseOf(ratesCache);
  const entries = Object.entries(totals);
  if (!entries.length) return money(0, target);

  let sum = 0;
  let converted = false;
  let anyNative = false;
  const untouched = [];

  for (const [currency, amount] of entries) {
    if (currency === target) { sum += amount; anyNative = true; continue; }
    const inBase = toBase(amount, currency, ratesCache, now);
    if (inBase === null) { untouched.push(money(amount, currency)); continue; }
    sum += inBase;
    converted = true;
  }

  if (!converted && !anyNative) return untouched.join(' + ');
  const head = (converted ? '\u2248 ' : '') + money(sum, target);
  return untouched.length ? [head, ...untouched].join(' + ') : head;
}

/** The currency the threshold slider speaks, read off the offers on screen. */
let seuilDevise = null;

/*
 * Le curseur parle euros, comme tout le reste de l'ecran.
 *
 * Il parlait la devise MAJORITAIRE des offres : vingt offres de l'agregateur
 * contre une ou deux d'Epic, et une interface francaise affichait
 * « Ne recuperer qu'au-dessus de $15.00 ».
 *
 * A savoir, et assume : la COMPARAISON, elle, se fait toujours dans la devise
 * de chaque offre, sans conversion (watch/filters.js). Un seuil a 15 ecarte
 * donc « $14.99 » comme « 14,99 € ». Pour une valeur indicative, l'ordre de
 * grandeur suffit ; convertir dans le filtre demanderait de faire entrer un
 * taux dans un module pur, et de le faire entrer dans ses tests.
 */
function thresholdCurrency() {
  /* Le curseur, lui, parle la devise du PAYS choisi et non celle de la table :
     c'est le seuil de l'utilisateur, pas une conversion. Il prend donc effet
     des le changement de pays, sans attendre un cycle. */
  return currencyFor(localeCache.country);
}

/* ------------------------------------------------------------ code backup */

/* L'etat dit ce qui est REELLEMENT sauvegarde, pas ce qui devrait l'etre.
   Une sauvegarde qu'on croit faite est pire que pas de sauvegarde : c'est
   celle sur laquelle on compte le jour de la reinstallation. */
function renderSyncCodes(behaviour) {
  const on = behaviour.syncCodes === true;
  document.getElementById('sync-codes').checked = on;

  const zone = document.getElementById('sync-state');
  if (!api.storage.sync) {
    zone.textContent = t('syncUnavailable');
    return;
  }
  if (!on) { zone.textContent = ''; return; }

  api.storage.sync.get(KEY_SYNC_CODES, (raw) => {
    void api.runtime.lastError;
    const n = Array.isArray(raw && raw[KEY_SYNC_CODES]) ? raw[KEY_SYNC_CODES].length : 0;
    zone.textContent = n ? t('syncCodesState', String(n)) : t('syncCodesEmpty');
  });
}

/* Meme regle que pour les codes : l'etat dit ce que le compte garde
   REELLEMENT, relu dans la zone sync, pas ce que l'interrupteur promet. */
function renderSyncLibrary(behaviour) {
  const on = behaviour.syncLibrary === true;
  document.getElementById('sync-library').checked = on;

  const zone = document.getElementById('sync-library-state');
  if (!api.storage.sync) { zone.textContent = t('syncUnavailable'); return; }
  if (!on) { zone.textContent = ''; return; }

  readLibraryMirror(api).then((entries) => {
    zone.textContent = entries.length ? t('syncLibraryState', String(entries.length)) : t('syncLibraryEmpty');
  });
}

/* ----------------------------------------------------------------- filters */

/* Les noms des etiquettes proposees, en TABLE : le build retrouve les cles ecrites en toutes lettres, pas celles qu'on fabriquerait. */
const TAG_LABELS = Object.freeze({
  earlyAccess: 'tagPresetEarlyAccess',
  horror: 'tagPresetHorror',
  gore: 'tagPresetGore',
  anime: 'tagPresetAnime',
  visualNovel: 'tagPresetVisualNovel',
  idle: 'tagPresetIdle',
  gambling: 'tagPresetGambling',
});

/* Les regles de gout (2.128.0, IA generative en 2.137.0) : une note minimale, le contenu adulte, l'IA, des etiquettes a eviter. Toutes sont
   coupees au depart ; un jeu ecarte reste dans la liste avec son motif et se prend d'un clic. */
function renderTasteRules(filters) {
  const score = Number.isFinite(filters.minScore) ? filters.minScore : 0;
  document.getElementById('min-score').value = String(score);
  document.getElementById('min-score-value').textContent = score > 0 ? t('minScoreValue', String(score)) : t('minScoreOff');
  document.getElementById('skip-adult').checked = filters.skipAdult === true;
  document.getElementById('skip-ai').checked = filters.skipAi === true;
  const grid = document.getElementById('tag-presets');
  grid.textContent = '';
  const chosen = new Set((Array.isArray(filters.skipTags) ? filters.skipTags : []).map(Number));
  for (const preset of TAG_PRESETS) {
    const label = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = preset.ids.every((id) => chosen.has(id));
    box.addEventListener('change', async () => {
      const now = new Set((get(await readAll(), KEY_FILTERS, {}).skipTags || []).map(Number));
      for (const id of preset.ids) (box.checked ? now.add(id) : now.delete(id));
      await writeFilters({ skipTags: [...now].sort((a, b) => a - b) });
    });
    label.append(box, el('span', 'box'), el('span', null, t(TAG_LABELS[preset.key])));
    grid.append(label);
  }
}

function renderFilters(all, behaviour) {
  const filters = get(all, KEY_FILTERS, {});
  const catalog = get(all, KEY_CATALOG, {});

  const threshold = Number.isFinite(filters.minWorth) ? filters.minWorth : 0;
  seuilDevise = thresholdCurrency();
  document.getElementById('min-worth').value = String(threshold);
  document.getElementById('min-worth-value').textContent = threshold > 0 ? money(threshold, seuilDevise) : t('noThreshold');
  document.getElementById('include-dlc').checked = filters.claimExtraContent === true;
  document.getElementById('keepable-only').checked = filters.claimOnlyKeepable !== false;
  document.getElementById('skip-needs-base').checked = filters.skipNeedsBase === true;
  renderTasteRules(filters);
  document.getElementById('autonomous').checked = behaviour.autonomousClaim !== false;
  document.getElementById('steam-auto').checked = behaviour.steamAutoClaim === true;
  document.getElementById('gog-auto').checked = behaviour.gogAutoClaim === true;
  document.getElementById('indiegala-auto').checked = behaviour.indiegalaAutoClaim === true;
  document.getElementById('mobile-auto').checked = behaviour.mobileAutoClaim === true;

  // Showing what a setting does BEFORE the slider moves beats letting someone
  // discover afterwards what they suppressed.
  const now = Date.now();
  const open = openOffers(catalog, behaviour, now).map(({ offer }) => offer);
  // Le meme registre que le cycle, sinon l'apercu promet des reclamations que
  // la veille ecartera -- et c'est l'apercu qu'on regarde pour decider.
  const seen = preview(open, filters, {
    supportedStores: claimableStoresFor(behaviour),
    owned: ownedKeys(get(all, KEY_LIBRARY, {}), normaliseTitle),
    ownedIds: ownedStoreKeys(get(all, KEY_COLLECTION, null)),
    facts: factsLookup(get(all, KEY_FACTS, {}), get(all, KEY_RATINGS, {})),
  });
  document.getElementById('filters-preview').textContent = open.length
    ? t('filtersPreview', String(open.length), String(seen.claimableCount), String(seen.dropped))
    : t('filtersPreviewNone');

  /* Le reglage le plus lourd de la page tient en un mot sur le pli ferme :
     l'extension reclame-t-elle toute seule, oui ou non ? */
  foldSay('fold-claim', t(behaviour.autonomousClaim !== false ? 'foldClaimOn' : 'foldClaimOff'));
}

/* ----------------------------------------------------- notifications, look */

/* Le mode vacances (2.84.0) : la bande en haut tant qu'il dure, et le
   bouton du reglage dit « Prolonger » plutot que « Partir ». */
function renderVacation(behaviour) {
  const v = readVacation(behaviour.vacation);
  const actif = onVacation(behaviour.vacation, Date.now());
  document.getElementById('vacation-banner').hidden = !actif;
  if (actif) {
    const fin = new Date(v.until).toLocaleDateString(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    document.getElementById('vacation-say').textContent = t('vacationOn', fin);
  }
  document.getElementById('vacation-go').textContent = t(actif ? 'vacationExtend' : 'vacationGo');
  // Les durees dans la langue choisie : le menu est rempli avant qu'elle soit lue.
  for (const option of document.getElementById('vacation-days').options) option.textContent = t('vacationDays', option.value);
}

function renderNotifications(behaviour) {
  document.getElementById('notify-mode').value = behaviour.notifyMode || 'every';
  renderVacation(behaviour);

  const quiet = behaviour.quiet || DEFAULT_BEHAVIOUR.quiet;
  document.getElementById('quiet-on').checked = quiet.on === true;
  document.getElementById('quiet-start').value = quiet.start || '23:00';
  document.getElementById('quiet-end').value = quiet.end || '08:00';
  document.getElementById('quiet-range').hidden = quiet.on !== true;

  const hours = Number.isFinite(behaviour.reminderHours) ? behaviour.reminderHours : 6;
  document.getElementById('reminder').value = String(hours);
  document.getElementById('reminder-value').textContent = hours > 0 ? String(hours) : t('reminderOff');
  // Les week-ends gratuits de Steam (2.75.0) : actifs sauf refus explicite.
  document.getElementById('steam-weekends').checked = behaviour.steamWeekends !== false;
  document.getElementById('steam-dlc').checked = behaviour.steamDlc !== false;
  document.getElementById('tonight-ratings').checked = behaviour.tonight !== false;
  document.getElementById('session-auto').checked = behaviour.sessionAuto !== false;
  document.getElementById('taste-toggle').checked = behaviour.taste !== false;
  document.getElementById('taste-quiet').checked = behaviour.tasteQuiet === true;
  document.getElementById('taste-quiet').disabled = behaviour.taste === false;
  // La note Steam (2.78.0) : active sauf refus explicite.
  document.getElementById('steam-ratings').checked = behaviour.steamRatings !== false;
  // Le recap du jeudi (2.65.0) : actif sauf refus explicite.
  document.getElementById('weekly-recap').checked = behaviour.weeklyRecap !== false;
  // Le compte a rebours (2.120.0) : actif sauf refus explicite.
  document.getElementById('preflight-on').checked = behaviour.preflight !== false;
}

function applyLook() {
  document.documentElement.dataset.theme = ui.theme === 'system' ? '' : ui.theme;
  if (ui.theme === 'system') document.documentElement.removeAttribute('data-theme');
  document.getElementById('theme').value = ui.theme;

  /* La densite, posee sur BODY -- c'est la que la regle l'attend, et elle
     l'attendait depuis longtemps : le reglage etait enregistre, la regle CSS
     ecrite, et personne ne faisait le lien. On retire l'attribut plutot que
     de poser une chaine vide, pour que `[data-density]` ne matche pas. */
  const dense = ui.density === 'compact';
  if (dense) document.body.dataset.density = 'compact';
  else document.body.removeAttribute('data-density');
  document.getElementById('density').value = dense ? 'compact' : 'cosy';
  document.getElementById('language').value = ui.language;
  document.getElementById('hide-owned').checked = ui.hideOwned === true;
  document.getElementById('sort').value = ui.sort;
}

/* Le selecteur de pays est rempli DEPUIS la table : une liste recopiee dans
   le HTML finirait par proposer un pays que la veille refuse. */
function fillCountries() {
  const select = document.getElementById('epic-country');
  if (!select || select.options.length) return;
  for (const [code, info] of Object.entries(COUNTRIES)) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = `${info.label} (${info.currency})`;
    select.append(option);
  }
}

/* -------------------------------------------------------------------- load */

let behaviourCache = { ...DEFAULT_BEHAVIOUR };

/* Le taux du jour, pose par le cycle de veille (watch/rates.js). Null tant
   qu'aucun cycle n'a tourne : les montants restent alors dans leur devise. */
let ratesCache = null;

/* Le pays et la langue choisis. Defaut cable : l'extension doit savoir quoi
   faire avant toute lecture de stockage. */
let localeCache = { country: normaliseCountry(null), lang: normaliseLang(null, null) };

/* Pendant que le tampon tombe, le redessin attend. */
let scene = null;

async function load() {
  return withWorking(render);
}

async function render() {
  const all = await readAll();
  if (scene) { await scene; return render(); }

  ui = { ...DEFAULT_UI, ...get(all, KEY_UI, {}) };
  applyFolds();
  behaviourCache = normaliseSettings(get(all, KEY_SETTINGS, {}));
  ratesCache = get(all, KEY_RATES, null);

  /* Le parcours d'accueil (2.129.0) : un utilisateur qui a deja des jeux n'est pas accueilli, une
     installation vide l'est une fois. Les marqueurs s'ecrivent ici, avant d'afficher quoi que ce soit. */
  const accueil = welcomeFlags(ui, get(all, KEY_LIBRARY, {}));
  if (accueil) {
    await saveUi(accueil);
  }

  /* Les etoiles posees avant la 2.29.0 deviennent de vraies priorites.
   *
   * Elles vivaient dans les preferences d'affichage, que le service worker ne
   * lit jamais : elles ordonnaient la liste sans rien changer a ce qui etait
   * reclame en premier. Les jeter ferait perdre un choix deja exprime ; les
   * laisser la ferait cohabiter deux notions de priorite, dont une muette.
   *
   * La traduction est faite UNE fois, puis la liste est videe -- c'est elle
   * qui sert de marqueur, et non une cle de version de plus. */
  if (Array.isArray(ui.pinned) && ui.pinned.length) {
    const catalogue = get(all, KEY_CATALOG, {});
    for (const key of ui.pinned) {
      if (catalogue[key]) await tell('fgc-prioritise', { catalogKey: key, on: true });
    }
    await writeUi({ pinned: [] });
    return render();
  }
  localeCache = {
    country: normaliseCountry(all[KEY_COUNTRY]),
    lang: normaliseLang(all[KEY_LANG], all[KEY_COUNTRY]),
  };

  setLocale(ui.language === 'auto' ? null : ui.language);
  translateDocument();
  paintNews();
  applyLook();
  if (EN_ONGLET) document.title = t('dashboardTitle');

  document.getElementById('version').textContent = `v${api.runtime.getManifest().version}`;

  /* Une offre prise depuis le rendu precedent : sa carte recoit le tampon avant de partir. */
  const prises = calm() || document.visibilityState !== 'visible' ? []
    : wonCards([...document.querySelectorAll('#games .game[data-key]')], get(all, KEY_CATALOG, {}));
  let chiffres = [];
  if (prises.length) {
    chiffres = ['free-count', 'n-games', 'claimed-count'].map((id) => document.getElementById(id)).map((n) => [n, n.textContent]);
    scene = playStamp(prises, t('stampClaimed'));
    await scene;
    scene = null;
  }

  renderStatus(all);
  renderWelcome(all, behaviourCache);
  renderGames(all, behaviourCache);
  renderUpcoming(all);
  renderWeekends(all, behaviourCache);
  renderTonight(all);
  renderDlc(all);
  renderWishes(all);
  renderWishPrices(all);
  renderLog(all);
  flipChanged(chiffres);
  renderCodes(get(all, KEY_CODES, []), all);
  renderHotte(all);
  renderTally(all);
  renderFilters(all, behaviourCache);
  renderHealth(all);
  renderBackground();
  renderCanary(all);
  renderStores(all, behaviourCache);
  renderDryRun(all, behaviourCache);
  renderFallback(all);
  renderSources(all, behaviourCache);
  renderPrediction(all);
  renderSeasons(all);
  renderNotifications(behaviourCache);
  renderSyncCodes(behaviourCache);
  renderSyncLibrary(behaviourCache);
  renderAutoBackup(all);
  renderPhone(all);
  renderHome(all);
  renderRelay(all);
  renderPcs(all);
  if (!guardDrawn) { guardDrawn = true; renderGuard(); }
  renderShield();
  renderShortcuts();

  document.getElementById('epic-auto').checked = all.FGC_epic_auto_mode !== false;
  document.getElementById('luna-auto').checked = all.FGC_luna_auto_mode !== false;
  document.getElementById('luna-dlc').checked = all.FGC_luna_claim_dlc !== false;
  document.getElementById('epic-country').value = localeCache.country;

  const state = get(all, KEY_STATE, {});

  // L'arret d'urgence est le seul etat que le popup montre AVANT tout le reste.
  const arrete = all[KEY_STOP] === true;
  document.getElementById('stopped-banner').hidden = !arrete;
  document.getElementById('stop-all').disabled = arrete;

  const cooldowns = get(all, 'FGC_auto_state', {});
  const paused = Object.values(cooldowns).filter((ts) => ts > Date.now()).length;
  updateFoldsBars();
}

/* ------------------------------------------------------------------ writes */

/* Seul le champ change est ecrit, sur ce que le stockage porte MAINTENANT (2.153.0). Le tableau de bord reste ouvert des heures :
   recrire sa copie entiere remettrait les anciennes valeurs par-dessus celles qu'un autre ordinateur vient d'envoyer. Une
   ecriture a la fois, pour que deux gestes rapproches ne se perdent pas. */
let uiQueue = Promise.resolve();
function saveUi(patch) {
  // Tout de suite en memoire : l'appelant redessine sans attendre.
  ui = { ...ui, ...patch };
  uiQueue = uiQueue.catch(() => {}).then(async () => {
    const frais = get(await api.storage.local.get(KEY_UI), KEY_UI, {});
    await setValue(KEY_UI, { ...frais, ...patch });
  });
  return uiQueue;
}

async function writeUi(patch = {}) {
  await saveUi(patch);
  await load();
}

async function writeBehaviour(patch) {
  const frais = get(await api.storage.local.get(KEY_SETTINGS), KEY_SETTINGS, {});
  const next = { ...normaliseSettings(frais), ...patch, updatedAt: Date.now() };
  await setValue(KEY_SETTINGS, next);

  /* Settings only, and only when asked. Codes and the claimed-games list
     leave this machine only through their own switches (backup.js,
     library-sync.js): chrome.storage.sync is replicated through the user's
     Google account, and a redeem code is a bearer token. */
  if (ui.syncSettings && api.storage.sync) {
    try { await api.storage.sync.set({ [KEY_SETTINGS]: next }); } catch { /* quota, offline */ }
  }
  await load();
}

async function writeFilters(patch) {
  const all = await readAll();
  await setValue(KEY_FILTERS, { ...get(all, KEY_FILTERS, {}), ...patch });
  await load();
}

/* A cycle hits the network: several seconds, sometimes the time to wake the
   service worker. Waiting for its answer beats handing back control at once
   with unchanged data. */
function requestCycle() {
  return new Promise((resolve) => {
    api.runtime.sendMessage({ type: 'fgc-check-now' }, () => {
      void api.runtime.lastError;
      resolve();
    });
  });
}

function tell(type, payload = {}) {
  return new Promise((resolve) => {
    api.runtime.sendMessage({ type, ...payload }, (answer) => {
      void api.runtime.lastError;
      resolve(answer);
    });
  });
}

/* -------------------------------------------------------------------- tabs */

const TAB_NAMES = ['games', 'codes', 'settings'];
let currentTab = 'games';

function showTab(name) {
  currentTab = name;
  document.documentElement.dataset.tab = name;
  // Le tableau de bord en colonnes montre les trois volets a la fois.
  const colonnes = enColonnes();
  for (const n of TAB_NAMES) {
    const tab = document.getElementById(`tab-${n}`);
    const pane = document.getElementById(`pane-${n}`);
    const active = n === name;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    pane.hidden = !active && !colonnes;

    // Replay the entry animation: a class already set does not replay on its
    // own, it has to be removed with a reflow forced in between.
    pane.classList.remove('enter');
    if (active && !colonnes) {
      void pane.offsetWidth;
      pane.classList.add('enter');
    }
  }
  // The popup keeps its scroll position between tabs, which reads as truncated
  // content. In columns, there is no tab to reset: the page scrolls to the pane.
  if (!colonnes) window.scrollTo(0, 0);

  // Looking at the Games tab IS having seen the offers. The badge counted
  // "unseen" offers while nothing ever marked them, so it showed every active
  // offer, for ever. The service worker writes, because the catalogue has one
  // writer.
  if (name === 'games') tell('fgc-mark-seen');
}

/* --------------------------------------------------------------- exports */

function download(name, mime, text) {
  const blob = new Blob([text], { type: mime });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  // The popup closes as soon as it loses focus: the URL is not revoked right
  // away, the download has already started.
}

/** Une cellule CSV : entre guillemets si elle contient une virgule, un
    guillemet ou un saut de ligne. Sans cela un titre comme « Portal 2, GOTY »
    decale toutes les colonnes qui suivent. */
function csvCell(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function say(message) {
  document.getElementById('backup-state').textContent = message;
}

/* Un second clic pendant la recuperation : le worker n'ouvre rien, on le dit sur
   la ligne d'etat, en haut, visible de tous les onglets. */
function sayIfBusy(answer) {
  if (!answer || answer.reason !== 'busy') return false;
  document.getElementById('status').textContent = t('claimBusy');
  return true;
}

/* ------------------------------------------------------------------ wiring */

document.getElementById('search').addEventListener('input', async (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  const all = await readAll();
  renderGames(all, behaviourCache);
});

document.getElementById('sort').addEventListener('change', (e) => writeUi({ sort: e.target.value }));
document.getElementById('theme').addEventListener('change', (e) => writeUi({ theme: e.target.value }));
document.getElementById('density').addEventListener('change', (e) => writeUi({ density: e.target.value }));
document.getElementById('language').addEventListener('change', (e) => writeUi({ language: e.target.value }));
/* Un seul reglage, deux lecteurs : la veille le relit dans le meme espace de
   stockage (watch/storage.js) et le moteur par GM_getValue. La langue suit le
   pays -- c'est la langue de la BOUTIQUE, pas celle de l'interface, qui a son
   propre reglage juste au-dessus. */
document.getElementById('epic-country').addEventListener('change', async (e) => {
  const country = normaliseCountry(e.target.value);
  await setValue(KEY_COUNTRY, country);
  await setValue(KEY_LANG, normaliseLang(null, country));
});
document.getElementById('hide-owned').addEventListener('change', (e) => writeUi({ hideOwned: e.target.checked }));

/* Repartir de zero.
 *
 * Efface ce que le moteur a note sur chaque magasin -- l'historique qui
 * nourrit « Deja recupere » -- et les pauses de verification, pour que la
 * prochaine visite d'un magasin reconstruise la liste aussitot, titres
 * compris. C'est exactement ce que vit une installation neuve sur un autre
 * ordinateur : un jeu deja pris y revient « deja recupere » ou « deja
 * possede », pas en echec.
 *
 * Ni les codes, ni le registre, ni la collection : un code perdu est un jeu
 * perdu, et le registre sait ce que vous possedez. Annulable douze secondes,
 * comme le retrait d'un code. */
document.getElementById('reset-log').addEventListener('click', async () => {
  const keys = [...Object.values(HISTORY_KEYS), 'FGC_auto_state'];
  const before = await api.storage.local.get(keys);
  await api.storage.local.set(Object.fromEntries(keys.map((k) => [k, JSON.stringify({})])));
  offerUndo(t('undoResetLog'), async () => {
    const absent = keys.filter((k) => !(k in before));
    if (absent.length) await api.storage.local.remove(absent);
    await api.storage.local.set(before);
  });
  await load();
});

document.getElementById('undo-do').addEventListener('click', async () => {
  const action = undoAction;
  dismissUndo();
  if (action) { await action(); await load(); }
});

/* --- claim all */

async function runClaimAll(button, store = null) {
  button.disabled = true;
  try {
    const answer = await withWorking(() => tell('fgc-claim-all', store ? { store } : {}), { immediate: true });
    if (answer && typeof answer.claimed === 'number') {
      say(t('claimAllDone', String(answer.claimed), String(answer.left || 0)));
    }
  } finally {
    button.disabled = false;
    await load();
  }
}
// La puce de magasin choisie borne « Tout reclamer » (le guide d'accueil, lui, prend tout).
document.getElementById('claim-all').addEventListener('click', (e) => runClaimAll(e.currentTarget, storeFilter === ALL ? null : storeFilter));

/* --- filters and behaviour */

document.getElementById('min-worth').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  document.getElementById('min-worth-value').textContent = v > 0 ? money(v, seuilDevise) : t('noThreshold');
});
document.getElementById('min-worth').addEventListener('change', (e) => writeFilters({ minWorth: Number(e.target.value) }));
document.getElementById('include-dlc').addEventListener('change', (e) => writeFilters({ claimExtraContent: e.target.checked }));
document.getElementById('keepable-only').addEventListener('change', (e) => writeFilters({ claimOnlyKeepable: e.target.checked }));
document.getElementById('skip-needs-base').addEventListener('change', (e) => writeFilters({ skipNeedsBase: e.target.checked }));
document.getElementById('min-score').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  document.getElementById('min-score-value').textContent = v > 0 ? t('minScoreValue', String(v)) : t('minScoreOff');
});
document.getElementById('min-score').addEventListener('change', (e) => writeFilters({ minScore: Number(e.target.value) }));
document.getElementById('skip-adult').addEventListener('change', (e) => writeFilters({ skipAdult: e.target.checked }));
document.getElementById('skip-ai').addEventListener('change', (e) => writeFilters({ skipAi: e.target.checked }));
document.getElementById('autonomous').addEventListener('change', (e) => writeBehaviour({ autonomousClaim: e.target.checked }));

/* --- Steam: never on a single click.
   Ticking the box does not turn it on: it goes back to off, and the warning
   opens. Only "turn on anyway" writes the setting -- after the user has read
   what the Steam agreement says. Turning it OFF needs no confirmation. */
// Les jeux Android d'Epic (2.149.0) : les prendre, c'est aussi les suivre.
document.getElementById('mobile-auto').addEventListener('change', async (e) => {
  const on = e.target.checked;
  const watched = behaviourCache.watchedStores || [];
  await writeBehaviour(on
    ? { mobileAutoClaim: true, watchedStores: watched.includes(STORES.EPIC_MOBILE) ? watched : [...watched, STORES.EPIC_MOBILE] }
    : { mobileAutoClaim: false });
  if (on) { await withWorking(requestCycle, { immediate: true }); await load(); }
});

/* GOG (2.158.0) : la meme demande que Steam. Le reglage et la cle du moteur changent ensemble. */
async function setGogAuto(on) {
  await setValue('FGC_gog_auto_mode', on);
  await writeBehaviour({ gogAutoClaim: on });
}
document.getElementById('gog-auto').addEventListener('change', (e) => {
  const on = e.target.checked;
  document.getElementById('gog-warn').hidden = !on;
  if (on) e.target.checked = false;
  else setGogAuto(false);
});
document.getElementById('gog-accept').addEventListener('click', async () => {
  document.getElementById('gog-warn').hidden = true;
  await setGogAuto(true);
  await withWorking(requestCycle, { immediate: true });
  await load();
});
document.getElementById('gog-cancel').addEventListener('click', () => { document.getElementById('gog-warn').hidden = true; });

/* IndieGala (2.165.0) : la meme demande. Son acces n'est pas dans le manifeste, il se demande dans le clic -- et se rend en coupant. */
document.getElementById('indiegala-auto').addEventListener('change', async (e) => {
  const on = e.target.checked;
  document.getElementById('indiegala-warn').hidden = !on;
  if (on) { e.target.checked = false; return; }
  await writeBehaviour({ indiegalaAutoClaim: false });
  try { await api.permissions.remove({ origins: [INDIEGALA_HOST] }); } catch { /* deja retiree */ }
});
document.getElementById('indiegala-accept').addEventListener('click', async () => {
  const granted = await askStoreHost(INDIEGALA_HOST);
  document.getElementById('indiegala-warn').hidden = true;
  if (!granted) return;
  const watched = behaviourCache.watchedStores || [];
  await writeBehaviour({
    indiegalaAutoClaim: true,
    watchedStores: watched.includes(STORES.INDIEGALA) ? watched : [...watched, STORES.INDIEGALA],
  });
  await withWorking(requestCycle, { immediate: true });
  await load();
});
document.getElementById('indiegala-cancel').addEventListener('click', () => { document.getElementById('indiegala-warn').hidden = true; });

// Le lien de soutien : absent tant qu'aucune page de don n'existe (lib/support.js).
document.getElementById('open-support').hidden = !SUPPORT_URL;
document.getElementById('open-support').addEventListener('click', () => { if (SUPPORT_URL) openTab(SUPPORT_URL); });

document.getElementById('steam-auto').addEventListener('change', (e) => {
  const warn = document.getElementById('steam-warn');
  if (e.target.checked) {
    e.target.checked = false;
    warn.hidden = false;
    return;
  }
  warn.hidden = true;
  writeBehaviour({ steamAutoClaim: false });
});
document.getElementById('steam-accept').addEventListener('click', async () => {
  document.getElementById('steam-warn').hidden = true;
  await writeBehaviour({ steamAutoClaim: true });
  /* Without this, nothing moved until the next planned cycle -- hours, on a
     quiet day. The user has just decided: look now, like "Check now" does.
     The emergency stop still wins: a stopped extension cancels the cycle. */
  await withWorking(requestCycle, { immediate: true });
  await load();
});
document.getElementById('steam-cancel').addEventListener('click', () => {
  document.getElementById('steam-warn').hidden = true;
});
document.getElementById('sync-codes').addEventListener('change', (e) => writeBehaviour({ syncCodes: e.target.checked }));
document.getElementById('sync-library').addEventListener('change', (e) => writeBehaviour({ syncLibrary: e.target.checked }));

document.getElementById('notify-mode').addEventListener('change', (e) => writeBehaviour({ notifyMode: e.target.value }));
document.getElementById('quiet-on').addEventListener('change', (e) => writeBehaviour({
  quiet: { ...(behaviourCache.quiet || DEFAULT_BEHAVIOUR.quiet), on: e.target.checked },
}));
for (const id of ['quiet-start', 'quiet-end']) {
  document.getElementById(id).addEventListener('change', () => writeBehaviour({
    quiet: {
      ...(behaviourCache.quiet || DEFAULT_BEHAVIOUR.quiet),
      start: document.getElementById('quiet-start').value,
      end: document.getElementById('quiet-end').value,
    },
  }));
}

document.getElementById('reminder').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  document.getElementById('reminder-value').textContent = v > 0 ? String(v) : t('reminderOff');
});
document.getElementById('reminder').addEventListener('change', (e) => writeBehaviour({ reminderHours: Number(e.target.value) }));
document.getElementById('weekly-recap').addEventListener('change', (e) => writeBehaviour({ weeklyRecap: e.target.checked }));
document.getElementById('preflight-on').addEventListener('change', (e) => writeBehaviour({ preflight: e.target.checked }));
document.getElementById('breathe-on').addEventListener('change', (e) => writeBehaviour({ breathe: e.target.checked }));

// Les prix des souhaits (2.124.0). La cle ne quitte jamais cet ordinateur que vers IsThereAnyDeal ; voir watch/prices.js.
/** Demande dans le geste ; si le navigateur ne tient plus ceci pour un geste, un accord deja donne compte encore. */
async function askAccess(demande) {
  try { return await api.permissions.request(demande); } catch { /* hors d'un geste */ }
  try { return await api.permissions.contains(demande); } catch { return false; }
}

/** L'accord de Firefox pour envoyer la cle a IsThereAnyDeal. Dans le geste, avant toute lecture ; ailleurs, rien a demander. */
async function askItadConsent() {
  const manifeste = api.runtime.getManifest();
  if (!asksDataConsent(manifeste)) return true;
  return askAccess(withSecretConsent(manifeste));
}

document.getElementById('wish-prices-on').addEventListener('change', async (e) => {
  if (e.target.checked && itadKept && !await askItadConsent()) { e.target.checked = false; return; }
  await writeBehaviour({ wishPrices: e.target.checked });
  if (e.target.checked) await tell('fgc-prices-refresh');
});

/** Enregistre la cle tapee, si elle en est une. Rend true quand une cle est maintenant enregistree par ce geste. */
async function saveTypedItadKey() {
  const input = document.getElementById('itad-key');
  const typed = input.value.trim();
  if (!typed) return false;
  const k = cleanKey(typed);
  if (!k) { sayItad(t('itadBadKey')); await load(); return null; }
  if (!await askItadConsent()) { sayItad(t('itadNoKey')); await load(); return null; }
  await setValue(KEY_ITAD, { key: k });
  input.value = '';
  sayItad(t('itadSaved'));
  await load();
  return true;
}

/** Essaie la cle enregistree et le dit ; le worker fait l'appel, la cle ne passe pas par ici. */
async function testItadKey() {
  document.getElementById('itad-state').textContent = '\u2026';
  const r = await tell('fgc-itad-test');
  const words = { refused: 'itadRefused', busy: 'itadBusy', net: 'itadNet', unexpected: 'itadUnexpected', form: 'itadBadKey' };
  sayItad(r && r.ok ? t('itadOk') : t(words[r && r.note] || 'itadNet'));
  await load();
}

// Enregistrer, c'est aussi essayer : on sait tout de suite si la cle est la bonne, puis les prix se relisent.
document.getElementById('itad-save').addEventListener('click', async () => {
  const saved = await saveTypedItadKey();
  if (saved === false) { sayItad(t('itadNoKey')); await load(); return; }
  if (!saved) return;
  await testItadKey();
  await tell('fgc-prices-refresh');
});

document.getElementById('itad-test').addEventListener('click', async () => {
  const saved = await saveTypedItadKey();
  if (saved === null) return;
  if (!saved && !await askItadConsent()) return;
  await testItadKey();
});

document.getElementById('itad-clear').addEventListener('click', async () => {
  await api.storage.local.remove(KEY_ITAD);
  sayItad(t('itadCleared'));
  await load();
});

document.getElementById('itad-create').addEventListener('click', () => openTab('https://isthereanydeal.com/apps/my/'));

document.getElementById('prices-refresh').addEventListener('click', async (e) => {
  e.target.disabled = true;
  await tell('fgc-prices-refresh');
  e.target.disabled = false;
  await load();
});
document.getElementById('steam-weekends').addEventListener('change', (e) => writeBehaviour({ steamWeekends: e.target.checked }));
document.getElementById('steam-dlc').addEventListener('change', (e) => writeBehaviour({ steamDlc: e.target.checked }));
document.getElementById('tonight-ratings').addEventListener('change', (e) => writeBehaviour({ tonight: e.target.checked }));
document.getElementById('session-auto').addEventListener('change', (e) => writeBehaviour({ sessionAuto: e.target.checked }));
document.getElementById('taste-toggle').addEventListener('change', (e) => writeBehaviour({ taste: e.target.checked }));
document.getElementById('taste-quiet').addEventListener('change', (e) => writeBehaviour({ tasteQuiet: e.target.checked }));
for (const b of document.querySelectorAll('#tonight-section [data-time]')) {
  b.addEventListener('click', async () => { tonightNote = ''; await saveTonight({ time: b.dataset.time, key: null, shown: [] }); renderTonight(await readAll()); });
}
document.getElementById('tonight-coop').addEventListener('change', async (e) => {
  tonightNote = '';
  await saveTonight({ coop: e.target.checked, key: null, shown: [] });
  renderTonight(await readAll());
});
document.getElementById('tonight-deck').addEventListener('change', async (e) => {
  tonightNote = '';
  await saveTonight({ deckOnly: e.target.checked, key: null, shown: [] });
  renderTonight(await readAll());
});
document.getElementById('steam-ratings').addEventListener('change', (e) => writeBehaviour({ steamRatings: e.target.checked }));

/* The slider writes the floor; the daily cap follows from it on the scheduler
   side, and is never entered separately. */
document.getElementById('floor').addEventListener('input', (e) => {
  document.getElementById('floor-value').textContent = e.target.value;
});
document.getElementById('floor').addEventListener('change', async (e) => {
  await writeBehaviour({ floorPerDay: Number(e.target.value) });
  await withWorking(requestCycle, { immediate: true });
  await load();
});

/* ----------------------------------------------- les grandes saisons (2.117.0) */

/* Le calendrier ne retient que le mois et le jour ; le champ date, lui, porte
   une annee. On met celle d'aujourd'hui, et on la jette en relisant. */
function seasonInputValue(md, nextYear = false) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${new Date().getFullYear() + (nextYear ? 1 : 0)}-${pad(md.month)}-${pad(md.day)}`;
}

function seasonFromInput(value) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return m ? { month: Number(m[1]), day: Number(m[2]) } : null;
}

function seasonDateText(md) {
  return new Date(Date.UTC(2000, md.month - 1, md.day))
    .toLocaleDateString(intlLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

function renderSeasons(all) {
  const s = readSeasons(all[KEY_SEASONS]);
  document.getElementById('seasons-on').checked = s.on;
  document.getElementById('seasons-fields').hidden = !s.on;
  const from = document.getElementById('seasons-from');
  const until = document.getElementById('seasons-until');
  /* Une saison qui enjambe le nouvel an finit l'annee SUIVANTE : sans cela le
     champ « Au » afficherait une date anterieure au « Du ». */
  const enjambe = s.until.month * 100 + s.until.day < s.from.month * 100 + s.from.day;
  if (document.activeElement !== from) from.value = seasonInputValue(s.from);
  if (document.activeElement !== until) until.value = seasonInputValue(s.until, enjambe);
  const etat = seasonStatus(all[KEY_SEASONS], Date.now());
  const zone = document.getElementById('seasons-state');
  if (etat.state === 'on') zone.textContent = t('seasonsOn', seasonDateText(etat.until));
  else if (etat.state === 'soon') zone.textContent = t('seasonsSoon', seasonDateText(etat.from));
  else zone.textContent = '';
}

async function writeSeasons(patch) {
  const actuel = readSeasons((await api.storage.local.get(KEY_SEASONS))[KEY_SEASONS]);
  await setValue(KEY_SEASONS, { ...actuel, ...patch });
  /* Un cycle tout de suite : le reveil se recalcule avec les nouvelles dates. */
  await withWorking(requestCycle, { immediate: true });
  await load();
}

document.getElementById('seasons-on').addEventListener('change', (e) => writeSeasons({ on: e.target.checked }));

for (const [id, champ] of [['seasons-from', 'from'], ['seasons-until', 'until']]) {
  document.getElementById(id).addEventListener('change', async (e) => {
    const md = seasonFromInput(e.target.value);
    // Champ vide : on garde la date qui valait, le calendrier n'a jamais de trou.
    if (!md) {
      const actuel = readSeasons((await api.storage.local.get(KEY_SEASONS))[KEY_SEASONS]);
      e.target.value = seasonInputValue(actuel[champ]);
      return;
    }
    await writeSeasons({ [champ]: md });
  });
}

/* Sonder les sessions, a la demande. Depuis la 2.99.6 la verification part
   aussi toute seule (reglage « Verifier les connexions automatiquement ») ;
   ce bouton la force sans attendre. */
async function runSessionProbe(button) {
  button.disabled = true;
  const avant = button.textContent;
  button.textContent = t('sessionsChecking');
  try {
    await tell('fgc-session-probe');
  } finally {
    button.disabled = false;
    button.textContent = avant;
    await load();
  }
}
document.getElementById('session-probe').addEventListener('click', (e) => runSessionProbe(e.currentTarget));

/* Tester la recuperation. Un geste explicite, pour la meme raison que la
   sonde de session : chaque essai ouvre une page de magasin avec la session
   de l'utilisateur. L'avancement arrive par le stockage, magasin par
   magasin ; la reponse finale ne sert qu'aux deux cas sans ecriture. */
async function runDryRun(button) {
  button.disabled = true;
  button.textContent = t('dryRunRunning');
  dryNotice = null;
  const quand = document.getElementById('dry-run-when');
  if (quand) quand.textContent = '';
  try {
    const reponse = await tell('fgc-dry-run');
    if (reponse && reponse.stopped) dryNotice = t('dryRunStopped');
    else if (reponse && reponse.ok && reponse.results && !Object.keys(reponse.results).length) dryNotice = t('dryRunNoStore');
  } finally {
    button.disabled = false;
    button.textContent = t('dryRunButton');
    await load();
  }
}
document.getElementById('dry-run').addEventListener('click', (e) => runDryRun(e.currentTarget));

document.getElementById('shortcuts-edit').addEventListener('click', () => {
  if (SHORTCUTS_PAGE) openTab(SHORTCUTS_PAGE);
});

document.getElementById('check-now').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  button.textContent = t('checking');
  try {
    await withWorking(requestCycle, { immediate: true });
  } finally {
    button.disabled = false;
    button.textContent = t('checkNow');
    await load();
  }
});

/* --- on-page claiming */

document.getElementById('epic-auto').addEventListener('change', (e) => setValue('FGC_epic_auto_mode', e.target.checked));
document.getElementById('luna-auto').addEventListener('change', (e) => setValue('FGC_luna_auto_mode', e.target.checked));
document.getElementById('luna-dlc').addEventListener('change', (e) => setValue('FGC_luna_claim_dlc', e.target.checked));
document.getElementById('open-epic').addEventListener('click', async () => {
  await setValue('FGC_auto_state', JSON.stringify({}));
  openTab(PRIMARY[0].url);
});
document.getElementById('open-luna').addEventListener('click', () => openTab(PRIMARY[2].url));

/* --- le telephone (2.47.0)

   La configuration a sa propre cle, que le popup est seul a ecrire : elle
   n'entre pas dans les reglages, que `syncSettings` recopie dans le compte du
   navigateur -- le nom d'un sujet ntfy est un secret. */

/* Ce que chaque service demande (2.71.0) : ntfy une adresse de sujet, Discord
   celle d'un webhook, Telegram le jeton d'un bot et une discussion. */
const PHONE_FORMS = Object.freeze({
  [SERVICES.NTFY]: { url: 'phoneUrlLabel', placeholder: 'https://ntfy.sh/…', token: 'phoneTokenLabel', hint: 'phoneSecretHint', invalid: 'phoneInvalid' },
  [SERVICES.DISCORD]: { url: 'phoneUrlLabelDiscord', placeholder: 'https://discord.com/api/webhooks/…', token: null, hint: 'phoneSecretHintDiscord', invalid: 'phoneInvalidDiscord' },
  [SERVICES.TELEGRAM]: { url: null, placeholder: '', token: 'phoneTokenLabelTelegram', hint: 'phoneSecretHintTelegram', invalid: 'phoneInvalidTelegram' },
});

function showPhoneForm(service) {
  const f = PHONE_FORMS[service] || PHONE_FORMS[SERVICES.NTFY];
  document.getElementById('phone-service').value = service;
  document.getElementById('phone-url-field').hidden = !f.url;
  if (f.url) {
    document.getElementById('phone-url-label').textContent = t(f.url);
    document.getElementById('phone-url').placeholder = f.placeholder;
  }
  document.getElementById('phone-chat-field').hidden = service !== SERVICES.TELEGRAM;
  document.getElementById('phone-token-field').hidden = !f.token;
  if (f.token) document.getElementById('phone-token-label').textContent = t(f.token);
  // « Nouveau sujet » et « Copier » ne veulent rien dire hors de ntfy.
  document.getElementById('phone-new').hidden = service !== SERVICES.NTFY;
  document.getElementById('phone-copy').hidden = service !== SERVICES.NTFY;
  document.getElementById('phone-secret-hint').textContent = t(f.hint);
}

/** Les reglages tels que les champs les montrent : lus d'un trait, sans await. */
function phoneFromFields() {
  return {
    on: true,
    service: document.getElementById('phone-service').value,
    url: document.getElementById('phone-url').value.trim(),
    token: document.getElementById('phone-token').value.trim(),
    chat: document.getElementById('phone-chat').value.trim(),
  };
}

function phoneInvalid(service) {
  return t((PHONE_FORMS[service] || PHONE_FORMS[SERVICES.NTFY]).invalid);
}

function renderPhone(all) {
  const p = readPhone(all[KEY_PHONE]);
  document.getElementById('phone-on').checked = p.on;
  document.getElementById('phone-fields').hidden = !p.on;
  showPhoneForm(p.service);
  const chat = document.getElementById('phone-chat');
  if (document.activeElement !== chat) chat.value = p.chat;
  document.getElementById('phone-wished').checked = p.wished;
  document.getElementById('phone-mobile').checked = p.mobile;
  document.getElementById('phone-recap').checked = p.recap;
  renderPhoneBot(p, all);
  // Jamais sous les doigts : un rendu remettrait la valeur stockee.
  const url = document.getElementById('phone-url');
  if (document.activeElement !== url) url.value = p.url;
  const token = document.getElementById('phone-token');
  if (document.activeElement !== token) token.value = p.token;

  const etat = all[KEY_PHONE_STATE];
  const zone = document.getElementById('phone-state');
  if (!p.on) zone.textContent = '';
  else if (!serviceUrl(p)) zone.textContent = phoneInvalid(p.service);
  else if (etat && typeof etat.at === 'number') {
    zone.textContent = etat.ok
      ? t('phoneLastOk', shortDateTime(etat.at))
      : t('phoneLastFailed', shortDateTime(etat.at), etat.note || `HTTP ${etat.status}`);
  } else zone.textContent = '';
}

/* --- la maison : Home Assistant (2.116.0)

   Meme regle que le telephone : la configuration a sa propre cle, que le popup
   est seul a ecrire, et l'adresse du webhook -- qui EST le secret -- n'entre
   jamais dans les reglages que `syncSettings` recopie. */

function renderHome(all) {
  const h = readHome(all[KEY_HOME]);
  document.getElementById('home-on').checked = h.on;
  document.getElementById('home-fields').hidden = !h.on;
  const url = document.getElementById('home-url');
  if (document.activeElement !== url) url.value = h.url;
  const etat = all[KEY_HOME_STATE];
  const zone = document.getElementById('home-state');
  if (!h.on) zone.textContent = '';
  else if (!homeUrl(h.url)) zone.textContent = t('homeInvalid');
  else if (etat && typeof etat.at === 'number') {
    zone.textContent = etat.ok
      ? t('homeLastOk', shortDateTime(etat.at))
      : t('homeLastFailed', shortDateTime(etat.at), etat.note || `HTTP ${etat.status}`);
  } else zone.textContent = '';
}

function homeSay(message) {
  document.getElementById('home-state').textContent = message;
}

async function writeHome(patch) {
  const actuel = readHome((await api.storage.local.get(KEY_HOME))[KEY_HOME]);
  await setValue(KEY_HOME, { ...actuel, ...patch });
}

/* La permission de l'hote, demandee DANS le geste (voir askPhoneHost) : un hote
   local en http n'est accorde que pour l'adresse saisie, et lui seul. */
async function askHomeHost(url) {
  const origin = homeOriginPattern(url);
  const manifeste = api.runtime.getManifest();
  if (!origin || !declaresOptionalOrigin(manifeste, origin)) return false;
  return askAccess(withSecretConsent(manifeste, { origins: [origin] }));
}

document.getElementById('home-on').addEventListener('change', async (e) => {
  const adresse = document.getElementById('home-url').value.trim();
  if (!e.target.checked) {
    const origin = homeOriginPattern(adresse);
    if (origin) { try { await api.permissions.remove({ origins: [origin] }); } catch { /* deja retiree */ } }
    await writeHome({ on: false });
    return;
  }
  /* Allume tout de suite : l'adresse, que seul l'utilisateur connait, se remplit
     ensuite, et la permission se demande a ce moment-la. */
  if (homeUrl(adresse) && !await askHomeHost(adresse)) {
    e.target.checked = false;
    homeSay(t('homeDenied'));
    return;
  }
  await writeHome({ on: true });
  if (!homeUrl(adresse)) homeSay(t('homeInvalid'));
});

document.getElementById('home-url').addEventListener('change', async (e) => {
  const adresse = e.target.value.trim();
  const accorde = homeUrl(adresse) ? await askHomeHost(adresse) : false;
  await writeHome(homeUrl(adresse) && !accorde ? { url: adresse, on: false } : { url: adresse });
  if (!homeUrl(adresse)) homeSay(t('homeInvalid'));
  else if (!accorde) homeSay(t('homeDenied'));
});

document.getElementById('home-test').addEventListener('click', async () => {
  const adresse = document.getElementById('home-url').value.trim();
  if (!homeUrl(adresse)) { homeSay(t('homeInvalid')); return; }
  if (!await askHomeHost(adresse)) { homeSay(t('homeDenied')); return; }
  const r = await tell('fgc-home-test');
  homeSay(r && r.ok ? t('homeSent') : t('homeFailed', (r && r.note) || '?'));
});

/* ------------------------------------------- le carnet et le gardien (2.105.0) */

const REASONS_LEDGER = { hash: 'ledgerReasonHash', prev: 'ledgerReasonPrev', n: 'ledgerReasonN', head: 'ledgerReasonHead' };

function renderLedger(all) {
  const l = readLedger(get(all, KEY_LEDGER, null));
  const head = shortHead(l.head);
  document.getElementById('ledger-count').textContent = l.entries.length ? t('ledgerCount', String(l.baseN + l.entries.length), head) : t('ledgerEmpty');
  foldSay('fold-ledger', l.entries.length ? String(l.baseN + l.entries.length) : '');
  document.getElementById('ledger-export').disabled = !l.entries.length;
  document.getElementById('ledger-verify').disabled = !l.entries.length;

  const watch = document.getElementById('lib-watch');
  watch.checked = behaviourCache.libraryWatch === true;
  const zone = document.getElementById('lib-watch-state');
  zone.hidden = behaviourCache.libraryWatch !== true;
  if (zone.hidden) return;
  const w = readWatchState(get(all, KEY_LIBWATCH, null));
  const lignes = [w.at ? t('libWatchState', shortDateTime(w.at), w.nextAt ? shortDateTime(w.nextAt) : '?') : t('libWatchNever')];
  const items = get(all, KEY_COLLECTION, null);
  if (!items || !Object.keys(items.stores || {}).length) lignes.push(t('libWatchNeedsImport'));
  const attente = Object.values(w.missing).filter((m) => !m.alertedAt).map((m) => m.title);
  const perdus = Object.values(w.missing).filter((m) => m.alertedAt).map((m) => m.title);
  if (attente.length) lignes.push(t('libWatchPending', attente.slice(0, 5).join(', ')));
  if (perdus.length) lignes.push(t('libWatchLost', perdus.slice(0, 5).join(', ')));
  zone.textContent = lignes.join(' \u00b7 ');
}

document.getElementById('ledger-verify').addEventListener('click', async () => {
  const all = await readAll();
  const l = readLedger(get(all, KEY_LEDGER, null));
  const r = await verifyLedger(l);
  document.getElementById('ledger-result').textContent = r.ok
    ? t('ledgerOk', String(l.baseN + r.count), shortHead(r.head))
    : t('ledgerBad', String(r.badAt ?? '?'), t(REASONS_LEDGER[r.reason] || 'ledgerReasonHash'));
});

document.getElementById('ledger-export').addEventListener('click', async () => {
  const all = await readAll();
  const l = readLedger(get(all, KEY_LEDGER, null));
  const nom = `carnet-${new Date().toISOString().slice(0, 10)}.json`;
  download(nom, 'application/json', JSON.stringify(exportLedger(l, { now: Date.now(), version: api.runtime.getManifest().version }), null, 2));
});

document.getElementById('ledger-file-btn').addEventListener('click', () => document.getElementById('ledger-file').click());
document.getElementById('ledger-file').addEventListener('change', async (e) => {
  const zone = document.getElementById('ledger-result');
  const fichier = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!fichier) return;
  try {
    if (fichier.size > MAX_BACKUP_BYTES) throw new Error('trop gros');
    const lu = readExport(JSON.parse(await fichier.text()));
    if (!lu) throw new Error('format');
    const r = await verifyLedger(lu.ledger, { expectedHead: lu.declaredHead });
    if (!r.ok) { zone.textContent = t('ledgerFileBad', t(REASONS_LEDGER[r.reason] || 'ledgerReasonHash')); return; }
    const live = readLedger(get(await readAll(), KEY_LEDGER, null));
    const connu = r.head === live.head || r.head === live.base || live.entries.some((x) => x.hash === r.head);
    zone.textContent = `${t('ledgerFileOk', String(lu.ledger.baseN + r.count), shortHead(r.head))} ${t(connu ? 'ledgerFileInLive' : 'ledgerFileNotInLive')}`;
  } catch (err) {
    zone.textContent = t('ledgerFileBad', String((err && err.message) || err).slice(0, 80));
  }
});

document.getElementById('lib-watch').addEventListener('change', (e) => writeBehaviour({ libraryWatch: e.target.checked }));

/* Le bot qui repond (2.104.0) : Telegram seulement, et le dit s'il ne peut pas. */
function renderPhoneBot(p, all) {
  const telegram = p.service === SERVICES.TELEGRAM;
  document.getElementById('phone-bot-row').hidden = !telegram;
  document.getElementById('phone-bot').checked = p.bot;
  const zone = document.getElementById('phone-bot-state');
  zone.hidden = !(telegram && p.bot);
  if (zone.hidden) return;
  const bloque = botBlocked(p);
  const etat = readBotState(all[KEY_BOT]);
  if (bloque === 'group') zone.textContent = t('phoneBotGroup');
  else if (bloque) zone.textContent = phoneInvalid(p.service);
  else if (etat.ok && etat.at) zone.textContent = t('phoneBotListening', shortDateTime(etat.at));
  else if (!etat.ok) zone.textContent = t('phoneBotFailed', etat.note || '?', etat.at ? shortDateTime(etat.at) : '?');
  else zone.textContent = t('phoneBotWaiting');
}

/* ------------------------------------------------------------- le relais */

/* Le QR code reste affiche tant qu'on ne dit pas « C'est fait » : un rendu
   declenche par le worker ne doit pas le retirer sous l'appareil photo. */
let relayShowing = false;
/* Les cases de l'anti-doublon se dessinent une fois : le rendu suivant ne
   doit pas les recreer sous le doigt pendant une demande de permission. */
let guardDrawn = false;
let relayUnpairArmed = null;
const SVG_NS = 'http://www.w3.org/2000/svg';

/* Le QR code, dessine en SVG noeud par noeud (aucun innerHTML), noir sur
   blanc avec sa marge de quatre modules : c'est ce que les lecteurs
   attendent, quel que soit le theme. */
function qrSvg(text) {
  const qr = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
  const marge = 4;
  const n = qr.size + marge * 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const fond = document.createElementNS(SVG_NS, 'rect');
  fond.setAttribute('width', String(n));
  fond.setAttribute('height', String(n));
  fond.setAttribute('fill', '#FFFFFF');
  svg.append(fond);
  let d = '';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) if (qr.getModule(x, y)) d += `M${x + marge},${y + marge}h1v1h-1z`;
  }
  const modules = document.createElementNS(SVG_NS, 'path');
  modules.setAttribute('d', d);
  modules.setAttribute('fill', '#000000');
  svg.append(modules);
  return svg;
}

function drawRelayQr(text) {
  const box = document.getElementById('relay-qr');
  if (box.dataset.code === text) return;
  box.replaceChildren(qrSvg(text));
  box.dataset.code = text;
  document.getElementById('relay-code').textContent = text;
}

/** Quand le TELEPHONE a ete entendu : un autre ordinateur parle sur le meme relais, et ne compte pas (2.153.0). */
const phoneHeard = (r) => r.phoneAt || (r.peer && r.peer.role !== 'pc' ? r.peer.at : null) || null;

function renderRelay(all) {
  const lu = readRelay(all[KEY_RELAY]);
  // Une cle qui ne relie que des ordinateurs n'est pas un telephone associe.
  const r = lu && lu.pcs && !phoneHeard(lu) ? null : lu;
  document.getElementById('relay-off').hidden = !!r;
  document.getElementById('relay-on').hidden = !r;
  document.getElementById('relay-pairing').hidden = !(r && relayShowing);
  document.getElementById('relay-show').hidden = relayShowing;
  foldSay('fold-relay', t(r ? 'relayOnSay' : 'relayOffSay'));
  relayWatch(Boolean(r && relayShowing));
  if (!r) return;
  document.getElementById('relay-share').checked = r.share === true;
  if (relayShowing) drawRelayQr(pairingCode(r.secret, r.server));
  const lignes = [];
  if (r.pairedAt) lignes.push(t('relayPairedOn', shortDateTime(r.pairedAt)));
  lignes.push(phoneHeard(r) ? t('relaySeen', since(phoneHeard(r))) : t('relayNeverSeen'));
  if (r.lastError) lignes.push(t('relayLastError', r.lastError));
  document.getElementById('relay-state').textContent = lignes.join(' ');
}

function relaySay(message) {
  document.getElementById('relay-note').textContent = message || '';
}

/* Pendant que le QR code est a l'ecran, le popup ecoute le relais toutes les
   cinq secondes : des que le telephone parle, l'association est confirmee et
   le QR code se range. Le worker, lui, n'ecoute qu'a chaque cycle. */
let relayTimer = null;
function relayWatch(on) {
  if (!on) { clearInterval(relayTimer); relayTimer = null; return; }
  if (relayTimer) return;
  relayTimer = setInterval(async () => {
    try {
      const avant = readRelay((await api.storage.local.get(KEY_RELAY))[KEY_RELAY]);
      if (!avant) return;
      // Par le worker : lui seul lit le relais, sinon chacun volerait les messages de l'autre.
      await tell('fgc-sync-now', { force: true });
      const apres = readRelay((await api.storage.local.get(KEY_RELAY))[KEY_RELAY]);
      if (apres && phoneHeard(apres) && phoneHeard(apres) !== phoneHeard(avant)) {
        relayShowing = false;
        relaySay(t('relayConfirmed'));
        renderRelay(await readAll());
      }
    } catch { /* on reessaiera */ }
  }, 5000);
}

/* Un premier signe de vie, tout de suite : le telephone voit le PC des
   l'association, sans attendre le prochain cycle. */
async function relayHello() {
  try {
    const ctx = await relayContext(api);
    const library = (await api.storage.local.get(KEY_LIBRARY))[KEY_LIBRARY] || {};
    await maybeAlive({ chrome: api, fetch: (u, i) => fetch(u, i), ctx, now: Date.now(), library });
  } catch { /* le cycle suivant le fera */ }
}

/** L'acces au serveur du relais. A appeler dans le geste, avant toute lecture : voir askPhoneHost. */
async function askRelayHost(server) {
  // En deux morceaux : la barre suivie de l'etoile passerait pour un debut de commentaire au balayage i18n.
  const origin = `${server}/` + '*';
  if (!declaresOptionalOrigin(api.runtime.getManifest(), origin)) return false;
  try { return await api.permissions.request({ origins: [origin] }); } catch { return false; }
}

document.getElementById('relay-pair').addEventListener('click', async () => {
  if (!await askRelayHost(RELAY_SERVER)) { relaySay(t('relayDenied')); return; }
  const raw = (await api.storage.local.get(KEY_RELAY))[KEY_RELAY];
  if (readRelay(raw)) {
    // Des ordinateurs sont deja relies : le telephone rejoint la meme cle, une neuve les separerait.
    await api.storage.local.set({ [KEY_RELAY]: { ...raw, pcs: false, pairedAt: Date.now() } });
  } else {
    const secret = newSecret(crypto.getRandomValues(new Uint8Array(32)));
    const dev = newDeviceId(crypto.getRandomValues(new Uint8Array(4)));
    await api.storage.local.set({ [KEY_RELAY]: { secret, server: RELAY_SERVER, dev, pairedAt: Date.now() } });
  }
  relayShowing = true;
  relaySay('');
  renderRelay(await readAll());
  relayHello();
});

/* Le partage des souhaits et des marques (2.138.0) : coupe au depart, a cocher a part de l'association. Coche, un premier
   envoi part tout de suite ; decoche, plus rien ne part ni n'est integre (le registre des heures reste, il ne dit rien). */
document.getElementById('relay-share').addEventListener('change', async (e) => {
  const on = e.target.checked;
  const raw = (await api.storage.local.get(KEY_RELAY))[KEY_RELAY];
  if (!readRelay(raw)) return;
  await api.storage.local.set({ [KEY_RELAY]: { ...raw, share: on } });
  if (on) {
    try { const { skip } = readSync((await api.storage.local.get(KEY_SYNC))[KEY_SYNC]);
      await shareSync({ chrome: api, fetch: (u, i) => fetch(u, i), ctx: await relayContext(api), now: Date.now(), skip }); } catch { /* le cycle suivant le fera */ }
  }
});

document.getElementById('relay-copy').addEventListener('click', async () => {
  const code = document.getElementById('relay-code').textContent;
  try { await navigator.clipboard.writeText(code); } catch { return; }
  relaySay(t('relayCopied'));
});

document.getElementById('relay-done').addEventListener('click', async () => {
  relayShowing = false;
  relaySay('');
  renderRelay(await readAll());
});

document.getElementById('relay-show').addEventListener('click', async () => {
  relayShowing = true;
  renderRelay(await readAll());
});

/* Dissocier se fait en deux temps : un premier clic arme le bouton cinq
   secondes. Sans cela, un clic de trop coupait le relais, et il fallait
   rescanner sur le telephone. */
document.getElementById('relay-unpair').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  if (!relayUnpairArmed) {
    b.textContent = t('relayUnpairConfirm');
    relayUnpairArmed = setTimeout(() => { relayUnpairArmed = null; b.textContent = t('relayUnpair'); }, 5000);
    return;
  }
  clearTimeout(relayUnpairArmed);
  relayUnpairArmed = null;
  b.textContent = t('relayUnpair');
  // La synchro entre ordinateurs passe par la meme cle : elle s'arrete avec elle.
  await tell('fgc-sync-stop');
  await api.storage.local.remove([KEY_RELAY, KEY_SYNC]);
  relayShowing = false;
  relaySay(t('relayUnpaired'));
  const all = await readAll();
  renderRelay(all);
  renderPcs(all);
});

/* ------------------------------------------- la synchro entre ordinateurs (2.153.0) */

/* Le popup affiche et transmet ; le worker relie, envoie et fusionne (background.js, `syncNow`). Le dossier partage est la seule
   chose que cette page fait elle-meme : le navigateur ne donne l'acces a un dossier que d'un clic, dans une page. */
let pcsShowing = false;
let pcsReplaceArmed = false;
/* Le serveur deja associe, retenu au rendu : le relire au clic ferait perdre le geste a Firefox (voir askPhoneHost). */
let pcsServer = RELAY_SERVER;
let pcsStopArmed = null;
let folderTriedAt = 0;
const FOLDER_RETRY_MS = 30 * 60 * 1000;
const FOLDERS = typeof window.showDirectoryPicker === 'function';
const pcsEl = (id) => document.getElementById(`pcs-${id}`);
const pcsSay = (message) => { pcsEl('note').textContent = message || ''; };

function renderPcs(all) {
  const r = readRelay(all[KEY_RELAY]);
  pcsServer = r ? r.server : RELAY_SERVER;
  const st = readSync(all[KEY_SYNC]);
  const on = Boolean(r) && st.on === true;
  pcsEl('off').hidden = on;
  pcsEl('on').hidden = !on;
  pcsEl('code-box').hidden = !(on && pcsShowing);
  pcsEl('show').hidden = pcsShowing;
  foldSay('fold-pcs', t(on ? 'relayOnSay' : 'relayOffSay'));
  if (!on) return;
  if (pcsShowing) pcsEl('code').textContent = pairingCode(r.secret, r.server);

  const pairs = Object.entries(st.peers).sort((a, b) => b[1].at - a[1].at);
  pcsEl('list').replaceChildren(...pairs.map(([dev, p]) => el('li', null, t('pcsSeen', p.name || `PC ${dev.slice(0, 4)}`, since(p.at)))));
  const lignes = [];
  if (!pairs.length) lignes.push(t('pcsWaiting'));
  if (st.at) lignes.push(t('pcsLast', since(st.at)));
  if (st.error || r.lastError) lignes.push(t('relayLastError', st.error || r.lastError));
  pcsEl('state').textContent = lignes.join(' ');

  const nom = pcsEl('name');
  if (document.activeElement !== nom) nom.value = st.name;
  nom.placeholder = `PC ${r.dev.slice(0, 4)}`;
  const cases = pcsEl('accounts');
  if (!cases.childElementCount) {
    for (const store of ACCOUNT_STORES) {
      const label = el('label', 'check');
      const box = el('input');
      box.type = 'checkbox';
      box.value = store;
      box.addEventListener('change', () => tell('fgc-sync-set', { skip: [...cases.querySelectorAll('input:checked')].map((b) => b.value) }));
      label.append(box, el('span', 'box'), el('span', null, STORE_LABELS[store] || store));
      cases.append(label);
    }
  }
  for (const box of cases.querySelectorAll('input')) box.checked = st.skip.includes(box.value);

  pcsEl('folder').hidden = !FOLDERS;
  if (FOLDERS) renderPcsFolder(st.folder, r.dev);
}

function renderPcsFolder(folder, dev) {
  pcsEl('folder-forget').hidden = !folder;
  pcsEl('folder-allow').hidden = !(folder && folder.need);
  // Le dossier est replie (2.160.0) : il s'ouvre de lui-meme quand le navigateur redemande l'accord.
  if (folder && folder.need) pcsEl('folder').open = true;
  pcsEl('folder-state').textContent = !folder ? ''
    : folder.need ? t('pcsFolderNeed', folder.name)
      : t('pcsFolderOk', folder.name, folder.at ? since(folder.at) : '—');
  // Le worker n'a plus l'acces : cette page l'a peut-etre encore. Sans rien demander, et pas a chaque rendu.
  if (EN_ONGLET && folder && folder.need && Date.now() - folderTriedAt > FOLDER_RETRY_MS) {
    folderTriedAt = Date.now();
    folderPass(dev, folder).catch(() => { /* le bouton reste */ });
  }
}

/** Lit et ecrit le dossier partage depuis cette page. Rend faux sans l'acces. */
async function folderPass(dev, folder) {
  const dir = await loadFolder();
  if (!await folderAllowed(dir)) return false;
  const note = await folderRound({
    dir, dev, now: Date.now(), hash: folder && folder.hash, exchange: (texts) => tell('fgc-sync-folder', { texts }),
  });
  if (!note) return false;
  await tell('fgc-sync-folder', { note });
  return true;
}

async function folderPassNow() {
  const all = await readAll();
  const r = readRelay(all[KEY_RELAY]);
  if (!r) return;
  try {
    if (!await folderPass(r.dev, readSync(all[KEY_SYNC]).folder)) pcsSay(t('pcsFolderFailed'));
  } catch { pcsSay(t('pcsFolderFailed')); }
  renderPcs(await readAll());
}

async function pcsPair(payload) {
  const r = await tell('fgc-sync-pair', payload);
  if (r && r.ok) return true;
  pcsReplaceArmed = Boolean(r && r.why === 'replace');
  pcsSay(t(pcsReplaceArmed ? 'pcsReplace' : r && r.why === 'code' ? 'pcsBadCode' : 'pcsFailed'));
  return false;
}

pcsEl('start').addEventListener('click', async () => {
  if (!await askRelayHost(pcsServer)) { pcsSay(t('relayDenied')); return; }
  if (!await pcsPair({})) return;
  pcsShowing = true;
  pcsSay('');
  renderPcs(await readAll());
});

pcsEl('paste').addEventListener('input', () => { pcsReplaceArmed = false; });
pcsEl('join').addEventListener('click', async () => {
  const code = pcsEl('paste').value.trim();
  const lu = parsePairingCode(code);
  if (!lu) { pcsSay(t('pcsBadCode')); return; }
  if (!await askRelayHost(lu.server)) { pcsSay(t('relayDenied')); return; }
  if (!await pcsPair({ code, replace: pcsReplaceArmed })) return;
  pcsReplaceArmed = false;
  // Le code est une cle : il ne reste pas a l'ecran.
  pcsEl('paste').value = '';
  pcsSay(t('pcsJoined'));
  renderPcs(await readAll());
});

pcsEl('show').addEventListener('click', async () => { pcsShowing = true; renderPcs(await readAll()); });
pcsEl('code-done').addEventListener('click', async () => { pcsShowing = false; pcsSay(''); renderPcs(await readAll()); });
pcsEl('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(pcsEl('code').textContent); } catch { return; }
  pcsSay(t('pcsCopied'));
});

pcsEl('now').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  const r = await tell('fgc-sync-now', { force: true });
  b.disabled = false;
  pcsSay(t(r && r.ok ? 'pcsDone' : 'pcsFailed'));
  const all = await readAll();
  renderPcs(all);
  const { folder } = readSync(all[KEY_SYNC]);
  if (EN_ONGLET && folder && folder.need) folderPassNow();
});

pcsEl('name').addEventListener('change', (e) => tell('fgc-sync-set', { name: e.target.value }));

/* La fenetre de choix fait perdre le focus au popup, qui se ferme avant la reponse : le dossier se choisit dans l'onglet. */
const folderInTab = () => { if (!EN_ONGLET) document.getElementById('open-dashboard').click(); return EN_ONGLET; };

pcsEl('folder-choose').addEventListener('click', async () => {
  if (!folderInTab()) return;
  let dir = null;
  try { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fgc-synchro' }); } catch { return; }
  await saveFolder(dir);
  pcsSay('');
  await tell('fgc-sync-folder', { note: { name: dir.name, at: null, need: false, hash: '' } });
  await folderPassNow();
});

pcsEl('folder-allow').addEventListener('click', async () => {
  if (!folderInTab()) return;
  try {
    const dir = await loadFolder();
    if (!dir || !await askFolder(dir)) { pcsSay(t('pcsFolderFailed')); return; }
  } catch { pcsSay(t('pcsFolderFailed')); return; }
  pcsSay('');
  await folderPassNow();
});

pcsEl('folder-forget').addEventListener('click', async () => {
  try { await forgetFolder(); } catch { /* deja oublie */ }
  await tell('fgc-sync-folder', { note: null });
  renderPcs(await readAll());
});

/* En deux temps, comme la dissociation du telephone. */
pcsEl('stop').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  if (!pcsStopArmed) {
    b.textContent = t('pcsStopConfirm');
    pcsStopArmed = setTimeout(() => { pcsStopArmed = null; b.textContent = t('pcsStop'); }, 5000);
    return;
  }
  clearTimeout(pcsStopArmed);
  pcsStopArmed = null;
  b.textContent = t('pcsStop');
  await tell('fgc-sync-stop');
  pcsShowing = false;
  pcsSay(t('pcsStopped'));
  const all = await readAll();
  renderRelay(all);
  renderPcs(all);
});

/* ------------------------------------------------- le bouclier anti-arnaque */

/* Le verdict sur la page lue, au-dessus des jeux : un avertissement ne se cache pas derriere « aucun jeu reconnu ». */
function showShield(page) {
  const zone = document.getElementById('scan-shield');
  if (!zone) return;
  zone.replaceChildren();
  zone.hidden = true;
  zone.className = 'scan-shield';
  if (!page) return;
  const r = assessPage(page);
  if (r.level === SHIELD_LEVELS.OK) return;
  const titre = document.createElement('b');
  titre.textContent = t(r.level === SHIELD_LEVELS.DANGER ? 'shieldHeadingDanger' : 'shieldHeadingWarn');
  zone.append(titre);
  for (const ligne of shieldLines(r, t)) {
    const p = document.createElement('div');
    p.textContent = `> ${ligne}`;
    zone.append(p);
  }
  if (SHIELD_BRANDS[r.brand]) {
    const o = document.createElement('div');
    o.textContent = t('shieldOfficial', officialDomains(r.brand).join(', '));
    zone.append(o);
  }
  zone.className = `scan-shield ${r.level}`;
  zone.hidden = false;
}

/* Le bouclier permanent : une case. Cochee, elle demande l'acces a tous les sites -- dans le geste, sans rien attendre avant --
   puis enregistre le script de page. Decochee, elle retire les deux. */
let shieldDrawn = false;

async function renderShield() {
  const box = document.getElementById('shield-on');
  if (!box || !api.scripting || !api.scripting.getRegisteredContentScripts) return;
  let inscrit = false;
  let permis = false;
  try { inscrit = (await api.scripting.getRegisteredContentScripts()).some((x) => x.id === SHIELD_SCRIPT_ID); } catch { inscrit = false; }
  try { permis = await api.permissions.contains({ origins: [...SHIELD_ORIGINS] }); } catch { permis = false; }
  box.checked = inscrit && permis;
  if (shieldDrawn) return;
  shieldDrawn = true;
  box.addEventListener('change', () => toggleShield(box.checked, box));
}

async function toggleShield(on, input) {
  const note = document.getElementById('shield-note');
  if (on) {
    let accorde = false;
    if (SHIELD_ORIGINS.every((o) => declaresOptionalOrigin(api.runtime.getManifest(), o))) {
      try { accorde = await api.permissions.request({ origins: [...SHIELD_ORIGINS] }); } catch { accorde = false; }
    }
    if (!accorde) { input.checked = false; note.textContent = t('shieldDenied'); return; }
    try {
      await api.scripting.registerContentScripts([{
        id: SHIELD_SCRIPT_ID, matches: [...SHIELD_ORIGINS], js: ['content/shield.js'],
        runAt: 'document_idle', persistAcrossSessions: true,
      }]);
    } catch { /* deja inscrit */ }
    note.textContent = t('shieldOn');
  } else {
    try { await api.scripting.unregisterContentScripts({ ids: [SHIELD_SCRIPT_ID] }); } catch { /* deja retire */ }
    try { await api.permissions.remove({ origins: [...SHIELD_ORIGINS] }); } catch { /* deja retiree */ }
    note.textContent = '';
  }
}

/* ---------------------------------------------------------- l'anti-doublon */

/* Une case par boutique ou l'on paie. Cochee, elle demande l'acces a la
   boutique -- dans le geste, sans rien attendre avant -- puis y enregistre
   le script qui lit la fiche. Decochee, elle retire les deux. */
async function renderGuard() {
  const box = document.getElementById('guard-list');
  if (!box || !api.scripting || !api.scripting.getRegisteredContentScripts) return;
  let inscrits = [];
  try { inscrits = (await api.scripting.getRegisteredContentScripts()).map((x) => x.id); } catch { inscrits = []; }
  const lignes = [];
  for (const site of GUARD_SITES) {
    let permis = false;
    try { permis = await api.permissions.contains({ origins: site.origins }); } catch { permis = false; }
    const label = document.createElement('label');
    label.className = 'toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = permis && inscrits.includes(guardScriptId(site.id));
    const sw = document.createElement('span');
    sw.className = 'switch';
    const nom = document.createElement('span');
    nom.className = 'toggle-label';
    nom.textContent = site.label;
    label.append(input, sw, nom);
    input.addEventListener('change', () => toggleGuard(site, input.checked, input));
    lignes.push(label);
  }
  box.replaceChildren(...lignes);
}

async function toggleGuard(site, on, input) {
  const note = document.getElementById('guard-note');
  if (on) {
    let accorde = false;
    if (site.origins.every((o) => declaresOptionalOrigin(api.runtime.getManifest(), o))) {
      try { accorde = await api.permissions.request({ origins: site.origins }); } catch { accorde = false; }
    }
    if (!accorde) { input.checked = false; note.textContent = t('guardDenied'); return; }
    try {
      await api.scripting.registerContentScripts([{
        id: guardScriptId(site.id), matches: site.origins, js: ['content/owned-guard.js'],
        runAt: 'document_idle', persistAcrossSessions: true,
      }]);
    } catch { /* deja inscrit */ }
    note.textContent = t('guardOn', site.label);
  } else {
    try { await api.scripting.unregisterContentScripts({ ids: [guardScriptId(site.id)] }); } catch { /* deja retire */ }
    try { await api.permissions.remove({ origins: site.origins }); } catch { /* deja retiree */ }
    note.textContent = '';
  }
}

function phoneSay(message) {
  document.getElementById('phone-state').textContent = message;
}

async function readPhoneStored() {
  return readPhone((await api.storage.local.get(KEY_PHONE))[KEY_PHONE]);
}

async function writePhone(patch) {
  await setValue(KEY_PHONE, { ...(await readPhoneStored()), ...patch });
}

/* La permission de l'hote, demandee dans le GESTE -- Chrome refuse hors d'un
   clic -- et relue plutot que supposee : un refus n'est pas une erreur, c'est
   un silence. Un hote que le manifeste ne declare pas n'est meme pas
   demande : c'est l'erreur qui a rendu le temps de jeu muet jusqu'a la 2.46.0.

   AUCUN await AVANT elle dans les gestionnaires ci-dessous : Firefox ne tient
   pour un geste que ce qui s'execute d'un trait depuis le clic, et une lecture
   du stockage suffit a le lui faire perdre. L'adresse se lit donc dans le
   champ, que le rendu tient a jour, et l'ecriture vient APRES la demande. */
async function askPhoneHost(url) {
  const origin = originPattern(url);
  const manifeste = api.runtime.getManifest();
  if (!origin || !declaresOptionalOrigin(manifeste, origin)) return false;
  return askAccess(withSecretConsent(manifeste, { origins: [origin] }));
}

/* Meme regle pour un magasin que le manifeste ne couvre pas (Fab, 2.108.0) : le
   motif est celui de la liste, et une demande hors du manifeste n'est pas faite. */
async function askStoreHost(origin) {
  if (!declaresOptionalOrigin(api.runtime.getManifest(), origin)) return false;
  try {
    return await api.permissions.request({ origins: [origin] });
  } catch { return false; }
}

function freshTopic() {
  return newTopicUrl(crypto.getRandomValues(new Uint8Array(20)));
}

document.getElementById('phone-on').addEventListener('change', async (e) => {
  const champs = phoneFromFields();
  if (!e.target.checked) {
    const origin = originPattern(serviceUrl(champs) || champs.url);
    /* Se retire aussi facilement qu'elle s'accorde -- sauf si le relais passe
       par le meme serveur : il en a besoin, lui (2.87.0). */
    const relais = readRelay((await api.storage.local.get(KEY_RELAY))[KEY_RELAY]);
    const partage = relais && origin === `${relais.server}/` + '*';
    if (origin && !partage) { try { await api.permissions.remove({ origins: [origin] }); } catch { /* deja retiree */ } }
    await writePhone({ on: false });
    return;
  }
  /* ntfy s'allume tout pret, sur un sujet tire au hasard. Discord et Telegram
     demandent d'abord ce que seul l'utilisateur connait : l'alerte s'allume,
     et partira des que les champs seront remplis. */
  if (champs.service === SERVICES.NTFY) {
    const url = topicUrl(champs.url) || freshTopic();
    if (!await askPhoneHost(url)) {
      e.target.checked = false;
      phoneSay(t('phoneDenied'));
      return;
    }
    await writePhone({ on: true, url });
    return;
  }
  const cible = serviceUrl(champs);
  if (cible && !await askPhoneHost(cible)) {
    e.target.checked = false;
    phoneSay(t('phoneDenied'));
    return;
  }
  await writePhone({ on: true });
  if (!cible) phoneSay(phoneInvalid(champs.service));
});

/* Un champ rempli : la permission de l'hote se demande DANS le geste, puis on
   ecrit. Une configuration incomplete s'ecrit quand meme, et le dit. */
async function phoneFieldChanged(patch) {
  const champs = { ...phoneFromFields(), ...patch };
  const cible = serviceUrl(champs);
  const accorde = cible ? await askPhoneHost(cible) : false;
  // Refuse : l'alerte se coupe vraiment, comme le dit la phrase affichee.
  await writePhone(cible && !accorde ? { ...patch, on: false } : patch);
  if (!cible) phoneSay(phoneInvalid(champs.service));
  else if (!accorde) phoneSay(t('phoneDenied'));
}

document.getElementById('phone-url').addEventListener('change', (e) => phoneFieldChanged({ url: e.target.value.trim() }));
document.getElementById('phone-chat').addEventListener('change', (e) => phoneFieldChanged({ chat: e.target.value.trim() }));
document.getElementById('phone-service').addEventListener('change', (e) => {
  showPhoneForm(e.target.value);
  phoneFieldChanged({ service: e.target.value });
});

document.getElementById('phone-new').addEventListener('click', async () => {
  const url = freshTopic();
  document.getElementById('phone-url').value = url;
  if (!await askPhoneHost(url)) { await writePhone({ on: false }); phoneSay(t('phoneDenied')); return; }
  await writePhone({ url });
});

document.getElementById('phone-copy').addEventListener('click', async () => {
  const url = topicUrl(document.getElementById('phone-url').value);
  if (!url) { phoneSay(t('phoneInvalid')); return; }
  try { await navigator.clipboard.writeText(url); } catch { return; }
  phoneSay(t('phoneCopied'));
});

document.getElementById('phone-test').addEventListener('click', async () => {
  const champs = phoneFromFields();
  const url = serviceUrl(champs);
  if (!url) { phoneSay(phoneInvalid(champs.service)); return; }
  if (!await askPhoneHost(url)) { phoneSay(t('phoneDenied')); return; }
  const r = await tell('fgc-phone-test');
  const ou = champs.service === SERVICES.DISCORD ? 'Discord' : champs.service === SERVICES.TELEGRAM ? 'Telegram' : null;
  phoneSay(r && r.ok ? (ou ? t('phoneSentTo', ou) : t('phoneSent')) : t('phoneFailed', (r && r.note) || '?'));
});

document.getElementById('phone-wished').addEventListener('change', (e) => writePhone({ wished: e.target.checked }));
document.getElementById('phone-mobile').addEventListener('change', (e) => writePhone({ mobile: e.target.checked }));
document.getElementById('phone-recap').addEventListener('change', (e) => writePhone({ recap: e.target.checked }));
document.getElementById('phone-bot').addEventListener('change', (e) => writePhone({ bot: e.target.checked }));
document.getElementById('phone-token').addEventListener('change', (e) => {
  // Le jeton d'un bot Telegram fait partie de l'adresse : il en change l'hote accorde.
  if (document.getElementById('phone-service').value === SERVICES.TELEGRAM) phoneFieldChanged({ token: e.target.value.trim() });
  else writePhone({ token: e.target.value.trim() });
});

/* --- mise a jour a la demande (2.54.0)

   La section n'existe que pour une installation depuis un dossier : une
   version du Web Store se met a jour par le Store. */

function updateSay(text) { document.getElementById('update-state').textContent = text; }

(async () => {
  let moi = null;
  try { moi = api.management && api.management.getSelf ? await api.management.getSelf() : null; } catch { moi = null; }
  if (!moi || moi.installType !== 'development') return;
  document.getElementById('update-section').hidden = false;
  showLatest((await api.storage.local.get(KEY_LATEST))[KEY_LATEST]);
  // Le worker relit la version publiee si la derniere lecture date ; sa reponse arrive par le stockage.
  tell('fgc-latest');
})();

/* La version publiee (2.142.0) : le bandeau, sauf « Plus tard » ; la section des Reglages, elle, le dit toujours. */
function showLatest(state) {
  const running = api.runtime.getManifest().version;
  const version = newerPublished(state, running);
  document.getElementById('update-version').textContent = [t('updateVersion', running), version && t('updateAvailable', version)].filter(Boolean).join(' ');
  document.getElementById('update-banner').hidden = !version || state.later === version;
  document.getElementById('update-banner-say').textContent = version ? t('updateAvailable', version) : '';
  if (version) askPublishedNews(version);
}

/* « Quoi de neuf ? » (2.162.0), voir watch/news.js. Le bouton n'apparait que si le texte de cette version est la. */
const NEWS_BUTTONS = [['update-banner-news', 'update-banner-text'], ['update-news', 'update-news-text'], ['updated-banner-news', 'updated-banner-text']];
for (const [bouton, texte] of NEWS_BUTTONS) {
  document.getElementById(bouton).addEventListener('click', (e) => {
    const zone = document.getElementById(texte);
    zone.hidden = !zone.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!zone.hidden));
  });
}

/* Les textes lus : ceux de la version publiee, ceux de la version qui vient de se mettre en place. Poses a chaque rendu, apres la langue. */
const news = { asked: null, published: null, updated: null, current: null };
function paintNews() {
  const pose = ([bouton, texte], lus, version) => {
    const contenu = newsText(lus, version, currentLocale());
    document.getElementById(texte).textContent = contenu || '';
    document.getElementById(bouton).hidden = !contenu;
  };
  pose(NEWS_BUTTONS[0], news.published, news.asked);
  pose(NEWS_BUTTONS[1], news.published, news.asked);
  pose(NEWS_BUTTONS[2], news.current, news.updated);
  document.getElementById('updated-banner').hidden = !news.updated;
  document.getElementById('updated-banner-say').textContent = news.updated ? t('updatedBody', news.updated) : '';
}

async function askPublishedNews(version) {
  if (news.asked === version) return;
  news.asked = version;
  const lus = await readNews({ fetch: (u, i) => fetch(u, i), url: NEWS_URL, version });
  if (news.asked !== version) return;
  news.published = lus;
  paintNews();
}

(async () => {
  const running = api.runtime.getManifest().version;
  if (!newsPending((await api.storage.local.get(KEY_NEWS))[KEY_NEWS], running)) return;
  news.current = await readNews({ fetch: (u, i) => fetch(u, i), url: api.runtime.getURL(NEWS_FILE), version: running });
  news.updated = running;
  paintNews();
})();
document.getElementById('updated-banner-close').addEventListener('click', () => {
  news.updated = null;
  paintNews();
  api.storage.local.remove(KEY_NEWS);
});

document.getElementById('update-banner-later').addEventListener('click', async () => {
  const state = (await api.storage.local.get(KEY_LATEST))[KEY_LATEST];
  document.getElementById('update-banner').hidden = true;
  if (state && state.version) tell('fgc-latest', { later: state.version });
});

document.getElementById('update-now').addEventListener('click', (e) => runUpdate(e.currentTarget, updateSay));
document.getElementById('update-banner-now').addEventListener('click', (e) => runUpdate(e.currentTarget, (text) => {
  document.getElementById('update-banner-say').textContent = text;
}));

async function runUpdate(bouton, updateSay) {
  // Firefox : la demande de permission doit partir avant tout await.
  let accorde = false;
  try { accorde = await api.permissions.request({ permissions: ['nativeMessaging'] }); } catch { accorde = false; }
  if (!accorde) { updateSay(t('updateDenied')); return; }
  bouton.disabled = true;
  updateSay(t('updateWorking'));
  const r = await tell('fgc-maj');
  bouton.disabled = false;
  const [cle, ...subs] = updateMessage(r || { ok: false, etat: 'echec', detail: '?' }, {
    disk: r && r.disk, id: api.runtime.id, running: api.runtime.getManifest().version,
  });
  updateSay(t(cle, ...subs));
}

/* --- backup */

document.getElementById('export-json').addEventListener('click', async () => {
  // Le meme fichier que la sauvegarde automatique, catalogue en plus (2.77.0).
  const payload = exportFromStorage(await api.storage.local.get(EXPORT_KEYS), {
    version: api.runtime.getManifest().version, now: Date.now(),
  });
  download(exportFileName(Date.now()), 'application/json', JSON.stringify(payload, null, 2));
  say(t('exported', String(payload.pendingCodes.length), String(payload.tally.count)));
});

document.getElementById('export-csv').addEventListener('click', async () => {
  const all = await readAll();
  const histories = Object.fromEntries(Object.entries(HISTORY_KEYS).map(([l, k]) => [l, get(all, k, {})]));
  const rows = claimsMade(histories, get(all, KEY_CATALOG, {}), { library: get(all, KEY_LIBRARY, {}) });

  // La devise a sa colonne : une valeur sans devise n'est pas exploitable dans
  // un tableur, et les deux ne se melangent pas dans la meme cellule.
  // `already` en derniere colonne : les tableurs existants gardent leurs
  // references, et un jeu trouve deja a vous se distingue d'une reclamation.
  const header = ['date', 'title', 'store', 'worth', 'currency', 'status', 'already'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([
      new Date(r.ts).toISOString(),
      r.title || '',
      STORE_LABELS[r.store] || r.store || '',
      r.worth ?? '',
      r.currency || '',
      r.status || '',
      r.already ? 'yes' : '',
    ].map(csvCell).join(','));
  }
  // A BOM, so Excel opens UTF-8 without mangling accented titles.
  download(exportFileName(Date.now()).replace(/\.json$/, '.csv'), 'text/csv', `﻿${lines.join('\r\n')}\r\n`);
  say(t('exportedCsv', String(rows.length)));
});

/* L'agenda. Ce que vous possedez deja n'y entre pas -- les memes trois
   preuves que la carte de jeu : le magasin, le registre, la collection. Le
   code d'un jeu n'y entre jamais : voir watch/calendar.js. */
document.getElementById('export-ics').addEventListener('click', async () => {
  const all = await readAll();
  const now = Date.now();
  const mine = ownedTitles(get(all, KEY_LIBRARY, {}), normaliseTitle);
  const ownedIds = ownedStoreKeys(get(all, KEY_COLLECTION, null));
  const offers = openOffers(get(all, KEY_CATALOG, {}), behaviourCache || DEFAULT_BEHAVIOUR, now)
    .filter(({ offer }) => offer.alreadyOwned !== true
      && !mine.get(offer.normalisedTitle || String(offer.title || '').toLowerCase())
      && !offerStoreKeys(offer).some((k) => ownedIds.has(k)))
    .map(({ key, offer }) => ({
      key, title: displayTitle(offer.title), store: offer.store, end: offer.end, url: offer.url || offer.resolveUrl,
    }));
  const codes = get(all, KEY_CODES, [])
    .filter((c) => c && codeStatus(c) === CODE_STATUS.PENDING)
    .map((c) => ({ code: c.code, title: c.title, store: c.store, day: deadlineDay(c.deadline), redeemUrl: redeemUrlFor(c.store) }));

  const withStore = (title, store) => (store ? `${title} · ${store}` : title);
  const options = {
    now,
    storeLabel: (s) => (s ? STORE_LABELS[s] || s : ''),
    label: {
      ending: (title, store) => t('icsEnding', withStore(title, store)),
      endingSoon: (title) => t('icsEndingSoon', title),
      starting: (title, store) => t('icsStarting', withStore(title, store)),
      code: (title, store) => t('icsCode', withStore(title, store)),
      mystery: t('upcomingUnannounced'),
      mysteryGame: (title) => (mysteryNumber(title) === null ? null : t('mysteryGame', mysteryNumber(title))),
      untitled: t('untitledGame'),
    },
  };
  const events = [
    ...endingEvents(offers, options),
    ...upcomingEvents(upcomingWindows(get(all, KEY_SOURCES, {}), now), options),
    ...codeEvents(codes, options),
  ];
  if (!events.length) { say(t('icsNothing')); return; }
  download(calendarFileName(now), 'text/calendar', buildCalendar(events, { now, name: t('icsCalendarName') }));
  say(t('icsExported', String(events.length)));
});

document.getElementById('import').addEventListener('click', () => document.getElementById('import-file').click());

document.getElementById('import-file').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  try {
    if (file.size > MAX_BACKUP_BYTES) { say(t('importNotOurs')); return; }
    const data = JSON.parse(await file.text());
    // `formatExport` is what versions up to 2.10 wrote. A backup is worthless
    // if the version that can read it is the one you no longer run.
    if (!data || typeof data !== 'object' || !('exportFormat' in data || 'formatExport' in data)) {
      say(t('importNotOurs'));
      return;
    }

    /* La restauration FUSIONNE, dans le worker (2.74.0) : il est le seul
       ecrivain du registre et des listes, et il relit le stockage juste avant
       d'ecrire. Un fichier choisi a la main reste une entree non fiable :
       chaque cle y est relue avec sa forme, et la recuperation Steam ne s'y
       rallume jamais. Voir watch/full-backup.js. */
    const r = await tell('fgc-restore', { data });
    if (!r || !r.ok) { say(r && r.reason === 'not-ours' ? t('importNotOurs') : t('importFailed', (r && r.reason) || '?')); return; }
    const a = r.added || {};
    /* Le registre et les historiques du moteur decrivent les MEMES jeux :
       on compte l'un ou l'autre, jamais la somme. */
    const jeux = Math.max(a['veille:bibliotheque'] || 0, HISTORY_BACKUP_KEYS.reduce((n, k) => n + (a[k] || 0), 0));
    const codes = a[KEY_CODES] || 0;
    const souhaits = (a['veille:souhaits'] || 0) + (a['veille:souhaits-steam'] || 0) + (a['veille:souhaits-gog'] || 0);
    // Apres le rendu : la langue restauree s'applique aussi a ce message.
    await load();
    say(jeux || codes || souhaits || a['veille:issues'] || a['veille:collection'] || a['veille:annotations']
      ? t('importRestoredAll', String(jeux), String(codes), String(souhaits))
      : t('importNoNew'));
  } catch (err) {
    say(t('importFailed', (err && err.message) || String(err)));
  } finally {
    e.target.value = '';
  }
});

/* --- arret d'urgence */

/* Un seul interrupteur, ecrit dans le stockage plutot que dans une variable :
   le service worker peut mourir a tout instant, et le moteur tourne dans des
   pages qui ne savent rien de ce popup. */
document.getElementById('stop-all').addEventListener('click', async () => {
  await setValue(KEY_STOP, true);
  // Les onglets deja ouverts ne se refermeront pas seuls : on le demande.
  await tell('fgc-sweep-tabs');
  await load();
});

document.getElementById('resume').addEventListener('click', async () => {
  await setValue(KEY_STOP, false);
  await load();
});

/* --- the collection, on its own page: a whole library does not fit either */

document.getElementById('open-collection').addEventListener('click', (e) => {
  e.preventDefault();
  openTab(api.runtime.getURL('pages/collection.html'));
});

/* --- the watch log, on its own page: 500 lines do not fit in 328 px */

/* Le menu des magasins de saisie est construit depuis la TABLE, pas ecrit a
   la main : ajouter un magasin ne doit demander qu'une ligne, au meme endroit
   que sa destination d'echange. */
{
  const menu = document.getElementById('codes-store');
  for (const store of Object.keys(REDEEM_URLS)) {
    if (store === 'unknown') continue;
    const option = el('option', null, STORE_LABELS[store] || store);
    option.value = store;
    menu.append(option);
  }
  menu.value = 'gog';
}

/* La demande DOIT partir d'un geste : Chrome refuse
   `permissions.request` hors d'un clic, et le refus n'est pas une erreur --
   c'est un silence, donc un interrupteur qui ne bouge pas sans rien dire. */
document.getElementById('background-permission').addEventListener('change', async (e) => {
  const veut = e.target.checked;
  try {
    if (veut) await api.permissions.request({ permissions: [OPTIONAL.BACKGROUND] });
    else await api.permissions.remove({ permissions: [OPTIONAL.BACKGROUND] });
  } catch { /* refus ou plateforme muette : l'etat reel est relu juste apres */ }
  await renderBackground();
});

/* Meme regle : la demande part du clic, et l'etat reel est relu apres. Le
   premier fichier part tout de suite -- on veut le voir pour y croire. */
document.getElementById('auto-backup').addEventListener('change', async (e) => {
  const veut = e.target.checked;
  let accorde = false;
  try {
    if (veut) accorde = await api.permissions.request({ permissions: [AUTO_BACKUP_PERMISSION] });
    else await api.permissions.remove({ permissions: [AUTO_BACKUP_PERMISSION] });
  } catch { accorde = false; }
  if (accorde) {
    say(t('autoBackupRunning'));
    const r = await tell('fgc-auto-backup');
    say(r && r.done ? t('autoBackupDone', r.name) : t('autoBackupFailed', (r && (r.error || r.why)) || '?'));
  }
  renderAutoBackup(await readAll());
});

document.getElementById('auto-backup-show').addEventListener('click', async (e) => {
  const id = Number(e.currentTarget.dataset.id);
  try {
    // Deplace ou efface a la main : on ouvre au moins le dossier.
    const [d] = Number.isInteger(id) ? await api.downloads.search({ id }) : [];
    if (d && d.exists !== false) api.downloads.show(id);
    else api.downloads.showDefaultFolder();
  } catch { /* la permission vient d'etre retiree */ }
});

/* « Copier la liste » (2.80.0) : voir watch/share-list.js. Le texte se
   compose au clic, avec ce qui est affiche a cet instant. */
/* Chaque pli retenu dit ce qu'on en a fait (2.81.1). */
for (const id of REMEMBERED_FOLDS) {
  const pli = document.getElementById(id);
  if (!pli) continue;
  pli.addEventListener('toggle', () => {
    const folds = { ...(ui[FOLDS_KEY] || {}) };
    if (folds[id] === pli.open) return;
    folds[id] = pli.open;
    saveUi({ [FOLDS_KEY]: folds });
  });
}

document.getElementById('share-list').addEventListener('click', async (e) => {
  const bouton = e.currentTarget;
  const all = await readAll();
  const now = Date.now();
  const watched = behaviourCache.watchedStores || DEFAULT_WATCHED;
  const loc = intlLocale();
  const texte = composeShareList({
    offers: shownOffers,
    soon: upcomingWindows(get(all, KEY_SOURCES, {}), now),
    weekends: behaviourCache.steamWeekends === false || !watched.includes(STORES.STEAM)
      ? [] : openWeekends(get(all, KEY_WEEKENDS, null), now),
    now,
    t,
    storeLabel: (s) => STORE_LABELS[s] || s,
    dateText: (ms) => new Date(ms).toLocaleString(loc, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    dayText: (ms) => new Date(ms).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }),
    worthText: (o) => (o.worth ? worthLabel(o.worth, now).text : null),
  });
  // Refusee si le popup n'a pas le focus : pas de « copie » affiche a tort.
  try { await navigator.clipboard.writeText(texte); } catch { return; }
  bouton.textContent = t('copied');
  bouton.classList.add('done');
  setTimeout(() => { bouton.textContent = t('shareButton'); bouton.classList.remove('done'); }, 1400);
});

/* Le mode vacances (2.84.0) : partir (ou prolonger) a partir de maintenant,
   et revenir -- le resume part tout de suite. */
{
  const menu = document.getElementById('vacation-days');
  for (const jours of VACATION_CHOICES) {
    const option = el('option', null, t('vacationDays', String(jours)));
    option.value = String(jours);
    menu.append(option);
  }
  menu.value = '7';
}

document.getElementById('vacation-go').addEventListener('click', async () => {
  await writeBehaviour({ vacation: planVacation(document.getElementById('vacation-days').value, Date.now()) });
});

document.getElementById('vacation-back').addEventListener('click', async () => {
  const v = readVacation(behaviourCache.vacation);
  const now = Date.now();
  await writeBehaviour({ vacation: v && now > v.from ? { from: v.from, until: now } : null });
  await tell('fgc-vacation-back');
});

document.getElementById('codes-add').addEventListener('click', async () => {
  const zone = document.getElementById('codes-paste');
  await addCodesByHand(zone.value, document.getElementById('codes-store').value);
  zone.value = '';
});

document.getElementById('open-history').addEventListener('click', () => openTab(api.runtime.getURL('pages/historique.html')));
document.getElementById('open-journal').addEventListener('click', (e) => {
  e.preventDefault();
  openTab(api.runtime.getURL('pages/journal.html'));
});

/* --- tabs and keyboard */

TAB_NAMES.forEach((name, i) => {
  const tab = document.getElementById(`tab-${name}`);
  tab.addEventListener('click', () => showTab(name));
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TAB_NAMES[(i + step + TAB_NAMES.length) % TAB_NAMES.length];
    showTab(next);
    document.getElementById(`tab-${next}`).focus();
  });
});

document.addEventListener('keydown', (e) => {
  const inField = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);

  if (e.key === 'Escape' && e.target.id === 'search') {
    e.target.value = '';
    e.target.dispatchEvent(new Event('input'));
    e.target.blur();
    return;
  }
  if (inField) return;

  if (e.key === '/') {
    e.preventDefault();
    showTab('games');
    document.getElementById('search').focus();
    return;
  }
  if (e.key === 'Enter') {
    // Entree sur un bouton l'active deja : ouvrir EN PLUS le premier jeu
    // fermait le popup sous les doigts de qui navigue au clavier.
    if (e.target.closest('button, a, summary, label')) return;
    const first = document.querySelector('#games .game');
    if (first && first.tagName === 'BUTTON') first.click();
    return;
  }
  const n = Number(e.key);
  if (n >= 1 && n <= TAB_NAMES.length) {
    showTab(TAB_NAMES[n - 1]);
    if (enColonnes()) document.getElementById(`pane-${TAB_NAMES[n - 1]}`).scrollIntoView({ block: 'start' });
    else document.getElementById(`tab-${TAB_NAMES[n - 1]}`).focus();
  }
});

/* --- le tableau de bord : le meme popup, en grand (2.58.0)

   Le bouton de l'en-tete ouvre la page d'options du manifeste, qui EST ce
   popup en onglet. `openOptionsPage` ramene l'onglet s'il est deja ouvert,
   au lieu d'en empiler un second ; sans lui (l'apercu), un onglet simple. */
document.getElementById('open-dashboard').addEventListener('click', async () => {
  try {
    if (api.runtime.openOptionsPage) {
      await api.runtime.openOptionsPage();
      window.close();
      return;
    }
  } catch { /* retombe sur un onglet simple */ }
  openTab(api.runtime.getURL(DASHBOARD_PAGE));
});

/* La veille a sa colonne dans le tableau de bord, sous les codes : c'est la
   vue qui rend la prediction inspectable (design §9), et au bout des
   reglages personne ne la verrait. Elle y va OUVERTE, une fois -- la refermer
   reste un choix. Sous 760 px, elle retourne a sa place parmi les reglages. */
const VEILLE = document.getElementById('fold-watch').closest('section');
const PLACE_VEILLE = document.createComment(' place de la veille parmi les reglages ');
VEILLE.before(PLACE_VEILLE);
let veilleOuverte = false;

function arrangeDashboard() {
  if (enColonnes()) {
    if (VEILLE.parentElement.id !== 'pane-codes') document.getElementById('pane-codes').append(VEILLE);
    if (!veilleOuverte) {
      veilleOuverte = true;
      // Et sa bande de 24 heures avec : c'est elle qu'on vient regarder.
      for (const pli of [document.getElementById('fold-watch'), document.querySelector('#fold-watch details')]) {
        if (pli) pli.open = true;
      }
    }
  } else if (PLACE_VEILLE.nextSibling !== VEILLE) {
    PLACE_VEILLE.after(VEILLE);
  }
}

if (EN_ONGLET) {
  arrangeDashboard();
  // Le demarrage affiche deja le volet courant ; un changement de largeur non.
  LARGE.addEventListener('change', () => { arrangeDashboard(); showTab(currentTab); });
}

/* --- le popup suit ce qui change pendant qu'il est ouvert

   Une reclamation qui se termine, un cycle qui ramene une offre, un registre
   restaure : tout cela s'ecrit dans le stockage pendant que le popup est
   ouvert, et il restait sur l'image de son ouverture -- il fallait le fermer
   pour voir le resultat de ce qu'on venait de demander.

   Les ecritures d'un cycle arrivent en rafale : une seule relecture pour le
   lot. Et jamais sous les doigts : un champ en cours de saisie ou le curseur
   de valeur tenu reprendraient leur valeur stockee au rendu suivant. On
   repasse alors un peu plus tard. Les preferences d'affichage (veille:ui)
   n'y entrent pas : seul le popup les ecrit, et il se redessine deja apres. */
const WATCHED_KEYS = new Set(KEYS_READ.filter((k) => k !== KEY_UI));
// La recherche n'y est pas : le rendu ne touche pas a sa valeur, et bloquer
// tant qu'elle garde le focus figerait le popup pour rien.
const EDITING = 'input[type="range"], input[type="number"], input[type="time"], input[type="url"], input[type="password"], textarea, select';
let refreshTimer = null;

function editing() {
  const active = document.activeElement;
  return !!(active && active.matches && active.matches(EDITING));
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (editing()) { scheduleRefresh(); return; }
    load();
  }, 400);
}

api.storage.onChanged.addListener((changes, area) => {
  if (changes[KEY_ROLL]) showRoll();
  if (area !== 'local') return;
  if (changes[KEY_LATEST] && !document.getElementById('update-section').hidden) showLatest(changes[KEY_LATEST].newValue);
  const cles = Object.keys(changes);
  if (cles.some((k) => WATCHED_KEYS.has(k))) scheduleRefresh();
  /* Le tableau de bord reste ouvert des heures, et le popup peut changer la
     langue ou le theme pendant ce temps. Il suit -- sauf quand c'est lui qui
     vient d'ecrire : il a alors le focus, et s'est deja redessine. */
  else if (EN_ONGLET && cles.includes(KEY_UI) && !document.hasFocus()) scheduleRefresh();
});

/* Un popup vit quelques secondes ; le tableau de bord, des heures. Ses
   « il y a 5 min » et ses anneaux d'echeance vieilliraient sur place : il se
   relit chaque minute tant qu'on le regarde, et en revenant sur l'onglet.
   Revenir sur l'onglet, c'est aussi avoir vu les offres -- le badge s'efface
   comme a l'ouverture du popup. */
if (EN_ONGLET) {
  // Pas pendant une saisie : la minute suivante repassera.
  setInterval(() => { if (document.visibilityState === 'visible' && !editing()) scheduleRefresh(); }, 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    scheduleRefresh();
    tell('fgc-mark-seen');
  });
}

/* ------------------------------------------ votre annee en image (2.93.0) */

/* Le bilan de l'annee (watch/year.js), dessine en 1080 x 1350
   (lib/year-card.js) : de quoi le poster tel quel. Tout se passe ici, dans la
   page : rien ne part nulle part tant qu'on ne l'a pas telecharge ou copie. */
let yearBlob = null;

async function drawYear(year) {
  const all = await readAll();
  const now = Date.now();
  const recap = yearRecap({ library: get(all, KEY_LIBRARY, {}), ratings: get(all, KEY_RATINGS, {}), year, rates: ratesCache, now });
  const canvas = document.getElementById('year-canvas');
  const vide = !recap.count;
  document.getElementById('year-empty').hidden = !vide;
  canvas.hidden = vide;
  document.getElementById('year-download').disabled = vide;
  document.getElementById('year-copy').disabled = vide;
  yearBlob = null;
  if (vide) return;
  const loc = intlLocale();
  const lignes = [];
  if (recap.bestMonth) {
    const [a, m] = recap.bestMonth.month.split('-').map(Number);
    const nom = new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString(loc, { month: 'long', timeZone: 'UTC' });
    lignes.push(t('yearBestMonth', nom, String(recap.bestMonth.count)));
  }
  if (recap.bestRated) lignes.push(t('yearBestRated', displayTitle(recap.bestRated.title), String(recap.bestRated.percent)));
  if (recap.viaPhone) lignes.push(t('yearPhone', String(recap.viaPhone)));
  await loadFonts();
  drawYearCard(canvas, {
    kicker: 'ClaimMyGames',
    title: t('yearTitle', String(year)),
    subtitle: t('yearSubtitle'),
    valueLabel: t('yearValueLabel'),
    value: recap.priced ? sumWorths(recap.worths, ratesCache, now) : '—',
    gamesStamp: t(recap.count === 1 ? 'yearGamesOne' : 'yearGamesMany', String(recap.count)),
    stores: recap.stores.map((s) => `${STORE_LABELS[s.store] || s.store} ${s.count}`),
    topLabel: t('yearTop'),
    top: recap.top.map((g) => ({ title: displayTitle(g.title), worth: worthLabel(g.worth, now).text })),
    lines: lignes,
    footer: t('yearFooter'),
    stamp: t('stampClaimed'),
  });
  yearBlob = await cardBlob(canvas);
}

document.getElementById('year-open').addEventListener('click', async () => {
  const all = await readAll();
  const ans = yearsOf(get(all, KEY_LIBRARY, {}));
  const select = document.getElementById('year-select');
  select.replaceChildren(...ans.map((a) => { const o = document.createElement('option'); o.value = String(a); o.textContent = String(a); return o; }));
  document.getElementById('year-say').textContent = '';
  document.getElementById('year-dialog').showModal();
  await drawYear(ans[0] || new Date().getUTCFullYear());
});
document.getElementById('year-select').addEventListener('change', (e) => { drawYear(Number(e.target.value)); });
document.getElementById('year-close').addEventListener('click', () => document.getElementById('year-dialog').close());
document.getElementById('year-download').addEventListener('click', () => {
  if (!yearBlob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(yearBlob);
  a.download = yearFileName(document.getElementById('year-select').value);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
document.getElementById('year-copy').addEventListener('click', async () => {
  const dire = document.getElementById('year-say');
  try {
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': yearBlob })]);
    dire.textContent = t('yearCopied');
  } catch {
    dire.textContent = t('yearCopyFailed');
  }
});

/* ------------------------------------------------ le scanner de page (2.91.0) */

/* Les jeux cites sur l'onglet ouvert, et ce que l'extension en sait. La page
   est lue une fois, sur ce clic, grace a `activeTab` : aucun acces permanent,
   et rien ne quitte la machine. Popup seulement (le bouton est cache dans le
   tableau de bord, dont l'onglet actif est lui-meme). */
const SCAN_LABELS = { free: 'scanFree', wished: 'scanWished', unknown: 'scanUnknown', owned: 'scanOwned' };

async function scanThisPage() {
  showTab('games');
  const section = document.getElementById('scan-section');
  const say = document.getElementById('scan-say');
  const list = document.getElementById('scan-list');
  const count = document.getElementById('scan-count');
  section.hidden = false;
  list.replaceChildren();
  count.textContent = '';
  const dire = (texte) => { say.textContent = texte; say.hidden = !texte; };
  dire('');
  showShield(null);

  let page = null;
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab && typeof tab.id === 'number') {
      const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
      page = r && r.result;
    }
  } catch { page = null; }
  if (!page) { dire(t('scanBlocked')); return; }
  showShield(page);

  const raw = await api.storage.local.get([
    KEY_CATALOG, KEY_LIBRARY, KEY_COLLECTION, KEY_OUTCOMES, KEY_WISHLIST, KEY_STEAM_WISHLIST, KEY_GOG_WISHLIST,
  ]);
  const donnees = {
    catalog: raw[KEY_CATALOG] || {},
    library: raw[KEY_LIBRARY] || {},
    collection: (raw[KEY_COLLECTION] || {}).items || {},
    outcomes: raw[KEY_OUTCOMES] || {},
    wishlist: raw[KEY_WISHLIST] || [],
    steamWishlist: raw[KEY_STEAM_WISHLIST] || null,
    gogWishlist: raw[KEY_GOG_WISHLIST] || null,
  };
  const now = Date.now();
  const jeux = scanGames(page, { known: knownTitles(donnees), normalise: normaliseTitle });
  const lignes = classify(jeux, { ...donnees, normalise: normaliseTitle, now });
  count.textContent = String(lignes.length);
  if (!lignes.length) { dire(t('scanNone')); return; }

  const dateText = (ts) => new Date(ts).toLocaleDateString(intlLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const storeLabel = (s) => STORE_LABELS[s] || s;
  for (const g of lignes) {
    const li = document.createElement('li');
    li.className = `scan-row s-${g.status}`;
    const titre = document.createElement('span');
    titre.className = 'scan-title';
    titre.textContent = displayTitle(g.title);
    const badge = document.createElement('span');
    badge.className = 'scan-badge';
    badge.textContent = t(SCAN_LABELS[g.status]);
    li.append(titre, badge);

    // Ce que l'extension sait ; a defaut, d'ou vient le jeu (le magasin du lien, ou le texte).
    const faits = factLines(g.facts, { t, storeLabel, dateText });
    const detail = faits.length ? faits.join(' ')
      : (g.source === 'text' ? t('scanFromText') : (g.store ? storeLabel(g.store) : ''));
    if (detail) {
      const d = document.createElement('span');
      d.className = 'scan-detail';
      d.textContent = detail;
      li.append(d);
    }

    const actions = document.createElement('span');
    actions.className = 'scan-actions';
    const bouton = (label, fn) => {
      const b = document.createElement('button');
      b.className = 'btn-sm';
      b.textContent = label;
      b.addEventListener('click', fn);
      actions.append(b);
      return b;
    };
    if (g.status === 'free' && g.catalogKey) {
      bouton(t('scanClaim'), async (e) => {
        e.currentTarget.disabled = true;
        sayIfBusy(await withWorking(() => tell('fgc-claim-one', { catalogKey: g.catalogKey }), { immediate: true }));
      });
    }
    if (g.status === 'unknown') {
      bouton(t('scanWish'), async (e) => {
        e.currentTarget.disabled = true;
        await tell('fgc-wish', { title: g.title, on: true });
        li.className = 'scan-row s-wished';
        badge.textContent = t('scanWished');
        e.currentTarget.remove();
      });
    }
    if (g.url) bouton(t('scanOpen'), () => openTab(g.url));
    if (actions.childElementCount) li.append(actions);
    list.append(li);
  }
}

document.getElementById('scan-page').addEventListener('click', () => { scanThisPage().catch(() => {}); });
document.getElementById('scan-close').addEventListener('click', () => { document.getElementById('scan-section').hidden = true; });

/* --- boot */

showTab('games');
/* Pourquoi sauvegarder est dit dans la bulle du titre (backupHint, 2.160.0) :
   la ligne d'etat reste vide jusqu'au premier geste. Y reposer la
   meme phrase au demarrage l'affichait deux fois (corrige en 2.77.0). */
fillCountries();
// Le tableau de bord a la place : « Avance » y est ouvert.
if (EN_ONGLET) document.getElementById('advanced').open = true;
load();
showRoll();
// Ce que les autres ordinateurs ont envoye, sans attendre la demi-heure ; rien si la synchro est coupee ou vient de passer.
tell('fgc-sync-now');
