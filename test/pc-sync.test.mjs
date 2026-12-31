/* La synchro entre PC (2.153.0).
 *
 * Ce qui coute si on se trompe : un code de rachat qui part sur le reseau, un PC neuf dont les reglages d'usine ecrasent les
 * bons, un titre exclu qui revient, deux PC qui se renvoient leurs differences sans fin, un bilan qui double.
 *
 * Le faux ntfy reproduit ce qui a ete mesure sur ntfy.sh le 31/12/2026 : un message programme n'est rendu qu'avec `sched=1`, il
 * l'est a CHAQUE lecture quel que soit `since`, et un envoi portant le meme `X-Sequence-ID` remplace le precedent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DELAY, FIELDS, KEY_SYNC, MAX_PER_DAY, RENEW_MS, SNAP_PREFIX, SYNC_KEYS, applySnapshots, canon, exchangeFiles, fileName, holdsLock,
  libraryItems, mergeGames, mergeOutcomes, noteFolder, openSnap, outcomeItems, pairPcs, readSync, sealSnap, secretStrings, setSync,
  shareAll, snapshotItems, stopSync, syncAll,
} from '../watch/pc-sync.js';
import { KEY_RELAY, MAX_ENVELOPE, TYPES, ROLES, announce, open, pairingCode, poll, readRelay, relayContext } from '../watch/relay.js';
import { KEY_LIBRARY, makeEntry } from '../watch/library.js';
import { KEY_WISHLIST, addWish } from '../watch/wishlist.js';
import { KEY_ANNOTATIONS } from '../watch/annotations.js';
import { KEY_OUTCOMES } from '../watch/outcomes.js';
import { KEY_CODES } from '../watch/backup.js';
import { KEY_DEJA } from '../watch/deja.js';
import { KEYS, normaliseSettings } from '../watch/storage.js';
import { BACKUP_KEYS } from '../watch/full-backup.js';
import { claimWhatCanBe, obtainedHere, runCycle } from '../watch/cycle.js';
import { ownedKeys } from '../watch/library.js';
import { normaliseTitle, makeOffer } from '../watch/offer.js';
import { claimsMade, tally } from '../watch/tally.js';
import { findProblems, KINDS } from '../watch/preflight.js';
import { folderRound } from '../watch/sync-folder.js';
import { fakeChrome } from './fake-chrome.mjs';

const T0 = Date.now() - 3600_000;
const H = 3600_000;
const KEY_UI = 'veille:ui';

function fauxNtfy() {
  let n = 0;
  const file = [];
  const srv = {
    file, envois: 0, now: Date.now(), refus: null,
    async fetch(url, init = {}) {
      const u = new URL(url);
      const topic = u.pathname.split('/')[1];
      if (init.method === 'POST') {
        if (srv.refus) return { ok: false, status: srv.refus, text: async () => '' };
        srv.envois++;
        assert.ok(init.body.length <= 4096, 'ntfy en ferait une piece jointe');
        const seq = init.headers['X-Sequence-ID'] || null;
        const dans = init.headers['X-Delay'] ? 3 * 24 * H : 0;
        if (init.headers['X-Delay']) assert.equal(init.headers['X-Delay'], '3d');
        if (seq) for (let i = file.length - 1; i >= 0; i--) if (file[i].topic === topic && file[i].seq === seq) file.splice(i, 1);
        file.push({ topic, seq, id: `m${String(++n).padStart(6, '0')}`, at: srv.now + dans, message: init.body });
        return { ok: true, status: 200, text: async () => '{}' };
      }
      const since = u.searchParams.get('since');
      const vivant = file.filter((m) => m.topic === topic && srv.now - m.at < 12 * H);
      const parus = vivant.filter((m) => m.at <= srv.now);
      const i = parus.findIndex((m) => m.id === since);
      const lignes = [...parus.slice(i + 1), ...(u.searchParams.get('sched') === '1' ? vivant.filter((m) => m.at > srv.now) : [])];
      return { ok: true, status: 200, text: async () => lignes.map((m) => JSON.stringify({ event: 'message', id: m.id, time: Math.floor(m.at / 1000), message: m.message })).join('\n') };
    },
  };
  return srv;
}

const tout = (c) => c.storage.local.get(null);
const lire = async (c, k) => (await c.storage.local.get(k))[k];

/** Un PC : son stockage, et un tour de synchro. */
async function pc(srv, donnees = {}) {
  const { chrome } = fakeChrome();
  await chrome.storage.local.set(donnees);
  return {
    chrome,
    async tour(now = srv.now) {
      const r = await syncAll({ chrome, fetch: srv.fetch, now });
      if (r) await shareAll({ chrome, fetch: srv.fetch, ctx: r.ctx, now });
      return r;
    },
  };
}

async function relies(srv, a, b) {
  assert.deepEqual(await pairPcs({ chrome: a.chrome, now: srv.now }), { ok: true });
  const r = readRelay(await lire(a.chrome, KEY_RELAY));
  assert.deepEqual(await pairPcs({ chrome: b.chrome, code: pairingCode(r.secret, r.server), now: srv.now }), { ok: true });
}

const jeu = (store, id, title, ts, plus = {}) => ({ [`${store}:${id}`]: { ...makeEntry({ store, id, title, ts, status: 'claimed', worth: '$9.99', wsrc: 'store' }), ...plus } });
const histo = (o) => JSON.stringify(o);

/* --------------------------------------------------------------- l'essentiel */

