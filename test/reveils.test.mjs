/* Le jeudi a l'heure : quand la veille se reveille, sur plusieurs jours simules, sans reseau. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fakeChrome } from './fake-chrome.mjs';
import { runCycle, KEYS, wakeInstant } from '../watch/cycle.js';
import { SOURCES, CLAIMABLE_STORES } from '../watch/sources/index.js';

const MIN = 60000;
const H = 60 * MIN;
const JOUR = 24 * H;
const WEEK = 7 * JOUR;
// Un jeudi a 16:00Z.
const JEUDI = Date.parse('2027-01-07T16:00:00Z');
const iso = (t) => new Date(t).toISOString();

/* Le flux d'Epic : un jeu par semaine. La fenetre suivante n'est annoncee qu'a partir de `publie` avant son ouverture. */
function epic(now, publie) {
  const n = Math.floor((now - JEUDI) / WEEK);
  const jeu = (k, champ) => ({
    title: `Jeu ${k}`, offerType: 'BASE_GAME', productSlug: `jeu-${k + 100}`, keyImages: [],
    price: { totalPrice: { originalPrice: 1999, discountPrice: champ === 'promotionalOffers' ? 0 : 1999 } },
    promotions: {
      promotionalOffers: [], upcomingPromotionalOffers: [],
      [champ]: [{ promotionalOffers: [{
        startDate: iso(JEUDI + k * WEEK), endDate: iso(JEUDI + (k + 1) * WEEK),
        discountSetting: { discountType: 'PERCENTAGE', discountPercentage: 0 },
      }] }],
    },
  });
  const elements = [jeu(n, 'promotionalOffers')];
  if (JEUDI + (n + 1) * WEEK - now <= publie) elements.push(jeu(n + 1, 'upcomingPromotionalOffers'));
  return { data: { Catalog: { searchStore: { elements } } } };
}

const agregateur = (now) => ['Epic Games Store', 'GOG', 'Steam'].flatMap((p, i) => [0, 1].map((k) => ({
  id: 10 * i + k + 1, title: `Offre ${p} ${k} Giveaway`, type: 'Game', platforms: `PC, ${p}`, status: 'Active',
  end_date: iso(now + (2 + k) * JOUR).replace('T', ' ').slice(0, 19), worth: '$9.99',
  open_giveaway_url: `https://www.gamerpower.com/open/${10 * i + k}`,
  giveaway_url: `https://www.gamerpower.com/open/${10 * i + k}`,
})));

async function simuler({ de, jours, reglages = {}, publie = 8 * H, verdict = 'failed' }) {
  const faux = fakeChrome({ now: de });
  await faux.chrome.storage.local.set({
    [KEYS.SETTINGS]: { activeSources: ['epic-api', 'gamerpower', 'gog', 'steam'], watchedStores: ['epic', 'gog', 'steam'], autonomousClaim: true, ...reglages },
  });
  let now = de;
  const lecturesEpic = [];
  const fetch = async (u) => {
    const url = String(u);
    if (url.includes('freeGamesPromotions')) { lecturesEpic.push(now); return new Response(JSON.stringify(epic(now, publie))); }
    if (url.includes('gamerpower.com/api')) return new Response(JSON.stringify(agregateur(de)));
    if (url.includes('gog.com')) return new Response('{"products":[],"page":1,"totalPages":1,"totalResult":"0"}');
    return new Response('', { status: 404 });
  };
  const cycles = [];
  const reel = Date.now;
  try {
    while (now < de + jours * JOUR && cycles.length < 1000) {
      Date.now = () => now;
      const r = await runCycle({
        chrome: faux.chrome, now, sources: SOURCES, fetch, claimableStores: CLAIMABLE_STORES, record: () => {},
        claim: async (o) => ({ verdict, details: 'test', store: o.store }),
      });
      const catalogue = (await faux.chrome.storage.local.get(KEYS.OFFERS))[KEYS.OFFERS] || {};
      cycles.push({ now, wake: r.nextWake, catalogue });
      now += r.nextWake ? Math.max(MIN, r.nextWake - now) : MIN;
    }
  } finally { Date.now = reel; }
  return { cycles, lecturesEpic };
}

test('la fenetre annoncee par la lecture en cours compte : Epic est lu a son ouverture', async () => {
  // Trois jours avant : la fenetre du jeudi parait huit heures avant de s'ouvrir.
  const { lecturesEpic } = await simuler({ de: JEUDI - 3 * JOUR - 7 * H, jours: 4 });
  const apres = lecturesEpic.find((t) => t >= JEUDI);
  assert.ok(apres < JEUDI + 10 * MIN, `lu a ${iso(apres)}`);
});

