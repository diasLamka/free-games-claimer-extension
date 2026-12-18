/* Ce qui a change depuis la derniere fois que ca marchait (2.131.0).
 *
 * Le rapport d'echec (2.111.0) dit ce que la page montrait au moment de l'echec. Il ne dit pas ce qu'elle montrait quand
 * tout allait bien -- et c'est la comparaison des deux qui a manque le 2026-10-11 : GOG avait change la phrase de sa page de
 * succes, et il a fallu la deviner. L'extension garde donc, pour chaque magasin, la page de la DERNIERE reussite : l'adresse
 * (sans parametres), le titre et le debut du texte, nettoyes comme un rapport. Un echec se lit alors contre elle.
 *
 * CE QUE C'EST -- ET CE QUE CE N'EST PAS. C'est un indice, pas un diagnostic. Deux pages de deux jeux different toujours
 * par leur nom, leurs prix et leur description ; la comparaison les retire (le nom du jeu, les chiffres) avant de dire
 * « cette phrase a disparu » ou « celle-ci est apparue ». Quand rien ne reste, elle dit « pas de difference visible », et
 * c'est une reponse utile : le magasin n'a pas change de page, le defaut est ailleurs.
 *
 * Gardee ici, la page de reference ne part dans aucune sauvegarde ni aucun export : elle ne sert qu'a cette comparaison.
 *
 * Module PUR : aucune API d'extension, aucune horloge implicite.
 */
import { cleanPage } from './failure-report.js';

/** Cle de stockage. Espace de la veille, jamais l'espace FGC_* du moteur. Ecrit par le worker seul. */
export const KEY_REFERENCES = 'veille:pages-reference';

/** Les verdicts apres lesquels la page est gardee en reference : le jeu est au compte, la page a dit oui. */
export const SUCCESS_VERDICTS = Object.freeze(['claimed', 'redeemed']);

/** Une page par magasin : une poignee suffit, et le plafond evite qu'une cle inconnue fasse grossir le stockage. */
export const MAX_REFERENCES = 12;

/** Combien de phrases disparues ou apparues on montre : de quoi comprendre, pas de quoi noyer. */
export const MAX_PHRASES = 2;
const MAX_PHRASE_LEN = 90;

export function isSuccessVerdict(verdict) {
  return typeof verdict === 'string' && SUCCESS_VERDICTS.includes(verdict);
}

/** Les references lues du stockage, rendues exploitables quoi qu'il contienne. */
export function readReferences(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const [store, v] of Object.entries(r)) {
    if (!v || typeof v !== 'object' || !Number.isFinite(v.at) || typeof v.url !== 'string' || !v.url) continue;
    out[store] = {
      at: v.at,
      game: typeof v.game === 'string' ? v.game.slice(0, 120) : '',
      url: v.url,
      title: typeof v.title === 'string' ? v.title : '',
      text: typeof v.text === 'string' ? v.text : '',
    };
  }
  return out;
}

/**
 * Les references apres une reussite, ou null quand il n'y a rien a ecrire.
 *
 * La page est nettoyee ICI (adresses electroniques, codes, longues suites de chiffres) : une page de succes affiche
 * volontiers un nom de compte ou un numero de commande, et rien de cela n'a de raison d'etre garde.
 */
export function noteReference(refs, store, page, now, game = '') {
  if (typeof now !== 'number') throw new TypeError('noter une page de reference : "maintenant" est obligatoire');
  if (!store || typeof store !== 'string') return null;
  const clean = cleanPage(page);
  if (!clean) return null;

  const next = readReferences(refs);
  next[store] = { at: now, game: String(game || '').slice(0, 120), url: clean.url, title: clean.title, text: clean.text };

  const stores = Object.keys(next);
  if (stores.length > MAX_REFERENCES) {
    for (const s of stores.sort((a, b) => next[a].at - next[b].at).slice(0, stores.length - MAX_REFERENCES)) delete next[s];
  }
  return next;
}

/* ------------------------------------------------------------------ la comparaison */

const LANG_SEGMENT = /^[a-z]{2}(?:-[a-z]{2,4})?$/i;

/**
 * Ou on est, a gros traits : le nom d'hote et la premiere section du chemin (« p », « game », « purchase »...), sans la
 * langue. Le dernier segment est un nom de jeu : le comparer dirait « changement » a chaque jeu different.
 */
export function placeOf(url) {
  let u;
  try { u = new URL(url); } catch { return ''; }
  const segments = u.pathname.split('/').filter(Boolean);
  const section = segments.find((s) => !LANG_SEGMENT.test(s)) || '';
  return `${u.hostname.replace(/^www\./, '')}${section ? `/${section}` : ''}`;
}

const MONEY = /(?:[\d][\d.,\s]*\s?(?:€|\$|£|eur|usd|gbp))|(?:(?:€|\$|£)\s?[\d][\d.,]*)/gi;

