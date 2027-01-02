/* IndieGala (2.165.0) : sur option, sans cookie pour la liste, et « recupere » seulement si le site l'a dit ET que la fiche
 * ne propose plus le jeu. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INDIEGALA_MAX_PER_DAY, INDIEGALA_SPACING_MS, indiegalaGate, indiegalaPageStep, indiegalaSlug, judgeIndiegala,
} from '../watch/indiegala.js';
import { discover, mapFreebies } from '../watch/sources/indiegala.js';
import { activeSourcesFor, claimableStoresFor } from '../watch/sources/index.js';
import { planRestore } from '../watch/full-backup.js';
import { normaliseSettings } from '../watch/storage.js';
import { judge } from '../watch/filters.js';
import { claimOffer, VERDICTS } from '../watch/claim.js';
import { fakeChrome } from './fake-chrome.mjs';

const NOW = Date.parse('2027-01-02T12:00:00Z');
const carte = (slug, titre) => `<div class="products-col-inner box-shadow-1 relative"><a class="fit-click" href="https://freebies.indiegala.com/${slug}" title="x"></a><figure class="product-img"><img class="async-img-load" data-img-src="https://www.indiegalacdn.com/imgs/devs/freebies/products/9303ce41-bad2-40e2-8b3f-728d85fcb2dc/prodmain/1.png"></figure><figcaption><div class="left product-title">${titre}</div></figcaption></div>`;

test('la liste se lit, titres propres et fiches du site seulement', () => {
  const r = mapFreebies(carte('last-room', 'Tom &amp; Last  Room') + carte('last-room', 'double') + carte('../pirate', 'Non')
    + carte('ok', '').replace('freebies.indiegala.com', 'evil.test'), NOW);
  assert.deepEqual(r.offers.map((o) => [o.title, o.url, o.store, o.keepable]), [['Tom & Last Room', 'https://freebies.indiegala.com/last-room', 'indiegala', true]]);
  assert.equal(r.dropped.length, 2);
});

test('la liste est TOUJOURS lue sans cookie, et une page sans carte est une erreur, pas « aucun jeu »', async () => {
  const vus = [];
  const avec = (html) => async (url, init) => { vus.push(init.credentials); return { ok: true, status: 200, text: async () => html }; };
  const bon = await discover({ fetch: avec(carte('last-room', 'Last Room')), now: NOW });
  assert.equal(bon.complete, true);
  const vide = await discover({ fetch: avec('<h1>Just a moment...</h1>'), now: NOW });
  assert.equal(vide.complete, false);
  assert.equal(vide.errors.length, 1);
  assert.deepEqual(vus, ['omit', 'omit']);
});

test('coupe par defaut ; seul un vrai « oui » l\'active, et une sauvegarde ne l\'active pas', () => {
  for (const s of [normaliseSettings(undefined), normaliseSettings({}), { indiegalaAutoClaim: 'true' }, { indiegalaAutoClaim: 1 }, null]) {
    assert.ok(!claimableStoresFor(s).includes('indiegala'));
    assert.ok(!activeSourcesFor(s).includes('indiegala'));
  }
  const on = { ...normaliseSettings({}), indiegalaAutoClaim: true, watchedStores: ['indiegala'] };
  assert.ok(claimableStoresFor(on).includes('indiegala'));
  assert.ok(activeSourcesFor(on).includes('indiegala'));
  assert.ok(!activeSourcesFor({ ...on, watchedStores: ['epic'] }).includes('indiegala'));
  const plan = planRestore({}, { 'veille:reglages': { indiegalaAutoClaim: true } }, { now: NOW });
  assert.equal(plan.write['veille:reglages'].indiegalaAutoClaim, false);
});

test('seule la fiche d\'un freebie se prend : ni boutique, ni tirage, ni autre site', () => {
  assert.equal(indiegalaSlug('https://freebies.indiegala.com/last-room'), 'last-room');
  for (const u of ['https://freebies.indiegala.com/', 'https://www.indiegala.com/giveaways', 'https://www.indiegala.com/store/game/x/1',
    'https://freebies.indiegala.com.evil.test/x', 'http://freebies.indiegala.com/x', 'https://freebies.indiegala.com/a/b', null]) {
    assert.equal(indiegalaSlug(u), null, String(u));
  }
  const o = (url) => ({ store: 'indiegala', title: 'X', url, keepable: true, catalogKey: 'x' });
  const s = { supportedStores: ['indiegala'], now: NOW };
  assert.equal(judge(o('https://www.indiegala.com/giveaways'), {}, s).claimable, false);
  assert.equal(judge(o('https://freebies.indiegala.com/last-room'), {}, s).claimable, true);
});

test('le rythme : un par cycle, vingt minutes d\'ecart, quatre par jour', () => {
  const cat = (...il) => Object.fromEntries(il.map((ms, i) => [i, { store: 'indiegala', lastAttemptAt: NOW - ms }]));
  assert.equal(indiegalaGate({}, NOW).allowed, true);
  assert.equal(indiegalaGate({}, NOW, { claimedThisRun: 1 }).allowed, false);
  assert.equal(indiegalaGate(cat(INDIEGALA_SPACING_MS - 1), NOW).allowed, false);
  assert.equal(indiegalaGate(cat(INDIEGALA_SPACING_MS + 1), NOW).allowed, true);
  assert.equal(indiegalaGate(cat(...Array.from({ length: INDIEGALA_MAX_PER_DAY }, (_, i) => (i + 1) * 3600000)), NOW).allowed, false);
});

test('la preuve : la parole du site ET une fiche qui ne propose plus le jeu', () => {
  const clic = (answer) => ({ clicked: true, answer, seen: '' });
  const parti = { reason: 'bouton-absent', seen: '' };
  const la = { reason: 'bouton-present', seen: '' };
  const prise = { reason: 'deja-prise', seen: '' };
  assert.deepEqual(judgeIndiegala(clic('ok'), prise), { verdict: 'claimed', details: null });
  assert.deepEqual(judgeIndiegala(prise, null), { verdict: 'claimed', details: 'ALREADY_CLAIMED' });
  assert.deepEqual(judgeIndiegala(prise, null, true), { verdict: 'claimed', details: null }, 'notre clic du passage precedent');
  assert.equal(judgeIndiegala(clic('ok'), { reason: 'non-connecte', seen: '' }).verdict, 'undetermined');
  assert.deepEqual(judgeIndiegala(clic('ok'), parti), { verdict: 'claimed', details: null });
  assert.deepEqual(judgeIndiegala(clic('added'), null), { verdict: 'claimed', details: 'ALREADY_CLAIMED' });
  assert.deepEqual(judgeIndiegala(clic('added'), null, true), { verdict: 'claimed', details: null }, 'notre clic du passage precedent');
  for (const [s, a] of [[clic('ok'), la], [clic('ok'), null], [clic(null), parti], [clic('http-500'), parti], [clic('illisible'), parti], [clic('code'), parti]]) {
    const r = judgeIndiegala(s, a);
    assert.equal(r.verdict, 'undetermined');
    assert.match(r.details, /clic fait, achat non confirme/);
  }
  assert.equal(judgeIndiegala(clic('login'), la).verdict, 'needs_login');
  assert.equal(judgeIndiegala({ reason: 'non-connecte' }, null).verdict, 'needs_login');
  assert.deepEqual([judgeIndiegala({ reason: 'bouton-absent' }, null).verdict, judgeIndiegala({ reason: 'bouton-absent' }, null).touched], ['failed', false]);
  for (const v of ['claimed', 'undetermined', 'needs_login', 'failed']) assert.ok(Object.values(VERDICTS).includes(v));
});

test('option coupee : claimOffer n\'ouvre rien, meme si on l\'appelle', async () => {
  const fc = fakeChrome({ now: NOW });
  const r = await claimOffer({ store: 'indiegala', url: 'https://freebies.indiegala.com/last-room' }, { chrome: fc.chrome, now: NOW });
  assert.equal(r.verdict, VERDICTS.UNDETERMINED);
  assert.equal(r.touched, false);
});

/* ------------------------------------------------------------- dans la page */

