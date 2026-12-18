/* Les regles de gout (2.128.0) : une note minimale, le contenu adulte, des etiquettes a eviter.
 *
 * Elles decident ce que l'extension prend TOUTE SEULE sur un vrai compte : chaque test correspond a une facon de se tromper
 * qui coute un jeu offert (ecarte a tort), ou qui promet ce que la veille ne fera pas (une puce qui ment).
 *
 * La forme de la reponse de Steam est celle d'une capture du 2026-12-18 (test/fixtures/steam-getitems-rules.json) :
 * Hades 97 % sur 289 240 avis, Baldur's Gate 3 [1, 2, 5], Black Myth: Wukong [2, 5], un appid inconnu (success 15).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_FILTERS, REASONS, ADULT_DESCRIPTORS, MIN_REVIEWS, TAG_PRESETS, judge, preview, ruleVerdict, rulesActive,
} from '../watch/filters.js';
import {
  KEY_FACTS, LOT, MAX_ENTRIES, appIdOf, factsFor, factsUrl, lookup, needsFacts, readFacts, readItem, refreshFacts, storeFacts,
} from '../watch/steam-facts.js';
import { claimCandidates, claimWhatCanBe } from '../watch/cycle.js';
import { claimAllNow } from '../watch/commands.js';
import { makeOffer, STORES } from '../watch/offer.js';
import { KEYS, DEFAULT_SETTINGS } from '../watch/storage.js';
import { fakeChrome } from './fake-chrome.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const CAPTURE = JSON.parse(readFileSync(join(ICI, 'fixtures', 'steam-getitems-rules.json'), 'utf8'));
const T = Date.UTC(2026, 11, 18, 12, 0, 0);
const JOUR = 24 * 3600 * 1000;

const offre = (extra = {}) => ({
  ...makeOffer({
    source: 'epic-api', store: STORES.EPIC, storeId: 'jeu', title: 'Un jeu', url: 'https://store.epicgames.com/p/jeu',
    end: new Date(T + 3 * JOUR).toISOString(), seenAt: T - JOUR, ...extra,
  }),
  catalogKey: extra.catalogKey || `epic:${extra.storeId || 'jeu'}`,
});
const OPTS = { supportedStores: [STORES.EPIC, STORES.GOG, STORES.AMAZON] };
const fiche = (extra = {}) => ({ at: T, percent: 90, count: 5000, desc: [], tags: [], ...extra });

/* ------------------------------------------------------------ la reponse de Steam */

test('la capture de Steam se lit : note, descripteurs, etiquettes', () => {
  const lues = Object.fromEntries(readFacts(CAPTURE, T));
  assert.deepEqual(Object.keys(lues).sort(), ['1086940', '1145360', '2358720', '99999999']);
  assert.equal(lues['1145360'].percent, 97);
  assert.equal(lues['1145360'].count, 289240);
  assert.deepEqual(lues['1145360'].desc, []);
  assert.deepEqual(lues['1086940'].desc, [1, 2, 5]);
  assert.deepEqual(lues['2358720'].desc, [2, 5]);
  assert.ok(lues['1145360'].tags.length > 0 && lues['1145360'].tags.length <= 20);
  assert.ok(lues['1145360'].tags.includes(1716), 'Roguelike est une etiquette de Hades');
});

test('un appid que Steam ne connait pas devient « inconnu », pas une fiche vide', () => {
  const lues = Object.fromEntries(readFacts(CAPTURE, T));
  assert.deepEqual(lues['99999999'], { none: true, at: T });
});

test('une reponse illisible ne rend rien, jamais une erreur', () => {
  for (const mauvaise of [null, undefined, {}, { response: {} }, { response: { store_items: 'x' } }, 'texte', 7]) {
    assert.deepEqual(readFacts(mauvaise, T), []);
  }
  assert.equal(readItem(null, T), null);
  assert.equal(readItem({ id: 'abc', success: 1 }, T), null, 'un identifiant qui n\'est pas un appid');
  assert.equal(readItem({ id: 0, success: 1 }, T), null);
});

