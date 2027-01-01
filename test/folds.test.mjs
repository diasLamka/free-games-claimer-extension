/* Les sections de Jeux et de Codes se replient, et on s'en souvient (2.81.1) ;
   le popup les ouvre fermees, le tableau de bord ouvertes (2.88.0). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const HTML = lire('pages/popup.html');
const JS = lire('pages/popup.js');
const PLIS = {
  'fold-waiting': ['waitingOnYou', 'waiting-count', false],
  'fold-free': ['freeNow', 'free-count', false],
  'fold-weekends': ['weekendsTitle', 'weekends-count', false],
  'fold-tonight': ['tonightTitle', 'tonight-count', false],
  'fold-dlc': ['dlcTitle', 'dlc-count', false],
  'fold-nobase': ['noBaseTitle', 'nobase-count', false],
  'fold-wishes': ['wishesTitle', 'wishes-count', false],
  'fold-upcoming': ['comingUp', 'upcoming-count', false],
  'fold-codes': ['codesToRedeem', 'codes-count', false],
  'fold-claimed': ['alreadyClaimed', 'claimed-count', false],
};

test('chaque section est un pli, son compte dans le titre ; toutes partent fermees dans le HTML', () => {
  for (const [id, [cle, compte, ouvert]] of Object.entries(PLIS)) {
    const re = new RegExp(`<details class="fold" id="${id}"( open)?>\\s*<summary(?: data-i18n-attr="title:\\w+")?><h2><span data-i18n="${cle}"></span><span class="count" id="${compte}"></span></h2></summary>`);
    const m = re.exec(HTML);
    assert.ok(m, id);
    assert.equal(Boolean(m[1]), ouvert, `${id} ouvert par defaut`);
  }
});

test('un souvenir par vue, relu une fois', () => {
  const liste = /const REMEMBERED_FOLDS = Object\.freeze\(\[([^\]]+)\]\)/.exec(JS);
  assert.ok(liste);
  const ids = liste[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(ids.sort(), Object.keys(PLIS).sort());
  for (const id of ids) assert.equal(HTML.split(`id="${id}"`).length, 2, `${id} existe une fois`);
  assert.match(JS, /foldsPopup: \{\},/);
  assert.match(JS, /foldsTab: \{\},/);
  assert.match(JS, /const FOLDS_KEY = EN_ONGLET \? 'foldsTab' : 'foldsPopup';/, 'chaque vue retient ses plis a part');
  assert.match(JS, /if \(!pli \|\| pli\.dataset\.init\) continue;/, 'relu une fois : un rendu ne rouvre pas ce qu\'on vient de fermer');
  assert.match(JS, /pli\.open = typeof memo\[id\] === 'boolean' \? memo\[id\] : id === 'fold-free' \|\| \(EN_ONGLET && id !== 'fold-claimed' && id !== 'fold-nobase'\);/, 'popup : les jeux ouverts, le reste ferme ; tableau de bord ouvert sauf Deja recupere et les DLC sans jeu de base');
  assert.match(JS, /ui = \{ \.\.\.DEFAULT_UI, \.\.\.get\(all, KEY_UI, \{\}\) \};\r?\n  applyFolds\(\);/);
  assert.doesNotMatch(JS, /claimedOpen: false/);
});

test('les comptes se remplissent', () => {
  assert.match(JS, /document\.getElementById\('free-count'\)\.textContent = visible\.length \? String\(visible\.length\) : '';/);
  assert.match(JS, /document\.getElementById\('upcoming-count'\)\.textContent = String\(Math\.min\(next\.length, 6\)\);/);
  assert.match(JS, /document\.getElementById\('claimed-count'\)\.textContent = games\.length \? String\(games\.length\) : '';/);
});

/* 2.160.0 : des reglages courts. L'explication d'un interrupteur vit dans sa bulle ; ce qui envoie, autorise ou expose se dit toujours. */
test('une explication en bulle est aussi sur la case, pour un lecteur d\'ecran', () => {
  const lignes = [...HTML.matchAll(/<label class="toggle" data-i18n-attr="title:(\w+)">\s*<input type="checkbox" id="[\w-]+" data-i18n-attr="title:(\w+)">/g)];
  assert.equal(lignes.length, (HTML.match(/<label class="toggle" data-i18n-attr="title:/g) || []).length);
  assert.ok(lignes.length >= 20);
  for (const [, ligne, boite] of lignes) assert.equal(ligne, boite);
});

test('ce qui envoie des donnees, demande une permission ou garde un secret reste ecrit', () => {
  for (const cle of ['wishPricesHint', 'shieldHint', 'autoBackupHint', 'syncCodesHint', 'syncLibraryHint', 'phoneSecretHint', 'homeSecretHint', 'relaySecretHint', 'gogAutoHint', 'steamAutoHint']) {
    assert.match(HTML, new RegExp(` data-i18n="${cle}"`), cle);
  }
  assert.match(HTML, /#gog-auto:not\(:checked\) ~ \.toggle-label small, #steam-auto:not\(:checked\) ~ \.toggle-label small \{ display: none; \}/);
});

test('le rare est replie dans sa rubrique, ferme au depart', () => {
  const sous = HTML.match(/<details class="sub"[^>]*>/g) || [];
  assert.equal(sous.length, 9);
  for (const d of sous) assert.doesNotMatch(d, / open/);
  assert.match(JS, /if \(folder && folder\.need\) pcsEl\('folder'\)\.open = true;/, 'un accord a redonner ouvre sa partie');
});

test('toute case a cocher a son carre visible', () => {
  for (const [bloc] of HTML.matchAll(/<label class="check"[\s\S]*?<\/label>/g)) assert.match(bloc, /<span class="box"><\/span>/);
});

test('la cle a outils reste en bas du popup', () => {
  assert.match(HTML.slice(HTML.indexOf('<footer>')), /id="open-diagnostics"/);
});