const bouton = (texte, clic = () => {}, cls = 'developer-product-download-button') => ({
  tagName: 'A', className: cls, textContent: texte, getClientRects: () => [{}], clicks: 0, click() { this.clicks++; clic(); },
});
async function dansLaPage({ boutons, deconnecte = false, reponse = null, texte = '' }, dryRun) {
  const avant = { document: globalThis.document, window: globalThis.window, XMLHttpRequest: globalThis.XMLHttpRequest };
  class XHR {
    addEventListener(t, f) { if (t === 'load') this.f = f; }
    open(m, url) { this.url = url; }
    send() { this.status = 200; this.responseText = reponse; this.f && this.f(); }
  }
  const open = XHR.prototype.open;
  const zone = { querySelectorAll: () => boutons, textContent: texte };
  Object.assign(globalThis, {
    XMLHttpRequest: XHR, window: { fetch: async () => ({}) },
    document: { querySelector: (s) => (s.includes('notlogged') ? (deconnecte ? {} : null) : zone) },
  });
  try {
    const r = await indiegalaPageStep(dryRun, 30);
    assert.equal(XHR.prototype.open, open, 'la page est rendue telle quelle');
    return r;
  } finally { Object.assign(globalThis, avant); }
}
const envoi = (url) => () => { const x = new globalThis.XMLHttpRequest(); x.open('POST', url); x.send(); };

