/* Ce qui a change depuis la derniere reussite (2.131.0) : la page gardee, et sa comparaison avec un echec. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEY_REFERENCES, MAX_PHRASES, MAX_REFERENCES, SUCCESS_VERDICTS, diffLines, explainFailure, isSuccessVerdict, noteReference, placeOf, readReferences,
} from '../watch/failure-diff.js';

const T = Date.UTC(2026, 11, 18, 10, 0, 0);
const DAY = 86400000;

const success = (extra = {}) => ({
  url: 'https://www.gog.com/en/game/hades?utm=x#top',
  title: 'Hades on GOG.COM',
  text: 'Hades. Your game has been added to your library. Thank you for your order. 24,99 € Download now.',
  ...extra,
});

test('la cle de stockage est dans l\'espace de la veille, et seuls les deux verdicts de prise valent une reference', () => {
  assert.equal(KEY_REFERENCES, 'veille:pages-reference');
  assert.deepEqual([...SUCCESS_VERDICTS], ['claimed', 'redeemed']);
  assert.equal(isSuccessVerdict('claimed'), true);
  assert.equal(isSuccessVerdict('redeemed'), true);
  for (const v of ['already_redeemed', 'failed', 'challenge', 'owned', '', null, undefined]) assert.equal(isSuccessVerdict(v), false, String(v));
});

test('une reussite garde la page nettoyee, sous le magasin, avec le nom du jeu', () => {
  const refs = noteReference({}, 'gog', success({ text: 'Merci jean.dupont@example.com. Commande 123456789012. Code AAAA-BBBB-CCCC-DDDD.' }), T, 'Hades');
  assert.equal(refs.gog.at, T);
  assert.equal(refs.gog.game, 'Hades');
  assert.equal(refs.gog.url, 'https://www.gog.com/en/game/hades', 'sans parametres ni ancre');
  assert.ok(!/@/.test(refs.gog.text), 'pas d\'adresse electronique');
  assert.ok(!/\d{8,}/.test(refs.gog.text), 'pas de longue suite de chiffres');
  assert.ok(!/AAAA-BBBB/.test(refs.gog.text), 'pas de code d\'echange');
});

test('une page inutilisable ne remplace rien, et l\'entree n\'est jamais modifiee en place', () => {
  const avant = { gog: { at: 1, game: '', url: 'https://www.gog.com/a', title: '', text: '' } };
  const copie = JSON.stringify(avant);
  for (const page of [null, undefined, {}, { url: 'ftp://x' }, { url: 'pas une adresse' }, 'texte']) {
    assert.equal(noteReference(avant, 'gog', page, T), null, JSON.stringify(page));
  }
  assert.equal(noteReference(avant, '', success(), T), null);
  assert.equal(noteReference(avant, null, success(), T), null);
  const apres = noteReference(avant, 'epic', success(), T);
  assert.equal(JSON.stringify(avant), copie);
  assert.deepEqual(Object.keys(apres).sort(), ['epic', 'gog']);
  assert.throws(() => noteReference(avant, 'gog', success()), TypeError);
});

test('une reussite plus recente du meme magasin remplace la precedente', () => {
  let refs = noteReference({}, 'gog', success(), T - DAY, 'Hades');
  refs = noteReference(refs, 'gog', success({ title: 'Celeste on GOG.COM' }), T, 'Celeste');
  assert.equal(refs.gog.at, T);
  assert.equal(refs.gog.game, 'Celeste');
  assert.equal(Object.keys(refs).length, 1);
});

test('le stockage a un plafond : les plus anciennes references sortent', () => {
  let refs = {};
  for (let i = 0; i < MAX_REFERENCES + 5; i++) refs = noteReference(refs, `store${i}`, success(), T + i);
  assert.equal(Object.keys(refs).length, MAX_REFERENCES);
  assert.ok(!('store0' in refs) && 'store16' in refs);
});

test('readReferences ignore ce qui n\'a pas la forme d\'une reference', () => {
  assert.deepEqual(readReferences(null), {});
  assert.deepEqual(readReferences([]), {});
  assert.deepEqual(readReferences('x'), {});
  const lu = readReferences({
    gog: { at: T, url: 'https://www.gog.com/a', title: 3, text: null },
    epic: { at: 'hier', url: 'https://x' },
    luna: { at: T },
    steam: null,
  });
  assert.deepEqual(Object.keys(lu), ['gog']);
  assert.equal(lu.gog.title, '');
  assert.equal(lu.gog.text, '');
});

test('placeOf : le nom d\'hote et la premiere section, sans la langue ni le nom du jeu', () => {
  assert.equal(placeOf('https://www.gog.com/en/game/hades'), 'gog.com/game');
  assert.equal(placeOf('https://www.gog.com/fr/game/celeste'), 'gog.com/game');
  assert.equal(placeOf('https://store.epicgames.com/en-US/p/hades'), 'store.epicgames.com/p');
  assert.equal(placeOf('https://store.epicgames.com/fr/p/celeste'), 'store.epicgames.com/p');
  assert.equal(placeOf('https://luna.amazon.fr/'), 'luna.amazon.fr');
  assert.equal(placeOf('https://www.epicgames.com/store/purchase'), 'epicgames.com/store');
  assert.equal(placeOf('pas une adresse'), '');
  assert.equal(placeOf(''), '');
});

const ref = () => ({ at: T - 3 * DAY, game: 'Hades', ...success() });
const echec = (page, extra = {}) => ({ at: T - 60000, verdict: 'failed', details: null, page, ...extra });

test('rien a comparer : pas de reference, pas de page, pas de rapport', () => {
  assert.deepEqual(explainFailure(echec(success()), null, { now: T }), { state: 'none', since: null, changes: [] });
  assert.equal(explainFailure(echec(null), ref(), { now: T }).state, 'none');
  assert.equal(explainFailure(null, ref(), { now: T }).state, 'none');
  assert.equal(explainFailure(echec(success()), { url: 'x' }, { now: T }).state, 'none');
  assert.throws(() => explainFailure(echec(success()), ref()), TypeError);
});

test('une reussite arrivee APRES l\'echec : le magasin marche, c\'est cette offre qui coince', () => {
  const r = { ...ref(), at: T - 1000 };
  const d = explainFailure(echec(success(), { at: T - 60000 }), r, { now: T });
  assert.equal(d.state, 'recovered');
  assert.equal(d.since, 1000);
});

test('le meme magasin, une autre page de jeu, un autre prix : pas de difference visible', () => {
  const page = success({
    url: 'https://www.gog.com/fr/game/celeste',
    title: 'Celeste on GOG.COM',
    text: 'Celeste. Your game has been added to your library. Thank you for your order. 19,99 € Download now.',
  });
  const d = explainFailure(echec(page), ref(), { game: 'Celeste', now: T });
  assert.equal(d.state, 'same', JSON.stringify(d.changes));
  assert.equal(d.since, 3 * DAY);
});

test('le scenario du 2026-10-11 : GOG change la phrase de sa page de succes', () => {
  const page = success({
    url: 'https://www.gog.com/en/game/celeste',
    title: 'Celeste on GOG.COM',
    text: 'Celeste. Congratulations, this game is now yours. Thank you for your order. Download now.',
  });
  const d = explainFailure(echec(page), ref(), { game: 'Celeste', now: T });
  assert.equal(d.state, 'changes');
  const gone = d.changes.filter((c) => c.kind === 'gone').map((c) => c.text);
  const neuf = d.changes.filter((c) => c.kind === 'new').map((c) => c.text);
  assert.ok(gone.some((s) => /added to your library/.test(s)), JSON.stringify(gone));
  assert.ok(neuf.some((s) => /now yours/.test(s)), JSON.stringify(neuf));
  assert.ok(!gone.some((s) => /Thank you/.test(s)), 'une phrase qui reste n\'est pas une difference');
  assert.ok(!d.changes.some((c) => c.kind === 'where' || c.kind === 'title'));
});

test('la page n\'est plus au meme endroit, et son titre a vraiment change', () => {
  const page = { url: 'https://www.gog.com/en/account/orders', title: 'Your orders - GOG.COM', text: 'Orders. Nothing here yet.' };
  const d = explainFailure(echec(page), ref(), { game: 'Celeste', now: T });
  assert.equal(d.state, 'changes');
  assert.deepEqual(d.changes.find((c) => c.kind === 'where'), { kind: 'where', before: 'gog.com/game', after: 'gog.com/account' });
  assert.ok(d.changes.some((c) => c.kind === 'title' && c.after === 'Your orders - GOG.COM'));
});

test('le nom du jeu, les chiffres et les prix ne font pas une difference', () => {
  const r = { at: T - DAY, game: 'Hades', url: 'https://store.epicgames.com/en-US/p/hades', title: 'Hades | Epic Games Store', text: 'Hades. Order complete. Price 0,00 €. Enjoy Hades!' };
  const page = { url: 'https://store.epicgames.com/fr/p/celeste', title: 'Celeste | Epic Games Store', text: 'Celeste. Order complete. Price 0,00 €. Enjoy Celeste!' };
  assert.equal(explainFailure(echec(page), r, { game: 'Celeste', now: T }).state, 'same');
});

test('au plus deux phrases disparues et deux apparues, et une phrase trop longue est coupee', () => {
  const longue = `${'mot '.repeat(60)}fin.`;
  const r = { at: T - DAY, game: '', url: 'https://x.test/a', title: '', text: `Premiere phrase ici. Deuxieme phrase la. Troisieme phrase encore. ${longue}` };
  const page = { url: 'https://x.test/b', title: '', text: 'Autre texte complet. Encore un autre. Et un dernier autre. Voici le quatrieme.' };
  const d = explainFailure(echec(page), r, { now: T });
  assert.equal(d.changes.filter((c) => c.kind === 'gone').length, MAX_PHRASES);
  assert.equal(d.changes.filter((c) => c.kind === 'new').length, MAX_PHRASES);
  const long = explainFailure(echec({ url: 'https://x.test/a', title: '', text: 'Rien de commun ici.' }), { ...r, text: longue }, { now: T });
  assert.ok(long.changes.every((c) => c.text.length <= 90), JSON.stringify(long.changes));
});

test('les lignes du rapport : ASCII, dans l\'ordre, et honnetes sur ce qu\'elles ne savent pas', () => {
  assert.deepEqual(diffLines({ state: 'none', changes: [] }, ref()), []);
  assert.deepEqual(diffLines(null, ref()), []);
  assert.deepEqual(diffLines({ state: 'same', changes: [] }, null), []);

  const same = diffLines({ state: 'same', since: DAY, changes: [] }, ref()).join('\n');
  assert.match(same, /derniere reussite de ce magasin : 2026-12-15T10:00:00Z/);
  assert.match(same, /aucune/);

  const back = diffLines({ state: 'recovered', since: 1, changes: [] }, ref()).join('\n');
  assert.match(back, /APRES cet echec/);

  const diff = explainFailure(echec({ url: 'https://www.gog.com/en/account', title: 'Orders', text: 'Congratulations, this game is now yours.' }), ref(), { game: 'Celeste', now: T });
  const texte = diffLines(diff, ref()).join('\n');
  assert.match(texte, /ce qui a change depuis/);
  assert.match(texte, /plus au meme endroit : gog\.com\/game -> gog\.com\/account/);
  assert.match(texte, /phrase disparue : "/);
  assert.match(texte, /phrase apparue : "/);
  assert.ok(!/[^\x00-\x7F]/.test(texte), 'ASCII : le rapport est fait pour etre colle');
});

/* ---------------------------------------------------------------- cablage */

