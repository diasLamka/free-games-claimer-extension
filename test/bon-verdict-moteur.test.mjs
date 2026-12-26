/* Le moteur pilote : le verdict du bon jeu, le lot Luna, le quota, le code attendu. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';

const HK = 'FGC_history_Amazon Luna';
const rapide = (fn, ms) => setTimeout(fn, ms >= 10000 ? 60 : 1);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, text, attrs = {}, kids = {}) {
  const e = {
    nodeType: 1, tagName: tag.toUpperCase(), textContent: text, innerText: text, className: '', id: '', disabled: false, style: {},
    offsetWidth: 200, offsetHeight: 50, href: attrs.href, clicks: 0, childNodes: [{ nodeType: 3, textContent: text, nodeValue: text }], children: [],
    parentElement: null, getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 50 }),
    getAttribute: (n) => (n in attrs ? attrs[n] : null), hasAttribute: (n) => n in attrs, setAttribute() {}, removeAttribute() {},
    closest: () => null, contains: () => true, matches: () => false, scrollIntoView() {}, focus() {}, blur() {},
    addEventListener() {}, removeEventListener() {},
    dispatchEvent(ev) { if (ev && ev.type === 'click') { e.clicks++; if (e.onclick) e.onclick(); } return true; },
    click() { e.clicks++; if (e.onclick) e.onclick(); },
    querySelector: (s) => { for (const k of Object.keys(kids)) if (s.includes(k)) return kids[k]; return null; },
    querySelectorAll: (s) => { const r = []; for (const k of Object.keys(kids)) if (s.includes(k)) r.push(...[].concat(kids[k])); return r; },
  };
  return e;
}

/** Joue un ordre pilote sur une page factice, l'horloge avancant d'une demi-seconde par pas. */
async function piloter({ hostname = 'luna.amazon.fr', pathname, histo, install, force = false, orderId, pas = 120, pendant }) {
  const { fgc, gmStore, sandbox } = loadEngine({ hostname, pathname, setTimeout: rapide });
  if (histo) gmStore.set(HK, JSON.stringify(histo));
  const sent = [];
  sandbox.chrome = { runtime: { sendMessage: (m) => sent.push(m) } };
  const timers = new Map();
  let n = 0;
  sandbox.setInterval = (fn) => { timers.set(++n, fn); return n; };
  sandbox.clearInterval = (i) => timers.delete(i);
  let t = 1_800_000_000_000;
  sandbox.Date = class extends Date { static now() { t += 40; return t; } };
  if (install) install(sandbox, fgc);
  fgc.runClaimOrder(240000, force, false, orderId);
  for (let i = 0; i < pas && !sent.length; i++) {
    await attendre(10);
    t += 500;
    if (pendant) pendant(i, fgc);
    for (const f of [...timers.values()]) f();
  }
  return { sent, fgc, gm: JSON.parse(gmStore.get(HK) || '{}') };
}

test('le succes d\'un AUTRE jeu n\'est pas attribue a l\'offre en cours ; l\'ordre revient dans le verdict', async () => {
  const { sent } = await piloter({
    hostname: 'store.epicgames.com', pathname: '/fr/p/jeu-lent', orderId: 'k7', pas: 40,
    pendant: (i, fgc) => { if (i === 1) fgc.saveHistoryEntry('Epic Games', 'slug:un-autre-jeu', 'claimed', 'CLAIMED', 'Autre'); },
    install: (sb) => { sb.setTimeout = () => 0; },
  });
  assert.ok(!sent.some((m) => m.verdict === 'claimed'), JSON.stringify(sent));

  const moi = await piloter({
    hostname: 'store.epicgames.com', pathname: '/fr/p/jeu-lent', orderId: 'k8', pas: 40,
    pendant: (i, fgc) => { if (i === 1) fgc.saveHistoryEntry('Epic Games', 'slug:jeu-lent', 'claimed', 'CLAIMED', 'Lent'); },
  });
  assert.equal(moi.sent[0].verdict, 'claimed');
  assert.equal(moi.sent[0].orderId, 'k8');
});

const ID = 'amzn1.pg.item.aaaa';
const FICHE = `/claims/un-jeu-gog/dp/${ID}`;
function fiche({ apres } = {}) {
  const cta = el('button', 'Obtenir le jeu', { 'data-a-target': 'buy-box_call-to-action' });
  const box = el('div', 'Un Jeu Obtenir le jeu', {}, { 'buy-box_call-to-action': cta, button: cta });
  const install = (sb) => {
    sb.document.title = 'Un Jeu';
    sb.document.body.contains = () => true;
    sb.document.querySelector = (s) => {
      if (s === '[data-a-target="buy-box"]') return box;
      if (apres && cta.clicks) { const r = apres(s); if (r) return r; }
      return s.includes('h1') ? el('h1', 'Un Jeu') : null;
    };
    sb.document.querySelectorAll = (s) => (s.includes('button') ? [cta] : []);
  };
  return { cta, box, install };
}
const deuxEchecs = { [`offer:${ID}`]: { status: 'failed', reason: 'x', ts: 1, attempts: 2 } };

