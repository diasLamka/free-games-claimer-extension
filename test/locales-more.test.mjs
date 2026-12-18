/* Les langues ajoutees apres le francais, l'anglais, l'allemand et l'espagnol :
 * en 2.130.0 l'italien, le portugais (Bresil), le polonais, le russe, le turc et
 * le chinois simplifie ; en 2.134.0 l'espagnol d'Amerique latine et le chinois
 * traditionnel (tire du simplifie par OpenCC, puis relu terme a terme) ; en
 * 2.135.0 l'ukrainien, le slovaque, le slovene, le vietnamien et l'arabe (le
 * premier a s'ecrire de droite a gauche).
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

const { t, currentLocale, setLocale, LOCALES, RTL_LOCALES, intlLocale, localeOfTag, translateDocument } = await import('../lib/i18n.js');
const { TABLES } = await import('../lib/i18n-tables.js');
const { parseCommand, COMMANDS } = await import('../watch/bot.js');

const NEW = ['it', 'pt', 'pl', 'ru', 'tr', 'zh'];
const PLUS = ['es419', 'zhtw', 'uk', 'sk', 'sl', 'vi', 'ar'];
const ALL = [...NEW, ...PLUS];
const FOLDERS = {
  it: 'it', pt: 'pt_BR', pl: 'pl', ru: 'ru', tr: 'tr', zh: 'zh_CN',
  es419: 'es_419', zhtw: 'zh_TW', uk: 'uk', sk: 'sk', sl: 'sl', vi: 'vi', ar: 'ar',
};
const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test.afterEach(() => {
  setLocale(null);
  uiLanguage = 'en-US';
  chromeAnswer = '';
});

test('dix-sept langues sont livrees, l\'anglais en tete', () => {
  assert.deepEqual([...LOCALES], ['en', 'fr', 'de', 'es', ...ALL]);
  for (const code of ALL) assert.ok(TABLES[code], `${code} : table absente de i18n-tables.js`);
});

test('chaque langue ajoutee porte exactement les cles de l\'anglais', () => {
  const ref = Object.keys(TABLES.en).sort();
  assert.ok(ref.length > 1000);
  for (const code of ALL) {
    assert.deepEqual(Object.keys(TABLES[code]).sort(), ref, code);
  }
});

test('les variables $1..$9 et %s survivent a la traduction', () => {
  const marques = (s) => (String(s).match(/\$\d|%s/g) || []).sort().join(',');
  for (const code of ALL) {
    for (const [cle, texte] of Object.entries(TABLES.en)) {
      assert.equal(marques(TABLES[code][cle]), marques(texte), `${code} ${cle}`);
    }
  }
});

test('aucune traduction n\'est vide, ni une variable $nom$ que Chrome refuserait', () => {
  for (const code of ALL) {
    for (const [cle, texte] of Object.entries(TABLES[code])) {
      assert.ok(texte.trim().length > 0, `${code} ${cle} est vide`);
      assert.doesNotMatch(texte, /\$[A-Za-z_@][A-Za-z0-9_@]*\$/, `${code} ${cle}`);
    }
  }
});

test('rien n\'est resté en anglais : moins d\'une phrase sur dix est identique', () => {
  const longues = Object.entries(TABLES.en).filter(([, v]) => v.length > 24);
  for (const code of ALL) {
    const memes = longues.filter(([k, v]) => TABLES[code][k] === v).length;
    assert.ok(memes / longues.length < 0.1, `${code} : ${memes} phrases identiques a l'anglais`);
  }
});

test('l\'ecriture est la bonne : cyrillique, caracteres chinois, lettres arabes, diacritiques', () => {
  const part = (code, re) => {
    const lettres = Object.values(TABLES[code]).join('');
    return (lettres.match(re) || []).length / Math.max(1, lettres.length);
  };
  assert.ok(part('ru', /[\u0400-\u04FF]/g) > 0.5, 'ru');
  assert.ok(part('uk', /[\u0400-\u04FF]/g) > 0.5, 'uk');
  // L'ukrainien a ses lettres a lui (i, yi, ye, ghe) que le russe n'ecrit pas.
  assert.match(Object.values(TABLES.uk).join(''), /[іїєґ]/);
  assert.ok(part('ar', /[\u0600-\u06FF]/g) > 0.4, 'ar');
  assert.ok(part('vi', /[ăâêôơưđạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/gi) > 0.1, 'vi');
  assert.match(Object.values(TABLES.sk).join(''), /[ľĺŕäô]/);
  assert.match(Object.values(TABLES.sl).join(''), /[čšž]/);
  assert.ok(part('zh', /[\u4E00-\u9FFF]/g) > 0.3, 'zh');
  assert.ok(part('zhtw', /[\u4E00-\u9FFF]/g) > 0.3, 'zhtw');
  // Le traditionnel ne garde aucun caractere que seul le simplifie ecrit.
  assert.doesNotMatch(Object.values(TABLES.zhtw).join(''), /[这个们来对说时没还让从东车见发问间机关开无应现样两种动书长门风马电网视频软设录户扩]/);
  for (const code of ['it', 'pt', 'pl', 'tr', 'es419', 'sk', 'sl', 'vi']) assert.equal(part(code, /[\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF]/g), 0, code);
  for (const code of ['uk', 'ar']) assert.equal(part(code, /[\u4E00-\u9FFF]/g), 0, code);
  assert.equal(part('ar', /[\u0400-\u04FF]/g), 0, 'ar');
  assert.equal(part('uk', /[\u0600-\u06FF]/g), 0, 'uk');
});

test('Chrome trouve un dossier par langue, et la langue par defaut reste l\'anglais', () => {
  for (const code of ALL) {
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
  const valeurs = [...bloc.matchAll(/<option value="([a-z0-9]+)"/g)].map((m) => m[1]);
  assert.deepEqual(valeurs, ['auto', ...LOCALES]);
});

test('la langue du navigateur est reconnue avec sa region', () => {
  for (const [ui, attendu, intl] of [
    ['pt-BR', 'pt', 'pt-BR'], ['pt-PT', 'pt', 'pt-BR'], ['zh-CN', 'zh', 'zh-CN'], ['zh-TW', 'zhtw', 'zh-TW'],
    ['zh-HK', 'zhtw', 'zh-TW'], ['zh-Hant', 'zhtw', 'zh-TW'], ['zh-Hans-CN', 'zh', 'zh-CN'], ['zh', 'zh', 'zh-CN'],
    ['es-ES', 'es', 'es-ES'], ['es', 'es', 'es-ES'], ['es-419', 'es419', 'es-419'], ['es-MX', 'es419', 'es-419'],
    ['es-AR', 'es419', 'es-419'], ['es_CO', 'es419', 'es-419'], ['es-US', 'es419', 'es-419'],
    ['it-IT', 'it', 'it-IT'], ['pl', 'pl', 'pl-PL'], ['ru-RU', 'ru', 'ru-RU'], ['tr-TR', 'tr', 'tr-TR'],
    ['uk', 'uk', 'uk-UA'], ['uk-UA', 'uk', 'uk-UA'], ['sk-SK', 'sk', 'sk-SK'], ['sl', 'sl', 'sl-SI'],
    ['vi-VN', 'vi', 'vi-VN'], ['ar', 'ar', 'ar-AE'], ['ar-EG', 'ar', 'ar-AE'], ['ar-SA', 'ar', 'ar-AE'],
  ]) {
    uiLanguage = ui;
    assert.equal(currentLocale(), attendu, ui);
    assert.equal(intlLocale(), intl, ui);
  }
});

test('Chrome ne repond que pour une langue dont il a le dossier', () => {
  chromeAnswer = 'REPONSE-DE-CHROME';
  for (const ui of ['it-IT', 'pt-BR', 'zh-CN', 'zh-TW', 'es-419', 'es-ES', 'ru', 'pl-PL', 'tr', 'uk', 'sk-SK', 'sl', 'vi', 'ar']) {
    uiLanguage = ui;
    assert.equal(t('claimAll'), 'REPONSE-DE-CHROME', `${ui} : Chrome a son dossier`);
  }
  // pt-PT, es-MX et zh-HK n'ont pas de dossier a leur nom : Chrome tomberait sur
  // l'anglais (ou, pour es-MX, repondrait par le dossier « es »), alors que nos
  // tables portent le portugais, l'espagnol latino et le chinois traditionnel.
  uiLanguage = 'pt-PT';
  assert.equal(t('claimAll'), TABLES.pt.claimAll);
  uiLanguage = 'es-MX';
  assert.equal(t('claimAll'), TABLES.es419.claimAll);
  uiLanguage = 'zh-HK';
  assert.equal(t('claimAll'), TABLES.zhtw.claimAll);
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
  // Une variable au milieu d'une phrase arabe, chiffres latins compris.
  setLocale('ar');
  assert.match(t('preflightManyTitle', '3'), /3/);
  assert.match(t('libWatchTitleMany', '2'), /2/);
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
  for (const code of ['en', 'de', 'es', ...ALL]) {
    for (const mot of ['status', 'games', 'claim all', 'pause 3', 'resume', 'why', 'tonight', 'stop']) {
      assert.ok(TABLES[code].botHelp.includes(mot), `${code} : l'aide du robot ne cite pas « ${mot} »`);
    }
    assert.ok(TABLES[code].botUnknown.includes('help'), `${code} : botUnknown`);
    assert.ok(TABLES[code].botPauseBad.includes('pause 3'), `${code} : botPauseBad`);
  }
});

test('localeOfTag : la region compte pour le chinois et l\'espagnol, pas pour le reste', () => {
  const cas = {
    'zh-TW': 'zhtw', zh_tw: 'zhtw', 'zh-HK': 'zhtw', 'zh-MO': 'zhtw', 'zh-Hant': 'zhtw', 'zh-Hant-TW': 'zhtw',
    zh: 'zh', 'zh-CN': 'zh', 'zh-SG': 'zh', 'zh-Hans': 'zh',
    es: 'es', 'es-ES': 'es', 'es-419': 'es419', 'es-MX': 'es419', es_AR: 'es419', 'es-CO': 'es419', 'es-US': 'es419',
    'pt-PT': 'pt', 'pt-BR': 'pt', 'de-AT': 'de', 'en-GB': 'en', nl: 'nl', '': '', undefined: '',
  };
  for (const [tag, attendu] of Object.entries(cas)) assert.equal(localeOfTag(tag === 'undefined' ? undefined : tag), attendu, tag);
});

test('la page porte la langue et le sens d\'ecriture de la langue choisie', () => {
  const page = () => ({ documentElement: { lang: '', dir: '' }, querySelectorAll: () => [] });
  for (const [code, lang, dir] of [['fr', 'fr', 'ltr'], ['zhtw', 'zh-TW', 'ltr'], ['es419', 'es-419', 'ltr'], ['zh', 'zh', 'ltr'], ['uk', 'uk', 'ltr'], ['vi', 'vi', 'ltr'], ['sk', 'sk', 'ltr'], ['sl', 'sl', 'ltr'], ['ar', 'ar', 'rtl']]) {
    setLocale(code);
    const root = page();
    translateDocument(root);
    assert.equal(root.documentElement.lang, lang, code);
    assert.equal(root.documentElement.dir, dir, code);
  }
  // Chaque langue declaree de droite a gauche est bien livree, et elle seule.
  assert.deepEqual([...RTL_LOCALES].filter((c) => !LOCALES.includes(c)), []);
  assert.deepEqual([...RTL_LOCALES], ['ar']);
  for (const code of RTL_LOCALES) {
    setLocale(code);
    const root = page();
    translateDocument(root);
    assert.equal(root.documentElement.dir, 'rtl', code);
  }
});
