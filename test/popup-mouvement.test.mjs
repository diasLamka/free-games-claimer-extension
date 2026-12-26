/* Le popup au repos ne bouge pas, et le tampon ne tombe qu'une fois. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { wonCards, playStamp, flipChanged, calm, SLAM, SHOCK } from '../pages/tampon.js';

const lire = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('aucune animation sans fin, hors le temoin d\'un travail en cours', () => {
  const css = lire('pages/popup.html') + lire('pages/brut.css');
  const sansFin = [...css.matchAll(/animation:\s*([\w-]+)[^;]*\binfinite\b/g)].map((m) => m[1]);
  assert.deepEqual(sansFin, ['fuse-run']);
  assert.match(css, /\.working\[hidden\] \{ display: none; \}/);
});

test('le compte a rebours : pas de secondes au-dela d\'une heure, reveil a la minute', () => {
  const src = lire('pages/popup.js');
  const prendre = (nom) => src.match(new RegExp(`function ${nom}\\([^]*?\\n}`))[0];
  const f = new Function('t', `${prendre('timecodeText')}\n${prendre('timecodeWait')}\nreturn { timecodeText, timecodeWait };`)(
    (cle, ...a) => `${cle}(${a.join(',')})`);
  assert.equal(f.timecodeText(2 * 86400000 + 3 * 3600000 + 5 * 60000 + 59000), 'timecodeDays(2) durationHoursMinutes(3,05)');
  assert.equal(f.timecodeText(3600000), 'durationHoursMinutes(1,00)');
  assert.equal(f.timecodeText(3599000), '00:59:59');
  assert.equal(f.timecodeWait(2 * 3600000 + 42500), 42501);
  assert.ok(f.timecodeWait(3599500) <= 1000);
  assert.doesNotMatch(src, /setInterval\(tickTimecode/);
});

test('le tampon : une fois, sur une carte prise et visible, transform seulement', async () => {
  const anims = [];
  const noeud = () => ({ dataset: {}, offsetParent: {}, textContent: '', append() {}, animate(k, o) { anims.push({ k, o }); } });
  const carte = (key) => Object.assign(noeud(), { dataset: { key } });
  const catalog = { 'epic:a': { verdict: 'claimed' }, 'epic:b': { verdict: 'failed' }, 'epic:c': { verdict: 'claimed' } };
  const cachee = Object.assign(carte('epic:c'), { checkVisibility: () => false });
  const prises = wonCards([carte('epic:a'), carte('epic:b'), cachee], catalog);
  assert.deepEqual(prises.map((c) => c.dataset.key), ['epic:a', 'epic:c']);
  assert.deepEqual(wonCards([carte('epic:a')], catalog), [], 'jamais rejoue');
  await playStamp(prises, 'RECUPERE', { createElement: noeud });
  assert.equal(anims.length, 2);
  assert.equal(anims[0].o.duration, 220);
  for (const image of [...SLAM, ...SHOCK]) {
    assert.deepEqual(Object.keys(image).filter((x) => !['offset', 'easing'].includes(x)), ['transform']);
  }
  anims.length = 0;
  const change = Object.assign(noeud(), { textContent: '41' });
  const pareil = Object.assign(noeud(), { textContent: '3' });
  flipChanged([[change, '40'], [pareil, '3']]);
  assert.equal(anims.length, 1);
  assert.equal(calm({ matchMedia: () => ({ matches: true }) }), true);
  assert.match(lire('pages/popup.js'), /calm\(\) \|\| document\.visibilityState !== 'visible' \? \[\]/);
});
