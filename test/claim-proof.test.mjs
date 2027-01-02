/* « Recupere » se prouve (2.163.0).
 *
 * Chez un concurrent, une page de commande Epic encore en train de charger suffisait a noter le jeu « pris » : des
 * utilisateurs l'ont cru, et l'ont rate. Ici : la fiche doit dire « Dans la bibliotheque », ou le compte le confirmer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';
import { claimWhatCanBe, isUnproven, justTaken, settleSpentCodes } from '../watch/cycle.js';
import { makeOffer, STATES } from '../watch/offer.js';
import { VERDICTS } from '../watch/claim.js';
import { fakeChrome } from './fake-chrome.mjs';

const EPIC = 'Epic Games';
const SLUG = 'hades';

const noeud = (texte) => ({
  textContent: texte, id: '', className: '', disabled: false, offsetWidth: 120, offsetHeight: 40, isConnected: true,
  getClientRects: () => [{}], getAttribute: () => null, closest: () => null, scrollIntoView() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 40 }), dispatchEvent: () => true,
});

/* La fiche de Hades. Les attentes du moteur passent aussitot. */
function fiche({ cta = null, textes = [], achat = false, slug = SLUG } = {}) {
  const e = loadEngine({ hostname: 'store.epicgames.com', pathname: `/fr/p/${slug}`, setTimeout: (f) => { setImmediate(f); return 1; } });
  const etat = { cta, textes, achat };
  e.sandbox.document.querySelectorAll = (s) => {
    if (s.includes('purchase-cta-button')) return etat.cta ? [noeud(etat.cta)] : [];
    if (s === 'h1,h2,h3,p') return etat.textes.map(noeud);
    return [];
  };
  e.sandbox.document.querySelector = (s) => (etat.achat && s.includes('webPurchaseContainer') ? {} : null);
  return { ...e, etat, ligne: () => e.fgc.getHistory(EPIC)[`slug:${SLUG}`] };
}

test('la fiche dit « Dans la bibliotheque » : la prise est ecrite', async () => {
  const f = fiche({ cta: 'Dans la bibliothèque' });
  assert.equal(await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'CLAIMED'), 'owned');
  assert.equal(f.ligne().status, 'claimed');
  assert.equal(f.ligne().reason, 'CLAIMED');
});

test('une fiche muette n\'est ni un succes ni un echec : rien n\'est ecrit', async () => {
  for (const cta of [null, 'Chargement']) {
    const f = fiche({ cta });
    assert.equal(await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'CLAIMED'), 'unknown');
    assert.equal(f.ligne(), undefined);
  }
});

test('« Obtenir » encore la : rien n\'est ecrit', async () => {
  const f = fiche({ cta: 'Obtenir' });
  assert.equal(await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'CLAIMED'), 'unowned');
  assert.equal(f.ligne(), undefined);
});

test('la fiche d\'un AUTRE jeu ne prouve rien pour celui-ci', async () => {
  const f = fiche({ cta: 'Dans la bibliothèque', slug: 'celeste' });
  assert.equal(await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'CLAIMED'), 'unknown');
  assert.equal(f.ligne(), undefined);
});

test('confirme au passage suivant : c\'est NOTRE prise, pas un jeu qu\'on avait deja', async () => {
  const f = fiche({ cta: null });
  await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'CLAIMED');
  f.etat.cta = 'In Library';
  await f.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'ALREADY_OWNED');
  assert.equal(f.ligne().reason, 'CLAIMED');

  const g = fiche({ cta: 'In Library' });
  await g.fgc.settleEpicProof(EPIC, SLUG, 'Hades', 'ALREADY_OWNED');
  assert.equal(g.ligne().reason, 'ALREADY_OWNED', 'sans clic de notre part : deja a vous');
});

test('« thank you » : ignore s\'il etait la avant le clic, ou pendant que la commande est ouverte', async () => {
  const fini = async (f) => f.fgc.waitForEpicPaymentCompletion().then(() => true, () => false);
  const pub = fiche({ cta: 'Obtenir', textes: ['Thank you for playing our demo!'] });
  pub.fgc.rememberEpicThanks();
  assert.equal(await fini(pub), false);

  const ouverte = fiche({ cta: 'Obtenir', achat: true });
  ouverte.fgc.rememberEpicThanks();
  ouverte.etat.textes = ['Thank you for your order'];
  assert.equal(await fini(ouverte), false);

  ouverte.etat.achat = false;
  assert.equal(await fini(ouverte), true, 'fenetre refermee, texte neuf : l\'attente prend fin');
});

test('une vieille ligne « recupere » ne vaut plus quand la fiche propose encore le jeu', () => {
  const f = fiche({ cta: 'Obtenir' });
  f.fgc.saveHistoryEntry(EPIC, `slug:${SLUG}`, 'claimed', 'CLAIMED', 'Hades');
  const href = `https://store.epicgames.com/fr/p/${SLUG}`;
  assert.equal(f.fgc.standingEntry(EPIC, href), null);
  f.etat.cta = 'In Library';
  assert.equal(f.fgc.standingEntry(EPIC, href).statusLine, 'claimed');
});

test('Luna : un « peut etre reclame » deja affiche ne vaut pas succes tant que le bouton est la', () => {
  const { fgc, sandbox } = loadEngine({ hostname: 'luna.amazon.fr', pathname: '/claims/x' });
  const boite = { ...noeud(''), childNodes: [{ nodeType: 3, nodeValue: 'Can be claimed until May 5' }] };
  const cta = noeud('Get game');
  const avant = fgc.lunaReadBefore(boite, cta);
  assert.equal(avant.said, true);
  assert.equal(fgc.lunaNewSuccess(boite, avant), false);
  cta.offsetWidth = 0; cta.offsetHeight = 0;
  assert.equal(fgc.lunaNewSuccess(boite, avant), true);
  void sandbox;
});