test('l\'essai promis est tenu', async () => {
  const { cycles } = await simuler({ de: JEUDI - 2 * JOUR, jours: 2 });
  let vus = 0;
  for (const c of cycles) {
    for (const o of Object.values(c.catalogue)) {
      if (o.store !== 'epic' && o.store !== 'gog') continue;
      if (!(o.nextAttemptAt > c.now) || o.state !== 'queued' || o.nextAttemptAt >= o.end) continue;
      vus++;
      assert.ok(c.wake && c.wake <= o.nextAttemptAt + 5 * MIN,
        `${iso(c.now)} : promis ${iso(o.nextAttemptAt)}, reveil ${c.wake ? iso(c.wake) : 'aucun'}`);
    }
  }
  assert.ok(vus > 0, 'aucune promesse observee');
});

for (const steamAutoClaim of [false, true]) {
  test(`jamais plus de 30 cycles par jour (Steam auto ${steamAutoClaim})`, async () => {
    for (const verdict of ['failed', 'claimed']) {
      const { cycles } = await simuler({ de: JEUDI - 3 * JOUR, jours: 9, reglages: { steamAutoClaim }, verdict });
      const parJour = {};
      for (const c of cycles) parJour[iso(c.now).slice(0, 10)] = (parJour[iso(c.now).slice(0, 10)] || 0) + 1;
      assert.ok(Math.max(...Object.values(parJour)) <= 30, `${verdict} : ${JSON.stringify(parJour)}`);
    }
  });
}

test('pas de reveil pour une offre que le cycle ne prendrait pas', () => {
  const now = JEUDI;
  const offre = (plus) => ({ 'gog:x': { catalogKey: 'gog:x', store: 'gog', title: 'X', url: 'https://www.gog.com/en/game/x', state: 'queued', attempts: 1, verdict: 'failed', end: now + JOUR, nextAttemptAt: now + H, ...plus } });
  const reveil = (plus, contexte = {}) => wakeInstant({
    instants: [], now, catalog: offre(plus), filters: {}, claimableStores: ['gog'], watchedStores: ['gog'], ...contexte,
  });
  assert.equal(reveil({}), now + H);
  assert.equal(reveil({ verdict: 'needs_link', nextAttemptAt: null, linkRetryAt: now + 2 * H }), now + 2 * H);
  for (const [plus, contexte] of [
    [{ verdict: 'needs_teaching' }], [{ verdict: 'code_pending_gog' }], [{ state: 'resolved' }], [{ attempts: 5 }],
    [{ end: now + 30 * MIN }], [{ alreadyOwned: true }], [{}, { claimableStores: [] }], [{}, { watchedStores: ['epic'] }],
    [{}, { autonomous: false }], [{}, { owned: new Set(['gog|x']) }],
  ]) assert.equal(reveil(plus, contexte), null, JSON.stringify([plus, contexte]));
});

test('les reveils a moins de cinq minutes sont regroupes, sans retarder une ouverture', () => {
  const now = JEUDI;
  const base = { now, catalog: {}, filters: {}, claimableStores: [], watchedStores: [] };
  assert.equal(wakeInstant({ ...base, instants: [now + H, now + H + 4 * MIN, now + 2 * H] }), now + H + 4 * MIN);
  assert.equal(wakeInstant({ ...base, instants: [now + H, now + H + 4 * MIN], openings: [now + H + 2 * MIN] }), now + H + 2 * MIN);
});

test('une journee chargee s\'espace et ne depasse pas trente cycles, l\'ouverture reste a l\'heure', () => {
  const now = Date.parse('2027-01-07T08:00:00Z');
  const demain = Date.parse('2027-01-08T00:00:00Z');
  const base = { now, catalog: {}, filters: {}, claimableStores: [], watchedStores: [], instants: [now + 7 * MIN] };
  assert.equal(wakeInstant({ ...base, spent: 10 }), now + 7 * MIN);
  assert.equal(wakeInstant({ ...base, spent: 24 }), now + 4 * H, 'les quatre cycles restants se partagent la journee');
  assert.equal(wakeInstant({ ...base, spent: 28 }), demain);
  assert.equal(wakeInstant({ ...base, spent: 28, openings: [now + 8 * H] }), now + 8 * H);
  // Une journee simulee reste sous le plafond meme si le plan redemande sans cesse.
  let t = Date.parse('2027-01-07T00:00:00Z'), n = 0;
  while (t < demain) { n++; t = wakeInstant({ ...base, now: t, instants: [t + 7 * MIN], spent: n }); }
  assert.ok(n <= 30, String(n));
});
