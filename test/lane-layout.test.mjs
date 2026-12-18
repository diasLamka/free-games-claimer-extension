/* « Ce qui vous attend » : le nom du jeu d'abord, en entier (2.133.0).
 *
 * Trois boutons sur la meme ligne reduisaient le titre a « Ha… » dans le popup etroit -- or c'est le nom du jeu qu'on vient
 * chercher quand quelque chose bloque. Le titre a desormais sa ligne (deux au plus, l'infobulle porte le reste), les boutons
 * la leur ; la vue Onglet, large, garde tout sur une ligne. Verifie au rendu, a 420 px, en anglais et en allemand, avec un
 * titre de soixante-dix caracteres.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const JS = lire('pages/popup.js');
const HTML = lire('pages/popup.html');
const lane = JS.slice(JS.indexOf('for (const { key, offer } of bloques) {'), JS.indexOf('/* --- ce qui a change --- */'));

test('les trois boutons de la ligne vont dans leur propre conteneur, plus dans la ligne du titre', () => {
  assert.ok(lane.length > 500);
  assert.match(lane, /const acts = el\('div', 'lane-acts'\);/);
  for (const b of ['retry', 'report', 'signaler']) assert.match(lane, new RegExp(`acts\\.append\\(${b}\\);`), b);
  for (const b of ['retry', 'report', 'signaler']) assert.doesNotMatch(lane, new RegExp(`row\\.append\\(${b}\\);`), b);
  assert.match(lane, /row\.append\(acts\);\s*lane\.append\(row\);/, 'le conteneur est dans la ligne, avant la note du differentiel');
});

test('le titre complet reste lisible : en infobulle, et jamais plus court que la ligne ne le montre', () => {
  assert.match(lane, /const nom = el\('span', 'label', offer\.title\);\s*nom\.title = offer\.title;/);
});

test('le titre peut passer sur deux lignes, les boutons ont toute la largeur de la leur', () => {
  const css = HTML.slice(HTML.indexOf('#waiting .row { flex-wrap: wrap'));
  assert.match(css, /#waiting \.row \{ flex-wrap: wrap;/);
  assert.match(css, /#waiting \.row \.label \{[^}]*white-space: normal;[^}]*-webkit-line-clamp: 2;/);
  assert.doesNotMatch(css.match(/#waiting \.row \.label \{[^}]*\}/)[0], /nowrap/);
  assert.match(css, /\.lane-acts \{ flex: 1 0 100%;/);
});

test('la vue Onglet, large, garde la ligne unique', () => {
  assert.match(HTML, /:root\[data-vue="onglet"\] #waiting \.row \{ flex-wrap: nowrap;/);
  assert.match(HTML, /:root\[data-vue="onglet"\] \.lane-acts \{ flex: none; \}/);
});
