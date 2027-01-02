/* Luna : un jeu n'est « pris » que si SA carte le dit (2.152.0).
 *
 * Constate sur un vrai compte : Kiborg, note « recupere » le 29/10 par le bouton de sa carte, etait encore offert le 5/11
 * et n'a ete pris que le 14/11, par sa fiche. La confirmation du clic direct regardait TOUTE la page : un bandeau de
 * succes deja present, ou celui d'un autre jeu, suffisait. Et un code GOG echange laissait son offre Luna ouverte : la
 * veille rouvrait sa fiche encore et encore.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';
import { mapLunaList, CLAIMS_URL } from '../watch/sources/luna.js';
import { settleSpentCodes } from '../watch/cycle.js';
import { VERDICTS } from '../watch/claim.js';
import { STATES } from '../watch/offer.js';

const HK = 'FGC_history_Amazon Luna';
const HOST = 'https://luna.amazon.fr';
const texte = (t) => [{ nodeType: 3, nodeValue: t, textContent: t }];

function el(tag, text, attrs = {}) {
  const e = {
    nodeType: 1, tagName: tag.toUpperCase(), textContent: text, innerText: text, className: '', id: '', disabled: false, style: {},
    offsetWidth: 200, offsetHeight: 50, href: attrs.href, clicks: 0, childNodes: texte(text), children: [], parentElement: null,
    getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 50 }),
    getAttribute: (n) => (n in attrs ? attrs[n] : null), hasAttribute: (n) => n in attrs, setAttribute() {}, removeAttribute() {},
    closest: () => null, contains: () => true, matches: () => false, scrollIntoView() {}, focus() {}, blur() {},
    addEventListener() {}, removeEventListener() {},
    dispatchEvent(ev) { if (ev && ev.type === 'click') { e.clicks++; if (e.onclick) e.onclick(); } return true; },
    click() { e.clicks++; if (e.onclick) e.onclick(); },
    querySelector: () => null, querySelectorAll: () => [],
  };
  return e;
}

/** Une liste d'UNE carte a bouton, et ce que la page montre autour. */
function page({ nom = 'Kiborg', fiche = null, auClic = () => {}, dePage = () => null } = {}) {
  const etat = { prise: false, clique: false };
  const titre = el('h3', nom);
  const btn = el('button', 'Recuperer le jeu', { 'data-a-target': 'FGWPOffer' });
  const lien = fiche ? el('a', nom, { href: fiche }) : null;
  const carte = el('div', `${nom} Recuperer le jeu`);
  carte.querySelector = (s) => {
    if (s.includes('LunaOffer')) return null;
    if (s.startsWith('a')) return lien;
    if (s.includes('FGWPOffer')) return etat.prise ? null : btn;
    return s.includes('h1') ? titre : null;
  };
  btn.onclick = () => { etat.clique = true; auClic({ etat, carte, prendre: () => { etat.prise = true; carte.childNodes = texte(`${nom} Recupere`); } }); };
  const root = el('div', '');
  root.querySelector = () => carte;
  root.querySelectorAll = (s) => (s.includes('item-card') ? [carte] : []);
  const install = (sb) => {
    sb.document.title = 'Luna';
    sb.document.body.contains = () => true;
    sb.document.querySelector = (s) => {
      const p = dePage(s, etat);
      if (p) return p;
      return s.includes('offer-list-IN_GAME') ? null : s.includes('offer-list') ? root : null;
    };
    sb.document.querySelectorAll = () => [];
  };
  return { btn, carte, etat, install };
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

async function jouer(p, { histo, lecture = false } = {}) {
  const { fgc, gmStore, sandbox } = loadEngine({ hostname: 'luna.amazon.fr', pathname: '/claims/home', setTimeout: (fn, ms) => setTimeout(fn, ms >= 10000 ? 60 : 1) });
  if (histo) gmStore.set(HK, JSON.stringify(histo));
  const sent = [];
  sandbox.chrome = { runtime: { sendMessage: (m) => sent.push(m) } };
  const timers = new Map();
  let n = 0;
  sandbox.setInterval = (fn) => { timers.set(++n, fn); return n; };
  sandbox.clearInterval = (i) => timers.delete(i);
  let t = 1_800_000_000_000;
  sandbox.Date = class extends Date { static now() { t += 40; return t; } };
  p.install(sandbox);
  if (lecture) fgc.readLunaList((m) => sent.push(m));
  else fgc.runClaimOrder(240000, false, false, 'k1');
  for (let i = 0; i < 400 && !sent.length; i++) {
    await attendre(5);
    t += 500;
    for (const f of [...timers.values()]) f();
  }
  return { sent, gm: JSON.parse(gmStore.get(HK) || '{}') };
}

/* ------------------------------------------------------------ la confirmation du clic direct */

test('un bandeau de succes DEJA sur la page avant le clic ne confirme rien', async () => {
  const bandeau = el('div', 'Success', { 'data-a-target': 'success-banner' });
  const p = page({ dePage: (s) => (s.includes('thank-you-title') ? bandeau : null) });
  const r = await jouer(p);
  assert.equal(p.btn.clicks, 1);
  assert.equal(r.sent[0].verdict, 'failed', JSON.stringify(r.sent[0]));
  assert.notEqual(r.gm['offer:card:kiborg'].status, 'claimed');
});

test('le succes d\'un AUTRE jeu, dans une fenetre de la page, ne confirme pas celui-ci', async () => {
  const autre = el('div', 'Jurassic World Evolution 2 recupere', { role: 'dialog' });
  const p = page({ dePage: (s, etat) => (etat.clique && s.includes('[role="dialog"]') ? autre : null) });
  const r = await jouer(p);
  assert.equal(r.sent[0].verdict, 'failed');
});

test('la carte passe a « recupere » : c\'est pris', async () => {
  const p = page({ auClic: ({ prendre }) => prendre() });
  const r = await jouer(p);
  assert.equal(r.sent[0].verdict, 'claimed');
  assert.equal(r.gm['offer:card:kiborg'].reason, 'Amazon Games');
});

test('une fenetre NOUVELLE qui nomme le jeu et dit « recupere » confirme aussi', async () => {
  const merci = el('div', 'Kiborg recupere, merci', { role: 'dialog' });
  const p = page({ dePage: (s, etat) => (etat.clique && s.includes('[role="dialog"]') ? merci : null) });
  const r = await jouer(p);
  assert.equal(r.sent[0].verdict, 'claimed');
});

test('un clic non confirme, puis la carte lue « recupere » au passage suivant : le jeu compte comme pris', async () => {
  const p = page();
  p.etat.prise = true;
  p.carte.childNodes = texte('Kiborg Recupere');
  p.carte.querySelector = ((avant) => (s) => (s.startsWith('a') ? el('a', 'Kiborg', { href: `${HOST}/claims/kiborg/dp/amzn1.pg.item.k` }) : avant(s)))(p.carte.querySelector);
  const histo = { 'offer:card:kiborg': { status: 'failed', reason: 'clic fait, achat non confirme (carte)', ts: 1, attempts: 1, title: 'Kiborg' } };
  const r = await jouer(p, { histo, lecture: true });
  assert.equal(r.sent[0].offers[0].collected, true);
  assert.equal(r.gm['offer:amzn1.pg.item.k'].status, 'claimed');
  assert.equal(r.gm['offer:amzn1.pg.item.k'].reason, 'Amazon Games');
  assert.equal(r.gm['offer:card:kiborg'], undefined, 'une seule entree pour un seul jeu');
});

test('lire la liste n\'ecrit rien pour un jeu que l\'extension n\'a jamais clique', async () => {
  const p = page({ fiche: `${HOST}/claims/kiborg/dp/amzn1.pg.item.k` });
  p.etat.prise = true;
  p.carte.childNodes = texte('Kiborg Recupere');
  const r = await jouer(p, { lecture: true });
  assert.equal(r.sent[0].offers[0].collected, true);
  assert.deepEqual(r.gm, {});
});

/* ------------------------------------------------------------ la fiche plutot que le bouton */

test('une carte a bouton qui a AUSSI une fiche passe par sa fiche', async () => {
  const url = `${HOST}/claims/kiborg/dp/amzn1.pg.item.k`;
  const { offers } = mapLunaList([{ id: 'amzn1.pg.item.k', title: 'Kiborg', url, hasButton: true, hasCta: true, collected: false }], 1);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].url, url);
  assert.equal(offers[0].sourceId, 'amzn1.pg.item.k');
  assert.notEqual(offers[0].url, CLAIMS_URL);

  const p = page({ fiche: url });
  await jouer(p);
  assert.equal(p.btn.clicks, 0, 'la liste ne clique pas ce que la fiche prendra');
});