test('deux PC relies finissent avec les memes jeux, listes, filtres et reglages', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, {
    [KEY_LIBRARY]: { ...jeu('epic', 'hades', 'Hades', T0 - 9 * H), ...jeu('amazon', 'kiborg', 'Kiborg', T0 - 5 * H) },
    [KEY_WISHLIST]: addWish([], 'Hollow Knight', normaliseTitle),
    [KEY_ANNOTATIONS]: { 'epic:hades': { status: 'done', note: 'note privee' } },
    [KEYS.FILTERS]: { minScore: 70, excludedTitles: ['Jeu Penible'] },
    [KEYS.SETTINGS]: { watchedStores: ['epic', 'gog'], reminderHours: 12 },
    [KEY_UI]: { theme: 'dark', dismissed: ['epic:penible'] },
  });
  const b = await pc(srv, {
    [KEY_LIBRARY]: jeu('gog', 'iratus', 'Iratus', T0 - 2 * H),
    [KEY_WISHLIST]: addWish([], 'Celeste', normaliseTitle),
    [KEYS.FILTERS]: { excludedTitles: ['Autre Penible'] },
    [KEY_UI]: { foldsTab: { x: true } },
  });
  await relies(srv, a, b);
  await a.tour(); await b.tour(); await a.tour();

  for (const p of [a, b]) {
    const s = await tout(p.chrome);
    assert.deepEqual(Object.values(s[KEY_LIBRARY]).map((e) => e.title).sort(), ['Hades', 'Iratus', 'Kiborg']);
    assert.deepEqual(s[KEY_WISHLIST].map((w) => w.title).sort(), ['Celeste', 'Hollow Knight']);
    assert.equal(s[KEY_ANNOTATIONS]['epic:hades'].status, 'done');
    assert.equal(s[KEYS.FILTERS].minScore, 70);
    assert.deepEqual([...s[KEYS.FILTERS].excludedTitles].sort(), ['Autre Penible', 'Jeu Penible']);
    assert.deepEqual(normaliseSettings(s[KEYS.SETTINGS]).watchedStores, ['epic', 'gog']);
    assert.equal(normaliseSettings(s[KEYS.SETTINGS]).reminderHours, 12);
    assert.equal(s[KEY_UI].theme, 'dark');
    assert.deepEqual(s[KEY_UI].dismissed, ['epic:penible']);
  }
  assert.deepEqual((await lire(b.chrome, KEY_UI)).foldsTab, { x: true }, 'les plis restent a chaque PC');
  assert.equal((await lire(b.chrome, KEY_ANNOTATIONS))['epic:hades'].note, '', 'une note ne voyage jamais');
});

test('le PC qui saisit le code prend les reglages de l\'autre, jamais l\'inverse', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEYS.FILTERS]: { minWorth: 15 } });
  const b = await pc(srv, { [KEYS.FILTERS]: { minWorth: 3 }, [KEY_UI]: { theme: 'light' } });
  await relies(srv, a, b);
  // Le nouveau venu parle le premier : ses reglages ne doivent pas gagner pour autant.
  await b.tour(); await a.tour(); await b.tour();
  assert.equal((await lire(a.chrome, KEYS.FILTERS)).minWorth, 15);
  assert.equal((await lire(b.chrome, KEYS.FILTERS)).minWorth, 15);
  assert.equal((await lire(b.chrome, KEY_UI)).theme, 'system');
});

test('ensuite, le dernier qui change un reglage gagne, champ par champ', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour(); await b.tour(); await a.tour();
  await b.chrome.storage.local.set({ [KEYS.FILTERS]: { ...(await lire(b.chrome, KEYS.FILTERS)), minScore: 80 } });
  await a.chrome.storage.local.set({ [KEYS.FILTERS]: { ...(await lire(a.chrome, KEYS.FILTERS)), skipAdult: true } });
  srv.now += 60_000;
  await a.tour(); await b.tour(); await a.tour();
  for (const p of [a, b]) {
    const f = await lire(p.chrome, KEYS.FILTERS);
    assert.equal(f.minScore, 80);
    assert.equal(f.skipAdult, true);
  }
});

test('un titre exclu puis remis ne revient pas, meme si un PC etait eteint', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEYS.FILTERS]: { excludedTitles: ['Constructor', 'Autre'] } });
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour(); await b.tour();
  assert.deepEqual([...(await lire(b.chrome, KEYS.FILTERS)).excludedTitles].sort(), ['Autre', 'Constructor']);
  srv.now += H;
  await b.chrome.storage.local.set({ [KEYS.FILTERS]: { excludedTitles: ['Autre'] } });
  await b.tour(); await a.tour(); await b.tour();
  assert.deepEqual((await lire(a.chrome, KEYS.FILTERS)).excludedTitles, ['Autre']);
  assert.deepEqual((await lire(b.chrome, KEYS.FILTERS)).excludedTitles, ['Autre']);
});

test('une fois d\'accord, plus rien ne part ni ne s\'ecrit : pas d\'echange sans fin', async () => {
  const srv = fauxNtfy();
  // Le meme jeu, avec deux valeurs differentes : `mergeEntry` les aurait echangees a chaque tour.
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0, { worth: '$24.99', wsrc: 'aggregator' }) });
  const b = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'HADES', T0 + H, { worth: '24,50 €' }) });
  await relies(srv, a, b);
  for (let i = 0; i < 4; i++) { await a.tour(); await b.tour(); }
  const envois = srv.envois;
  const avant = [canon((await tout(a.chrome))[KEY_LIBRARY]), canon((await tout(b.chrome))[KEY_LIBRARY])];
  for (let i = 0; i < 3; i++) { srv.now += 60_000; await a.tour(); await b.tour(); }
  assert.equal(srv.envois, envois);
  assert.deepEqual([canon((await tout(a.chrome))[KEY_LIBRARY]), canon((await tout(b.chrome))[KEY_LIBRARY])], avant);
  for (const p of [a, b]) {
    const e = (await lire(p.chrome, KEY_LIBRARY))['epic:hades'];
    assert.equal(e.worth, '24,50 €', 'le prix du magasin l\'emporte sur celui d\'un site tiers, des deux cotes');
    assert.equal(e.ts, T0, 'la premiere date gagne');
  }
});

