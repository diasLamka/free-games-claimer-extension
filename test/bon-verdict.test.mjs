import { claimableStoresFor } from '../watch/sources/index.js';
import { judge } from '../watch/filters.js';
import { integrateHistory } from '../watch/library.js';
import { detectStore } from '../watch/offer.js';
import { boughtBefore } from '../watch/owned-check.js';
/* Le bon verdict pour le bon jeu : catalogue jamais ecrase, une page a la fois,
 * verdict orphelin, commande numerotee, GamerPower en panne, arret d'urgence.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { fakeChrome } from './fake-chrome.mjs';
import { mergeCatalog, writeCycle } from '../watch/storage.js';
import { claimAllNow, claimOneNow } from '../watch/commands.js';
import { applyOrphanVerdict, claimWhatCanBe, KEY_STOP } from '../watch/cycle.js';
import {
  VERDICTS, KEY_TABS, claimOffer, claimSteamOffer, reportVerdict, markPiloted, sweepTabs,
} from '../watch/claim.js';
import { makeOffer, STORES, STATES } from '../watch/offer.js';

const T = Date.UTC(2026, 7, 27, 12, 0, 0);
const SUPPORTES = [STORES.EPIC, STORES.GOG, STORES.AMAZON];
const offre = (id, extra = {}) => ({
  ...makeOffer({ source: 'epic-api', store: STORES.EPIC, storeId: id, title: `Partie numero ${id}${id}${id}`, url: `https://store.epicgames.com/p/${id}` }),
  catalogKey: `epic:${id}`,
  ...extra,
});
const cat = (...offres) => Object.fromEntries(offres.map((o) => [o.catalogKey, o]));
const lire = async (chrome) => (await chrome.storage.local.get('veille:offres'))['veille:offres'] || {};
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const PRIS = async () => ({ verdict: VERDICTS.CLAIMED });

/* ------------------------------------------------------------- catalogue */

test('la fusion a trois voies : nos changements gagnent, le reste garde l\'etat courant', () => {
  const base = { a: { v: 1 }, b: { v: 1 }, c: { v: 1 }, d: { v: 1 } };
  const ours = { a: { v: 2 }, b: { v: 1 } };
  const current = { a: { v: 1 }, b: { v: 3 }, c: { v: 1 }, d: { v: 4 }, e: { v: 5 } };
  assert.deepEqual(mergeCatalog(base, ours, current), { a: { v: 2 }, b: { v: 3 }, d: { v: 4 }, e: { v: 5 } });
});

test('en conflit, un verdict « pris » deja ecrit n\'est jamais remplace par un non final', () => {
  const base = { a: { verdict: null, seen: false } };
  const current = { a: { verdict: 'claimed', seen: false } };
  const ours = { a: { verdict: 'failed', seen: false, attempts: 1 } };
  assert.equal(mergeCatalog(base, ours, current).a.verdict, 'claimed');
});

test('en conflit sur une offre, chaque champ que nous n\'avons pas change reste courant', () => {
  const base = { a: { attempts: 0, seen: false } };
  const current = { a: { attempts: 2, seen: false } };
  const ours = { a: { attempts: 0, seen: true } };
  assert.deepEqual(mergeCatalog(base, ours, current).a, { attempts: 2, seen: true });
});

test('l\'ordre des cles d\'une offre ne fait pas un changement', () => {
  const out = mergeCatalog({ a: { x: 1, y: 2 } }, { a: { y: 2, x: 1 } }, { a: { x: 9, y: 2 } });
  assert.equal(out.a.x, 9);
});

test('deux ecritures lancees ensemble ne s\'effacent pas', async () => {
  const { chrome } = fakeChrome({ latenceMs: 2 });
  const base = { a: { n: 0 }, b: { n: 0 } };
  await chrome.storage.local.set({ 'veille:offres': base });
  await Promise.all([
    writeCycle(chrome, { base, catalog: { ...base, a: { n: 1 } } }),
    writeCycle(chrome, { base, catalog: { ...base, b: { n: 1 } } }),
  ]);
  assert.deepEqual(await lire(chrome), { a: { n: 1 }, b: { n: 1 } });
});

