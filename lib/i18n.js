/* Translation lookup for every surface that shows text.
 *
 * Three consumers, three constraints:
 *
 *   - The popup and the options page run inside the extension, so
 *     `chrome.i18n.getMessage` is there and Chrome has already picked the
 *     locale from the browser UI language.
 *   - The service worker needs the same table for notification bodies.
 *   - The test harness runs in plain Node with no `chrome` object at all, so
 *     every lookup must survive its absence rather than throw.
 *
 * On top of Chrome's own resolution sits one override: `ui.language` in
 * settings. Chrome offers no way to ask for a locale other than the browser's,
 * so an explicit choice is served from the bundled tables instead. That is the
 * only reason `MESSAGES` is duplicated here rather than read from _locales.
 */

/* The tables are imported, not registered.
 *
 * They used to be pushed in by a `registerTables` call from the generated
 * module, which meant every consumer had to remember to import that module for
 * its side effect. The service worker did not, so `t()` returned raw keys and
 * notifications read "notifyOneStore". A dependency that has to be remembered
 * is a dependency that gets forgotten; importing it here cannot be forgotten.
 *
 * i18n-tables.js is generated from _locales at build time, so the two cannot
 * drift, and the build refuses to ship if the file is missing.
 */
import { TABLES } from './i18n-tables.js';

const bundled = TABLES;

/**
 * Locales shipped with the extension. `en` is the default in the manifest, so
 * it is also the fallback whenever a key is missing from another locale.
 */
export const LOCALES = Object.freeze([
  'en', 'fr', 'de', 'es', 'it', 'pt', 'pl', 'ru', 'tr', 'zh',
  'es419', 'zhtw', 'uk', 'sk', 'sl', 'vi', 'ar',
]);

/* Les langues qui s'ecrivent de droite a gauche : la page prend alors dir="rtl". */
export const RTL_LOCALES = Object.freeze(['ar']);

/* Les dossiers de _locales que Chrome sait lire. Chrome ne repond que pour une
   langue d'interface qu'il trouve en dossier : « pt-BR » trouve pt_BR, mais
   « pt-PT » ou « zh-TW » ne trouvent rien et tomberaient sur l'anglais alors
   que nos tables portent le portugais et le chinois. Ces langues-la passent
   donc par les tables. (Ecrit « pt-br » : la casse est ramenee en minuscules.) */
const CHROME_FOLDERS = Object.freeze([
  'en', 'fr', 'de', 'es', 'it', 'pl', 'ru', 'tr', 'pt-br', 'zh-cn',
  'es-419', 'zh-tw', 'uk', 'sk', 'sl', 'vi', 'ar',
]);

/* Une region par langue, pour qu'Intl ecrive les dates dans l'ordre du
   lecteur : « 23.09.2026 », « 23/9/2026 », pas l'ordre americain. */
const INTL_TAGS = Object.freeze({
  en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES',
  it: 'it-IT', pt: 'pt-BR', pl: 'pl-PL', ru: 'ru-RU', tr: 'tr-TR', zh: 'zh-CN',
  // Chiffres latins en arabe (« ar-AE ») : les textes les ecrivent ainsi, et une date en chiffres arabo-indiens a cote
  // d'un « 12 min » en chiffres latins se lirait comme deux langues.
  es419: 'es-419', zhtw: 'zh-TW', uk: 'uk-UA', sk: 'sk-SK', sl: 'sl-SI', vi: 'vi-VN', ar: 'ar-AE',
});

/* Les pays dont l'espagnol est celui d'Amerique latine : « es-419 » et ses regions. Chrome range « es-US » avec eux. */
const LATAM_REGIONS = Object.freeze(new Set([
  '419', 'mx', 'ar', 'cl', 'co', 'pe', 've', 'uy', 'py', 'bo', 'ec', 'cr', 'pa', 'gt', 'hn', 'ni', 'sv', 'do', 'cu', 'pr', 'us',
]));

/**
 * Notre code de langue pour une etiquette BCP-47 (« zh-TW », « es_MX », « pt-PT »).
 *
 * La langue seule ne suffit plus : le chinois de Taiwan, de Hong Kong et de Macao (ou ecrit « Hant ») est le chinois
 * traditionnel, celui du continent le simplifie ; l'espagnol d'Amerique latine a ses tables a lui. Une langue que nous ne
 * livrons pas rend sa langue de base (« nl »), que l'appelant ecarte.
 */
export function localeOfTag(tag) {
  const parts = String(tag || '').toLowerCase().replace(/_/g, '-').split('-').filter(Boolean);
  const lang = parts[0] || '';
  if (lang === 'zh') return parts.slice(1).some((p) => p === 'tw' || p === 'hk' || p === 'mo' || p === 'hant') ? 'zhtw' : 'zh';
  if (lang === 'es') return parts.slice(1).some((p) => LATAM_REGIONS.has(p)) ? 'es419' : 'es';
  return lang;
}

const api = (typeof chrome !== 'undefined' && chrome.i18n) ? chrome : null;

let override = null;

