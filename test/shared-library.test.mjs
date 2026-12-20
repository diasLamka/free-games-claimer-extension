/* La bibliotheque commune PC <-> telephone (2.138.0) : les souhaits saisis a la main et les marques de jeu suivent l'utilisateur.
 *
 * Ce qui coute si on se trompe : un souhait retire qui revient (la pierre tombale), un etat ecrase par un message plus ANCIEN
 * (le dernier gagne), une note effacee (elle ne voyage jamais), un envoi sans que l'utilisateur ait coche le partage, ou un message
 * trop gros pour ntfy. Les scenarios de test/fixtures/partage.json sont rejoues a l'identique par SharedLibraryTest.kt.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  KEY_SHARED, FULL_EVERY_MS, MAX_PLAIN, MAX_MESSAGES, applyIncoming, applyLibs, markSent, pending, readShared, reconcile,
} from '../watch/shared-library.js';
import {
  KEY_RELAY, MAX_ENVELOPE, TYPES, ROLES, deriveRelay, message, open, readRelay, relayContext, seal, shareSync, syncRelay,
} from '../watch/relay.js';
import { KEY_WISHLIST, addWish } from '../watch/wishlist.js';
import { KEY_ANNOTATIONS } from '../watch/annotations.js';
import { normaliseTitle } from '../watch/offer.js';
import { BACKUP_KEYS } from '../watch/full-backup.js';
import { fakeChrome } from './fake-chrome.mjs';

const FX = JSON.parse(readFileSync(new URL('./fixtures/partage.json', import.meta.url), 'utf8'));
const RELAIS = JSON.parse(readFileSync(new URL('./fixtures/relais.json', import.meta.url), 'utf8'));
const NOW = FX.now;

/* ---------------------------------------------------------------- les vecteurs communs */

for (const sc of FX.reconcile) {
  test(`reconcile : ${sc.name}`, () => {
    const r = reconcile(sc.shared, { wishes: sc.wishes, annotations: sc.annotations }, sc.now);
    assert.equal(r.changed, sc.changed);
    assert.deepEqual(r.shared.wishes, sc.expect.wishes);
    assert.deepEqual(r.shared.marks, sc.expect.marks);
  });
}

for (const sc of FX.apply) {
  test(`applyLibs : ${sc.name}`, () => {
    const wishes = sc.wishes || [];
    const r = applyLibs({ shared: sc.shared, wishes, annotations: sc.annotations }, sc.libs, { now: NOW, normalise: normaliseTitle });
    assert.deepEqual(r.wishes.map((w) => w.title), sc.expect.wishTitles);
    assert.deepEqual(r.annotations, sc.expect.annotations);
    assert.equal(r.addedWishes, sc.expect.added);
    assert.equal(r.removedWishes, sc.expect.removed);
    assert.equal(r.marksSet, sc.expect.marksSet);
    assert.deepEqual(r.shared.wishes, sc.expect.shared.wishes);
    assert.deepEqual(r.shared.marks, sc.expect.shared.marks);
  });
}

/* ---------------------------------------------------------------------- la reconciliation */

test('reconcile est idempotent et ne touche pas l\'argument', () => {
  const wishes = [{ title: 'Hades II', key: 'hades ii' }];
  const annotations = { 'steam:1': { status: 'toTry' } };
  const un = reconcile(null, { wishes, annotations }, NOW);
  const deux = reconcile(un.shared, { wishes, annotations }, NOW + 5000);
  assert.equal(deux.changed, 0);
  assert.deepEqual(deux.shared, un.shared);
  assert.deepEqual(annotations, { 'steam:1': { status: 'toTry' } });
});

test('un instant par element, meme pour une longue liste : le repere d\'envoi peut etre strict', () => {
  const wishes = Array.from({ length: 50 }, (_, i) => ({ title: `Jeu ${i}`, key: `jeu ${i}` }));
  const annotations = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`steam:${i}`, { status: 'done' }]));
  const { shared } = reconcile(null, { wishes, annotations }, NOW);
  const instants = [...Object.values(shared.wishes), ...Object.values(shared.marks)].map((v) => v.at);
  assert.equal(new Set(instants).size, 100);
});

