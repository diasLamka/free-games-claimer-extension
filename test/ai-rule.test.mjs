/* La regle « IA generative » (2.137.0) : ecarter les jeux dont la fiche Steam declare de l'IA generative.
 *
 * L'information n'est pas dans la reponse groupee de Steam : elle se lit sur la PAGE de la fiche (mesure du 2026-12-20, voir
 * test/fixtures/steam-ai-pages.json). Chaque test correspond a une facon de se tromper : ecarter a tort un jeu offert (une page
 * non lue, un controle d'age, un jeu qui n'existe pas), ou promettre une lecture que l'extension ne fait pas (une requete a chaque
 * passage, une regle coupee qui lit quand meme).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_FILTERS, REASONS, judge, rulesActive, ruleVerdict } from '../watch/filters.js';
import {
  AI_FRESH_MS, AI_PER_RUN, AI_RETRY_MS, aiPageUrl, needsAi, readAiDisclosure, refreshAi, storeFacts,
} from '../watch/steam-facts.js';
import { makeOffer, STORES } from '../watch/offer.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const PAGES = JSON.parse(readFileSync(join(ICI, 'fixtures', 'steam-ai-pages.json'), 'utf8'));
const T = Date.UTC(2026, 11, 20, 12, 0, 0);
const JOUR = 24 * 3600 * 1000;

const fiche = (extra = {}) => ({ at: T, percent: 90, count: 5000, desc: [], tags: [], ...extra });
const steam = (appid, titre = 'J') => ({
  ...makeOffer({
    source: 'steam', store: STORES.STEAM, storeId: String(appid), title: titre, url: `https://store.steampowered.com/app/${appid}/`,
    end: new Date(T + 3 * JOUR).toISOString(), seenAt: T - JOUR,
  }),
  catalogKey: `steam:${appid}`,
});
const page = (cle) => ({ ok: true, status: 200, url: PAGES[cle].url || aiPageUrl(PAGES[cle].appid), text: async () => PAGES[cle].html });

/* ------------------------------------------------------------ la lecture d'une page */

test('la mesure : la page de la fiche porte la declaration, et la fixture la garde', () => {
  assert.match(PAGES._mesure, /2026-12-20/);
  assert.match(PAGES.ai.html, /AI Generated Content Disclosure/);
  assert.doesNotMatch(PAGES.clean.html, /AI Generated Content Disclosure/);
});

test('readAiDisclosure : declaree, rien declare, ou page non lue', () => {
  assert.equal(readAiDisclosure(PAGES.ai.html, aiPageUrl('1808500')), true);
  assert.equal(readAiDisclosure(PAGES.clean.html, aiPageUrl('1145360')), false);
});

test('le bloc « contenu mature » n\'est pas une declaration d\'IA : le meme bloc, un autre titre', () => {
  assert.match(PAGES.mature.html, /game_area_content_descriptors/);
  assert.equal(readAiDisclosure(PAGES.mature.html, aiPageUrl('1091500')), false);
});

test('un controle d\'age, un jeu inconnu, une page vide : page non lue, donc null -- jamais false', () => {
  assert.equal(readAiDisclosure(PAGES.agecheck.html, PAGES.agecheck.url), null);
  assert.equal(readAiDisclosure(PAGES.storefront.html, PAGES.storefront.url), null);
  assert.equal(readAiDisclosure('', ''), null);
  assert.equal(readAiDisclosure(null, ''), null);
  assert.equal(readAiDisclosure(undefined), null);
});

test('un controle d\'age qui porterait le titre ne declare rien : l\'adresse finale suffit a ne pas lire', () => {
  assert.equal(readAiDisclosure(PAGES.ai.html, 'https://store.steampowered.com/agecheck/app/1808500/'), null);
});

test('l\'adresse lue : la page du jeu, en anglais, sans rien d\'autre', () => {
  assert.equal(aiPageUrl('1808500'), 'https://store.steampowered.com/app/1808500/?l=english');
  assert.equal(aiPageUrl('1/../x'), 'https://store.steampowered.com/app/1%2F..%2Fx/?l=english', 'un appid ne sort pas du chemin');
});

/* ------------------------------------------------------------------ la regle */