test('trois PC, dans un ordre quelconque, arrivent au meme point', async () => {
  const srv = fauxNtfy();
  const l = [];
  for (const [i, t] of ['Alpha', 'Beta', 'Gamma'].entries()) l.push(await pc(srv, { [KEY_LIBRARY]: jeu('epic', t.toLowerCase(), t, T0 + i) }));
  await relies(srv, l[0], l[1]);
  const r = readRelay(await lire(l[0].chrome, KEY_RELAY));
  await pairPcs({ chrome: l[2].chrome, code: pairingCode(r.secret), now: srv.now });
  for (const i of [2, 0, 1, 1, 2, 0]) await l[i].tour();
  const vus = await Promise.all(l.map(async (p) => Object.keys(await lire(p.chrome, KEY_LIBRARY)).sort()));
  assert.deepEqual(vus[0], ['epic:alpha', 'epic:beta', 'epic:gamma']);
  assert.deepEqual(vus[1], vus[0]);
  assert.deepEqual(vus[2], vus[0]);
  assert.equal(Object.keys(readSync(await lire(l[0].chrome, KEY_SYNC)).peers).length, 2);
});

/* ------------------------------------------------------------------- le temps */

test('un PC eteint trois jours retrouve tout ; au-dela de 84 heures, plus rien n\'est lisible', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0) });
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour();
  const depart = srv.now;
  srv.now = depart + 83 * H;
  await b.tour();
  assert.ok((await lire(b.chrome, KEY_LIBRARY))['epic:hades']);
  const c = await pc(srv);
  await pairPcs({ chrome: c.chrome, code: pairingCode(readRelay(await lire(a.chrome, KEY_RELAY)).secret), now: srv.now });
  srv.file.splice(0, srv.file.length, ...srv.file.filter((m) => m.at === depart + 72 * H));
  srv.now = depart + 85 * H;
  await c.tour();
  assert.equal((await lire(c.chrome, KEY_LIBRARY)) || null, null);
});

test('un instantane inchange repart au bout de douze heures, pas avant', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0) });
  await pairPcs({ chrome: a.chrome, now: srv.now });
  await a.tour();
  const n = srv.envois;
  srv.now += RENEW_MS - 60_000;
  await a.tour();
  assert.equal(srv.envois, n);
  srv.now += 120_000;
  await a.tour();
  assert.equal(srv.envois, 2 * n);
  assert.equal(srv.file.filter((m) => m.seq).length, n, 'le nouvel envoi remplace l\'ancien');
});

test('le repere de lecture ne saute jamais a un message programme', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour(); await b.tour();
  const { ctx } = await a.tour();
  const p = await poll({ fetch: srv.fetch, server: ctx.cfg.server, topic: ctx.topic, since: null, sched: true });
  assert.ok(p.items.length > 0);
  assert.equal(p.last, null, 'que des messages programmes : le repere ne bouge pas');
  await announce({ chrome: a.chrome, fetch: srv.fetch, ctx, now: Date.now(), type: TYPES.CLAIMED, games: [{ store: 'epic', id: 'x', title: 'Direct', ts: Date.now() }] });
  srv.now = Date.now() + 1000;
  await b.tour();
  assert.ok((await lire(b.chrome, KEY_LIBRARY))['epic:x'], 'un message ordinaire paru ensuite est bien lu');
});

/* ------------------------------------------------------------------- les secrets */

const CODE = 'ABCDE12345FGHIJ678';
const avecCodes = () => ({
  [KEY_LIBRARY]: {
    [`gog:${CODE}`]: { ...makeEntry({ store: 'gog', id: CODE, title: null, ts: T0, status: 'redeemed' }) },
    ...jeu('epic', 'hades', 'Hades', T0),
  },
  'FGC_history_GOG': histo({ [`code:${CODE}`]: { status: 'redeemed', reason: 'Construction Simulator 3', ts: T0 } }),
  'FGC_history_Epic Games': histo({ 'slug:hades': { status: 'claimed', reason: 'CLAIMED', ts: T0 } }),
  [KEY_CODES]: JSON.stringify([{ code: 'ZZZZZ99999YYYYY', title: 'En attente', store: 'gog' }]),
});

test('aucun code de rachat ne part, sous aucune forme -- et le jeu, lui, arrive', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, {
    ...avecCodes(),
    // Un code glisse la ou il n'a rien a faire : le dernier filet retire la ligne.
    [KEYS.FILTERS]: { excludedTitles: ['mon code ZZZZZ99999YYYYY', 'Normal'] },
    [KEY_OUTCOMES]: { [`gog:${CODE}`]: { store: 'gog', id: CODE, title: 'x', ts: T0, outcome: 'taken' } },
  });
  const b = await pc(srv);
  await relies(srv, a, b);
  const { ctx } = await a.tour();
  const clair = [];
  for (const m of srv.file) clair.push(JSON.stringify((await openSnap(m.message, ctx)) || (await open(m.message, ctx))));
  assert.ok(clair.join('').includes('Construction Simulator 3'));
  assert.ok(!clair.join('').includes(CODE));
  assert.ok(!clair.join('').includes('ZZZZZ99999YYYYY'));
  await b.tour(); await a.tour();
  const lib = await lire(b.chrome, KEY_LIBRARY);
  assert.deepEqual(Object.keys(lib).sort(), ['epic:hades', 'gog:construction simulator 3']);
  assert.deepEqual(Object.keys(await lire(a.chrome, KEY_LIBRARY)).sort(), ['epic:hades', `gog:${CODE}`].sort(), 'le jeu ne revient pas en double');
  assert.deepEqual([...secretStrings(await tout(a.chrome))].sort(), [CODE, 'ZZZZZ99999YYYYY'].sort());
});

test('le secret et l\'etat de la synchro ne vont dans aucune sauvegarde, et rien d\'intime n\'est dans la liste blanche', () => {
  assert.ok(!BACKUP_KEYS.includes(KEY_SYNC));
  assert.ok(!BACKUP_KEYS.includes(KEY_RELAY));
  for (const interdit of ['steamAutoClaim', 'mobileAutoClaim', 'autonomousClaim', 'syncCodes', 'syncLibrary', 'wishPrices', 'libraryWatch']) {
    assert.ok(!(`settings.${interdit}` in FIELDS), interdit);
  }
  assert.ok(!SYNC_KEYS.some((k) => /telephone|phone|relais|session|itad/i.test(k)));
});