test('un etat « none » sans note n\'est pas une marque : rien n\'est stampe', () => {
  const r = reconcile(null, { wishes: [], annotations: { 'steam:1': { status: 'none', note: 'seule' }, 'steam:2': {} } }, NOW);
  assert.equal(r.changed, 0);
});

test('readShared relit un registre abime avec la forme qu\'il doit avoir', () => {
  const r = readShared({ wishes: { a: { t: 'A', at: 1 }, b: { t: 7 }, c: 'x' }, marks: { 'steam:1': { s: 'done', at: 2 }, 'x': { s: 'done', at: 2 }, 'steam:2': { s: 'inconnu', at: 2 } }, sentAt: 'x' });
  assert.deepEqual(Object.keys(r.wishes), ['a']);
  assert.deepEqual(Object.keys(r.marks), ['steam:1']);
  assert.equal(r.sentAt, 0);
  assert.deepEqual(readShared(null), { wishes: {}, marks: {}, sentAt: 0, fullAt: 0 });
});

/* ------------------------------------------------------------------------- l'envoi */

function registreDe(n, depart = NOW) {
  const wishes = Array.from({ length: n }, (_, i) => ({ title: `Un souhait assez long numero ${i}`, key: `un souhait assez long numero ${i}` }));
  return reconcile(null, { wishes, annotations: {} }, depart).shared;
}

test('pending : rien a envoyer quand tout est parti ; sinon du plus ancien au plus recent', () => {
  const st = registreDe(3);
  const p = pending(st);
  assert.equal(p.batches.length, 1);
  assert.deepEqual(p.batches[0].lib.w.map((e) => e[1]), [NOW, NOW + 1, NOW + 2]);
  assert.equal(p.batches[0].last, NOW + 2);
  assert.equal(p.complete, true);
  assert.deepEqual(pending({ ...st, sentAt: NOW + 2 }).batches, []);
  assert.deepEqual(pending({ ...st, sentAt: NOW }).batches[0].lib.w.map((e) => e[1]), [NOW + 1, NOW + 2]);
});

test('pending : des paquets sous la taille du clair, et un repere par paquet', () => {
  const st = registreDe(120);
  const p = pending(st, { maxMessages: 100 });
  assert.ok(p.batches.length >= 2);
  for (const b of p.batches) assert.ok(new TextEncoder().encode(JSON.stringify(b.lib)).length <= MAX_PLAIN, 'le clair tient');
  const tous = p.batches.flatMap((b) => b.lib.w);
  assert.equal(tous.length, 120);
  assert.equal(p.complete, true);
  assert.equal(p.batches.at(-1).last, NOW + 119);
});

test('pending : au plus MAX_MESSAGES paquets par passage, le reste au suivant', () => {
  const st = registreDe(400);
  const p = pending(st, { maxMessages: 2 });
  assert.equal(p.batches.length, 2);
  assert.equal(p.complete, false);
  const envoyes = p.batches.flatMap((b) => b.lib.w).length;
  assert.ok(envoyes > 0 && envoyes < 400);
  const suite = pending({ ...st, sentAt: p.batches.at(-1).last }, { maxMessages: 100 });
  assert.equal(suite.batches.flatMap((b) => b.lib.w).length, 400 - envoyes, 'rien n\'est perdu ni envoye deux fois');
  assert.equal(MAX_MESSAGES, 8);
});