/**
 * Force a locale regardless of the browser UI language, or pass a falsy value
 * to hand resolution back to Chrome.
 */
export function setLocale(locale) {
  override = LOCALES.includes(locale) ? locale : null;
}

/** Our code for the browser UI language (« zh-TW » -> zhtw, « es-419 » -> es419), or null if unreadable. */
function browserBase() {
  const ui = api && api.i18n.getUILanguage ? api.i18n.getUILanguage() : null;
  if (!ui) return null;
  return localeOfTag(ui) || null;
}

/**
 * Chrome trouve-t-il un dossier _locales pour la langue d'interface du navigateur ?
 *
 * Soit l'etiquette exacte (« pt-BR », « zh-TW », « es-419 »), soit sa langue seule quand c'est AUSSI notre code : « es-MX »
 * est pour nous de l'espagnol latino, que Chrome ne sert pas depuis le dossier « es ».
 */
function chromeHasFolder(locale) {
  const ui = api && api.i18n.getUILanguage ? api.i18n.getUILanguage() : null;
  if (!ui) return false;
  const tag = String(ui).toLowerCase().replace('_', '-');
  if (CHROME_FOLDERS.includes(tag)) return true;
  const base = tag.split('-')[0];
  return base === locale && CHROME_FOLDERS.includes(base);
}

/**
 * The locale to speak, in order of authority: the explicit setting, then the
 * browser UI language, then the languages the user told the browser they read.
 *
 * That third step is not cosmetics. `getUILanguage` answers the language
 * Chrome's own menus are in, which is not always the reader's: a browser
 * installed in German by an employer, or in English on a second-hand machine,
 * used by someone whose `navigator.languages` starts with `fr-FR`. Defaulting
 * such a reader to English was throwing away the one honest answer available.
 * A UI language we do ship still wins -- it is the more deliberate signal.
 */
export function currentLocale() {
  if (override) return override;

  const base = browserBase();
  if (base && LOCALES.includes(base)) return base;

  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const accepted = nav && Array.isArray(nav.languages) && nav.languages.length
    ? nav.languages
    : (nav && nav.language ? [nav.language] : []);
  for (const tag of accepted) {
    const candidate = localeOfTag(tag);
    if (LOCALES.includes(candidate)) return candidate;
  }
  return 'en';
}

function fromTables(key, locale) {
  if (!bundled) return null;
  const table = bundled[locale] || bundled.en;
  const hit = (table && table[key]) ?? (bundled.en && bundled.en[key]);
  return typeof hit === 'string' ? hit : null;
}

/**
 * Look up `key` and substitute `$1`..`$9` with `subs`.
 *
 * Returns the key itself when nothing matches. A visible key is a bug report
 * on screen; an empty string is a bug that hides.
 */
export function t(key, ...subs) {
  const flat = subs.length === 1 && Array.isArray(subs[0]) ? subs[0] : subs;
  const locale = currentLocale();

  let raw = null;
  /* Chrome only ever answers in the UI language, so it is asked only when that
     language IS the one we resolved. An override beats it, and so does a
     locale that came from `navigator.languages`: otherwise the tables would say
     French while `getMessage` kept answering in English, in the same popup. */
  if (!override && api && browserBase() === locale && chromeHasFolder(locale)) {
    const viaChrome = api.i18n.getMessage(key, flat.map(String));
    if (viaChrome) return viaChrome;
  }
  raw = fromTables(key, locale);
  if (raw === null && api) raw = api.i18n.getMessage(key, flat.map(String)) || null;
  if (raw === null) return key;

  return raw.replace(/\$(\d)/g, (_, d) => {
    const value = flat[Number(d) - 1];
    return value === undefined ? '' : String(value);
  });
}

/**
 * Translate a document in place.
 *
 * `data-i18n` fills textContent. `data-i18n-attr="title:someKey"` fills an
 * attribute, one pair per entry, comma separated. Both are read from the DOM
 * rather than assigned in script so the markup stays readable as markup.
 */
export function translateDocument(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of el.dataset.i18nAttr.split(',')) {
      const [attr, key] = pair.split(':').map(s => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
  const html = root.documentElement || document.documentElement;
  if (html) {
    const locale = currentLocale();
    html.lang = locale === 'zhtw' ? 'zh-TW' : (locale === 'es419' ? 'es-419' : locale);
    // Une langue de droite a gauche retourne la page : sans cet attribut, l'arabe se lirait de gauche a droite.
    html.dir = RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr';
  }
}

/* ------------------------------------------------------------- formatting */

/**
 * The BCP-47 tag to hand to Intl. Kept separate from `currentLocale` because
 * Intl wants a region for sensible date order and `fr` alone gets it wrong on
 * some platforms.
 */
/** The keys starting with `prefix`, from the bundled tables (2.55.0). */
export function keysWith(prefix) {
  return Object.keys((bundled && bundled.en) || {}).filter((k) => k.startsWith(prefix));
}

export function intlLocale() {
  return INTL_TAGS[currentLocale()] || 'en-US';
}
