/* Les images d'Epic a la taille de leur case (2.126.0). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { sizedImage } from '../watch/offer.js';

const EPIC = 'https://cdn1.epicgames.com/offer/e65d8864e0e84d6eb7fe228b2041c15f/EGS_MyTimeatSandrock_PatheaGames_S1_2560x1440-12c91c4639a51adc5d9064f72a35efe5';

test('une image d\'Epic est demandee a la taille de sa case, par palier', () => {
  /* Mesure du 2026-12-17 : 499 Ko l'original, 43 Ko a 480 px. */
  assert.equal(sizedImage(EPIC, 160), `${EPIC}?resize=1&w=320`);
  assert.equal(sizedImage(EPIC, 400), `${EPIC}?resize=1&w=480`);
  assert.equal(sizedImage(EPIC, 2000), `${EPIC}?resize=1&w=1080`);
  assert.equal(sizedImage('https://cdn2.unrealengine.com/a/b.jpg', 700), 'https://cdn2.unrealengine.com/a/b.jpg?resize=1&w=720');
});

test('toute autre adresse reste telle quelle', () => {
  const autres = [
    'https://www.gamerpower.com/offers/1/x.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg',
    `${EPIC}?h=270`,
    'http://cdn1.epicgames.com/x',
    'https://evil.test/https://cdn1.epicgames.com/x',
    '', null, undefined,
  ];
  for (const u of autres) assert.equal(sizedImage(u, 160), u);
});

test('le popup retente l\'original puis l\'initiale, sans boucle', () => {
  const popup = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  assert.match(popup, /sizedImage\(offer\.image, 480\)/);
  assert.match(popup, /function thumb\(src, largeur = 160\)[\s\S]{0,80}sizedImage\(src, largeur\)/);
  /* Un drapeau, pas une comparaison d'adresses : le navigateur peut reecrire l'adresse et la boucle ne finirait pas. */
  assert.equal((popup.match(/let original = /g) || []).length, 2);
});
