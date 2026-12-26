/* Un motif a chaque echec : moteur pilote et annonce arrivee trop tot. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';
import { awaitVerdict, reportVerdict, expectClosure, armResend, orderLost, RESEND_WINDOW_MS } from '../watch/claim.js';
import { classify, KINDS } from '../watch/canary.js';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// Les attentes du moteur comprimees : une minute en quelques dizaines de millisecondes.
const vite = (fn, ms) => setTimeout(fn, Math.min(40, Math.ceil((ms || 0) / 200)));

function el(text, attrs = {}) {
  const e = {
    textContent: text, innerText: text, tagName: 'BUTTON', id: '', className: '', disabled: false, style: {},
    offsetWidth: 200, offsetHeight: 50, clicks: 0, childNodes: [{ nodeType: 3, textContent: text, nodeValue: text }], children: [],
    parentElement: null, getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 50 }),
    getAttribute: (n) => (n in attrs ? attrs[n] : null), closest: () => null, contains: () => true, matches: () => false,
    scrollIntoView() {}, focus() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    dispatchEvent(ev) { if (ev && ev.type === 'click') e.clicks++; return true; }, click() { e.clicks++; },
  };
  return e;
}

function moteur({ hostname, pathname, install }) {
  const ctx = loadEngine({ hostname, pathname, setTimeout: vite });
  const sent = [];
  ctx.sandbox.chrome = { runtime: { sendMessage: (m) => sent.push(m) } };
  const timers = new Map();
  let n = 0;
  ctx.sandbox.setInterval = (fn) => { timers.set(++n, fn); return n; };
  ctx.sandbox.clearInterval = (i) => timers.delete(i);
  let t = 1_800_000_000_000;
  ctx.sandbox.Date = class extends Date { static now() { t += 40; return t; } };
  if (install) install(ctx.sandbox);
  const jouer = async (pas = 400) => {
    for (let i = 0; i < pas && !sent.length; i++) {
      await attendre(5);
      t += 500;
      for (const f of [...timers.values()]) f();
    }
    return sent[0];
  };
  return { ...ctx, sent, jouer };
}

const boutons = (liste) => (sb) => {
  sb.document.querySelectorAll = (s) => (s.includes('button') ? liste : []);
};

test('Epic : bouton reconnu et clique, achat non confirme -> failed avec motif, sans « montrez-moi »', async () => {
  const cta = el('Get', { 'data-testid': 'purchase-cta-button' });
  const m = moteur({
    hostname: 'store.epicgames.com', pathname: '/fr/p/jeu-muet',
    install: (sb) => {
      sb.GM_xmlhttpRequest = (o) => o.onerror({});
      sb.document.body.contains = () => true;
      sb.document.querySelector = (s) => (s === 'main' || s.includes('purchase-cta') ? cta : null);
      sb.document.querySelectorAll = (s) => (s.includes('button') || s.includes('purchase-cta') ? [cta] : []);
    },
  });
  m.fgc.runClaimOrder(1e9, false, undefined);
  const v = await m.jouer(1500);
  assert.equal(v.verdict, 'failed', JSON.stringify(v));
  assert.match(v.reasonText, /clic fait, achat non confirme/);
  assert.equal(classify(v.verdict, v.reasonText), KINDS.OTHER);
  assert.ok(cta.clicks >= 1);
});

test('GOG sans route : jamais « sans rien noter », l\'etape est dite', async () => {
  const m = moteur({ hostname: 'www.gog.com', pathname: '/en/game/x', install: boutons([el('Store'), el('News')]) });
  m.fgc.runClaimOrder(240000, false, false);
  const v = await m.jouer(2000);
  assert.equal(v.verdict, 'failed', JSON.stringify(v));
  assert.doesNotMatch(v.reasonText, /sans rien noter/);
  assert.match(v.reasonText, /^navigation/);
});

test('Luna hors parcours : le motif nomme la page', async () => {
  const m = moteur({ hostname: 'luna.amazon.fr', pathname: '/ailleurs' });
  m.fgc.runClaimOrder(240000, false, false);
  const v = await m.jouer();
  assert.equal(v.verdict, 'failed');
  assert.match(v.reasonText, /hors du parcours/);
});

test('Amazon redemande le mot de passe : needs_login avec motif', async () => {
  const champ = el('');
  const m = moteur({
    hostname: 'luna.amazon.fr', pathname: '/claims/home',
    install: (sb) => { sb.document.querySelector = (s) => (s === 'input[type="password"]' ? champ : null); },
  });
  m.fgc.runClaimOrder(240000, false, false);
  const v = await m.jouer();
  assert.equal(v.verdict, 'needs_login');
  assert.match(v.reasonText, /mot de passe/);
});

test('« S\'identifier » et les autres langues disent deconnecte ; pas un lien d\'en-tete si un compte est affiche', () => {
  for (const mot of ['S\'identifier', 'Identifiez-vous', 'Sign in', 'Anmelden', 'Iniciar sesión', 'Accedi', 'Zaloguj się', 'Войти']) {
    const { fgc, sandbox } = loadEngine({ hostname: 'luna.amazon.fr', pathname: '/claims/home' });
    boutons([el(mot)])(sandbox);
    assert.equal(fgc.isLikelyLoggedOut(), true, mot);
  }
  const { fgc, sandbox } = loadEngine({ hostname: 'luna.amazon.fr', pathname: '/claims/home' });
  const lien = el('S\'identifier');
  lien.closest = (s) => (s.includes('header') ? {} : null);
  boutons([lien])(sandbox);
  sandbox.document.querySelector = (s) => (s.includes('user-avatar') ? el('moi') : null);
  assert.equal(fgc.isLikelyLoggedOut(), false);
});

test('une connexion ou un controle qui passe seul n\'est pas conclu a la premiere lecture', async () => {
  let lectures = 0;
  const m = moteur({
    hostname: 'luna.amazon.fr', pathname: '/ailleurs',
    install: (sb) => {
      sb.document.querySelectorAll = (s) => (s.includes('script[src]') && ++lectures < 3
        ? [{ src: 'https://x/cdn-cgi/challenge-platform/h/g/orchestrate/chl' }] : []);
    },
  });
  m.fgc.runClaimOrder(240000, false, false);
  const v = await m.jouer();
  assert.notEqual(v.verdict, 'challenge', JSON.stringify(v));

  const vrai = moteur({
    hostname: 'luna.amazon.fr', pathname: '/ailleurs',
    install: (sb) => {
      sb.document.querySelectorAll = (s) => (s.includes('script[src]') ? [{ src: 'https://x/cdn-cgi/challenge-platform/h/g/orchestrate/chl' }] : []);
    },
  });
  vrai.fgc.runClaimOrder(240000, false, false);
  assert.equal((await vrai.jouer()).verdict, 'challenge');
});

test('la reprise apres changement de page garde teach: false', () => {
  const { fgc, sandbox } = loadEngine({ hostname: 'www.gog.com', pathname: '/' });
  fgc.runClaimOrder(1000, false, false, 'n1');
  fgc.navOrderSave({ platform: 'GOG', hops: 1, deadline: Date.now() + 60000 });
  const o = fgc.navOrderPending();
  assert.equal(o.teach, false);
  assert.equal(o.orderId, 'n1');
  assert.ok(sandbox);
});

test('« fgc-pret » arrive avant l\'attente : il est garde', async () => {
  assert.equal(reportVerdict(501, 'fgc-pret', { url: 'u' }), false);
  assert.deepEqual(await awaitVerdict(501, 'fgc-pret', 20), { url: 'u' });
  assert.equal(await awaitVerdict(501, 'fgc-pret', 5), null, 'une seule fois');
  reportVerdict(502, 'fgc-pret', { url: 'u' });
  expectClosure(502);
  assert.equal(await awaitVerdict(502, 'fgc-pret', 5), null, 'un onglet ferme oublie');
});

test('un jeu deja note pris le reste, meme si le module laisse aussi un motif d\'echec', async () => {
  const m = moteur({ hostname: 'store.epicgames.com', pathname: '/fr/p/not-found', install: (sb) => { sb.GM_xmlhttpRequest = (o) => o.onerror({}); } });
  // Le module note une issue (page sans jeu reconnu), l'historique dit deja pris.
  m.fgc.saveHistoryEntry('Epic Games', 'slug:not-found', 'claimed', 'CLAIMED', 'Deja pris');
  m.fgc.runClaimOrder(1e9, false, false);
  const v = await m.jouer(1500);
  assert.equal(v.verdict, 'claimed', JSON.stringify(v));
});

test('page rechargee juste apres l\'ordre : redonne deux fois au plus, a la meme fiche, dans les quinze secondes', () => {
  const t0 = 1_800_000_000_000;
  const url = 'https://store.epicgames.com/p/jeu';
  let envois = 0;
  armResend(601, url, () => { envois++; }, t0);
  const pret = (u, plus = {}) => ({ type: 'fgc-pret', url: u, ...plus });
  assert.equal(orderLost(601, pret('https://store.epicgames.com/p/autre-jeu'), t0 + 1000), false, 'la fiche d\'un autre jeu');
  assert.equal(orderLost(601, pret('https://www.gog.com/p/jeu'), t0 + 1000), false, 'un autre magasin');
  assert.equal(orderLost(601, pret(url, { resume: true }), t0 + 1000), false, 'le moteur reprend deja');
  assert.equal(orderLost(601, pret(url), t0 + RESEND_WINDOW_MS + 1), false, 'trop tard : un achat a pu etre clique');
  assert.equal(orderLost(601, pret('https://store.epicgames.com/fr/p/jeu'), t0 + 1000), true);
  assert.equal(orderLost(601, pret(url), t0 + 2000), true);
  assert.equal(orderLost(601, pret(url), t0 + 3000), false, 'deux fois au plus');
  assert.equal(envois, 2);
  assert.equal(orderLost(602, pret(url), t0), false, 'un onglet sans ordre');
});
