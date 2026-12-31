/* GOG sur option (2.158.0) : coupe pour une installation neuve, inchange pour les autres. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DEFAULT_SETTINGS, normaliseSettings } from '../watch/storage.js';
import { claimableStoresFor } from '../watch/sources/index.js';
import { SUPPORT_URL } from '../lib/support.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('une installation neuve annonce GOG sans le prendre', () => {
  assert.equal(normaliseSettings(undefined).gogAutoClaim, false);
  assert.equal(normaliseSettings({}).gogAutoClaim, false);
  assert.ok(!claimableStoresFor(DEFAULT_SETTINGS).includes('gog'));
  assert.ok(DEFAULT_SETTINGS.watchedStores.includes('gog'), 'les offres GOG restent affichees');
});

test('des reglages d\'avant gardent GOG, et un refus ecrit est respecte', () => {
  assert.ok(claimableStoresFor(normaliseSettings({ autonomousClaim: true })).includes('gog'));
  assert.ok(!claimableStoresFor(normaliseSettings({ gogAutoClaim: false })).includes('gog'));
  for (const presque of ['true', 1, {}, null, undefined]) assert.ok(!claimableStoresFor({ gogAutoClaim: presque }).includes('gog'));
});

test('le moteur lit le meme choix, pose a l\'installation et par le popup', () => {
  assert.match(lire('src/core/28-dispatch.js'), /GM_getValue\('FGC_gog_auto_mode', true\)/);
  assert.match(lire('content/gm-shim.js'), /'FGC_gog_auto_mode'/);
  assert.match(lire('background.js'), /FGC_gog_auto_mode: on/);
  assert.match(lire('pages/popup.js'), /setValue\('FGC_gog_auto_mode', on\)/);
});

test('le lien de don est le meme dans l\'extension et dans l\'appli, en https ou absent', () => {
  const appli = lire('android/app/src/main/java/io/github/diaslamka/freegames/data/Support.kt').match(/URL = "([^"]*)"/)[1];
  assert.equal(appli, SUPPORT_URL);
  assert.ok(SUPPORT_URL === '' || SUPPORT_URL.startsWith('https://'));
});