test('« Recuperer » une offre ne reduit jamais le catalogue stocke, et garde ce qui s\'ecrit pendant', async () => {
  const { chrome } = fakeChrome();
  const [a, b] = [offre('a'), offre('b')];
  await chrome.storage.local.set({ 'veille:offres': cat(a, b) });
  let pendant;
  await claimOneNow({
    chrome, catalogKey: a.catalogKey, now: T, claimableStores: SUPPORTES,
    claim: async () => {
      pendant = await lire(chrome);
      await chrome.storage.local.set({ 'veille:offres': { ...pendant, [b.catalogKey]: { ...b, verdict: 'claimed' }, f: { n: 1 } } });
      return { verdict: VERDICTS.CLAIMED };
    },
  });
  assert.equal(Object.keys(pendant).length, 2);
  const apres = await lire(chrome);
  assert.equal(apres[b.catalogKey].verdict, 'claimed');
  assert.ok(apres.f);
  assert.equal(apres[a.catalogKey].verdict, 'claimed');
});

/* ------------------------------------------------------- une page a la fois */

test('une seule page pilotee a la fois, et un second « Recuperer » repond busy sans rien ouvrir', async () => {
  const { chrome } = fakeChrome();
  const [a, b] = [offre('a'), offre('b')];
  await chrome.storage.local.set({ 'veille:offres': cat(a, b) });
  let ensemble = 0;
  let max = 0;
  const ouverts = [];
  const claim = async (o) => {
    ouverts.push(o.catalogKey);
    max = Math.max(max, ++ensemble);
    await attendre(30);
    ensemble--;
    return { verdict: VERDICTS.CLAIMED };
  };
  const un = (k) => claimOneNow({ chrome, catalogKey: k, now: T, claimableStores: SUPPORTES, claim });
  const [r1, r2, r3] = await Promise.all([un(a.catalogKey), un(a.catalogKey), un(b.catalogKey)]);
  assert.equal(max, 1);
  assert.equal(r2.reason, 'busy');
  assert.equal(r1.claimed + r3.claimed, 2);
  assert.equal(ouverts.length, 2);
  assert.deepEqual(Object.values(await lire(chrome)).map((o) => o.verdict), ['claimed', 'claimed']);
});

test('une offre prise entre-temps n\'est pas rouverte quand son tour vient', async () => {
  const { chrome } = fakeChrome();
  const [a, b] = [offre('a'), offre('b')];
  await chrome.storage.local.set({ 'veille:offres': cat(a, b) });
  const ouverts = [];
  await claimAllNow({
    chrome, now: T, claimableStores: SUPPORTES,
    claim: async (o) => {
      ouverts.push(o.catalogKey);
      const c = await lire(chrome);
      const autre = o.catalogKey === a.catalogKey ? b : a;
      await chrome.storage.local.set({ 'veille:offres': { ...c, [autre.catalogKey]: { ...c[autre.catalogKey], verdict: 'claimed', state: STATES.RESOLVED } } });
      return { verdict: VERDICTS.CLAIMED };
    },
  });
  assert.equal(ouverts.length, 1);
});

test('le worker reste en vie pendant les recuperations manuelles et le bouton de notification', () => {
  const src = readFileSync(new URL('../background.js', import.meta.url), 'utf8');
  const bloc = (debut) => src.slice(src.indexOf(debut), src.indexOf(debut) + 700);
  for (const debut of ["msg.type === 'fgc-claim-one'", "msg.type === 'fgc-claim-all'", 'action === ACTIONS.CLAIM']) {
    assert.match(bloc(debut), /startKeepalive\(\)/, debut);
  }
});

/* ----------------------------------------------------------- arret d'urgence */

test('l\'arret d\'urgence pose en cours de serie n\'ouvre plus rien, et l\'offre coupee ne compte pas', async () => {
  const { chrome } = fakeChrome();
  const [a, b, c] = [offre('a'), offre('b'), offre('c')];
  await chrome.storage.local.set({ 'veille:offres': cat(a, b, c) });
  let ouverts = 0;
  await claimAllNow({
    chrome, now: T, claimableStores: SUPPORTES,
    claim: async () => {
      ouverts++;
      await chrome.storage.local.set({ [KEY_STOP]: true });
      return { verdict: VERDICTS.FAILURE, details: 'aucun verdict' };
    },
  });
  assert.equal(ouverts, 1);
  for (const o of Object.values(await lire(chrome))) {
    assert.equal(o.verdict, null);
    assert.notEqual(o.state, STATES.CLAIMING);
    assert.equal(o.attempts || 0, 0);
  }
});