test('un reglage interdit, mal forme ou inconnu est ignore ; le bon passe', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  await pairPcs({ chrome: a.chrome, now: srv.now });
  await a.tour();
  const now = Date.now();
  const at = now + 1000;
  const snap = {
    name: 'x'.repeat(500),
    set: [['settings.steamAutoClaim', true, at], ['settings.watchedStores', ['epic', 'pirate'], at], ['filters.minScore', 900, at], ['ui.theme', null, at],
      ['__proto__', 1, at], ['constructor', 1, at], ['filters.skipAi', true, at], 'n\'importe quoi', null],
    ens: [['d', '__proto__', at], ['z', 'a', at], ['x', 7, at]],
    lib: [['pirate', 'a', 'A', now, 'claimed'], ['epic', 'b', 'B', now + 9 * H, 'claimed'], ['epic', 'c', 'C', now, 'failed'], ['epic', '', '', now, 'claimed'], 5],
    deja: [['epic', 'Z', 'hier']], iss: [['pas une cle', 'epic', '', '', '', null, null, now, '', '', 'taken'], ['epic:a', 'epic', 'a', 'A', '', null, null, now, '', '', 'volé']],
  };
  await applySnapshots({ chrome: a.chrome, messages: [{ dev: 'aaaaaaaa', ts: now, snap }], now });
  const s = await tout(a.chrome);
  assert.equal((s[KEYS.SETTINGS] || {}).steamAutoClaim, undefined);
  assert.equal((s[KEYS.SETTINGS] || {}).watchedStores, undefined);
  assert.deepEqual(s[KEYS.FILTERS], { skipAi: true });
  assert.equal(s[KEY_LIBRARY], undefined);
  assert.equal(s[KEY_OUTCOMES], undefined);
  assert.equal(s[KEY_DEJA], undefined);
  assert.equal(readSync(s[KEY_SYNC]).peers.aaaaaaaa.name.length, 40);
});

test('une bombe de decompression, une autre cle ou un octet change ne s\'ouvrent pas ; l\'ancien format l\'ignore', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  await pairPcs({ chrome: a.chrome, now: srv.now });
  const ctx = await relayContext(a.chrome);
  const m = { v: 1, dev: 'aaaaaaaa', role: ROLES.PC, type: 'snap', ts: Date.now(), snap: { name: 'x' } };
  const bon = await sealSnap(m, ctx);
  assert.ok(bon.startsWith(SNAP_PREFIX));
  assert.deepEqual(await openSnap(bon, ctx), m);
  assert.equal(await open(bon, ctx), null, 'l\'appli Android et les anciennes versions passent leur chemin');
  assert.equal(await openSnap(await sealSnap({ ...m, snap: { name: 'a'.repeat(400_000) } }, ctx), ctx), null);
  assert.equal(await openSnap(`${bon.slice(0, -3)}AAA`, ctx), null);
  const autre = await pc(srv);
  await pairPcs({ chrome: autre.chrome, now: srv.now });
  assert.equal(await openSnap(bon, await relayContext(autre.chrome)), null);
});

/* -------------------------------------------------------------------- le volume */

test('mille jeux tiennent dans des messages ntfy ; un jeu de plus ne renvoie pas tout', async () => {
  const srv = fauxNtfy();
  const lib = {};
  for (let i = 0; i < 1000; i++) Object.assign(lib, jeu('epic', `jeu-${(i * 7919) % 100003}`, `Un titre assez long numero ${(i * 104729) % 1000003}`, T0 - (1000 - i) * H));
  const a = await pc(srv, { [KEY_LIBRARY]: lib });
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour(); await b.tour();
  assert.equal(Object.keys(await lire(b.chrome, KEY_LIBRARY)).length, 1000);
  const n = srv.envois;
  assert.ok(n < MAX_PER_DAY, `${n} messages`);
  for (const m of srv.file) assert.ok(m.message.length <= MAX_ENVELOPE);
  const avant = srv.envois;
  await a.chrome.storage.local.set({ [KEY_LIBRARY]: { ...lib, ...jeu('gog', 'neuf', 'Neuf', T0 + 1) } });
  srv.now += 60_000;
  await a.tour();
  assert.ok(srv.envois - avant <= 2, `${srv.envois - avant} paquets pour un seul jeu`);
});

test('un refus de ntfy est note, et le paquet repart ensuite', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0) });
  await pairPcs({ chrome: a.chrome, now: srv.now });
  srv.refus = 429;
  await a.tour();
  assert.match(readSync(await lire(a.chrome, KEY_SYNC)).error, /429/);
  srv.refus = null;
  await a.tour();
  assert.equal(readSync(await lire(a.chrome, KEY_SYNC)).error, null);
  assert.ok(srv.file.length > 0);
});

/* ------------------------------------------------------------- relier et arreter */

test('relier : un mauvais code est refuse, remplacer une association se confirme, arreter garde le telephone', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  const b = await pc(srv);
  await relies(srv, a, b);
  assert.deepEqual(await pairPcs({ chrome: a.chrome, code: 'FGC1-court', now: srv.now }), { ok: false, why: 'code' });
  const autre = await pc(srv);
  await pairPcs({ chrome: autre.chrome, now: srv.now });
  const code = pairingCode(readRelay(await lire(autre.chrome, KEY_RELAY)).secret);
  const avant = await lire(a.chrome, KEY_RELAY);
  assert.deepEqual(await pairPcs({ chrome: a.chrome, code, now: srv.now }), { ok: false, why: 'replace' });
  assert.deepEqual(await lire(a.chrome, KEY_RELAY), avant);
  assert.deepEqual(await pairPcs({ chrome: a.chrome, code, replace: true, now: srv.now }), { ok: true });
  assert.notEqual((await lire(a.chrome, KEY_RELAY)).secret, avant.secret);

  await stopSync(b.chrome);
  assert.equal(await lire(b.chrome, KEY_RELAY), undefined, 'associe pour des PC seulement : plus rien ne reste');
  await a.chrome.storage.local.set({ [KEY_RELAY]: { ...(await lire(a.chrome, KEY_RELAY)), phoneAt: 5 } });
  await stopSync(a.chrome);
  assert.ok(readRelay(await lire(a.chrome, KEY_RELAY)), 'le telephone garde son association');
  assert.equal(readSync(await lire(a.chrome, KEY_SYNC)).on, false);
});

