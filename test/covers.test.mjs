/* « Deja recupere » : jaquettes, icones, pli (2.81.0). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  KEY_COVERS, MAX_ENTRIES, NONE_MS, PER_RUN, SEARCH_V, coverFor, fetchCover, findEditionItem, needsCover, refreshCovers, safeImage,
} from '../watch/covers.js';
import { UI_COMMANDS, messageAllowed } from '../watch/messaging.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const NOW = Date.parse('2026-09-26T12:00:00Z');
const DAY = 24 * 3600 * 1000;
/* Mesure du 2026-09-26 : Botany Manor, « deja recupere » dans la liste signalee. */
const BOTANY = JSON.parse(lire('test/fixtures/steam-search-botany.json'));

function fauxFetch(reponses) {
  const appels = [];
  const f = async (url) => {
    appels.push(url);
    const term = new URL(url).searchParams.get('term');
    const r = reponses[term];
    if (r instanceof Error) throw r;
    if (!r) return { ok: true, json: async () => ({ total: 0, items: [] }) };
    return { ok: r.status ? r.status < 400 : true, json: async () => r.body || r };
  };
  f.appels = appels;
  return f;
}

test('la jaquette du titre exact -- ni la bande-son, ni la demo', async () => {
  const c = await fetchCover('Botany Manor', { fetch: fauxFetch({ 'Botany Manor': BOTANY }), now: NOW });
  assert.equal(c.appid, '1425350');
  assert.match(c.image, /^https:\/\/[a-z.]*steamstatic\.com\/.*1425350/);
  assert.equal(c.at, NOW);
});

test('inconnu de Steam : on le note ; Steam muet : rien', async () => {
  assert.deepEqual(await fetchCover('Un jeu inconnu 2026', { fetch: fauxFetch({}), now: NOW }), { none: true, at: NOW, v: SEARCH_V });
  assert.equal(await fetchCover('X', { fetch: fauxFetch({ X: { status: 503, body: {} } }), now: NOW }), null);
  assert.equal(await fetchCover('X', { fetch: fauxFetch({ X: new Error('reseau') }), now: NOW }), null);
});

test('seules les images du CDN de Steam, en https, s\'affichent', () => {
  assert.ok(safeImage('https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1425350/capsule_231x87.jpg?t=1'));
  assert.ok(safeImage('https://cdn.cloudflare.steamstatic.com/steam/apps/1/header.jpg'));
  assert.equal(safeImage('http://shared.akamai.steamstatic.com/x.jpg'), null);
  assert.equal(safeImage('https://evil.example/steamstatic.com/x.jpg'), null);
  assert.equal(safeImage('javascript:alert(1)'), null);
  assert.equal(coverFor({ 'botany manor': { image: 'https://evil.example/x.jpg', at: NOW } }, 'Botany Manor'), null);
});

test('une fois pour toutes ; un introuvable se redemande apres une semaine', () => {
  const connu = { 'botany manor': { image: 'https://shared.akamai.steamstatic.com/a.jpg', appid: '1', at: NOW - 400 * DAY } };
  assert.equal(needsCover({}, 'Botany Manor', NOW), true);
  assert.equal(needsCover(connu, 'Botany Manor', NOW), false, 'une jaquette trouvee ne se redemande pas');
  assert.equal(coverFor(connu, 'BOTANY MANOR!'), 'https://shared.akamai.steamstatic.com/a.jpg', 'titre normalise');
  assert.equal(needsCover({ x: { none: true, v: SEARCH_V, at: NOW - NONE_MS + 1000 } }, 'X', NOW), false);
  assert.equal(needsCover({ x: { none: true, v: SEARCH_V, at: NOW - NONE_MS } }, 'X', NOW), true);
  assert.equal(coverFor({ x: { none: true, at: NOW } }, 'X'), null);
  assert.equal(needsCover({}, '', NOW), false);
});