import { readFileSync } from 'node:fs';
import { BACKUP_KEYS } from '../watch/full-backup.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('la page de reussite reste sur l\'appareil : ni sauvegarde, ni relais, ni alerte', () => {
  assert.ok(!BACKUP_KEYS.includes(KEY_REFERENCES));
  for (const f of ['watch/relay.js', 'watch/full-backup.js', 'watch/auto-backup.js', 'watch/alert-model.js', 'watch/notify-policy.js']) {
    assert.ok(!lire(f).includes('pages-reference') && !lire(f).includes('KEY_REFERENCES'), f);
  }
});

test('le cycle ne garde une page que sur une reussite, et une erreur d\'ecriture ne casse pas le cycle', () => {
  const cycle = sansCommentaires(lire('watch/cycle.js'));
  assert.match(cycle, /if \(isSuccessVerdict\(r\.verdict\) && r\.page\) \{\s*try \{ await writeReference\(chrome, r\.store \|\| offer\.store, r\.page, Date\.now\(\), displayTitle\(offer\.title\)\); \} catch \(e\) \{/);
});

test('le popup lit la cle, compare, et passe les lignes au rapport comme au signalement', () => {
  const popup = sansCommentaires(lire('pages/popup.js'));
  assert.match(popup, /KEY_ANNOTATIONS,\s+KEY_REFERENCES,/, 'la cle est dans la liste lue (donc suivie)');
  assert.match(popup, /explainFailure\(offer\.failure, reference, \{ game: plainTitle\(offer\.title\), now: Date\.now\(\) \}\)/);
  assert.match(popup, /buildReport\(offer, \{ version: api\.runtime\.getManifest\(\)\.version, now: Date\.now\(\), extra \}\)/);
  assert.match(popup, /issueUrl\(offer, \{ version: api\.runtime\.getManifest\(\)\.version, now: Date\.now\(\), extra \}\)/);
  assert.match(popup, /for \(const c of diff\.changes\.slice\(0, 3\)\)/, 'jamais plus de trois constats sous une ligne');
});

test('chaque phrase du differentiel existe dans les dix langues, avec les memes variables', () => {
  const cles = { diffHead: 1, diffWhere: 2, diffTitle: 2, diffGone: 1, diffNew: 1, diffSame: 0, diffRecovered: 0 };
  for (const d of ['en', 'fr', 'de', 'es', 'it', 'pt_BR', 'pl', 'ru', 'tr', 'zh_CN']) {
    const m = JSON.parse(lire(`_locales/${d}/messages.json`));
    for (const [cle, n] of Object.entries(cles)) {
      const texte = m[cle] && m[cle].message;
      assert.ok(texte, `${d} : ${cle}`);
      for (let i = 1; i <= n; i += 1) assert.ok(texte.includes(`$${i}`), `${d} : ${cle} doit citer $${i}`);
      assert.ok(!texte.includes(`$${n + 1}`), `${d} : ${cle} cite une variable de trop`);
    }
  }
});