/* ------------------------------------------------------------------ la veille */

const NOW = Date.parse('2027-01-02T12:00:00Z');
const hades = (extra = {}) => ({
  ...makeOffer({ source: 'epic', store: 'epic', storeId: SLUG, title: 'Hades', url: `https://store.epicgames.com/p/${SLUG}`, end: Date.now() + 5 * 86400000 }),
  catalogKey: 'epic:hades', ...extra,
});
const SANS_PREUVE = { verdict: VERDICTS.UNDETERMINED, details: 'verification : clic fait, achat non confirme' };

async function passage(offre, { reponses, claim }) {
  const fc = fakeChrome({ now: NOW });
  const annonces = [];
  const r = await claimWhatCanBe({
    chrome: fc.chrome, now: NOW, catalog: { [offre.catalogKey]: offre }, filters: {}, claimableStores: ['epic'],
    watchedStores: ['epic'], cadence: [], maxReclamations: 3, claim,
    ownerCheck: async () => (reponses.shift() ? { owns: true, via: 'account', note: 'x' } : null),
    onClaimed: async (o) => { annonces.push(o.title); },
  });
  const lu = (await fc.chrome.storage.local.get('FGC_history_Epic Games'))['FGC_history_Epic Games'];
  return { o: r.catalog[offre.catalogKey], claims: r.claims, annonces, histoire: lu ? JSON.parse(lu) : {} };
}

test('page muette, compte qui confirme : recupere, inscrit et annonce', async () => {
  const r = await passage(hades(), { reponses: [false, true], claim: async () => SANS_PREUVE });
  assert.equal(r.o.verdict, VERDICTS.CLAIMED);
  assert.equal(r.histoire['slug:hades'].status, 'claimed');
  assert.deepEqual(r.annonces, ['Hades']);
});

test('page muette, compte muet : ni recupere, ni annonce, et un nouvel essai est prevu', async () => {
  const r = await passage(hades(), { reponses: [false, false], claim: async () => SANS_PREUVE });
  assert.equal(r.o.verdict, VERDICTS.UNDETERMINED);
  assert.equal(r.o.state, STATES.QUEUED);
  assert.ok(r.o.nextAttemptAt > NOW);
  assert.deepEqual(r.annonces, []);
  assert.deepEqual(r.histoire, {});
  assert.equal(r.claims.filter(justTaken).length, 0);
});

test('au passage suivant, le compte confirme notre clic : recupere, sans rien rouvrir', async () => {
  let ouvertures = 0;
  const r = await passage(hades({ ...SANS_PREUVE, state: STATES.QUEUED, attempts: 1 }),
    { reponses: [true], claim: async () => { ouvertures++; return SANS_PREUVE; } });
  assert.equal(ouvertures, 0);
  assert.equal(r.o.verdict, VERDICTS.CLAIMED);
  assert.deepEqual(r.annonces, ['Hades']);
});

test('un jeu deja a vous, sans clic de notre part, reste « deja a vous »', async () => {
  const r = await passage(hades(), { reponses: [true], claim: async () => SANS_PREUVE });
  assert.equal(r.o.verdict, VERDICTS.OWNED);
  assert.deepEqual(r.annonces, []);
  assert.equal(isUnproven(r.o), false);
});

test('« deja dans la bibliotheque » n\'est pas annonce comme une prise', () => {
  assert.equal(justTaken({ verdict: VERDICTS.CLAIMED, details: null }), true);
  for (const details of ['ALREADY_OWNED', 'ALREADY_CLAIMED', 'deja dans la bibliotheque Steam']) {
    assert.equal(justTaken({ verdict: VERDICTS.CLAIMED, details }), false, details);
  }
});

test('un code offert ou retire n\'est pas « echange » ; celui que GOG a accepte, si', () => {
  const o = { catalogKey: 'a', store: 'amazon', title: 'Kiborg', state: STATES.QUEUED, verdict: VERDICTS.CODE_PENDING };
  const verdict = (h) => settleSpentCodes({ a: o }, '[]', 1, h).catalog.a.verdict;
  assert.equal(verdict(null), VERDICTS.SKIPPED);
  assert.equal(verdict(JSON.stringify({ 'code:X': { status: 'already_redeemed', reason: 'Kiborg', ts: 1 } })), VERDICTS.SKIPPED);
  assert.equal(verdict(JSON.stringify({ 'code:X': { status: 'redeemed', reason: 'Kiborg', ts: 1 } })), VERDICTS.REDEEMED);
});

test('Steam et IndieGala n\'ont pas de moteur : la veille ecrit leur ligne, une prise ou un « deja a vous »', async () => {
  for (const [details, reason] of [[null, 'CLAIMED'], ['deja dans la bibliotheque Steam', 'ALREADY_OWNED']]) {
    const fc = fakeChrome({ now: NOW });
    const o = { ...makeOffer({ source: 'steam', store: 'steam', storeId: '570', title: 'Dota', url: 'https://store.steampowered.com/app/570' }), catalogKey: 'steam:570', packageId: '9' };
    await claimWhatCanBe({
      chrome: fc.chrome, now: NOW, catalog: { [o.catalogKey]: o }, filters: {}, claimableStores: ['steam'], watchedStores: ['steam'],
      cadence: [], maxReclamations: 3, claim: async () => ({ verdict: VERDICTS.CLAIMED, details, store: 'steam' }),
    });
    const h = JSON.parse((await fc.chrome.storage.local.get('FGC_history_Steam')).FGC_history_Steam);
    assert.deepEqual([h['570'].status, h['570'].reason, h['570'].title], ['claimed', reason, 'Dota']);
  }
});