test('la regle est coupee par defaut, et allumee elle seule rend des fiches necessaires', () => {
  assert.equal(DEFAULT_FILTERS.skipAi, false);
  assert.equal(rulesActive(DEFAULT_FILTERS), false);
  assert.equal(rulesActive({ skipAi: true }), true);
  assert.equal(rulesActive({ skipAi: 'oui' }), false, 'seule la valeur true allume la regle');
});

test('ruleVerdict : seule une declaration lue (true) ecarte ; false, null et l\'absence laissent passer', () => {
  const f = { skipAi: true };
  assert.equal(ruleVerdict(fiche({ ai: true, aiAt: T }), f), REASONS.AI_DECLARED);
  assert.equal(ruleVerdict(fiche({ ai: false, aiAt: T }), f), null);
  assert.equal(ruleVerdict(fiche({ ai: null, aiAt: T }), f), null, 'page non lue : ne pas savoir n\'ecarte personne');
  assert.equal(ruleVerdict(fiche(), f), null, 'pas encore lue');
  assert.equal(ruleVerdict(null, f), null);
  assert.equal(ruleVerdict({ none: true, at: T }, f), null);
});

test('ruleVerdict : regle coupee, une declaration ne change rien', () => {
  assert.equal(ruleVerdict(fiche({ ai: true, aiAt: T }), { skipAi: false }), null);
  assert.equal(ruleVerdict(fiche({ ai: true, aiAt: T }), {}), null);
});

test('ruleVerdict : le contenu adulte passe avant l\'IA, qui passe avant les etiquettes et la note', () => {
  const f = { skipAdult: true, skipAi: true, skipTags: [493], minScore: 90 };
  const tout = fiche({ percent: 10, desc: [4], tags: [493], ai: true, aiAt: T });
  assert.equal(ruleVerdict(tout, f), REASONS.ADULT);
  assert.equal(ruleVerdict({ ...tout, desc: [] }, f), REASONS.AI_DECLARED);
  assert.equal(ruleVerdict({ ...tout, desc: [], ai: false }, f), REASONS.TAG_SKIPPED);
});

test('judge : l\'ecart « IA » est une preference (soft), qu\'un clic sur « Recuperer quand meme » passe', () => {
  const o = makeOffer({
    source: 'epic-api', store: STORES.EPIC, storeId: 'arc-raiders', title: 'ARC Raiders', url: 'https://store.epicgames.com/p/arc-raiders',
    end: new Date(T + 3 * JOUR).toISOString(), seenAt: T - JOUR,
  });
  const f = { skipAi: true };
  const facts = () => fiche({ ai: true, aiAt: T });
  const OPTS = { supportedStores: [STORES.EPIC, STORES.GOG] };
  assert.deepEqual(judge(o, f, { ...OPTS, facts }), { claimable: false, reason: REASONS.AI_DECLARED, soft: true });
  assert.equal(judge(o, f, { ...OPTS, facts, ignoreRules: true }).claimable, true);
  assert.equal(judge(o, { skipAi: false }, { ...OPTS, facts }).claimable, true);
});

/* --------------------------------------------------------------- quand lire une page */

test('needsAi : une fiche existante sans lecture, ou dont la lecture a vieilli', () => {
  assert.equal(needsAi({ 1: fiche() }, '1', T), true, 'jamais lue');
  assert.equal(needsAi({ 1: fiche({ ai: false, aiAt: T - 29 * JOUR }) }, '1', T), false);
  assert.equal(needsAi({ 1: fiche({ ai: false, aiAt: T - 31 * JOUR }) }, '1', T), true);
  assert.equal(needsAi({ 1: fiche({ ai: true, aiAt: T - 10 * JOUR }) }, '1', T), false);
  assert.equal(AI_FRESH_MS, 30 * JOUR);
});

test('needsAi : une page non lue se redemande dans trois jours, pas a chaque passage', () => {
  assert.equal(needsAi({ 1: fiche({ ai: null, aiAt: T - 2 * JOUR }) }, '1', T), false);
  assert.equal(needsAi({ 1: fiche({ ai: null, aiAt: T - 4 * JOUR }) }, '1', T), true);
  assert.equal(AI_RETRY_MS, 3 * JOUR);
});

