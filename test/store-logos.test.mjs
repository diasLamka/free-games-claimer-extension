/* Les logos des magasins (2.157.0) : un seul dessin pour l'extension et l'appli, et jamais de nom perdu. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { LOGOS, fillStore, storeLogo } from '../lib/store-logos.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
function noeud() {
  const n = { attrs: {}, enfants: [], classes: [], textContent: '' };
  n.setAttribute = (k, v) => { n.attrs[k] = v; };
  n.append = (...e) => n.enfants.push(...e);
  n.classList = { add: (c) => n.classes.push(c) };
  n.ownerDocument = { createElementNS: () => noeud() };
  return n;
}

test('l\'extension et l\'appli dessinent les memes logos', () => {
  for (const [store, [, trace]] of Object.entries(LOGOS)) {
    const xml = lire(`android/app/src/main/res/drawable/logo_${store === 'amazon' ? 'luna' : store}.xml`);
    assert.ok(xml.includes(`pathData="${trace}"`), store);
  }
});

test('un logo garde le nom du magasin pour les lecteurs d\'ecran', () => {
  const n = fillStore(noeud(), 'gog', 'GOG.com', 'GOG');
  assert.equal(n.attrs['aria-label'], 'GOG.com');
  assert.equal(n.enfants.length, 1);
  assert.equal(n.textContent, '');
});

test('Epic mobile : le logo d\'Epic et le mot MOBILE', () => {
  const n = fillStore(noeud(), 'epic-mobile', 'Epic Games (mobile)');
  assert.equal(n.enfants[1], 'MOBILE');
});

test('sans logo, le nom reste en toutes lettres', () => {
  for (const s of ['fab', 'indiegala', 'fanatical', 'all', undefined]) assert.equal(storeLogo(s, noeud().ownerDocument), null, String(s));
  assert.equal(fillStore(noeud(), 'fab', 'Fab (Epic)', 'FAB').textContent, 'FAB');
});