test('une note absente ou absurde reste inconnue (null), jamais zero', () => {
  const sans = readItem({ id: 5, success: 1 }, T).entry;
  assert.equal(sans.percent, null);
  assert.equal(sans.count, 0);
  const folle = readItem({ id: 5, success: 1, reviews: { summary_filtered: { review_count: 10, percent_positive: 140 } } }, T).entry;
  assert.equal(folle.percent, null);
});

test('la requete ne porte que des numeros, et au plus cinquante jeux', () => {
  const u = new URL(factsUrl(['1145360', '1086940'], 'fr'));
  const input = JSON.parse(u.searchParams.get('input_json'));
  assert.deepEqual(input.ids, [{ appid: 1145360 }, { appid: 1086940 }]);
  assert.equal(input.context.country_code, 'FR', 'un code invalide retombe sur FR, jamais sur du texte libre');
  assert.equal(input.data_request.include_reviews, true);
  assert.equal(u.hostname, 'api.steampowered.com');
  assert.equal(LOT, 50);
});

/* ------------------------------------------------------------------ les regles */

test('aucune regle n\'est active par defaut, et aucune fiche n\'est a lire', () => {
  assert.equal(rulesActive(DEFAULT_FILTERS), false);
  assert.equal(rulesActive({}), false);
  assert.equal(rulesActive(null), false);
  assert.equal(rulesActive({ minScore: 0, skipAdult: false, skipTags: [] }), false);
  assert.equal(rulesActive({ minScore: 70 }), true);
  assert.equal(rulesActive({ skipAdult: true }), true);
  assert.equal(rulesActive({ skipTags: [493] }), true);
});

test('la note minimale ecarte sous le seuil, et laisse passer au seuil', () => {
  const f = { minScore: 70 };
  assert.equal(ruleVerdict(fiche({ percent: 69 }), f), REASONS.LOW_SCORE);
  assert.equal(ruleVerdict(fiche({ percent: 70 }), f), null);
  assert.equal(ruleVerdict(fiche({ percent: 97 }), f), null);
});

test('une note sur trop peu d\'avis ne dit rien : le jeu n\'est pas ecarte', () => {
  const f = { minScore: 80 };
  assert.equal(ruleVerdict(fiche({ percent: 40, count: MIN_REVIEWS - 1 }), f), null);
  assert.equal(ruleVerdict(fiche({ percent: 40, count: MIN_REVIEWS }), f), REASONS.LOW_SCORE);
  assert.equal(ruleVerdict(fiche({ percent: null, count: 9999 }), f), null, 'pas de pourcentage : on ne devine pas');
});

test('le contenu adulte : sexe reserve aux adultes (3) et nudite frequente (4), pas le contenu mature en general', () => {
  assert.deepEqual([...ADULT_DESCRIPTORS], [3, 4]);
  const f = { skipAdult: true };
  assert.equal(ruleVerdict(fiche({ desc: [3] }), f), REASONS.ADULT);
  assert.equal(ruleVerdict(fiche({ desc: [2, 4] }), f), REASONS.ADULT);
  // Baldur's Gate 3 ([1, 2, 5]) et Wukong ([2, 5]) ne sont pas ecartes : quelques scenes, violence, contenu mature general.
  assert.equal(ruleVerdict(fiche({ desc: [1, 2, 5] }), f), null);
  assert.equal(ruleVerdict(fiche({ desc: [2, 5] }), f), null);
  assert.equal(ruleVerdict(fiche({ desc: [3] }), { skipAdult: false }), null, 'regle coupee, aucun effet');
});

test('les etiquettes a eviter : par numero, et un jeu sans elles passe', () => {
  const f = { skipTags: [493, 1667] };
  assert.equal(ruleVerdict(fiche({ tags: [122, 493] }), f), REASONS.TAG_SKIPPED);
  assert.equal(ruleVerdict(fiche({ tags: [1667] }), f), REASONS.TAG_SKIPPED);
  assert.equal(ruleVerdict(fiche({ tags: [122, 1716] }), f), null);
  assert.equal(ruleVerdict(fiche({ tags: [493] }), { skipTags: [] }), null);
  assert.equal(ruleVerdict(fiche({ tags: [493] }), { skipTags: ['493'] }), REASONS.TAG_SKIPPED, 'un numero ecrit en texte est lu');
  assert.equal(ruleVerdict(fiche({ tags: [493] }), { skipTags: ['x', null] }), null, 'une valeur qui n\'est pas un numero n\'ecarte rien');
});

