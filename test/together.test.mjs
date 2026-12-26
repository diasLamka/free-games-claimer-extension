/* « On joue a quoi ensemble ? » : une liste en texte, sans serveur, au meme format que l'appli. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { PREFIX, compareLists, coopTitles, decodeList, encodeList } from '../watch/together.js';

test('la liste fait l\'aller-retour, accents compris, et se retrouve dans un message', () => {
  const code = encodeList(['Portal 2', 'Elden Ring : Nightreign', 'Café Déjà']);
  assert.ok(code.startsWith(PREFIX));
  assert.deepEqual(decodeList(`Salut ! ${code} a ce soir`), ['Portal 2', 'Elden Ring : Nightreign', 'Café Déjà']);
  for (const bad of ['', 'bonjour', `${PREFIX}!!!`, `${PREFIX}e30=`, null]) assert.equal(decodeList(bad), null, String(bad));
});

test('en commun, et ce que l\'ami a et qui est offert', () => {
  const r = compareLists(['Portal 2', 'Hades'], ['portal 2', 'Celeste'], [{ title: 'Celeste' }, { title: 'Tunic' }]);
  assert.deepEqual(r.common, ['portal 2']);
  assert.deepEqual(r.freeNow, ['Celeste']);
});

test('seuls les jeux marques « a plusieurs » partent', () => {
  const pile = [{ appid: '1', title: 'Portal 2' }, { appid: '2', title: 'Hades' }, { title: 'Sans fiche' }];
  assert.deepEqual(coopTitles(pile, { 1: { coop: true }, 2: { coop: false } }), ['Portal 2']);
});