test('pending : l\'ordre ne depend ni de l\'ordre de stockage ni de la langue', () => {
  const a = { wishes: { b: { t: 'B', at: 5 }, a: { t: 'A', at: 5 } }, marks: { 'steam:2': { s: 'done', at: 5 }, 'steam:1': { s: 'done', at: 5 } }, sentAt: 0, fullAt: 0 };
  const b = { wishes: { a: a.wishes.a, b: a.wishes.b }, marks: { 'steam:1': a.marks['steam:1'], 'steam:2': a.marks['steam:2'] }, sentAt: 0, fullAt: 0 };
  assert.deepEqual(pending(a), pending(b));
  assert.deepEqual(pending(a).batches[0].lib, { w: [['A', 5], ['B', 5]], m: [['steam:1', 'done', 5], ['steam:2', 'done', 5]] });
});

test('markSent : retient le repere, et relance un snapshot complet toutes les six heures', () => {
  const st = { ...registreDe(2), fullAt: NOW };
  assert.equal(markSent(st, NOW + 1, true, NOW + 1000).sentAt, NOW + 1);
  assert.equal(markSent(st, NOW + 1, false, NOW + FULL_EVERY_MS + 1).sentAt, NOW + 1, 'rien n\'est relance tant que tout n\'est pas parti');
  const relance = markSent(st, NOW + 1, true, NOW + FULL_EVERY_MS);
  assert.equal(relance.sentAt, 0);
  assert.equal(relance.fullAt, NOW + FULL_EVERY_MS);
  assert.equal(markSent({ ...st, sentAt: 50 }, 10, true, NOW).sentAt, 50, 'le repere ne recule jamais');
  const premier = markSent({ ...st, fullAt: 0 }, NOW + 1, true, NOW + 1000);
  assert.equal(premier.sentAt, NOW + 1, 'le premier passage complet est deja le premier snapshot : pas de renvoi tout de suite');
  assert.equal(premier.fullAt, NOW + 1000);
});

/* ------------------------------------------------------------- avec le stockage et le relais */

const SECRET = RELAIS.secret;
async function appareil({ share, dev, role = 'pc', local = {} }) {
  const { chrome, payload } = fakeChrome({ now: NOW });
  await chrome.storage.local.set({ [KEY_RELAY]: { secret: SECRET, server: 'https://ntfy.sh', dev, pairedAt: NOW - 1000, share }, ...local });
  return { chrome, payload, dev, role };
}

/* Un ntfy de poche : tout ce qui est publie est lu par qui interroge ensuite (chaque appareil retient son dernier id). */
function faussNtfy() {
  const messages = [];
  const fetchImpl = async (url, init) => {
    if (init.method === 'POST') { messages.push(init.body); return { ok: true, status: 200 }; }
    const depuis = /since=([^&]*)/.exec(url)[1];
    const debut = /^m(\d+)$/.test(decodeURIComponent(depuis)) ? Number(/^m(\d+)$/.exec(decodeURIComponent(depuis))[1]) : 0;
    const lignes = messages.slice(debut).map((m, i) => JSON.stringify({ id: `m${debut + i + 1}`, event: 'message', message: m }));
    return { ok: true, status: 200, text: async () => lignes.join('\n') };
  };
  return { fetchImpl, messages };
}

async function tour(a, ntfy, now) {
  const ctx = await relayContext(a.chrome);
  const sync = await syncRelay({ chrome: a.chrome, fetch: ntfy.fetchImpl, now });
  const ctx2 = await relayContext(a.chrome);
  const sent = await shareSync({ chrome: a.chrome, fetch: ntfy.fetchImpl, ctx: ctx2 || ctx, now });
  return { sync, sent };
}