test('les cases proposees portent des numeros reels et sans doublon', () => {
  const ids = TAG_PRESETS.flatMap((p) => p.ids);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((n) => Number.isInteger(n) && n > 0));
  assert.deepEqual(TAG_PRESETS.map((p) => p.key), ['earlyAccess', 'horror', 'gore', 'anime', 'visualNovel', 'idle', 'gambling']);
});

test('sans fiche, aucune regle ne joue : ne pas savoir n\'ecarte personne', () => {
  assert.equal(ruleVerdict(null, { minScore: 99, skipAdult: true, skipTags: [1] }), null);
  assert.equal(ruleVerdict({ none: true, at: T }, { minScore: 99, skipAdult: true, skipTags: [1] }), null);
  assert.equal(ruleVerdict(undefined, { skipAdult: true }), null);
});

test('le contenu adulte l\'emporte sur l\'etiquette, qui l\'emporte sur la note : le motif le plus net d\'abord', () => {
  const f = { minScore: 90, skipAdult: true, skipTags: [493] };
  const tout = fiche({ percent: 10, desc: [4], tags: [493] });
  assert.equal(ruleVerdict(tout, f), REASONS.ADULT);
  assert.equal(ruleVerdict({ ...tout, desc: [] }, f), REASONS.TAG_SKIPPED);
  assert.equal(ruleVerdict({ ...tout, desc: [], tags: [] }, f), REASONS.LOW_SCORE);
});

/* --------------------------------------------------------------------- judge */

test('judge : un ecart de gout porte « soft », les faits non', () => {
  const o = offre();
  const f = { minScore: 70 };
  const bas = judge(o, f, { ...OPTS, facts: () => fiche({ percent: 40 }) });
  assert.deepEqual(bas, { claimable: false, reason: REASONS.LOW_SCORE, soft: true });
  const fait = judge(o, { ...f, excludedTitles: ['jeu'] }, { ...OPTS, facts: () => fiche({ percent: 40 }) });
  assert.equal(fait.reason, REASONS.TITLE_EXCLUDED);
  assert.notEqual(fait.soft, true, 'un titre exclu est une decision, pas une preference a passer d\'un clic');
});

test('judge : ignoreRules passe l\'ecart de gout, et lui seul', () => {
  const o = offre();
  const f = { minScore: 70 };
  const facts = () => fiche({ percent: 40 });
  assert.equal(judge(o, f, { ...OPTS, facts, ignoreRules: true }).claimable, true);
  assert.equal(judge(o, { ...f, excludedTitles: ['jeu'] }, { ...OPTS, facts, ignoreRules: true }).claimable, false);
  assert.equal(judge(o, f, { supportedStores: [], facts, ignoreRules: true }).claimable, false, 'magasin non pris en charge : pas de bouton');
});

test('judge : sans fonction de fiches, ou regles coupees, la fonction n\'est jamais appelee', () => {
  let appels = 0;
  const facts = () => { appels += 1; return fiche({ percent: 1 }); };
  assert.equal(judge(offre(), {}, { ...OPTS, facts }).claimable, true);
  assert.equal(appels, 0, 'aucune regle active : aucune fiche demandee');
  assert.equal(judge(offre(), { minScore: 70 }, OPTS).claimable, true, 'regle active mais fiches absentes : passe');
});

test('judge : une offre d\'un autre magasin est jugee par sa fiche Steam', () => {
  const gog = offre({ source: 'gog', store: STORES.GOG, storeId: 'g1', title: 'Un jeu GOG', url: 'https://www.gog.com/game/x' });
  assert.equal(judge(gog, { skipAdult: true }, { ...OPTS, facts: () => fiche({ desc: [3] }) }).reason, REASONS.ADULT);
});

