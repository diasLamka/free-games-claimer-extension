/* Ce que les frames d'achat d'Epic ont LU de la commande (2.132.0).
 *
 * La question : le moteur confirme une commande qu'il croit gratuite, sur la foi du flux d'Epic ou de la fiche du jeu,
 * sans avoir lu le total. Avant d'ecrire un garde-fou, on regarde ce que Epic montre vraiment -- quels boutons, quelles
 * lignes « Total », dans quelle frame, avant et apres chaque clic. Regle du depot : une hypothese se mesure avant de
 * s'ecrire (cf. watch/epic-mobile.js).
 *
 * Le moteur lit (src/core/11-epic-payment.js), le cadre du dessus joint les lectures au verdict, le worker les ecrit au
 * journal -- une ligne par lecture, du texte, lisible tel quel. Ce module ne decide rien : il nettoie, borne, met en
 * forme.
 *
 * Il nettoie une seconde fois ce que le moteur a deja nettoye : un message venu d'une frame est un message, pas une preuve.
 * Adresses electroniques et suites de cinq chiffres ou plus sont masquees ; chaque liste et chaque texte est borne.
 *
 * Module PUR.
 */

/** Combien de lectures un verdict peut porter, au plus. */
export const MAX_READINGS = 12;

/** Ce qu'une ligne de journal peut contenir : watch/journal.js tronque a 400. */
const MAX_LINE = 395;

const KINDS = ['zero', 'nonzero', 'illisible'];

function text(value, max) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[^\s@]+@[^\s@]+/g, '#@#')
    .replace(/\d{5,}/g, '#')
    .slice(0, max);
}

function list(value, max, length) {
  return (Array.isArray(value) ? value : []).slice(0, max).map((x) => text(x, length)).filter(Boolean);
}

function count(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(-1, Math.min(99, Math.round(n))) : 0;
}

/** Une lecture, bornee et nettoyee. Rien d'exploitable -> null. */
export function cleanReading(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const totals = (Array.isArray(raw.totals) ? raw.totals : [])
    .filter((r) => r && typeof r === 'object')
    .slice(0, 4)
    .map((r) => ({ l: text(r.l, 30), v: text(r.v, 30), k: KINDS.includes(r.k) ? r.k : 'illisible' }));
  return {
    host: text(raw.host, 60),
    path: text(raw.path, 40),
    depth: count(raw.depth),
    role: raw.role === 'pci' ? 'pci' : 'sub',
    buttons: list(raw.buttons, 10, 60),
    heads: list(raw.heads, 3, 40),
    totals,
    amounts: list(raw.amounts, 6, 30),
    inputs: count(raw.inputs),
    frames: count(raw.frames),
  };
}

/** Les lectures d'un verdict : un tableau de lectures propres, jamais autre chose. */
export function cleanReadings(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_READINGS).map(cleanReading).filter(Boolean);
}

/**
 * Une lecture en une ligne.
 *
 *   pci payment-website-pci.ol.epicgames.com/purchase prof 2 | boutons : Place order ; Cancel | titres : Order summary
 *   | totaux : Total=0,00 EUR [zero] | montants : 0,00 EUR | champs 0, iframes 0
 *
 * Les totaux montrent ce qui compte : le libelle lu, la valeur, et si elle vaut zero. Un recapitulatif sans ligne
 * « Total » le dit aussi (totaux : aucun), c'est la reponse a « ou est-il ? ».
 */
export function readingLine(reading) {
  const r = cleanReading(reading);
  if (!r) return '';
  const totaux = r.totals.length
    ? r.totals.map((t) => `${t.l}=${t.v || '?'} [${t.k}]`).join(' ; ')
    : 'aucun';
  const parts = [
    `${r.role} ${r.host}${r.path} prof ${r.depth}`,
    `boutons : ${r.buttons.length ? r.buttons.join(' ; ') : 'aucun'}`,
    `titres : ${r.heads.length ? r.heads.join(' ; ') : 'aucun'}`,
    `totaux : ${totaux}`,
    `montants : ${r.amounts.length ? r.amounts.join(' ; ') : 'aucun'}`,
    `champs ${r.inputs}, iframes ${r.frames}`,
  ];
  const line = parts.join(' | ');
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1)}…` : line;
}

/**
 * Les entrees de journal d'un verdict : { message, details } par lecture.
 *
 * Le message se cherche (« mesure commande »), le detail se lit. Le jeu n'est dans le message que pour retrouver de
 * quelle reclamation viennent les lignes.
 */
export function journalLines(raw, game = '') {
  const readings = cleanReadings(raw);
  const who = text(game, 60);
  return readings.map((r, i) => ({
    message: `mesure commande Epic${who ? ` (${who})` : ''} ${i + 1}/${readings.length}`,
    details: readingLine(r),
  }));
}

/**
 * Ce que la mesure a vu, en une phrase pour le compte rendu : combien de totaux ont ete lus, et combien valaient zero.
 * Sert aux tests et a la lecture rapide ; rien ne s'en sert pour decider.
 */
export function summarise(raw) {
  const readings = cleanReadings(raw);
  const totals = readings.flatMap((r) => r.totals);
  return {
    readings: readings.length,
    totals: totals.length,
    zero: totals.filter((t) => t.k === 'zero').length,
    nonzero: totals.filter((t) => t.k === 'nonzero').length,
    unreadable: totals.filter((t) => t.k === 'illisible').length,
  };
}