test('un passage : les titres affiches, chacun une fois, seize au plus', async () => {
  const titres = Array.from({ length: 20 }, (_, i) => `Jeu ${i}`);
  titres.push('Jeu 0', 'Botany Manor');
  const f = fauxFetch({ 'Botany Manor': BOTANY });
  const r = await refreshCovers({}, ['Botany Manor', ...titres], { fetch: f, now: NOW });
  assert.equal(PER_RUN, 16);
  assert.equal(f.appels.length, 16, 'le doublon ne coute rien');
  assert.equal(r.asked, 16);
  assert.equal(r.covers['botany manor'].appid, '1425350');
  assert.equal(r.covers['jeu 0'].none, true);
  const r2 = await refreshCovers(r.covers, titres, { fetch: fauxFetch({}), now: NOW });
  assert.equal(r2.asked, 5, 'le passage suivant prend la suite');
});

test('le registre ne grossit pas sans fin', async () => {
  const plein = Object.fromEntries(Array.from({ length: MAX_ENTRIES }, (_, i) => [`jeu ${i}`, { none: true, v: SEARCH_V, at: NOW - DAY + i }]));
  const r = await refreshCovers(plein, ['Botany Manor'], { fetch: fauxFetch({ 'Botany Manor': BOTANY }), now: NOW });
  assert.equal(Object.keys(r.covers).length, MAX_ENTRIES);
  assert.ok(r.covers['botany manor'] && !r.covers['jeu 0']);
});

test('le popup demande, le worker ecrit ; la commande est reservee aux pages', () => {
  assert.equal(KEY_COVERS, 'veille:jaquettes');
  assert.ok(UI_COMMANDS.includes('fgc-covers'));
  assert.equal(messageAllowed('fgc-covers', 'content'), false);
  const bg = lire('background.js');
  assert.match(bg, /msg\.type === 'fgc-covers'/);
  assert.match(bg, /if \(r\.got\) await write\(api, \{ \[KEY_COVERS\]: r\.covers \}\);/);
  const popup = lire('pages/popup.js');
  assert.match(popup, /if \(aDemander\.length\) tell\('fgc-covers', \{ titles: aDemander \}\);/);
  assert.match(popup, /COVERS_ASKED\.add\(row\.label\)/, 'une demande par titre et par ouverture');
});

test('les statuts deviennent des tampons, avec leurs mots en infobulle (2.96.0)', () => {
  const popup = lire('pages/popup.js');
  // Dans le popup, chaque etat a son tampon, son mot, et ses mots exacts en infobulle.
  assert.match(popup, /const STAMP_KEYS = Object\.freeze\(\{ ok: 'stampClaimed', own: 'stampOwned', skip: 'stampSkipped', ko: 'stampFailed', wait: 'stampWaiting' \}\);/);
  assert.match(popup, /el\('span', `stamp \$\{genre\} on-art`/);
  assert.match(popup, /tampon\.title = mots;/);
  const code = popup.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /innerHTML/, 'jamais d\'innerHTML');
  const css = lire('pages/brut.css');
  for (const k of ['own', 'skip', 'ko', 'wait']) assert.match(css, new RegExp(`\\.stamp\\.${k}[ ,][^{]*\\{`), k);
  for (const k of ['stampOwned', 'stampSkipped', 'stampFailed', 'stampWaiting']) {
    for (const lang of ['fr', 'en', 'de', 'es']) assert.ok(JSON.parse(lire(`_locales/${lang}/messages.json`))[k], `${lang} ${k}`);
  }
});