test('preview compte les ecarts de gout comme les autres', () => {
  const sortie = preview([offre(), offre({ storeId: 'b', catalogKey: 'epic:b' })], { minScore: 70 }, {
    ...OPTS, facts: (o) => (o.catalogKey === 'epic:b' ? fiche({ percent: 20 }) : fiche()),
  });
  assert.equal(sortie.claimableCount, 1);
  assert.equal(sortie.dropped, 1);
  assert.deepEqual(sortie.byReason, { [REASONS.LOW_SCORE]: 1 });
});

/* ------------------------------------------------------- l'appid et la lecture */

test('l\'appid d\'une offre : le sien, ou celui que sa note a trouve', () => {
  const steam = offre({ source: 'steam', store: STORES.STEAM, storeId: '1145360', title: 'Hades' });
  assert.equal(appIdOf(steam, {}), '1145360');
  const epic = offre({ title: 'Hades' });
  assert.equal(appIdOf(epic, {}), null, 'ni appid ni note : inconnu');
  assert.equal(appIdOf(epic, { 't:hades': { appid: '1145360', score: 9, total: 10, at: T } }), '1145360');
  assert.equal(appIdOf(epic, { 't:hades': { none: true, at: T } }), null);
});

test('factsFor et lookup rendent la fiche, jamais une fiche « inconnu »', () => {
  const steam = offre({ source: 'steam', store: STORES.STEAM, storeId: '1145360', title: 'Hades' });
  const facts = { 1145360: fiche({ percent: 97 }), 5: { none: true, at: T } };
  assert.equal(factsFor(facts, steam, {}).percent, 97);
  assert.equal(lookup(facts, {})(steam).percent, 97);
  const inconnu = offre({ source: 'steam', store: STORES.STEAM, storeId: '5', title: 'X' });
  assert.equal(factsFor(facts, inconnu, {}), null);
  assert.equal(factsFor(null, steam, null), null);
});

test('une fiche se relit toutes les deux semaines, un inconnu tous les trois jours', () => {
  assert.equal(needsFacts({}, '1', T), true);
  assert.equal(needsFacts({ 1: fiche({ at: T - 13 * JOUR }) }, '1', T), false);
  assert.equal(needsFacts({ 1: fiche({ at: T - 15 * JOUR }) }, '1', T), true);
  assert.equal(needsFacts({ 1: { none: true, at: T - 2 * JOUR } }, '1', T), false);
  assert.equal(needsFacts({ 1: { none: true, at: T - 4 * JOUR } }, '1', T), true);
});

test('le registre garde les plus recentes au-dela de la limite', () => {
  const entrees = Array.from({ length: MAX_ENTRIES + 20 }, (_, i) => [String(1000 + i), fiche({ at: T + i })]);
  const out = storeFacts({}, entrees);
  assert.equal(Object.keys(out).length, MAX_ENTRIES);
  assert.ok(out[String(1000 + MAX_ENTRIES + 19)], 'la plus recente est gardee');
  assert.equal(out['1000'], undefined, 'la plus ancienne sort');
});

/* ------------------------------------------------------------------ la lecture */

const reponse = (ok, corps) => ({ ok, json: async () => corps });
const steam = (appid, titre = 'J') => offre({ source: 'steam', store: STORES.STEAM, storeId: String(appid), title: titre, catalogKey: `steam:${appid}` });

test('refreshFacts lit les fiches manquantes en UNE requete', async () => {
  const urls = [];
  const fetchImpl = async (u) => { urls.push(u); return reponse(true, CAPTURE); };
  const r = await refreshFacts({}, [steam(1145360, 'Hades'), steam(1086940, 'BG3'), steam(99999999, 'Fantome')], {}, { fetch: fetchImpl, now: T });
  assert.equal(urls.length, 1, 'un lot, une requete');
  assert.equal(r.asked, 3);
  assert.equal(r.got, 3, 'trois fiches demandees, trois rangees -- celle de Wukong, que la capture porte aussi, n\'a pas ete demandee');
  assert.equal(r.facts['99999999'].none, true, 'un appid inconnu est range comme tel, pour ne pas etre redemande a chaque passage');
});