test('le balayage force ferme l\'onglet en cours, jamais celui laisse a l\'utilisateur', async () => {
  const faux = fakeChrome();
  const fermes = [];
  faux.chrome.tabs = { async remove(id) { fermes.push(id); } };
  await markPiloted(faux.chrome, 1, { expire: T + 60000 });
  await markPiloted(faux.chrome, 2, { manual: true });
  assert.equal((await sweepTabs(faux.chrome, T)).closed, 0);
  assert.equal((await sweepTabs(faux.chrome, T, { force: true })).closed, 1);
  assert.deepEqual(fermes, [1]);
});

test('Steam : un arret pose avant le formulaire n\'envoie rien', async () => {
  const faux = fakeChrome();
  const gestes = [];
  faux.chrome.tabs = {
    async create() { return { id: 5 }; },
    async get() { return { id: 5, status: 'complete', url: 'https://store.steampowered.com/app/10' }; },
    async remove() {},
    onUpdated: { addListener() {}, removeListener() {} },
  };
  faux.chrome.scripting = { async executeScript() { gestes.push('clic'); return [{ result: { ok: true } }]; } };
  await faux.chrome.storage.local.set({ 'veille:reglages': { steamAutoClaim: true }, [KEY_STOP]: true });
  const r = await claimSteamOffer({ store: STORES.STEAM, storeId: '10', packageId: '20', title: 'S' }, {
    chrome: faux.chrome, now: T, fetch: async () => { throw new Error('hors'); },
  });
  assert.equal(r.stopped, true);
  assert.equal(gestes.length, 0);
});

/* --------------------------------------------------------- onglets et ordres */

function onglets({ url, repondre }) {
  const faux = fakeChrome({ now: T });
  const ordres = [];
  faux.chrome.tabs = {
    async create(p) { setTimeout(() => reportVerdict(7, 'fgc-pret', {}), 5); return { id: 7, url: p.url }; },
    async get() { return { id: 7, status: 'complete', url: url || 'https://store.epicgames.com/p/a' }; },
    async remove() {},
    async sendMessage(id, msg) { ordres.push(msg); setTimeout(() => repondre && repondre(msg), 5); },
    onUpdated: { addListener() {}, removeListener() {} },
  };
  return { faux, ordres };
}

test('l\'ordre porte un numero, et le verdict d\'un autre ordre est ignore', async () => {
  const { faux, ordres } = onglets({
    repondre: (msg) => {
      reportVerdict(7, 'fgc-verdict', { verdict: 'claimed', orderId: 'autre' });
      setTimeout(() => reportVerdict(7, 'fgc-verdict', { verdict: 'failed', orderId: msg.orderId }), 10);
    },
  });
  const r = await claimOffer(offre('a'), { chrome: faux.chrome, now: T, supportedStores: SUPPORTES, budgetMs: 2000 });
  assert.match(ordres[0].orderId, /^[a-z0-9]{4,}$/);
  assert.equal(r.verdict, 'failed');
});

test('GamerPower en panne : un echec retentable, jamais hors perimetre', async () => {
  for (const url of ['https://www.gamerpower.com/open/un-jeu', 'chrome-error://chromewebdata/']) {
    const { faux } = onglets({ url });
    const r = await claimOffer(offre('g', { url: null, resolveUrl: 'https://www.gamerpower.com/open/un-jeu' }), {
      chrome: faux.chrome, now: T, supportedStores: SUPPORTES, budgetMs: 2000,
    });
    assert.equal(r.verdict, VERDICTS.FAILURE, url);
    assert.match(r.details, /redirection/);
    assert.equal(r.resolvedUrl, undefined);
  }
});

