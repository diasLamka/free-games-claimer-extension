/* L'appel des magasins (2.142.0) : pendant un cycle, quelle source a repondu, laquelle manque.
 *
 * Le popup ne disait que « ca travaille ». Il montre maintenant une case par source interrogee, qui bascule a sa VRAIE
 * reponse (pages/appel.js). Le worker ecrit, le popup lit : la zone `session`, parce que c'est un instant et pas un etat --
 * rien n'en reste au redemarrage du navigateur, et rien n'entre dans une sauvegarde.
 *
 * Ce module ne decide de rien : un appel qui ne s'ecrit pas ne doit jamais faire echouer un cycle.
 */

export const KEY_ROLL = 'fgcAppel';

/** Sans nouvelle depuis ce delai, l'appel est celui d'un worker mort : on ne le montre plus. */
export const ROLL_STALE_MS = 90 * 1000;

export const ANSWER = Object.freeze({ WAIT: 'wait', OK: 'ok', KO: 'ko' });

const zoneOf = (chrome) => chrome.storage.session || chrome.storage.local;

export function openRoll(names, now) {
  return { active: true, ts: now, cells: names.map((name) => ({ name, state: ANSWER.WAIT })) };
}

export function answered(roll, name, ok, now) {
  if (!roll) return roll;
  return { ...roll, ts: now, cells: roll.cells.map((c) => (c.name === name ? { name, state: ok ? ANSWER.OK : ANSWER.KO } : c)) };
}

/** Ce que l'ecran montre : null quand il n'y a rien a montrer. `said` : combien ont repondu ; `ok` : combien ont repondu juste. */
export function rollView(roll, now) {
  if (!roll || !Array.isArray(roll.cells) || !roll.cells.length || typeof roll.ts !== 'number') return null;
  const count = (state) => roll.cells.filter((c) => c.state === state).length;
  return {
    cells: roll.cells,
    total: roll.cells.length,
    said: roll.cells.length - count(ANSWER.WAIT),
    ok: count(ANSWER.OK),
    active: roll.active === true && Math.abs(now - roll.ts) < ROLL_STALE_MS,
  };
}

export async function readRoll(chrome) {
  try { return (await zoneOf(chrome).get(KEY_ROLL))[KEY_ROLL] || null; } catch { return null; }
}

/** Ce que le cycle appelle. Les ecritures se suivent dans l'ordre, sans jamais le faire attendre. */
export function rollCaller({ chrome, clock = Date.now }) {
  let roll = null;
  let file = Promise.resolve();
  const write = () => {
    const value = roll;
    file = file.then(() => zoneOf(chrome).set({ [KEY_ROLL]: value })).catch(() => { /* un temoin, rien de plus */ });
    return file;
  };
  return {
    open(names) { roll = names.length ? openRoll(names, clock()) : null; return roll ? write() : file; },
    answer(name, ok) { if (!roll) return file; roll = answered(roll, name, ok, clock()); return write(); },
    close() { if (!roll || !roll.active) return file; roll = { ...roll, active: false, ts: clock() }; return write(); },
  };
}