test('refreshFacts ne range que ce qu\'il a demande', async () => {
  const fetchImpl = async () => reponse(true, CAPTURE);
  const r = await refreshFacts({}, [steam(1145360, 'Hades')], {}, { fetch: fetchImpl, now: T });
  assert.deepEqual(Object.keys(r.facts), ['1145360'], 'une fiche qu\'on n\'a pas demandee n\'entre pas dans le registre');
  assert.equal(r.facts['1145360'].percent, 97);
  assert.equal(r.got, 1);
});

test('refreshFacts ne redemande pas une fiche fraiche, ni deux fois le meme jeu', async () => {
  let n = 0;
  const fetchImpl = async () => { n += 1; return reponse(true, CAPTURE); };
  const fraiche = { 1145360: fiche({ at: T - JOUR }) };
  const r1 = await refreshFacts(fraiche, [steam(1145360, 'Hades')], {}, { fetch: fetchImpl, now: T });
  assert.equal(n, 0);
  assert.equal(r1.asked, 0);
  const r2 = await refreshFacts({}, [steam(1145360, 'Hades'), steam(1145360, 'Hades encore')], {}, { fetch: fetchImpl, now: T });
  assert.equal(r2.asked, 1);
});

test('refreshFacts : une panne ou une reponse refusee ne change rien et ne jette pas', async () => {
  const avant = { 1145360: fiche({ at: T - 20 * JOUR, percent: 55 }) };
  for (const fetchImpl of [
    async () => { throw new Error('reseau'); },
    async () => reponse(false, {}),
    async () => ({ ok: true, json: async () => { throw new Error('pas du json'); } }),
  ]) {
    const r = await refreshFacts(avant, [steam(1145360, 'Hades')], {}, { fetch: fetchImpl, now: T });
    assert.equal(r.got, 0);
    assert.equal(r.facts['1145360'].percent, 55, 'l\'ancienne fiche est gardee');
  }
});

test('refreshFacts : cinquante jeux au plus par requete', async () => {
  const urls = [];
  const fetchImpl = async (u) => { urls.push(u); return reponse(true, { response: { store_items: [] } }); };
  const offres = Array.from({ length: 80 }, (_, i) => steam(2000 + i));
  const r = await refreshFacts({}, offres, {}, { fetch: fetchImpl, now: T });
  const input = JSON.parse(new URL(urls[0]).searchParams.get('input_json'));
  assert.equal(input.ids.length, LOT);
  assert.equal(r.asked, LOT);
});

test('refreshFacts : une offre sans appid connu n\'envoie rien', async () => {
  let n = 0;
  const r = await refreshFacts({}, [offre({ title: 'Un jeu sans appid' })], {}, { fetch: async () => { n += 1; return reponse(true, CAPTURE); }, now: T });
  assert.equal(n, 0);
  assert.equal(r.asked, 0);
});

/* ------------------------------------------------------- le cycle et les clics */

const toutes = (...offres) => Object.fromEntries(offres.map((o) => [o.catalogKey, o]));

test('claimCandidates : l\'offre ecartee par une regle sort des candidates, avec son motif', () => {
  const bonne = offre({ storeId: 'bonne', catalogKey: 'epic:bonne', title: 'Bonne' });
  const mauvaise = offre({ storeId: 'mauvaise', catalogKey: 'epic:mauvaise', title: 'Mauvaise' });
  const facts = (o) => (o.catalogKey === 'epic:mauvaise' ? fiche({ percent: 30 }) : fiche());
  const r = claimCandidates(toutes(bonne, mauvaise), { minScore: 70 }, { claimableStores: [STORES.EPIC], now: T, facts });
  assert.deepEqual(r.candidates.map((o) => o.catalogKey), ['epic:bonne']);
  assert.deepEqual(r.dropped.map((e) => [e.offer.catalogKey, e.reason]), [['epic:mauvaise', REASONS.LOW_SCORE]]);
});

