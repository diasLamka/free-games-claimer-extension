/* « Deja recupere » (2.154.0) : une date de constat ne passe jamais pour une date de prise. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { HOW, byMonth, claimedGames, claimedLine, gameKey } from '../watch/claimed.js';

const J = (m, d) => new Date(2026, m - 1, d, 12).getTime();
const EPIC = 'Epic Games';

test('un jeu pris ici porte sa date et aucun autre appareil', () => {
  const [g] = claimedGames({ [EPIC]: { hades: { status: 'claimed', reason: 'CLAIMED', ts: J(12, 24), title: 'Hades' } } }, {}, {});
  assert.deepEqual([g.how, g.by, g.ts, claimedLine(g)], [HOW.TAKEN, null, J(12, 24), 'gotOn']);
});

test('un jeu deja possede est « vu », a la premiere date connue', () => {
  const histo = { [EPIC]: { hades: { status: 'claimed', reason: 'ALREADY_OWNED', ts: J(12, 24), title: 'Hades' } } };
  const lib = { 'epic:hades': { store: 'epic', id: 'hades', title: 'Hades', ts: J(10, 1), status: 'claimed' } };
  const [g] = claimedGames(histo, {}, lib);
  assert.deepEqual([g.how, g.ts, claimedLine(g)], [HOW.SEEN, J(10, 1), 'gotSeenOn']);
});

test('vu ici mais pris par le telephone, meme sous un autre identifiant : une seule carte, a la date du telephone', () => {
  const histo = { [EPIC]: { hades: { status: 'claimed', reason: 'ALREADY_OWNED', ts: J(12, 24), title: 'Hades' } } };
  const lib = { 'epic:autre': { store: 'epic', id: 'autre', title: 'HADES', ts: J(12, 23), status: 'claimed', via: 'telephone' } };
  const jeux = claimedGames(histo, {}, lib);
  assert.equal(jeux.length, 1);
  assert.deepEqual([jeux[0].how, jeux[0].by, jeux[0].ts, claimedLine(jeux[0])], [HOW.TAKEN, 'telephone', J(12, 23), 'gotByPhoneOn']);
});

test('un autre ordinateur : pris s\'il l\'a pris, vu s\'il l\'a seulement vu', () => {
  const e = (id, plus) => ({ store: 'epic', id, title: id, ts: J(12, 2), status: 'claimed', via: 'pc', ...plus });
  const jeux = claimedGames({}, {}, { 'epic:a': e('a', { taken: true }), 'epic:b': e('b', { already: true }) });
  assert.deepEqual(Object.fromEntries(jeux.map((g) => [g.title, claimedLine(g)])), { a: 'gotByPcOn', b: 'gotSeenOn' });
});

test('seuls les jeux obtenus sont la, et le meme titre chez deux magasins fait deux cartes', () => {
  const jeux = claimedGames({
    [EPIC]: { a: { status: 'claimed', ts: J(12, 1), title: 'Hades' }, b: { status: 'failed', ts: J(12, 2), title: 'Rate' }, c: { status: 'skipped', ts: J(12, 2), title: 'Ignore' } },
    GOG: { a: { status: 'redeemed', ts: J(12, 3), title: 'Hades' } },
  }, {}, {});
  assert.deepEqual(jeux.map((g) => gameKey(g.store, g.title)), ['gog|hades', 'epic|hades']);
});

test('deux jeux sans titre restent deux jeux', () => {
  const e = { status: 'claimed', ts: J(12, 1) };
  assert.equal(claimedGames({ 'Amazon Luna': { 'offer:amzn1.a': e, 'offer:amzn1.b': e } }, {}, {}).length, 2);
});

test('les mois suivent le calendrier, le plus recent d\'abord', () => {
  const m = byMonth([{ ts: J(12, 31) }, { ts: J(12, 1) }, { ts: J(11, 30) }]);
  assert.deepEqual(m.map((x) => [x.id, x.games.length]), [['2026-12', 2], ['2026-11', 1]]);
});

test('une offre gratuite deja prise garde son tampon a cote de sa date', () => {
  const popup = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  assert.match(popup, /const aVous = quandPris \|\| meta\.querySelector\('\.own'\);/);
  assert.match(popup, /if \(quandPris\) body\.append\(quandPris\);/);
  // Vu dans votre compte, sans date : le tampon seul, jamais « possede » a cote (2.168.1).
  assert.match(popup, /if \(aVous \|\| offer\.alreadyOwned === true\) \{/);
  assert.doesNotMatch(popup, /t\('alreadyOwned'\)/);
});

test('le cadre est plein sans couper l\'image : la meme en flou derriere, posee une fois chargee', () => {
  const popup = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/brut.css', import.meta.url), 'utf8');
  assert.equal(popup.match(/fillAround\((box|art), img\);/g).length, 2);
  assert.match(popup, /img\.addEventListener\('load', \(\) => \{\s+let fond/);
  assert.match(css, /\.got \.soon-art > \.fond \{ display: block; position: absolute; inset: 0;/);
});

test('les coins coupes passent la charte, et restent des angles droits sans corner-shape', () => {
  const css = readFileSync(new URL('../pages/brut.css', import.meta.url), 'utf8');
  const bloc = css.slice(css.indexOf('@supports (corner-shape: bevel)'));
  assert.match(bloc, /\.game:has\(> \.art\), \.got \{ border-radius: 18px 0 !important; corner-shape: bevel; \}/);
  for (const r of bloc.match(/border[a-z-]*radius:[^;]+;/g)) assert.match(r, /!important/, r);
});

test('chaque langue a les quatre phrases, avec la date', () => {
  for (const l of readdirSync(new URL('../_locales/', import.meta.url))) {
    const table = JSON.parse(readFileSync(new URL(`../_locales/${l}/messages.json`, import.meta.url), 'utf8'));
    for (const k of ['gotOn', 'gotByPhoneOn', 'gotByPcOn', 'gotSeenOn']) assert.match((table[k] || {}).message || '', /\$1/, `${l} ${k}`);
  }
});

test('le tampon ne se pose plus sur une image : il cachait le titre dessine dedans', () => {
  for (const p of ['pages/popup.js', 'pages/historique.js', 'pages/brut.css']) {
    assert.doesNotMatch(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), /stamp [^`']*on-art|\.stamp\.on-art|(art|vignette)\.append\(tampon\)/, p);
  }
});