test('dans la page : un seul clic, et la reponse du site', async () => {
  const b = bouton('ADD TO LIBRARY', envoi('/developers/ajax/add-to-library/u/s/freebies'));
  assert.deepEqual(await dansLaPage({ boutons: [b], reponse: '{"status":"ok"}' }, false).then((r) => [r.clicked, r.answer]), [true, 'ok']);
  assert.equal(b.clicks, 1);
  const autre = bouton('Add to library', envoi('/autre'));
  assert.equal((await dansLaPage({ boutons: [autre], reponse: '{"status":"ok"}' }, false)).answer, null, 'une autre requete ne prouve rien');
  const html = bouton('Add to library', envoi('/x/add-to-library/y'));
  assert.equal((await dansLaPage({ boutons: [html], reponse: '<html>' }, false)).answer, 'illisible');
});

test('dans la page : aucun clic a blanc, deconnecte, ambigu, ou sur un autre bouton', async () => {
  const b = () => bouton('ADD TO LIBRARY');
  const cas = [[{ boutons: [b()] }, true, 'bouton-present'], [{ boutons: [b()], deconnecte: true }, false, 'non-connecte'],
    // Les deux fiches vues pour de vrai : sans compte, puis prise avec un compte. La meme classe « login » est sur les deux.
    [{ boutons: [bouton('ADD TO LIBRARY', () => {}, 'developer-product-download-button-login')], texte: 'In order to add the product to your library you must be logged in' }, false, 'non-connecte'],
    [{ boutons: [bouton('', () => {}, 'developer-product-download-button-login')], texte: 'To download the game just go to your Library in the site' }, false, 'deja-prise'],
    [{ boutons: [b(), b()] }, false, 'plusieurs-boutons'], [{ boutons: [bouton('BUY NOW $4.99')] }, false, 'bouton-absent']];
  for (const [p, blanc, raison] of cas) {
    assert.equal((await dansLaPage(p, blanc)).reason, raison);
    assert.ok(p.boutons.every((x) => x.clicks === 0), raison);
  }
});
