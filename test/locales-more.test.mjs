/* Les six langues ajoutees en 2.130.0 : italien, portugais (Bresil), polonais,
 * russe, turc, chinois simplifie.
 *
 * Ces traductions sont faites a la machine, sans relecture native : ce fichier
 * ne juge donc pas leur QUALITE, il tient ce qu'un test peut tenir -- que
 * rien ne manque, que les variables ($1, %s) survivent, que Chrome trouve ses
 * dossiers, que le selecteur les propose, et que le robot reste commandable.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

let uiLanguage = 'en-US';
let chromeAnswer = '';

globalThis.chrome = {
  i18n: {
    getUILanguage: () => uiLanguage,
    getMessage: () => chromeAnswer,
  },
};
Object.defineProperty(globalThis, 'navigator', {
  value: { languages: ['en-US'], language: 'en-US' }, configurable: true, writable: true,
});

const { t, currentLocale, setLocale, LOCALES, intlLocale } = await import('../lib/i18n.js');
const { TABLES } = await import('../lib/i18n-tables.js');
const { parseCommand, COMMANDS } = await import('../watch/bot.js');

const NEW = ['it', 'pt', 'pl', 'ru', 'tr', 'zh'];
const FOLDERS = { it: 'it', pt: 'pt_BR', pl: 'pl', ru: 'ru', tr: 'tr', zh: 'zh_CN' };
const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test.afterEach(() => {
  setLocale(null);
  uiLanguage = 'en-US';
  chromeAnswer = '';
});

test('dix langues sont livrees, l\'anglais en tete', () => {
  assert.deepEqual([...LOCALES], ['en', 'fr', 'de', 'es', ...NEW]);
  for (const code of NEW) assert.ok(TABLES[code], `${code} : table absente de i18n-tables.js`);
});

test('chaque langue ajoutee porte exactement les cles de l\'anglais', () => {
  const ref = Object.keys(TABLES.en).sort();
  assert.ok(ref.length > 1000);
  for (const code of NEW) {
    assert.deepEqual(Object.keys(TABLES[code]).sort(), ref, code);
  }
});

test('les variables $1..$9 et %s survivent a la traduction', () => {
  const marques = (s) => (String(s).match(/\$\d|%s/g) || []).sort().join(',');
  for (const code of NEW) {
    for (const [cle, texte] of Object.entries(TABLES.en)) {
      assert.equal(marques(TABLES[code][cle]), marques(texte), `${code} ${cle}`);
    }
  }
});

test('aucune traduction n\'est vide, ni une variable $nom$ que Chrome refuserait', () => {
  for (const code of NEW) {
    for (const [cle, texte] of Object.entries(TABLES[code])) {
      assert.ok(texte.trim().length > 0, `${code} ${cle} est vide`);
      assert.doesNotMatch(texte, /\$[A-Za-z_@][A-Za-z0-9_@]*\$/, `${code} ${cle}`);
    }
  }
});

test('rien n\'est resté en anglais : moins d\'une phrase sur dix est identique', () => {
  const longues = Object.entries(TABLES.en).filter(([, v]) => v.length > 24);
  for (const code of NEW) {
    const memes = longues.filter(([k, v]) => TABLES[code][k] === v).length;
    assert.ok(memes / longues.length < 0.1, `${code} : ${memes} phrases identiques a l'anglais`);
  }
});

test('l\'ecriture est la bonne : cyrillique en russe, caracteres chinois en chinois', () => {
  const part = (code, re) => {
    const lettres = Object.values(TABLES[code]).join('');
    return (lettres.match(re) || []).length / Math.max(1, lettres.length);
  };
  assert.ok(part('ru', /[\u0400-\u04FF]/g) > 0.5, 'ru');
  assert.ok(part('zh', /[\u4E00-\u9FFF]/g) > 0.3, 'zh');
  for (const code of ['it', 'pt', 'pl', 'tr']) assert.equal(part(code, /[\u0400-\u04FF\u4E00-\u9FFF]/g), 0, code);
});

test('Chrome trouve un dossier par langue, et la langue par defaut reste l\'anglais', () => {
  for (const code of NEW) {
    const f = `_locales/${FOLDERS[code]}/messages.json`;
    assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `${f} manque`);
    const table = JSON.parse(lire(f));
    assert.equal(Object.keys(table).length, Object.keys(TABLES.en).length, f);
  }
  for (const m of ['manifest.json', 'manifest.firefox.json']) {
    assert.equal(JSON.parse(lire(m)).default_locale, 'en', m);
  }
});

test('la description du magasin tient dans les 132 signes de Chrome', () => {
  for (const code of LOCALES) assert.ok(TABLES[code].appDesc.length <= 132, `${code} : ${TABLES[code].appDesc.length}`);
});

test('le selecteur de langue du popup les propose toutes', () => {
  const html = lire('pages/popup.html');
  const bloc = /<select id="language">([\s\S]*?)<\/select>/.exec(html)[1];
  const valeurs = [...bloc.matchAll(/<option value="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(valeurs, ['auto', ...LOCALES]);
});

test('la langue du navigateur est reconnue avec sa region', () => {
  for (const [ui, attendu, intl] of [
    ['pt-BR', 'pt', 'pt-BR'], ['pt-PT', 'pt', 'pt-BR'], ['zh-CN', 'zh', 'zh-CN'], ['zh-TW', 'zh', 'zh-CN'],
    ['it-IT', 'it', 'it-IT'], ['pl', 'pl', 'pl-PL'], ['ru-RU', 'ru', 'ru-RU'], ['tr-TR', 'tr', 'tr-TR'],
  ]) {
    uiLanguage = ui;
    assert.equal(currentLocale(), attendu, ui);
    assert.equal(intlLocale(), intl, ui);
  }
});

test('Chrome ne repond que pour une langue dont il a le dossier', () => {
  chromeAnswer = 'REPONSE-DE-CHROME';
  for (const ui of ['it-IT', 'pt-BR', 'zh-CN', 'ru', 'pl-PL', 'tr']) {
    uiLanguage = ui;
    assert.equal(t('claimAll'), 'REPONSE-DE-CHROME', `${ui} : Chrome a son dossier`);
  }
  // pt-PT et zh-TW n'ont pas de dossier : Chrome tomberait sur l'anglais, alors
  // que nos tables portent le portugais et le chinois.
  uiLanguage = 'pt-PT';
  assert.equal(t('claimAll'), TABLES.pt.claimAll);
  uiLanguage = 'zh-TW';
  assert.equal(t('claimAll'), TABLES.zh.claimAll);
});

test('le choix explicite d\'une langue donne la bonne phrase, avec ses variables', () => {
  setLocale('ru');
  assert.equal(t('statusChecked', '5 мин'), 'Проверено 5 мин');
  setLocale('zh');
  assert.equal(t('durationMinutes', '12'), '12分钟');
  setLocale('pl');
  assert.equal(t('ago', '3 godz.'), '3 godz. temu');
  setLocale('it');
  assert.equal(t('inFuture', '2 h'), 'tra 2 h');
});

test('les neuf libelles de note Steam sont tous distincts, dans chaque langue', () => {
  for (const code of LOCALES) {
    const neuf = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => TABLES[code][`steamScore${n}`]);
    assert.equal(new Set(neuf).size, 9, code);
  }
});

test('le robot reste commandable : l\'aide cite les mots qu\'il comprend vraiment', () => {
  const attendus = [
    ['status', COMMANDS.STATUS], ['games', COMMANDS.GAMES], ['claim all', COMMANDS.CLAIM],
    ['pause 3', COMMANDS.PAUSE], ['resume', COMMANDS.RESUME], ['why Hades', COMMANDS.WHY],
    ['tonight', COMMANDS.TONIGHT], ['stop', COMMANDS.STOP], ['help', COMMANDS.HELP],
  ];
  for (const [mot, cmd] of attendus) assert.equal(parseCommand(mot).cmd, cmd, mot);
  for (const code of NEW) {
    for (const mot of ['status', 'games', 'claim all', 'pause 3', 'resume', 'why', 'tonight', 'stop']) {
      assert.ok(TABLES[code].botHelp.includes(mot), `${code} : l'aide du robot ne cite pas « ${mot} »`);
    }
    assert.ok(TABLES[code].botUnknown.includes('help'), `${code} : botUnknown`);
    assert.ok(TABLES[code].botPauseBad.includes('pause 3'), `${code} : botPauseBad`);
  }
});