test('Luna pilote : deux echecs notes, le troisieme ordre fait UN clic', async () => {
  for (const [histo, force] of [
    [deuxEchecs, false],
    [deuxEchecs, true],
    [{ [`offer:${ID}`]: { status: 'needs_link', reason: 'GOG', ts: 1_800_000_000_000 - 3600e3 } }, false],
  ]) {
    const p = fiche();
    await piloter({ pathname: FICHE, histo, force, install: p.install });
    assert.equal(p.cta.clicks, 1, JSON.stringify([histo, force]));
  }
});

test('Luna hors pilotage : le quota de deux echecs tient toujours', () => {
  const { fgc, gmStore } = loadEngine({ hostname: 'luna.amazon.fr', pathname: FICHE });
  gmStore.set(HK, JSON.stringify(deuxEchecs));
  assert.equal(fgc.lunaOfferDone(ID), true);
});

test('Luna : needs_link remonte avec son motif', async () => {
  const lien = el('button', 'Associer un compte', { 'data-a-target': 'LinkAccountButton' });
  const p = fiche({ apres: (s) => (s.includes('LinkAccountButton') ? lien : null) });
  const r = await piloter({ pathname: FICHE, install: p.install, pas: 300 });
  assert.equal(r.sent[0].verdict, 'needs_link');
  assert.match(r.sent[0].reasonText, /liaison du compte/);
});

test('Luna, magasin a code : succes sans code, jamais « pris » ; la visite suivante relit sans cliquer', async () => {
  const merci = el('div', 'Merci', { class: 'thank-you-title' });
  const p = fiche({ apres: (s) => (s.includes('thank-you-title') ? merci : null) });
  const r = await piloter({ pathname: FICHE, install: p.install, pas: 300 });
  assert.equal(r.sent[0].verdict, 'code_missing');
  assert.equal(r.sent[0].reasonText, 'code non affiche');
  assert.equal(r.gm[`offer:${ID}`].status, 'code_missing');

  const q = fiche();
  q.box.textContent = 'Un Jeu Recupere';
  q.box.childNodes = [{ nodeType: 3, nodeValue: 'Recupere', textContent: 'Recupere' }];
  const vieux = { [`offer:${ID}`]: { ...r.gm[`offer:${ID}`], ts: 1 } };
  const r2 = await piloter({ pathname: FICHE, histo: vieux, force: true, install: q.install, pas: 300 });
  assert.equal(q.cta.clicks, 0);
  assert.equal(r2.sent[0].verdict, 'code_missing', JSON.stringify(r2.sent));
});

function liste({ echec = false } = {}) {
  const cartes = [];
  const boutons = [];
  const carte = (nom, prise) => {
    const titre = el('h3', nom);
    const c = el('div', `${nom} ${prise ? 'Recupere' : 'Recuperer le jeu'}`);
    const btn = prise ? null : el('button', 'Recuperer le jeu', { 'data-a-target': 'FGWPOffer' });
    const lien = prise ? el('a', nom, { href: `https://luna.amazon.fr/claims/${nom}/dp/amzn1.pg.item.${nom}` }) : null;
    if (btn) {
      boutons.push(btn);
      btn.onclick = () => {
        if (echec && nom === 'direct2') return;
        c.childNodes = [{ nodeType: 3, nodeValue: 'Recupere', textContent: 'Recupere' }];
      };
    }
    c.querySelector = (s) => {
      if (s.includes('LunaOffer')) return null;
      if (s.startsWith('a')) return lien;
      if (s.startsWith('button[')) return btn;
      if (s === '[data-a-target="FGWPOffer"]') return btn;
      return s.includes('h1') ? titre : null;
    };
    cartes.push(c);
  };
  carte('dejapris1', true);
  carte('dejapris2', true);
  carte('direct1', false);
  carte('direct2', false);
  const root = el('div', '', {}, { 'item-card': cartes });
  const install = (sb) => {
    sb.document.title = 'Luna';
    sb.document.body.contains = () => true;
    sb.document.querySelector = (s) => (s.includes('offer-list-IN_GAME') ? null : s.includes('offer-list') ? root : null);
    sb.document.querySelectorAll = () => [];
  };
  return { boutons, install };
}

test('Luna liste : le verdict attend toutes les cartes a prendre', async () => {
  const l = liste();
  const r = await piloter({ pathname: '/claims/home', install: l.install, pas: 500 });
  assert.deepEqual(l.boutons.map((b) => b.clicks), [1, 1]);
  assert.equal(r.sent[0].verdict, 'claimed');
  assert.equal(r.sent[0].reasonText, 'Amazon Games');
});

test('Luna liste : une carte en echec, le lot n\'est pas « pris »', async () => {
  const l = liste({ echec: true });
  const r = await piloter({ pathname: '/claims/home', install: l.install, pas: 500 });
  assert.deepEqual(l.boutons.map((b) => b.clicks), [1, 1]);
  assert.equal(r.sent[0].verdict, 'failed');
});