test('verdict orphelin : applique a l\'offre de l\'onglet pilote, une seule fois, onglet ferme', async () => {
  const faux = fakeChrome();
  const fermes = [];
  faux.chrome.tabs = { async remove(id) { fermes.push(id); }, async get() { return { url: 'https://store.epicgames.com/p/a' }; } };
  const a = offre('a', { state: STATES.CLAIMING, attemptStartedAt: T });
  await faux.chrome.storage.local.set({ 'veille:offres': cat(a, offre('b')) });
  await markPiloted(faux.chrome, 9, { offer: a.catalogKey, expire: T + 1000, openedAt: T, orderId: 'x1' });
  const envoi = (orderId) => applyOrphanVerdict({
    chrome: faux.chrome, tabId: 9, now: T + 10, message: { verdict: 'claimed', orderId },
  });
  assert.equal(await envoi('autre'), false);
  const [r1, r2] = await Promise.all([envoi('x1'), envoi('x1')]);
  assert.deepEqual([r1, r2].filter(Boolean).length, 1);
  const apres = await lire(faux.chrome);
  assert.equal(apres[a.catalogKey].verdict, 'claimed');
  assert.equal(apres[a.catalogKey].attempts, 1);
  assert.equal(Object.keys(apres).length, 2);
  assert.deepEqual(fermes, [9]);
  assert.deepEqual((await faux.chrome.storage.session.get(KEY_TABS))[KEY_TABS], {});
});

/* ------------------------------------------------------------ needs_link */

test('needs_link : pas de nouvel essai avant 24 h, sauf un clic sur cette offre', async () => {
  const { chrome } = fakeChrome();
  const a = offre('a');
  await chrome.storage.local.set({ 'veille:offres': cat(a) });
  let ouverts = 0;
  const claim = async () => { ouverts++; return { verdict: VERDICTS.LINK_ACCOUNT, details: 'liaison requise' }; };
  const tenter = (now) => claimWhatCanBe({
    chrome, now, catalog: cat(a), filters: {}, claimableStores: SUPPORTES, cadence: [], maxReclamations: 3, claim,
  });
  const r = await tenter(Date.now());
  const apres = r.catalog[a.catalogKey];
  assert.ok(apres.linkRetryAt >= Date.now() + 23 * 3600000);
  await claimWhatCanBe({
    chrome, now: Date.now() + 3600000, catalog: r.catalog, filters: {}, claimableStores: SUPPORTES, cadence: [], maxReclamations: 3, claim,
  });
  assert.equal(ouverts, 1);
  await claimOneNow({ chrome, catalogKey: a.catalogKey, claimableStores: SUPPORTES, claim });
  assert.equal(ouverts, 2);
});

test('code non affiche : jamais « pris », retente plus tard', async () => {
  const { chrome } = fakeChrome();
  const a = offre('a');
  const r = await claimWhatCanBe({
    chrome, now: T, catalog: cat(a), filters: {}, claimableStores: SUPPORTES, cadence: [], maxReclamations: 1,
    claim: async () => ({ verdict: VERDICTS.CODE_MISSING, details: 'code non affiche' }),
  });
  const o = r.catalog[a.catalogKey];
  assert.equal(o.state, STATES.QUEUED);
  assert.ok(o.nextAttemptAt > T);
});

/* « Tout reclamer » avec une puce de magasin choisie (2.143.0) : les autres magasins ne sont pas touches. */
test('tout reclamer avec un magasin choisi ne touche pas aux autres', async () => {
  const { chrome } = fakeChrome();
  const epic = offre('a');
  const gog = offre('g', { source: 'gog', store: STORES.GOG, catalogKey: 'gog:g', url: 'https://www.gog.com/game/g' });
  await chrome.storage.local.set({ 'veille:offres': cat(epic, gog), 'veille:reglages': { gogAutoClaim: true } });
  const ouverts = [];
  await claimAllNow({
    chrome, now: T, claimableStores: SUPPORTES, onlyStore: STORES.GOG,
    claim: async (o) => { ouverts.push(o.catalogKey); return { verdict: VERDICTS.CLAIMED }; },
  });
  assert.deepEqual(ouverts, ['gog:g']);
});