test('coupee, la synchro n\'envoie ni n\'integre rien ; un PC associe au seul telephone n\'envoie rien non plus', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0) });
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour();
  await b.chrome.storage.local.set({ [KEY_SYNC]: { ...(await lire(b.chrome, KEY_SYNC)), on: false } });
  await b.tour();
  assert.equal(await lire(b.chrome, KEY_LIBRARY), undefined);
  const seul = fauxNtfy();
  const c = await pc(seul, { [KEY_RELAY]: await lire(a.chrome, KEY_RELAY) });
  await c.tour();
  assert.equal(seul.envois, 0);
});

/* --------------------------------------------------------- un autre compte de magasin */

test('« un autre compte ici » : ce magasin ne part pas et n\'entre pas, les autres si', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: { ...jeu('epic', 'ea', 'Epic de A', T0), ...jeu('gog', 'ga', 'Gog de A', T0) } });
  const b = await pc(srv, { [KEY_LIBRARY]: { ...jeu('epic', 'eb', 'Epic de B', T0), ...jeu('gog', 'gb', 'Gog de B', T0) } });
  await relies(srv, a, b);
  await setSync(b.chrome, { skip: ['epic', 'pirate'], name: '  Portable  ' });
  await a.tour(); await b.tour(); await a.tour();
  assert.deepEqual(Object.keys(await lire(b.chrome, KEY_LIBRARY)).sort(), ['epic:eb', 'gog:ga', 'gog:gb']);
  assert.deepEqual(Object.keys(await lire(a.chrome, KEY_LIBRARY)).sort(), ['epic:ea', 'gog:ga', 'gog:gb']);
  assert.deepEqual(Object.values(readSync(await lire(a.chrome, KEY_SYNC)).peers).map((p) => p.name), ['Portable']);
  const ctx = await relayContext(a.chrome);
  await announce({ chrome: a.chrome, fetch: srv.fetch, ctx, now: Date.now(), type: TYPES.CLAIMED, games: [{ store: 'epic', id: 'z', title: 'Z', ts: Date.now() }] });
  srv.now = Date.now() + 1000;
  await b.tour();
  assert.ok(!(await lire(b.chrome, KEY_LIBRARY))['epic:z']);
});

/* --------------------------------------------------------------- le bilan et les issues */

test('le bilan est le meme sur les deux PC', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, avecCodes());
  const b = await pc(srv, {
    [KEY_LIBRARY]: { ...jeu('epic', 'hades', 'Hades', T0 + H), ...jeu('epic', 'vieux', 'Vieux', T0 - 90 * H) },
    // Sur B, Hades a ete trouve « deja a vous » : A venait de le prendre.
    'FGC_history_Epic Games': histo({
      'slug:hades': { status: 'claimed', reason: 'ALREADY_OWNED', ts: T0 + H }, 'slug:vieux': { status: 'claimed', reason: 'ALREADY_OWNED', ts: T0 - 90 * H },
    }),
  });
  await relies(srv, a, b);
  await a.tour(); await b.tour(); await a.tour(); await b.tour();
  const bilan = async (p) => {
    const s = await tout(p.chrome);
    const rows = claimsMade({ 'Epic Games': JSON.parse(s['FGC_history_Epic Games'] || '{}'), GOG: JSON.parse(s.FGC_history_GOG || '{}') }, {}, { library: s[KEY_LIBRARY] });
    const { count, already, totals } = tally(rows);
    return { count, already, totals, titres: rows.map((r) => r.title).sort() };
  };
  const [x, y] = [await bilan(a), await bilan(b)];
  assert.deepEqual(x, y);
  assert.equal(x.count, 2);
  assert.equal(x.already, 1);
  assert.deepEqual(x.titres, ['Construction Simulator 3', 'Hades', 'Vieux']);
});

test('sans autre appareil, le bilan ne change pas ; un contenu redonne chaque mois compte chaque fois', () => {
  const histories = { 'Amazon Luna': { 'offer:a': { status: 'claimed', ts: T0, title: 'Capsule' } } };
  const library = { ...jeu('amazon', 'a', 'Capsule', T0), ...jeu('amazon', 'orphelin', 'Sans historique', T0) };
  assert.equal(claimsMade(histories, {}, { library }).length, 1);
  const ailleurs = { ...jeu('amazon', 'b', 'Capsule', T0 + H, { via: 'pc' }), ...jeu('amazon', 'c', 'Capsule', T0 - 31 * 24 * H, { via: 'pc' }) };
  assert.equal(claimsMade(histories, {}, { library: { ...library, ...ailleurs } }).length, 2);
});