test('une edition garde la jaquette du jeu -- pas une bande-son (2.83.0)', async () => {
  /* Mesure du 2026-09-26 : Steam ne connait plus « The Witcher 3: Wild Hunt »
     que sous « ... - Complete Edition ». */
  const witcher = { items: [
    { type: 'app', name: 'The Witcher 3: Wild Hunt - Complete Edition', id: 292030, tiny_image: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/292030/capsule_231x87.jpg' },
    { type: 'app', name: 'The Witcher 3: Wild Hunt Soundtrack', id: 1229320 },
  ] };
  assert.equal(findEditionItem(witcher, 'The Witcher 3: Wild Hunt').id, 292030);
  assert.equal(findEditionItem({ items: [witcher.items[1]] }, 'The Witcher 3: Wild Hunt'), null, 'une bande-son n\'est pas une edition');
  assert.equal(findEditionItem({ items: [{ type: 'app', name: 'Hue 2', id: 5 }] }, 'Hue'), null);
  for (const e of ['Game of the Year Edition', 'GOTY', 'Definitive Edition', 'Remastered', "Director's Cut"]) {
    assert.ok(findEditionItem({ items: [{ type: 'app', name: `Jeu - ${e}`, id: 7 }] }, 'Jeu'), e);
  }
  const c = await fetchCover('The Witcher 3: Wild Hunt', { fetch: fauxFetch({ 'The Witcher 3: Wild Hunt': witcher }), now: NOW });
  assert.equal(c.appid, '292030');
});

test('Construction Simulator 3 : l\'edition Pocket donne son image, un ancien « introuvable » se redemande', async () => {
  const image = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1370120/capsule_231x87.jpg';
  const items = [{ type: 'app', name: 'Construction Simulator 3 - Cosmetic Pack', id: 1 }, { type: 'app', name: 'Construction Simulator 3 - Pocket Edition', id: 1370120, tiny_image: image }];
  const c = await fetchCover('Construction Simulator 3', { fetch: async () => ({ ok: true, json: async () => ({ items }) }), now: NOW });
  assert.equal(c.image, image);
  assert.equal(needsCover({ 'construction simulator 3': { none: true, at: NOW } }, 'Construction Simulator 3', NOW), true);
});

test('un titre que sa ponctuation cache a Steam est redemande sans elle', async () => {
  const image = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/679110/capsule_231x87.jpg';
  const vus = [];
  const f = async (u) => { vus.push(u); return { ok: true, json: async () => ({ items: vus.length > 1 ? [{ type: 'app', name: 'Werewolf: The Apocalypse - Earthblood', id: 679110, tiny_image: image }] : [] }) }; };
  assert.equal((await fetchCover('Werewolf: The Apocalypse – Earthblood™', { fetch: f, now: NOW })).image, image);
  assert.equal(vus.length, 2);
});

test('le registre garde les images des magasins, et cherche les autres -- par numero Steam si possible', async () => {
  const { coverPlan, mergeCovers } = await import('../watch/covers.js');
  const luna = 'https://m.media-amazon.com/images/I/abc.jpg';
  const plan = coverPlan({}, [
    { a: { title: 'Jeu Luna', image: luna }, b: { title: 'Jeu Luna' }, c: { title: 'Pony Island', url: 'https://store.steampowered.com/app/405640/Pony_Island' }, d: { title: null }, e: null },
    undefined,
    { f: { title: 'Hote inconnu', image: 'https://pirate.test/x.png' } },
  ], NOW);
  assert.deepEqual(plan, { known: [['Jeu Luna', luna]], missing: [{ title: 'Pony Island', appid: '405640' }, { title: 'Hote inconnu', appid: null }] });
  assert.equal(coverFor(mergeCovers({}, plan.known, NOW).covers, 'Jeu Luna'), luna);
  const header = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/405640/header.jpg';
  const f = async (u) => ({ ok: true, json: async () => (u.includes('appids=405640') ? { 405640: { success: true, data: { header_image: header } } } : { items: [] }) });
  const r = await refreshCovers({}, plan.missing, { fetch: f, now: NOW });
  assert.equal(coverFor(r.covers, 'Pony Island'), header);
  assert.equal(r.covers['hote inconnu'].none, true);
});