test('un souhait saisi sur un appareil arrive sur l\'autre, avec ses marques, quand les deux ont coche le partage', async () => {
  const ntfy = faussNtfy();
  const pc = await appareil({
    share: true, dev: 'aaaaaaa1',
    local: { [KEY_WISHLIST]: addWish([], 'Hollow Knight: Silksong', normaliseTitle), [KEY_ANNOTATIONS]: { 'steam:1145360': { status: 'playing', note: 'privee' } } },
  });
  const tel = await appareil({ share: true, dev: 'bbbbbbb2', role: 'phone' });
  const envoi = await tour(pc, ntfy, NOW);
  assert.equal(envoi.sent.sent, 1);
  await tour(tel, ntfy, NOW + 60_000);
  const t = tel.payload();
  assert.deepEqual(t[KEY_WISHLIST].map((w) => w.title), ['Hollow Knight: Silksong']);
  assert.deepEqual(t[KEY_ANNOTATIONS], { 'steam:1145360': { status: 'playing', note: '' } }, 'l\'etat passe, la note reste chez elle');
  assert.ok(t[KEY_SHARED].wishes['hollow knight silksong']);
});

test('retirer un souhait d\'un cote le retire de l\'autre, et il ne revient pas', async () => {
  const ntfy = faussNtfy();
  const pc = await appareil({ share: true, dev: 'aaaaaaa1', local: { [KEY_WISHLIST]: addWish([], 'Hades II', normaliseTitle) } });
  const tel = await appareil({ share: true, dev: 'bbbbbbb2', role: 'phone' });
  await tour(pc, ntfy, NOW);
  await tour(tel, ntfy, NOW + 60_000);
  assert.equal(tel.payload()[KEY_WISHLIST].length, 1);
  // Le telephone retire le souhait ; au tour suivant, le PC le retire aussi.
  await tel.chrome.storage.local.set({ [KEY_WISHLIST]: [] });
  await tour(tel, ntfy, NOW + 120_000);
  await tour(pc, ntfy, NOW + 180_000);
  assert.deepEqual(pc.payload()[KEY_WISHLIST], []);
  // Tout recommence : aucun des deux ne ressuscite le souhait.
  await tour(tel, ntfy, NOW + 240_000);
  await tour(pc, ntfy, NOW + 300_000);
  assert.deepEqual(pc.payload()[KEY_WISHLIST], []);
  assert.deepEqual(tel.payload()[KEY_WISHLIST], []);
});

test('sans le partage coche, rien ne part et rien n\'est integre', async () => {
  const ntfy = faussNtfy();
  const pc = await appareil({ share: false, dev: 'aaaaaaa1', local: { [KEY_WISHLIST]: addWish([], 'Hades II', normaliseTitle) } });
  const r = await shareSync({ chrome: pc.chrome, fetch: ntfy.fetchImpl, ctx: await relayContext(pc.chrome), now: NOW });
  assert.equal(r, null);
  assert.equal(ntfy.messages.length, 0);
  assert.equal(pc.payload()[KEY_SHARED], undefined, 'aucun registre n\'est meme cree');

  // Le telephone, lui, partage : son message arrive, mais le PC (decoche) ne l'integre pas.
  const tel = await appareil({ share: true, dev: 'bbbbbbb2', role: 'phone', local: { [KEY_WISHLIST]: addWish([], 'Silksong', normaliseTitle) } });
  await tour(tel, ntfy, NOW);
  assert.equal(ntfy.messages.length, 1);
  await tour(pc, ntfy, NOW + 60_000);
  assert.deepEqual(pc.payload()[KEY_WISHLIST].map((w) => w.title), ['Hades II']);
});

test('l\'association seule ne partage rien : l\'etat relu d\'un relais ancien a share a faux', () => {
  assert.equal(readRelay({ secret: SECRET, server: 'https://ntfy.sh', dev: 'aaaaaaa1' }).share, false);
  assert.equal(readRelay({ secret: SECRET, server: 'https://ntfy.sh', dev: 'aaaaaaa1', share: 'oui' }).share, false);
  assert.equal(readRelay({ secret: SECRET, server: 'https://ntfy.sh', dev: 'aaaaaaa1', share: true }).share, true);
});