/* Une session perdue ne prend plus toutes les places du cycle (2.144.0). */
test('apres une session perdue, les autres offres du magasin attendent et le magasin suivant passe', async () => {
  const { chrome } = fakeChrome();
  const epics = ['a', 'b', 'c'].map((id) => offre(id, { end: T + 3600000 }));
  const gog = offre('g', { source: 'gog', store: STORES.GOG, catalogKey: 'gog:g', url: 'https://www.gog.com/game/g', end: T + 86400000 });
  await chrome.storage.local.set({ 'veille:offres': cat(...epics, gog), 'veille:reglages': { gogAutoClaim: true } });
  const ouverts = [];
  await claimAllNow({
    chrome, now: T, claimableStores: SUPPORTES,
    claim: async (o) => { ouverts.push(o.catalogKey); return { verdict: o.store === STORES.EPIC ? VERDICTS.LOGIN : VERDICTS.CLAIMED }; },
  });
  assert.equal(ouverts.filter((k) => k.startsWith('epic:')).length, 1);
  assert.ok(ouverts.includes('gog:g'));
});

/* Achete juste avant d'etre offert (2.145.0) : dans les quatorze jours qui precedent le debut, pas avant, pas pendant. */
test('un jeu entre juste avant la gratuite est signale comme remboursable', () => {
  const start = T;
  const o = { title: 'Hades', start };
  const book = (d) => ({ titles: ['Hades'], dates: [d] });
  assert.equal(boughtBefore(o, book(start - 3 * 86400000)), start - 3 * 86400000);
  assert.equal(boughtBefore(o, book(start + 1000)), null, 'pris pendant l\'offre');
  assert.equal(boughtBefore(o, book(start - 30 * 86400000)), null, 'trop ancien');
  assert.equal(boughtBefore({ title: 'Hades' }, book(start - 1000)), null, 'sans date de debut');
});

/* Un jeu mobile n'est pas un jeu PC (2.148.0) : « Calico (Mobile) Giveaway » etait ouvert puis marque en echec. */
test('une annonce mobile d\'Epic est rangee avec les jeux mobiles, un jeu PC reste un jeu PC', () => {
  assert.equal(detectStore({ title: 'Calico (Mobile) Giveaway', platforms: 'Epic Games Store, Android, iOS' }), 'epic-mobile');
  assert.equal(detectStore({ title: 'Calico (Epic Games) Giveaway', platforms: 'Android, Epic Games Store' }), 'epic-mobile');
  assert.equal(detectStore({ url: 'https://store.epicgames.com/fr/p/calico-android-83faf9' }), 'epic-mobile');
  assert.equal(detectStore({ url: 'https://store.epicgames.com/mobile' }), 'epic-mobile');
  assert.equal(detectStore({ title: 'Calico (Epic Games) Giveaway', platforms: 'PC, Epic Games Store' }), 'epic');
  assert.equal(detectStore({ title: 'Mobile Suit (Epic Games) Giveaway', platforms: 'PC, Epic Games Store' }), 'epic');
});

/* Les jeux Android d'Epic (2.149.0) : sur option, par leur fiche seulement, et inscrits comme mobiles. */
test('un jeu mobile ne se prend que sur option et par sa fiche Android', () => {
  assert.ok(!claimableStoresFor({}).includes('epic-mobile'));
  const stores = claimableStoresFor({ mobileAutoClaim: true });
  const o = { store: 'epic-mobile', title: 'Calico', keepable: true, url: 'https://store.epicgames.com/p/calico-android-83faf9' };
  assert.equal(judge(o, {}, { supportedStores: stores }).claimable, true);
  assert.equal(judge({ ...o, url: 'https://store.epicgames.com/free-games' }, {}, { supportedStores: stores }).claimable, false);
  assert.equal(judge(o, {}, { supportedStores: claimableStoresFor({}) }).claimable, false);
});

test('une prise mobile ne fait pas croire la version PC acquise', () => {
  const r = integrateHistory({}, { platform: 'Epic Games', added: [{ key: 'slug:calico-android-83faf9', entry: { ts: T, status: 'claimed', title: 'Calico' } }] });
  assert.deepEqual(Object.keys(r.library), ['epic-mobile:calico']);
});