/* ------------------------------------------------------------ le code echange clot l'offre */

const enAttente = (extra = {}) => ({
  catalogKey: 'amazon:amzn1.pg.item.c', store: 'amazon', source: 'luna', sourceId: 'amzn1.pg.item.c', storeId: 'amzn1.pg.item.c',
  title: 'Construction Simulator 3', state: STATES.QUEUED, verdict: VERDICTS.CODE_PENDING, attempts: 4, nextAttemptAt: 99, ...extra,
});
const cat = (o) => ({ [o.catalogKey]: o });

test('le code n\'est plus en attente : l\'offre est close, plus aucun essai', () => {
  const gog = JSON.stringify({ 'code:X': { status: 'redeemed', reason: 'Construction Simulator 3', ts: 1 } });
  const r = settleSpentCodes(cat(enAttente()), '[]', 1000, gog);
  const o = r.catalog['amazon:amzn1.pg.item.c'];
  assert.equal(r.settled.length, 1);
  assert.equal(o.state, STATES.RESOLVED);
  assert.equal(o.verdict, VERDICTS.REDEEMED);
  assert.equal(o.nextAttemptAt, null);
});

test('le code attend encore, par identifiant ou par titre : l\'offre reste ouverte', () => {
  for (const code of [{ code: 'X', offerId: 'amzn1.pg.item.c' }, { code: 'X', title: 'Construction Simulator 3' }]) {
    const avant = cat(enAttente());
    const r = settleSpentCodes(avant, JSON.stringify([code]), 1000);
    assert.equal(r.settled.length, 0);
    assert.equal(r.catalog, avant, 'rien a ecrire');
  }
});