async function cycle(extra = {}) {
  const faux = fakeChrome({ now: T });
  await faux.chrome.storage.local.set({ [KEYS.SETTINGS]: { ...DEFAULT_SETTINGS } });
  const vues = [];
  const bonne = offre({ storeId: 'bonne', catalogKey: 'epic:bonne', title: 'Bonne' });
  const mauvaise = offre({ storeId: 'mauvaise', catalogKey: 'epic:mauvaise', title: 'Mauvaise' });
  const r = await claimWhatCanBe({
    chrome: faux.chrome, now: T, catalog: toutes(bonne, mauvaise), filters: { minScore: 70 },
    claimableStores: [STORES.EPIC], cadence: [], maxReclamations: 5,
    claim: async (o) => { vues.push(o.catalogKey); return { verdict: 'claimed' }; },
    ...extra,
  });
  return { vues, r };
}

test('le cycle ne reclame pas ce qu\'une regle ecarte', async () => {
  const { vues } = await cycle({ ruleFacts: async () => (o) => (o.catalogKey === 'epic:mauvaise' ? fiche({ percent: 30 }) : fiche()) });
  assert.deepEqual(vues, ['epic:bonne']);
});

test('le cycle demande les fiches AVANT de choisir, avec les offres du catalogue', async () => {
  let vu = null;
  await cycle({ ruleFacts: async (offres) => { vu = offres.map((o) => o.catalogKey).sort(); return () => null; } });
  assert.deepEqual(vu, ['epic:bonne', 'epic:mauvaise']);
});

test('sans fiches (panne, ou rien de lu), le cycle reclame tout : ne pas savoir n\'ecarte personne', async () => {
  const panne = await cycle({ ruleFacts: async () => { throw new Error('steam injoignable'); } });
  assert.deepEqual(panne.vues.sort(), ['epic:bonne', 'epic:mauvaise']);
  const vide = await cycle({ ruleFacts: async () => null });
  assert.deepEqual(vide.vues.sort(), ['epic:bonne', 'epic:mauvaise']);
  const absent = await cycle({});
  assert.deepEqual(absent.vues.sort(), ['epic:bonne', 'epic:mauvaise']);
});

test('aucune regle active : les fiches ne sont meme pas demandees', async () => {
  let appels = 0;
  await cycle({ filters: {}, ruleFacts: async () => { appels += 1; return () => fiche({ percent: 1 }); } });
  assert.equal(appels, 0);
});

test('un clic sur UNE offre passe outre la regle, et ne demande aucune fiche', async () => {
  let appels = 0;
  const { vues } = await cycle({
    ignoreRules: true,
    ruleFacts: async () => { appels += 1; return () => fiche({ percent: 1 }); },
  });
  assert.deepEqual(vues.sort(), ['epic:bonne', 'epic:mauvaise']);
  assert.equal(appels, 0);
});

test('« Tout recuperer » respecte les regles comme le cycle', async () => {
  const faux = fakeChrome({ now: T });
  const bonne = offre({ storeId: 'bonne', catalogKey: 'epic:bonne', title: 'Bonne' });
  const mauvaise = offre({ storeId: 'mauvaise', catalogKey: 'epic:mauvaise', title: 'Mauvaise' });
  await faux.chrome.storage.local.set({
    [KEYS.SETTINGS]: { ...DEFAULT_SETTINGS }, [KEYS.OFFERS]: toutes(bonne, mauvaise), [KEYS.FILTERS]: { minScore: 70 },
  });
  const vues = [];
  const r = await claimAllNow({
    chrome: faux.chrome, now: T, claimableStores: [STORES.EPIC],
    claim: async (o) => { vues.push(o.catalogKey); return { verdict: 'claimed' }; },
    ruleFacts: async () => (o) => (o.catalogKey === 'epic:mauvaise' ? fiche({ percent: 30 }) : fiche()),
  });
  assert.deepEqual(vues, ['epic:bonne']);
  assert.equal(r.claimed, 1);
});

test('la cle de stockage est dans l\'espace de la veille', () => {
  assert.match(KEY_FACTS, /^veille:/);
});
