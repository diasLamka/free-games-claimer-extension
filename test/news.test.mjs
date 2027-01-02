/* « Quoi de neuf ? » (2.162.0) : le texte de la bonne version, dans la bonne langue, et jamais oublie. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { KEY_NEWS, MAX_NEWS, NEWS_FILE, NEWS_URL, newsPending, newsText, readNews } from '../watch/news.js';
import { LOCALES } from '../lib/i18n.js';
import { fichiersDuPaquet } from '../build/package.mjs';

const ROOT = new URL('../', import.meta.url);
const lire = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const NEWS = JSON.parse(lire(NEWS_FILE));

test('chaque version livre ses nouveautes, dans toutes les langues', () => {
  for (const m of ['manifest.json', 'manifest.firefox.json']) assert.equal(NEWS.version, JSON.parse(lire(m)).version, `${m} : ecrire ${NEWS_FILE} pour cette version`);
  assert.deepEqual(Object.keys(NEWS.text).sort(), [...LOCALES].sort());
  const puces = NEWS.text.en.split('\n').length;
  for (const [l, x] of Object.entries(NEWS.text)) {
    assert.ok(x.length <= MAX_NEWS && x.split('\n').every((p) => /^• \S/.test(p)), l);
    assert.equal(x.split('\n').length, puces, `${l} : autant de lignes que l'anglais`);
  }
  for (const v of ['chrome', 'firefox']) assert.ok(fichiersDuPaquet(v).some((f) => f.dansLeZip === NEWS_FILE), v);
});

test('jamais les nouveautes d\'une autre version, l\'anglais a defaut de la langue', () => {
  const n = { version: '2.0.0', text: { en: '• New', fr: ' • Neuf ', de: 42 } };
  assert.equal(newsText(n, '2.0.0', 'fr'), '• Neuf');
  assert.equal(newsText(n, '2.0.0', 'de'), '• New');
  assert.equal(newsText(n, '2.0.1', 'fr'), null);
  for (const x of [null, 'texte', {}, { version: '2.0.0' }, { version: '2.0.0', text: { en: ' ' } }]) assert.equal(newsText(x, '2.0.0', 'fr'), null);
  assert.equal(newsText({ version: '2.0.0', text: { en: 'x'.repeat(5000) } }, '2.0.0', 'en').length, MAX_NEWS);
});

test('la lecture est anonyme et ne leve jamais', async () => {
  let vu = null;
  const ok = async (url, init) => { vu = { url, init }; return { ok: true, text: async () => lire(NEWS_FILE) }; };
  assert.deepEqual(await readNews({ fetch: ok, url: NEWS_URL, version: NEWS.version }), NEWS);
  assert.equal(vu.url, 'https://raw.githubusercontent.com/diasLamka/free-games-claimer-extension/main/lib/news.json');
  assert.equal(vu.init.credentials, 'omit');
  assert.equal(await readNews({ fetch: ok, url: NEWS_URL, version: '1.0.0' }), null, 'le depot parle deja d\'une autre version');
  for (const f of [async () => { throw new Error('reseau'); }, async () => ({ ok: false }), async () => ({ ok: true, text: async () => '{' })]) {
    assert.equal(await readNews({ fetch: f, url: 'u', version: NEWS.version }), null);
  }
});

test('l\'annonce ne parle que de la version qui tourne', () => {
  assert.equal(newsPending({ version: '2.1.0' }, '2.1.0'), true);
  for (const s of [undefined, null, {}, { version: '2.0.0' }]) assert.equal(newsPending(s, '2.1.0'), false);
  assert.match(lire('background.js'), /if \(!n\) return;[\s\S]{0,300}\[KEY_NEWS\]: \{ version: n\.to \}/);
  assert.match(lire('SECURITY.md'), new RegExp(KEY_NEWS));
});