test('une liste de codes illisible ne clot rien, ni un autre verdict', () => {
  assert.equal(settleSpentCodes(cat(enAttente()), '{casse', 1).settled.length, 0);
  assert.equal(settleSpentCodes(cat(enAttente()), undefined, 1).settled.length, 0, 'jamais ecrite : on ne sait pas');
  assert.equal(settleSpentCodes(cat(enAttente({ verdict: VERDICTS.CODE_MISSING })), '[]', 1).settled.length, 0);
});

test('la lecture de la liste rend l\'image de la carte : la plus grande, meme chargee en differe', async () => {
  const p = page({ nom: 'Construction Simulator 3', fiche: 'https://luna.amazon.fr/claims/construction-simulator-3-gog/dp/amzn1.pg.item.x' });
  const img = (attrs, w, h, src = '') => ({ src, currentSrc: '', offsetWidth: w, offsetHeight: h, getAttribute: (n) => attrs[n] || null });
  p.carte.querySelectorAll = (s) => (s === 'img' ? [
    img({}, 20, 20, 'https://m.media-amazon.com/images/logo.png'),
    img({ srcset: 'https://m.media-amazon.com/images/I/jeu.jpg 1x, https://m.media-amazon.com/images/I/jeu2.jpg 2x' }, 300, 170, 'data:image/gif;base64,AA'),
  ] : []);
  const r = await jouer(p, { lecture: true });
  const liste = r.sent.find((m) => m.type === 'fgc-liste');
  assert.equal(liste.offers[0].image, 'https://m.media-amazon.com/images/I/jeu.jpg');
});
