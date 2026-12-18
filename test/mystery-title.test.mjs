/* Le jeu mystere d'Epic, dit dans la langue de l'application (2.127.0).
 *
 * Epic envoie « Mystery Game 3 - Holiday Sale 2026 », en anglais quelle que
 * soit la langue de la boutique, et assez long pour que la ligne « Bientot »
 * du popup le coupe : « Mystery Game 3 ... ». Le popup, la liste a copier, le
 * recap et l'agenda le disent maintenant dans la langue choisie.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { displayTitle, mysteryNumber } from '../watch/offer.js';
import { composeShareList } from '../watch/share-list.js';
import { composeRecap } from '../watch/recap.js';
import { upcomingEvents } from '../watch/calendar.js';
import { setLocale, t, LOCALES } from '../lib/i18n.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-17T12:00:00Z');
const MYSTERE = 'Mystery Game 3 - Holiday Sale 2026';
const REVEIL = Date.parse('2026-12-18T16:00:00Z');

const dit = (n) => `Jeu mystere ${n}`;

test('un titre de jeu mystere est reconnu, avec ou sans numero ni campagne', () => {
  assert.equal(mysteryNumber(MYSTERE), '3');
  assert.equal(mysteryNumber('Mystery Game 12'), '12');
  assert.equal(mysteryNumber('  mystery game 1 '), '1');
  assert.equal(mysteryNumber('Mystery Game #4: Winter Sale'), '4');
  assert.equal(mysteryNumber('Mystery Game'), '');
  assert.equal(mysteryNumber('Mystery Game - Holiday Sale 2026'), '');
});

test('un vrai jeu qui commence pareil n\'est pas pris pour un mystere', () => {
  for (const titre of ['Mystery Game Deluxe', 'Mystery Game 3D', 'Mystery Games 2', 'Mystery of the Abbey', 'Hollow Knight', '', null, undefined]) {
    assert.equal(mysteryNumber(titre), null, String(titre));
  }
});

test('displayTitle ne change rien sans traducteur, et traduit avec', () => {
  assert.equal(displayTitle(MYSTERE), MYSTERE, 'sans traducteur le titre reste celui d\'Epic');
  assert.equal(displayTitle(MYSTERE, dit), 'Jeu mystere 3');
  assert.equal(displayTitle('mystery game', dit), 'Jeu mystere', 'sans numero, sans espace en trop');
  assert.equal(displayTitle('Deadshot (Steam) Giveaway', dit), 'Deadshot', 'les autres titres suivent leur chemin');
  assert.equal(displayTitle(MYSTERE, () => ''), MYSTERE, 'un traducteur muet ne vide pas la ligne');
});

test('le message existe dans toutes les langues, avec son numero', () => {
  const dits = {};
  try {
    for (const l of LOCALES) {
      setLocale(l);
      dits[l] = t('mysteryGame', '3');
      assert.match(dits[l], /\b3$/, `${l} : le numero est dit`);
      assert.doesNotMatch(dits[l], /mysteryGame|\$1/, `${l} : la cle est traduite`);
    }
  } finally { setLocale(null); }
  assert.deepEqual(dits, {
    en: 'Mystery game 3', fr: 'Jeu mystère 3', de: 'Mystery-Spiel 3', es: 'Juego misterioso 3',
    it: 'Gioco misterioso 3', pt: 'Jogo misterioso 3', pl: 'Tajemnicza gra 3',
    ru: 'Загадочная игра 3', tr: 'Gizemli oyun 3', zh: '神秘游戏 3',
    es419: 'Juego misterioso 3', zhtw: '神秘遊戲 3',
    uk: 'Таємнича гра 3', sk: 'Tajomná hra 3', sl: 'Skrivnostna igra 3',
    vi: 'Trò chơi bí ẩn 3', ar: 'لعبة غامضة 3',
  });
  setLocale('fr');
  try { assert.equal(t('mysteryGame', ''), 'Jeu mystère '); } finally { setLocale(null); }
});

test('la liste a copier dit le jeu mystere dans la langue choisie', () => {
  setLocale('fr');
  try {
    const texte = composeShareList({
      now: NOW, t, soon: [{ title: MYSTERE, store: 'epic', start: REVEIL, url: 'https://store.epicgames.com/fr/free-games' }],
      storeLabel: () => 'Epic Games Store', dateText: () => 'ven. 18 déc., 17:00',
    });
    assert.match(texte, /^• Jeu mystère 3 — Epic Games Store — /m);
    assert.doesNotMatch(texte, /Mystery|Holiday/);
  } finally { setLocale(null); }
});

test('le recap dit le jeu mystere dans la langue choisie', () => {
  setLocale('de');
  try {
    const r = composeRecap({ claimed: [{ title: MYSTERE }], manual: [], missed: [], upcoming: [] }, { t });
    assert.match(r.text, /Mystery-Spiel 3/);
    assert.doesNotMatch(r.text, /Holiday/);
  } finally { setLocale(null); }
});

test('l\'agenda dit le jeu mystere, et son UID ne bouge pas', () => {
  const label = {
    ending: () => '', endingSoon: () => '', code: () => '', mystery: 'Jeu mystere', untitled: 'Sans titre',
    starting: (titre, store) => `Gratuit : ${titre} (${store})`,
  };
  const sans = upcomingEvents([{ title: MYSTERE, store: 'epic', start: REVEIL }], { now: NOW, label });
  const avec = upcomingEvents([{ title: MYSTERE, store: 'epic', start: REVEIL }], {
    now: NOW, label: { ...label, mysteryGame: (titre) => (mysteryNumber(titre) === null ? null : dit(mysteryNumber(titre))) },
  });
  assert.equal(sans[0].summary, `Gratuit : ${MYSTERE} (epic)`, 'sans traducteur : comme avant');
  assert.equal(avec[0].summary, 'Gratuit : Jeu mystere 3 (epic)');
  assert.equal(avec[0].uid, sans[0].uid, 'l\'UID garde le titre d\'origine : un export ne double pas l\'evenement');
  const autre = upcomingEvents([{ title: 'Hades', store: 'epic', start: REVEIL }], {
    now: NOW, label: { ...label, mysteryGame: () => null },
  });
  assert.equal(autre[0].summary, 'Gratuit : Hades (epic)');
});

test('le popup passe tous ses titres par le traducteur', () => {
  const popup = lire('pages/popup.js');
  assert.match(popup, /displayTitle as plainTitle/, 'le displayTitle brut est renomme');
  assert.match(popup, /const displayTitle = \(title\) => plainTitle\(title, \(n\) => t\('mysteryGame', n\)\)/);
  assert.doesNotMatch(popup, /\bdisplayTitle\s*,|\bdisplayTitle\s*}/, 'aucune autre importation du displayTitle brut');
  assert.match(popup, /mysteryNumber\(w\.title\) !== null \? '\?'/, 'la pastille sans jaquette est un point d\'interrogation');
  assert.match(popup, /row\.title = t\('upcomingOpen', displayTitle\(w\.title \|\| ''\)\)/, 'l\'infobulle aussi');
});