/** Une phrase ramenee a ce qui ne depend ni du jeu, ni des prix, ni de la casse : c'est ce qu'on compare. */
function comparable(sentence, game) {
  let s = ` ${String(sentence).toLowerCase()} `;
  if (game) s = s.split(String(game).toLowerCase()).join(' ');
  return s.replace(MONEY, ' ').replace(/\d+/g, ' ').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** Les phrases d'un texte de page : coupees apres un point, un point d'exclamation ou d'interrogation, ou a un separateur. */
function sentences(text) {
  return String(text || '')
    .split(/(?<=[.!?…])\s+|\s[|·•]\s/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Les mots que la page de reference portait et que celle de l'echec n'a plus, ou l'inverse. */
function phraseDelta(from, to, gameFrom, gameTo) {
  const known = new Set(sentences(to).map((s) => comparable(s, gameTo)));
  const out = [];
  for (const s of sentences(from)) {
    const c = comparable(s, gameFrom);
    // Moins de deux mots, ou presque rien de lisible une fois le nom et les chiffres retires : trop pauvre pour valoir une indication.
    if (c.split(' ').length < 2 || c.length < 8) continue;
    if (known.has(c)) continue;
    if ([...known].some((k) => k && (k.includes(c) || c.includes(k)))) continue;
    out.push(s.length > MAX_PHRASE_LEN ? `${s.slice(0, MAX_PHRASE_LEN - 3).trim()}...` : s);
    if (out.length >= MAX_PHRASES) break;
  }
  return out;
}

/**
 * Ce que l'echec montre de different de la derniere reussite du meme magasin.
 *
 * Rend { state, since, changes } :
 *   none      -- rien a comparer (pas d'echec lu, ou pas de reussite gardee) ;
 *   recovered -- une reussite est arrivee APRES cet echec : le magasin marche, c'est cette offre-la qui coince ;
 *   same      -- les deux pages se ressemblent, a ce qu'on peut en lire ;
 *   changes   -- au moins une difference : l'endroit, le titre, une phrase disparue, une phrase apparue.
 * `since` est l'age de la reference en millisecondes (null sans reference).
 */
export function explainFailure(failure, reference, { game = '', now } = {}) {
  if (typeof now !== 'number') throw new TypeError('expliquer un echec : "maintenant" est obligatoire');
  const page = failure && failure.page;
  if (!page || !reference || !Number.isFinite(reference.at)) return { state: 'none', since: null, changes: [] };

  const since = Math.max(0, now - reference.at);
  if (Number.isFinite(failure.at) && reference.at >= failure.at) return { state: 'recovered', since, changes: [] };

  const changes = [];

  const before = placeOf(reference.url);
  const after = placeOf(page.url);
  if (before && after && before !== after) changes.push({ kind: 'where', before, after });

  const titleBefore = comparable(reference.title, reference.game);
  const titleAfter = comparable(page.title, game);
  if (titleBefore && titleAfter && titleBefore !== titleAfter && !titleBefore.includes(titleAfter) && !titleAfter.includes(titleBefore)) {
    changes.push({ kind: 'title', before: reference.title, after: page.title });
  }

  for (const text of phraseDelta(reference.text, page.text, reference.game, game)) changes.push({ kind: 'gone', text });
  for (const text of phraseDelta(page.text, reference.text, game, reference.game)) changes.push({ kind: 'new', text });

  return { state: changes.length ? 'changes' : 'same', since, changes };
}

function iso(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z') : '?';
}

/** Les lignes que le rapport ajoute (en francais sans accents, comme le reste du rapport : il est fait pour etre colle). */
export function diffLines(diff, reference) {
  if (!diff || diff.state === 'none' || !reference) return [];
  const lignes = [`derniere reussite de ce magasin : ${iso(reference.at)}`, `page de la reussite : ${reference.url}`];
  if (diff.state === 'recovered') {
    lignes.push('depuis : une reussite a eu lieu APRES cet echec -- le magasin marche, c\'est cette offre qui coince');
    return lignes;
  }
  if (diff.state === 'same') {
    lignes.push('difference visible avec cette page : aucune (meme endroit, meme titre, memes phrases) -- le defaut est ailleurs');
    return lignes;
  }
  lignes.push('ce qui a change depuis :');
  for (const c of diff.changes) {
    if (c.kind === 'where') lignes.push(`  - la page n'est plus au meme endroit : ${c.before} -> ${c.after}`);
    else if (c.kind === 'title') lignes.push(`  - le titre a change : "${c.before}" -> "${c.after}"`);
    else if (c.kind === 'gone') lignes.push(`  - phrase disparue : "${c.text}"`);
    else if (c.kind === 'new') lignes.push(`  - phrase apparue : "${c.text}"`);
  }
  return lignes;
}