test('une offre prise par un PC n\'est ratee sur aucun', async () => {
  const issue = (outcome, plus = {}) => ({ store: 'epic', id: 'hades', title: 'Hades', ts: T0, outcome, url: 'https://exemple.test/', ...plus });
  const items = outcomeItems({ [KEY_OUTCOMES]: { 'epic:hades': issue('taken', { verdict: 'claimed' }) } });
  const r = mergeOutcomes({ 'epic:hades': issue('missed') }, items, { now: Date.now() });
  assert.equal(r.outcomes['epic:hades'].outcome, 'taken');
  assert.equal(r.outcomes['epic:hades'].url, 'https://exemple.test/', 'ce que ce PC savait reste');
  const inverse = mergeOutcomes({ 'epic:hades': issue('taken') }, outcomeItems({ [KEY_OUTCOMES]: { 'epic:hades': issue('missed') } }), { now: Date.now() });
  assert.equal(inverse.outcomes['epic:hades'].outcome, 'taken');
  assert.equal(inverse.changed, 0);

  const lib = jeu('epic', 'hades', 'Hades', T0, { via: 'pc' });
  const cles = ownedKeys(lib, normaliseTitle);
  assert.equal(obtainedHere({ store: 'epic', title: 'Hades', seenAt: T0 - H }, lib, cles), true);
  assert.equal(obtainedHere({ store: 'epic', title: 'Hades', seenAt: T0 + 90 * 24 * H }, lib, cles), false, 'pris bien avant cette offre');
  assert.equal(obtainedHere({ store: 'gog', title: 'Hades', seenAt: T0 - H }, lib, cles), false);
  const mien = jeu('epic', 'hades', 'Hades', T0);
  assert.equal(obtainedHere({ store: 'epic', title: 'Hades', seenAt: T0 - H }, mien, ownedKeys(mien, normaliseTitle)), false);
});

/* ------------------------------------------------------------------------ la course */

test('deux PC partis ensemble : le premier verrou garde le jeu, l\'autre le laisse', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  const b = await pc(srv);
  await relies(srv, a, b);
  await a.tour(); await b.tour(); await a.tour();
  const offre = { store: 'epic', title: 'Hades' };
  const poser = async (p) => {
    const ctx = await relayContext(p.chrome);
    await announce({ chrome: p.chrome, fetch: srv.fetch, ctx, now: Date.now(), type: TYPES.LOCK, games: [{ store: 'epic', id: 'hades', title: 'Hades', until: Date.now() + 60_000 }] });
    return ctx;
  };
  const cb = await poser(b);
  const ca = await poser(a);
  srv.now = Date.now() + 1000;
  const attente = [];
  const wait = async (ms) => { attente.push(ms); };
  assert.equal(await holdsLock({ chrome: b.chrome, fetch: srv.fetch, ctx: cb, offer: offre, wait }), true);
  assert.equal(await holdsLock({ chrome: a.chrome, fetch: srv.fetch, ctx: ca, offer: offre, wait }), false);
  assert.equal(attente.length, 2);
  assert.equal(await holdsLock({ chrome: a.chrome, fetch: async () => { throw new Error('reseau'); }, ctx: ca, offer: offre, wait }), true, 'une panne ne bloque rien');
  const seul = await pc(srv);
  await pairPcs({ chrome: seul.chrome, now: srv.now });
  assert.equal(await holdsLock({ chrome: seul.chrome, fetch: srv.fetch, ctx: await relayContext(seul.chrome), offer: offre, wait }), true);
  assert.equal(attente.length, 3, 'sans autre PC, aucune attente');
});

test('claimWhatCanBe : le jeu laisse a l\'autre n\'est ni ouvert ni compte comme un essai', async () => {
  const { chrome } = fakeChrome();
  const now = Date.now();
  const o = { ...makeOffer({ store: 'epic', storeId: 'hades', title: 'Hades', url: 'https://store.epicgames.com/p/hades', source: 'epic-api', now }), state: 'new', keepable: true, end: now + 9 * H };
  const catalog = { [o.catalogKey || 'epic:hades']: { ...o, catalogKey: o.catalogKey || 'epic:hades' } };
  await chrome.storage.local.set({ [KEYS.OFFERS]: catalog });
  let ouverts = 0;
  const base = {
    chrome, now, catalog, filters: {}, claimableStores: ['epic'], watchedStores: ['epic'], cadence: [], maxReclamations: 3, ownerCheck: async () => null,
    claim: async () => { ouverts++; return { verdict: 'claimed' }; },
  };
  const r = await claimWhatCanBe({ ...base, onClaimStart: async () => false });
  assert.equal(ouverts, 0);
  assert.equal(r.claims.length, 0);
  const cle = Object.keys(catalog)[0];
  assert.equal(r.catalog[cle].state, 'new');
  assert.ok(!r.catalog[cle].attempts);
  await claimWhatCanBe({ ...base, onClaimStart: async () => undefined });
  assert.equal(ouverts, 1, 'sans reponse, on recupere');
});

/* ---------------------------------------------------------------------- le cycle */

test('le relais se lit meme sans recuperation autonome', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0) });
  const b = await pc(srv, { [KEYS.SETTINGS]: { autonomousClaim: false } });
  await relies(srv, a, b);
  await a.tour();
  await runCycle({ chrome: b.chrome, now: Date.now(), sources: {}, fetch: srv.fetch, autonomousClaim: false });
  assert.ok((await lire(b.chrome, KEY_LIBRARY))['epic:hades']);
  assert.equal((await lire(b.chrome, KEYS.SETTINGS)).autonomousClaim, false, 'et ce choix reste celui de ce PC');
});

test('une demande d\'aide lue hors d\'un cycle attend le cycle suivant, une seule fois', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv);
  await pairPcs({ chrome: a.chrome, now: srv.now });
  const ctx = await relayContext(a.chrome);
  const { seal, message } = await import('../watch/relay.js');
  const now = Date.now();
  const m = message({ type: TYPES.HELP, dev: 'aaaaaaaa', role: ROLES.PHONE, now, games: [{ s: 'epic', i: 'x', t: 'X', until: now + H }] });
  await srv.fetch(`${ctx.cfg.server}/${ctx.topic}`, { method: 'POST', headers: {}, body: await seal(m, ctx) });
  srv.now = now + 1000;
  await syncAll({ chrome: a.chrome, fetch: srv.fetch, now, keepHelp: true });
  assert.equal((await syncAll({ chrome: a.chrome, fetch: srv.fetch, now })).help.length, 1);
  assert.equal((await syncAll({ chrome: a.chrome, fetch: srv.fetch, now })).help.length, 0);
});