test('needsAi : sans fiche, ou avec un jeu que Steam ne connait pas, aucune page n\'est lue', () => {
  assert.equal(needsAi({}, '1', T), false);
  assert.equal(needsAi(null, '1', T), false);
  assert.equal(needsAi({ 1: { none: true, at: T } }, '1', T), false);
});

/* ------------------------------------------------------------------ refreshAi */

const sansPause = async () => {};

test('refreshAi lit la page de chaque jeu et range la declaration sur sa fiche', async () => {
  const urls = [];
  const pages = { 1808500: 'ai', 1145360: 'clean' };
  const fetchImpl = async (u) => { urls.push(u); return page(pages[/app\/(\d+)\//.exec(u)[1]]); };
  const facts = { 1808500: fiche({ percent: 80 }), 1145360: fiche({ percent: 97 }) };
  const r = await refreshAi(facts, [steam(1808500, 'ARC Raiders'), steam(1145360, 'Hades')], {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.deepEqual(urls, [aiPageUrl('1808500'), aiPageUrl('1145360')]);
  assert.equal(r.facts['1808500'].ai, true);
  assert.equal(r.facts['1808500'].aiAt, T);
  assert.equal(r.facts['1808500'].percent, 80, 'la note et le reste de la fiche ne bougent pas');
  assert.equal(r.facts['1145360'].ai, false);
  assert.deepEqual([r.asked, r.got, r.changed], [2, 2, true]);
  assert.equal(facts['1808500'].ai, undefined, 'le registre recu n\'est pas modifie');
});

test('refreshAi : la lecture se fait sans cookie, une page apres l\'autre, avec une pause', async () => {
  const appels = [];
  const pauses = [];
  const fetchImpl = async (u, opts) => { appels.push(opts); return page('clean'); };
  const facts = { 1: fiche(), 2: fiche(), 3: fiche() };
  await refreshAi(facts, [steam(1), steam(2), steam(3)], {}, { fetch: fetchImpl, now: T, sleep: async (ms) => { pauses.push(ms); }, pauseMs: 123 });
  assert.equal(appels.length, 3);
  assert.ok(appels.every((o) => o.credentials === 'omit'), 'jamais les cookies de Steam de l\'utilisateur');
  assert.deepEqual(pauses, [123, 123], 'une pause entre deux pages, pas avant la premiere');
});

test('refreshAi : une page non lue (age, jeu inconnu) range « null » et ne declare rien', async () => {
  const pages = { 1: 'agecheck', 2: 'storefront' };
  const fetchImpl = async (u) => page(pages[/app\/(\d+)\//.exec(u)[1]]);
  const r = await refreshAi({ 1: fiche(), 2: fiche() }, [steam(1), steam(2)], {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(r.facts['1'].ai, null);
  assert.equal(r.facts['2'].ai, null);
  assert.equal(r.got, 0, 'rien de lu');
  assert.equal(r.changed, true, 'mais la tentative est rangee : on ne reessaie qu\'au bout de trois jours');
  assert.equal(ruleVerdict(r.facts['1'], { skipAi: true }), null);
  assert.equal(needsAi(r.facts, '1', T + JOUR), false);
  assert.equal(needsAi(r.facts, '1', T + 4 * JOUR), true);
});

test('refreshAi : un refus ordinaire (404) vaut « page non lue »', async () => {
  const r = await refreshAi({ 1: fiche() }, [steam(1)], {}, { fetch: async () => ({ ok: false, status: 404 }), now: T, sleep: sansPause });
  assert.equal(r.facts['1'].ai, null);
  assert.equal(r.facts['1'].aiAt, T);
});

test('refreshAi : Steam essouffle (429, 5xx) ou pas de reseau : on arrete sans rien ecrire', async () => {
  const facts = { 1: fiche(), 2: fiche() };
  for (const fetchImpl of [
    async () => ({ ok: false, status: 429 }),
    async () => ({ ok: false, status: 503 }),
    async () => { throw new Error('reseau'); },
    async () => null,
  ]) {
    let n = 0;
    const r = await refreshAi(facts, [steam(1), steam(2)], {}, { fetch: async (...a) => { n += 1; return fetchImpl(...a); }, now: T, sleep: sansPause });
    assert.equal(n, 1, 'on n\'insiste pas sur la deuxieme page');
    assert.equal(r.changed, false);
    assert.equal(r.facts['1'].aiAt, undefined);
    assert.equal(r.facts['2'].aiAt, undefined);
  }
});

test('refreshAi : une panne apres des pages lues garde ce qui a ete lu', async () => {
  let n = 0;
  const fetchImpl = async () => { n += 1; if (n === 2) throw new Error('reseau'); return page('ai'); };
  const r = await refreshAi({ 1: fiche(), 2: fiche(), 3: fiche() }, [steam(1), steam(2), steam(3)], {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(r.facts['1'].ai, true);
  assert.equal(r.facts['2'].ai, undefined);
  assert.equal(r.facts['3'].ai, undefined);
  assert.equal(r.changed, true);
});

test('refreshAi : dix pages au plus par passage, les suivantes au passage d\'apres', async () => {
  assert.equal(AI_PER_RUN, 10);
  let n = 0;
  const fetchImpl = async () => { n += 1; return page('clean'); };
  const ids = Array.from({ length: 25 }, (_, i) => 5000 + i);
  const facts = Object.fromEntries(ids.map((id) => [id, fiche()]));
  const offres = ids.map((id) => steam(id));
  const r1 = await refreshAi(facts, offres, {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(n, AI_PER_RUN);
  assert.equal(r1.asked, AI_PER_RUN);
  const r2 = await refreshAi(r1.facts, offres, {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(r2.asked, AI_PER_RUN, 'celles deja lues ne reviennent pas');
  const r3 = await refreshAi(r2.facts, offres, {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(r3.asked, 5);
  const r4 = await refreshAi(r3.facts, offres, {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(r4.asked, 0, 'tout est lu : plus aucune requete');
  assert.equal(r4.changed, false);
});

test('refreshAi : un jeu sans fiche, sans appid ou « inconnu » n\'envoie aucune requete', async () => {
  let n = 0;
  const fetchImpl = async () => { n += 1; return page('ai'); };
  const sansAppid = makeOffer({ source: 'epic-api', store: STORES.EPIC, storeId: 'x', title: 'Sans appid', url: 'https://store.epicgames.com/p/x' });
  const r = await refreshAi({ 7: { none: true, at: T } }, [sansAppid, steam(7), steam(8)], {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(n, 0);
  assert.equal(r.asked, 0);
  assert.equal(r.changed, false);
});

test('refreshAi : le meme jeu offert deux fois n\'est lu qu\'une fois', async () => {
  let n = 0;
  const fetchImpl = async () => { n += 1; return page('ai'); };
  await refreshAi({ 1808500: fiche() }, [steam(1808500, 'ARC Raiders'), steam(1808500, 'ARC Raiders (bis)')], {}, { fetch: fetchImpl, now: T, sleep: sansPause });
  assert.equal(n, 1);
});

/* -------------------------------------------- la declaration survit a la relecture */

test('relire la fiche d\'un jeu (note, etiquettes) ne perd pas ce que sa page a dit de l\'IA', () => {
  const avant = { 1: fiche({ at: T - 15 * JOUR, ai: true, aiAt: T - 5 * JOUR }) };
  const apres = storeFacts(avant, [['1', fiche({ at: T, percent: 60 })]]);
  assert.equal(apres['1'].percent, 60, 'la nouvelle note est rangee');
  assert.equal(apres['1'].ai, true);
  assert.equal(apres['1'].aiAt, T - 5 * JOUR);
});

test('relire une fiche jamais lue sur la page ne rajoute rien, et un jeu devenu « inconnu » perd sa declaration', () => {
  const sans = storeFacts({ 1: fiche({ at: T - 15 * JOUR }) }, [['1', fiche({ at: T })]]);
  assert.equal('ai' in sans['1'], false);
  assert.equal('aiAt' in sans['1'], false);
  const inconnu = storeFacts({ 1: fiche({ ai: true, aiAt: T - JOUR }) }, [['1', { none: true, at: T }]]);
  assert.deepEqual(inconnu['1'], { none: true, at: T });
});
