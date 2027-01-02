/* Sur quel compte ? (2.164.0) : le pseudo se lit sur la page, reste ici, et ne s'attache qu'a une prise d'ici. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { KEY_TAKEN_ON, MAX_TAKEN, accountKey, accountName, noteTakenOn, takenOn } from '../watch/account-name.js';

const NOW = 1_800_000_000_000;
const SRC = readFileSync(new URL('../content/account-name.js', import.meta.url), 'utf8');

function page(host, selecteurs, stock = {}) {
  const ecrits = { ...stock };
  const window = {}; window.top = window; window.self = window;
  vm.runInNewContext(SRC, {
    window, location: { hostname: host }, Date, String, setTimeout: () => 0,
    document: { querySelector: (s) => selecteurs[s] || null },
    chrome: { runtime: {}, storage: { local: {
      get: (k, f) => f({ [k]: ecrits[k] }), set: (o) => Object.assign(ecrits, o), remove: (k) => { delete ecrits[k]; },
    } } },
  });
  return ecrits;
}
const nav = (a) => ({ 'egs-navigation': { getAttribute: (n) => (n in a ? a[n] : null) } });

test('le pseudo se lit dans la barre de chaque magasin', () => {
  assert.equal(page('store.epicgames.com', nav({ isloggedin: 'true', displayname: 'Kira' }))['veille:compte:epic'].name, 'Kira');
  assert.equal(page('www.gog.com', { '#menuUsername': { textContent: ' Kira \n' } })['veille:compte:gog'].name, 'Kira');
  assert.equal(page('store.steampowered.com', { '#account_pulldown': { textContent: 'Kira' } })['veille:compte:steam'].name, 'Kira');
});

test('ni adresse, ni nom invente, ni page etrangere', () => {
  assert.deepEqual(page('store.steampowered.com', { '#account_pulldown': { textContent: 'a@b.fr' } }), {});
  assert.deepEqual(page('store.epicgames.com', nav({ displayname: 'null' })), {});
  assert.deepEqual(page('epicgames.com.pirate.test', nav({ isloggedin: 'true', displayname: 'Kira' })), {});
});

test('la page dit « deconnecte » : le nom s\'efface ; une page muette ne l\'efface pas', () => {
  const stock = { 'veille:compte:epic': { name: 'Kira', at: 1 } };
  assert.deepEqual(page('store.epicgames.com', nav({ isloggedin: 'false' }), stock), {});
  assert.deepEqual(page('store.epicgames.com', {}, stock), stock);
});

const prise = (extra = {}, entry = {}) => ({ isNew: true, already: false, ...extra, entry: { store: 'epic', title: 'Hades', ts: NOW - 1000, ...entry } });
const lu = (at = NOW - 5000) => ({ [accountKey('epic')]: { name: 'Kira', at } });

test('une prise d\'ici porte le compte du moment', () => {
  const m = noteTakenOn(null, [prise()], lu(), NOW);
  assert.equal(takenOn(m, 'epic', 'Hades'), 'Kira');
  assert.equal(takenOn(m, 'gog', 'Hades'), null);
});

test('deja a vous, venu d\'ailleurs, ancien, ou nom trop vieux : rien n\'est affirme', () => {
  assert.equal(noteTakenOn(null, [prise({ already: true })], lu(), NOW), null);
  assert.equal(noteTakenOn(null, [prise({ isNew: false })], lu(), NOW), null);
  assert.equal(noteTakenOn(null, [prise({}, { via: 'telephone' })], lu(), NOW), null);
  assert.equal(noteTakenOn(null, [prise({}, { ts: NOW - 86400000 })], lu(), NOW), null);
  assert.equal(noteTakenOn(null, [prise()], lu(NOW - 86400000), NOW), null);
  assert.equal(accountName({}, 'epic'), null);
});

test('la table est bornee, les plus recents restent', () => {
  const plein = Object.fromEntries(Array.from({ length: MAX_TAKEN }, (_, i) => [`epic|j${i}`, { name: 'x', ts: i }]));
  const m = noteTakenOn(plein, [prise()], lu(), NOW);
  assert.equal(Object.keys(m).length, MAX_TAKEN);
  assert.equal(takenOn(m, 'epic', 'Hades'), 'Kira');
  assert.equal(m['epic|j0'], undefined);
});

/* La promesse : ces noms ne quittent pas l'ordinateur. Aucun module qui envoie ou sauvegarde ne connait leurs cles. */
test('relais, autres PC, sauvegardes, rapports et journal ignorent ces cles', () => {
  for (const f of ['relay', 'pc-sync', 'library-sync', 'full-backup', 'auto-backup', 'backup', 'sync-folder', 'failure-report', 'health',
    'phone', 'bot', 'homeassistant', 'shared-library', 'passport']) {
    const src = readFileSync(new URL(`../watch/${f}.js`, import.meta.url), 'utf8');
    assert.ok(!src.includes('veille:compte:') && !src.includes(KEY_TAKEN_ON) && !src.includes('account-name.js'), f);
  }
});