test('un PC eteint n\'est pas une panne du relais ; un telephone muet, si', () => {
  const now = Date.now();
  const p = (relay) => findProblems({ relay, now }).filter((x) => x.kind === KINDS.RELAY).length;
  assert.equal(p({ pairedAt: now - 99 * H, peer: { role: 'pc', at: now - 50 * H } }), 0);
  assert.equal(p({ pairedAt: now - 99 * H, pcs: true, peer: null }), 0);
  assert.equal(p({ pairedAt: now - 99 * H, phoneAt: now - 50 * H, peer: { role: 'pc', at: now } }), 1);
  assert.equal(p({ pairedAt: now - 99 * H, peer: { role: 'phone', at: now - 50 * H } }), 1);
  assert.equal(p({ pairedAt: now - 99 * H, peer: null }), 1);
});

/* ------------------------------------------------------------------- le dossier partage */

function fauxDossier() {
  const fichiers = new Map();
  let ecritures = 0;
  return {
    name: 'Synchro', fichiers, get ecritures() { return ecritures; },
    async* values() {
      for (const [name, f] of [...fichiers]) yield { kind: 'file', name, getFile: async () => ({ size: f.text.length, lastModified: f.at, text: async () => f.text }) };
    },
    async getFileHandle(name) {
      let t = '';
      return { createWritable: async () => ({ write: async (x) => { t += x; }, close: async () => { ecritures++; fichiers.set(name, { text: t, at: Date.now() }); } }) };
    },
  };
}

test('le dossier partage relie deux PC qui ne se croisent jamais, sans relais', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0), ...{ [KEYS.FILTERS]: { minScore: 60 } } });
  const b = await pc(srv, { [KEY_LIBRARY]: jeu('gog', 'iratus', 'Iratus', T0) });
  await relies(srv, a, b);
  const dir = fauxDossier();
  dir.fichiers.set('photo.txt', { text: 'rien a voir', at: 1 });
  dir.fichiers.set(fileName('0badf00d'), { text: 'fgc2.abime', at: 1 });
  const tour = async (p, now) => {
    const ctx = await relayContext(p.chrome);
    const { folder } = readSync(await lire(p.chrome, KEY_SYNC));
    const r = await folderRound({ dir, dev: ctx.cfg.dev, now, hash: folder && folder.hash, exchange: (texts) => exchangeFiles({ chrome: p.chrome, ctx, texts, now }) });
    await noteFolder(p.chrome, r);
  };
  const now = Date.now();
  await tour(a, now);
  // Trois semaines plus tard : bien au-dela de ce que le relais garde.
  await tour(b, now + 21 * 24 * H);
  await tour(a, now + 42 * 24 * H);
  assert.equal(srv.envois, 0);
  for (const p of [a, b]) {
    assert.deepEqual(Object.keys(await lire(p.chrome, KEY_LIBRARY)).sort(), ['epic:hades', 'gog:iratus']);
    assert.equal((await lire(p.chrome, KEYS.FILTERS)).minScore, 60);
  }
  assert.equal(dir.fichiers.get('photo.txt').text, 'rien a voir');
  assert.equal([...dir.fichiers.keys()].filter((k) => k.startsWith('fgc-synchro-')).length, 3);
  for (const [k, f] of dir.fichiers) if (k !== 'photo.txt') assert.ok(!f.text.includes('Hades'), 'chiffre');
  const n = dir.ecritures;
  await tour(a, Date.now());
  assert.equal(dir.ecritures, n, 'rien n\'a change : le fichier n\'est pas reecrit');
});

test('mergeGames est commutatif, et ne touche pas a ce qu\'il recoit', () => {
  const now = Date.now();
  const A = { ...jeu('epic', 'x', 'X', T0, { worth: '$5', wsrc: 'aggregator' }), ...jeu('gog', 'y', 'Y', T0) };
  const B = { ...jeu('epic', 'x', 'X', T0 - H, { worth: '4 €' }), ...jeu('amazon', 'z', 'Z', T0) };
  const [ga, gb] = [canon(A), canon(B)];
  const items = (l) => libraryItems({ [KEY_LIBRARY]: l });
  const ab = libraryItems({ [KEY_LIBRARY]: mergeGames(A, items(B), { now }).library });
  const ba = libraryItems({ [KEY_LIBRARY]: mergeGames(B, items(A), { now }).library });
  assert.deepEqual(ab, ba);
  assert.deepEqual([canon(A), canon(B)], [ga, gb]);
});

test('le delai demande a ntfy est celui qu\'il accepte', () => assert.equal(DELAY, '3d'));