test('le message est chiffre, sous la limite, de type lib, sans note ni liste importee', async () => {
  const ntfy = faussNtfy();
  const local = {
    [KEY_WISHLIST]: ['Un', 'Deux', 'Trois'].reduce((l, t) => addWish(l, t, normaliseTitle), []),
    [KEY_ANNOTATIONS]: { 'steam:1': { status: 'done', note: 'secret de note' } },
    'veille:souhaits-steam': { at: NOW, wishes: [{ id: '1', title: 'Importe', key: 'importe' }] },
  };
  const pc = await appareil({ share: true, dev: 'aaaaaaa1', local });
  await tour(pc, ntfy, NOW);
  const ctx = await deriveRelay(SECRET);
  const m = await open(ntfy.messages[0], ctx);
  assert.equal(m.type, TYPES.LIB);
  assert.equal(m.role, ROLES.PC);
  assert.ok(ntfy.messages[0].length <= MAX_ENVELOPE);
  const clair = JSON.stringify(m);
  assert.ok(!clair.includes('secret de note'), 'une note ne voyage jamais');
  assert.ok(!clair.includes('Importe'), 'une liste importee non plus');
  assert.ok(!ntfy.messages[0].includes('Trois'), 'et le corps est chiffre');
});

test('un paquet refuse n\'avance pas le repere : il repart au passage suivant', async () => {
  const pc = await appareil({ share: true, dev: 'aaaaaaa1', local: { [KEY_WISHLIST]: addWish([], 'Hades II', normaliseTitle) } });
  const ctx = await relayContext(pc.chrome);
  const refus = async () => ({ ok: false, status: 503 });
  const r1 = await shareSync({ chrome: pc.chrome, fetch: refus, ctx, now: NOW });
  assert.equal(r1.sent, 0);
  assert.equal(r1.left, 1);
  assert.equal(readShared(pc.payload()[KEY_SHARED]).sentAt, 0);
  const ntfy = faussNtfy();
  const r2 = await shareSync({ chrome: pc.chrome, fetch: ntfy.fetchImpl, ctx, now: NOW + 1000 });
  assert.equal(r2.sent, 1);
  assert.equal(readShared(pc.payload()[KEY_SHARED]).sentAt, NOW);
});

test('un message de soi-meme, trop vieux ou de l\'avenir lointain est ignore', async () => {
  const ctx = await deriveRelay(SECRET);
  const lib = { w: [['Hades II', NOW]], m: [] };
  const fait = (extra) => ({ ...message({ type: TYPES.LIB, dev: 'bbbbbbb2', role: ROLES.PHONE, now: NOW, games: [] }), lib, ...extra });
  const ntfy = faussNtfy();
  for (const m of [fait({ dev: 'aaaaaaa1' }), fait({ ts: NOW - 8 * 24 * 3600 * 1000 }), fait({ ts: NOW + 3600 * 1000 }), fait({ v: 2 })]) ntfy.messages.push(await seal(m, ctx));
  const pc = await appareil({ share: true, dev: 'aaaaaaa1' });
  await syncRelay({ chrome: pc.chrome, fetch: ntfy.fetchImpl, now: NOW });
  assert.equal(pc.payload()[KEY_WISHLIST], undefined);
});

test('le registre des heures ne part jamais dans une sauvegarde', () => {
  assert.ok(!BACKUP_KEYS.includes(KEY_SHARED));
});

test('applyIncoming : relit le stockage et n\'ecrit que ce qui a change', async () => {
  const { chrome, payload } = fakeChrome({ now: NOW });
  await chrome.storage.local.set({ [KEY_WISHLIST]: addWish([], 'Hades II', normaliseTitle) });
  const r = await applyIncoming({ chrome, libs: [{ w: [], m: [['steam:9', 'done', NOW]] }], now: NOW, normalise: normaliseTitle });
  assert.equal(r.marksSet, 1);
  assert.equal(r.localChanges, 1, 'le souhait local est vu et stampe au passage');
  assert.deepEqual(payload()[KEY_ANNOTATIONS], { 'steam:9': { status: 'done', note: '' } });
  assert.equal(payload()[KEY_WISHLIST].length, 1);
});
