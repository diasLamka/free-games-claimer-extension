/* L'appel des magasins (2.142.0) : une case ne bascule qu'a la vraie reponse de sa source. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ANSWER, KEY_ROLL, ROLL_STALE_MS, readRoll, rollCaller, rollView } from '../watch/roll-call.js';
import { paintRoll } from '../pages/appel.js';
import { runCycle } from '../watch/cycle.js';
import { fakeChrome } from './fake-chrome.mjs';

const T0 = Date.UTC(2026, 11, 26, 10);
const lire = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function zone() {
  const data = {};
  const suite = [];
  return {
    data, suite,
    chrome: { storage: { session: { get: async (k) => ({ [k]: data[k] }), set: async (o) => { Object.assign(data, o); suite.push(o[KEY_ROLL]); } } } },
  };
}

test('les cases dans l\'ordre, chacune a sa reponse, et le compte', async () => {
  const z = zone();
  const roll = rollCaller({ chrome: z.chrome, clock: () => T0 });
  roll.open(['epic-api', 'gog', 'steam']);
  roll.answer('gog', false);
  await roll.answer('epic-api', true);
  let v = rollView(await readRoll(z.chrome), T0);
  assert.deepEqual(v.cells.map((c) => c.state), [ANSWER.OK, ANSWER.KO, ANSWER.WAIT]);
  assert.deepEqual([v.said, v.ok, v.total, v.active], [2, 1, 3, true]);
  assert.equal(rollView(await readRoll(z.chrome), T0 + ROLL_STALE_MS + 1).active, false, 'un worker mort ne travaille plus');
  await roll.close();
  v = rollView(await readRoll(z.chrome), T0);
  assert.equal(v.active, false);
  assert.equal(z.suite.length, 4, 'une ecriture par changement, dans l\'ordre');
});

test('rien a interroger : pas d\'appel ; un stockage en panne ne casse rien', async () => {
  const z = zone();
  await rollCaller({ chrome: z.chrome }).open([]);
  assert.equal(await readRoll(z.chrome), null);
  assert.equal(rollView(null, T0), null);
  const mort = { storage: { session: { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('x'); } } } };
  const r = rollCaller({ chrome: mort });
  r.open(['gog']);
  await r.close();
  assert.equal(await readRoll(mort), null);
});

test('le vrai cycle : chaque source interrogee a sa case, l\'echec est un KO, et l\'appel se ferme', async () => {
  const { chrome } = fakeChrome({ now: T0 });
  const dits = [];
  const roll = { open: (n) => dits.push(['open', ...n]), answer: (n, ok) => dits.push([n, ok]), close: () => dits.push(['close']) };
  const bonne = { minIntervalMs: 0, completeList: true, discover: async () => ({ offers: [], errors: [] }) };
  const sources = { 'epic-api': bonne, gog: { ...bonne, discover: async () => { throw new Error('HTTP 500'); } } };
  await runCycle({ chrome, now: T0, sources, fetch: async () => { throw new Error('pas de reseau ici'); }, force: true, roll });
  assert.deepEqual(dits, [['open', 'epic-api', 'gog'], ['epic-api', true], ['gog', false], ['close']]);
});

test('a l\'ecran : la bascule une fois, l\'echec secoue, et rien ne bouge si on a demande le calme', () => {
  const doc = { createElement: () => {
    const n = { dataset: {}, children: [], textContent: '', className: '', anims: [], append: (...k) => n.children.push(...k), animate: (k, o) => n.anims.push(o) };
    return n;
  } };
  const peindre = (host, states, still) => paintRoll(host, { cells: ['epic-api', 'gog', 'gamerpower'].map((name, i) => ({ name, state: states[i] })) }, { t: (k) => k, doc, still });
  const host = doc.createElement();
  peindre(host, ['wait', 'wait', 'wait'], false);
  assert.deepEqual(host.children.map((c) => c.children[0].textContent), ['EPIC', 'GOG', 'rollOthers']);
  peindre(host, ['ok', 'ko', 'wait'], false);
  peindre(host, ['ok', 'ko', 'wait'], false);
  assert.deepEqual(host.children.map((c) => c.children[1].textContent), ['OK', 'KO', '']);
  assert.equal(host.children[0].children[1].anims.length, 1);
  assert.equal(host.children[1].anims.length, 1);
  const calme = doc.createElement();
  peindre(calme, ['wait', 'wait', 'wait'], true);
  peindre(calme, ['ok', 'ko', 'ok'], true);
  assert.equal(calme.children[0].children[1].anims.length + calme.children[1].anims.length, 0);
  assert.equal(calme.children[1].className, 'roll-cell ko');
});

test('le worker ferme l\'appel meme quand le cycle casse, et le popup le montre des l\'ouverture', () => {
  assert.match(lire('background.js'), /finally \{\s*\n\s*roll\.close\(\);/);
  assert.match(lire('pages/popup.js'), /load\(\);\nshowRoll\(\);/);
});

/* Une coupure reseau ne doit pas endormir la veille (2.144.0). */
test('toutes les sources en panne reseau : le prochain reveil est dans le quart d\'heure', async () => {
  const { chrome } = fakeChrome({ now: T0 });
  const panne = { minIntervalMs: 0, completeList: true, discover: async () => ({ offers: [], errors: ['Failed to fetch'] }) };
  const r = await runCycle({ chrome, now: T0, sources: { gog: panne, steam: panne }, fetch: async () => { throw new Error('x'); }, force: true });
  assert.ok(typeof r.nextWake === 'number' && r.nextWake <= T0 + 15 * 60 * 1000, String(r.nextWake - T0));
});