/* Le popup : relier un telephone quand des PC le sont deja ne doit pas fabriquer une cle neuve, qui les separerait. */
test('le popup garde la cle des PC, et n\'ecrit que ce qui change', async () => {
  const { readFileSync } = await import('node:fs');
  const js = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  const pair = js.slice(js.indexOf("getElementById('relay-pair')"), js.indexOf('relayHello();\n});'));
  assert.match(pair, /if \(readRelay\(raw\)\) \{[\s\S]*\.\.\.raw, pcs: false/);
  assert.doesNotMatch(js, /setValue\(KEY_UI, ui\)/, 'une copie entiere effacerait ce qu\'un autre PC vient d\'envoyer');
  assert.doesNotMatch(js, /\bsyncRelay\(/, 'le worker seul lit le relais');
});

/* Revue de securite de la 2.153.0. */
test('sans l\'avoir demande, un PC ne recoit rien ; dissocie ou relie ailleurs, il n\'envoie plus rien', async () => {
  const srv = fauxNtfy();
  const a = await pc(srv, { [KEY_LIBRARY]: jeu('epic', 'hades', 'Hades', T0), [KEYS.FILTERS]: { minScore: 60 } });
  await pairPcs({ chrome: a.chrome, now: srv.now });
  const { ctx } = await a.tour();
  const b = await pc(srv, { [KEY_RELAY]: { ...(await lire(a.chrome, KEY_RELAY)), dev: 'bbbbbbbb' } });
  await b.tour();
  assert.equal(await lire(b.chrome, KEY_LIBRARY), undefined);
  assert.equal(await lire(b.chrome, KEYS.FILTERS), undefined);
  assert.equal(readSync(await lire(b.chrome, KEY_SYNC)).on, null);

  const n = srv.envois;
  await a.chrome.storage.local.set({ [KEY_LIBRARY]: jeu('epic', 'neuf', 'Neuf', T0) });
  const garde = await lire(a.chrome, KEY_RELAY);
  for (const relais of [{ ...garde, secret: (await pairPcs({ chrome: b.chrome, now: 1 }), 'A'.repeat(43)) }, null]) {
    if (relais) await a.chrome.storage.local.set({ [KEY_RELAY]: relais }); else await a.chrome.storage.local.remove(KEY_RELAY);
    await shareAll({ chrome: a.chrome, fetch: srv.fetch, ctx, now: srv.now });
    assert.equal(await exchangeFiles({ chrome: a.chrome, ctx, texts: [], now: srv.now }), null);
    await announce({ chrome: a.chrome, fetch: srv.fetch, ctx, now: srv.now, type: TYPES.CLAIMED, games: [{ store: 'epic', id: 'x', title: 'X', ts: srv.now }] });
  }
  assert.equal(srv.envois, n);
});

test('« un autre compte ici » : ni etat du backlog, ni offre masquee de ce magasin, dans aucun sens', async () => {
  const srv = fauxNtfy();
  const seed = (x) => ({ [KEY_ANNOTATIONS]: { [`epic:${x}`]: { status: 'done' }, [`gog:${x}`]: { status: 'done' } }, [KEY_UI]: { dismissed: [`epic:${x}`, `gog:${x}`] } });
  const a = await pc(srv, seed('a'));
  const b = await pc(srv, seed('b'));
  await relies(srv, a, b);
  await setSync(b.chrome, { skip: ['epic'] });
  await a.tour(); await b.tour(); await a.tour();
  const vu = async (p) => [Object.keys(await lire(p.chrome, KEY_ANNOTATIONS)).sort(), [...(await lire(p.chrome, KEY_UI)).dismissed].sort()];
  assert.deepEqual(await vu(a), [['epic:a', 'gog:a', 'gog:b'], ['epic:a', 'gog:a', 'gog:b']]);
  assert.deepEqual(await vu(b), [['epic:b', 'gog:a', 'gog:b'], ['epic:b', 'gog:a', 'gog:b']]);
});

test('decocher le partage pendant un envoi l\'arrete au paquet suivant', async () => {
  const { shareSync } = await import('../watch/relay.js');
  const { KEY_SHARED } = await import('../watch/shared-library.js');
  const srv = fauxNtfy();
  let wishes = [];
  for (let i = 0; i < 150; i++) wishes = addWish(wishes, `Un souhait au titre assez long numero ${i}`, normaliseTitle);
  const a = await pc(srv, { [KEY_WISHLIST]: wishes });
  await pairPcs({ chrome: a.chrome, now: srv.now });
  await a.chrome.storage.local.set({ [KEY_RELAY]: { ...(await lire(a.chrome, KEY_RELAY)), share: true } });
  const ctx = await relayContext(a.chrome);
  const coupe = async (u, i) => {
    const r = await srv.fetch(u, i);
    await a.chrome.storage.local.set({ [KEY_RELAY]: { ...(await lire(a.chrome, KEY_RELAY)), share: false } });
    return r;
  };
  const r = await shareSync({ chrome: a.chrome, fetch: coupe, ctx, now: srv.now });
  assert.equal(r.sent, 1);
  assert.ok(r.left > 0, 'il restait des paquets');
  assert.equal(await lire(a.chrome, KEY_SHARED), undefined, 'rien n\'est note comme envoye');
  assert.equal(await shareSync({ chrome: a.chrome, fetch: srv.fetch, ctx, now: srv.now }), null, 'un contexte perime ne passe pas outre');
  assert.equal(srv.envois, 1);
});

/* Signale le 31/12 : « j'ai pas les images sur mon autre pc ». */
test('les jaquettes arrivent avec les jeux, d\'un hote connu seulement, sans echange sans fin', async () => {
  const { KEY_COVERS, coverFor } = await import('../watch/covers.js');
  const gp = 'https://www.gamerpower.com/offers/1/1234.jpg';
  const st = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/capsule_231x87.jpg';
  const srv = fauxNtfy();
  const a = await pc(srv, {
    [KEY_LIBRARY]: {
      ...jeu('epic', 'a', 'Image du registre', T0, { image: gp }), ...jeu('gog', 'b', 'Image de Steam', T0 + 1),
      ...jeu('epic', 'c', 'Image etrangere', T0 + 2, { image: 'https://pirate.test/x.png' }), ...jeu('steam', 'd', 'Autre compte', T0 + 3, { image: gp }),
    },
    [KEY_COVERS]: { [normaliseTitle('Image de Steam')]: { image: st, at: 1 }, [normaliseTitle('Jamais partage')]: { image: st, at: 1 } },
  });
  const b = await pc(srv, { [KEY_COVERS]: { [normaliseTitle('Image du registre')]: { none: true, at: 1 } } });
  await relies(srv, a, b);
  await setSync(a.chrome, { skip: ['steam'] });
  await a.tour(); await b.tour();
  const c = await lire(b.chrome, KEY_COVERS);
  assert.equal(coverFor(c, 'Image du registre'), gp);
  assert.equal(coverFor(c, 'Image de Steam'), st);
  for (const t of ['Image etrangere', 'Autre compte', 'Jamais partage']) assert.equal(coverFor(c, t), null, t);
  await a.tour(); await b.tour();
  const n = srv.envois;
  srv.now += 60_000;
  await a.tour(); await b.tour();
  assert.equal(srv.envois, n);
});
