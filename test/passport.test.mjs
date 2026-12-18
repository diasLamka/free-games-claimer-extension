/* Le passeport d'un jeu (2.131.0) : ce que l'extension sait d'UN jeu, recoupe entre ses cles de stockage. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACKLOG_KEYS, FACT, VERDICT_KEYS, buildPassport } from '../watch/passport.js';
import { OUTCOMES, TAKING_VERDICTS } from '../watch/outcomes.js';
import { libraryKey } from '../watch/library.js';
import { annotationKey, STATUS } from '../watch/annotations.js';
import { ratingKey } from '../watch/steam-ratings.js';

const T = Date.UTC(2026, 11, 18, 10, 0, 0);
const DAY = 86400000;

const row = (extra = {}) => ({
  store: 'gog', id: 'hades', title: 'Hades', url: 'https://www.gog.com/en/game/hades', worth: '24,99 €',
  firstSeen: T - 3 * DAY, end: T - DAY, ts: T, state: 'resolved', verdict: 'claimed', outcome: OUTCOMES.TAKEN, ...extra,
});

const kinds = (p) => p.facts.map((f) => f.kind);
const fact = (p, kind) => p.facts.find((f) => f.kind === kind);

test('un jeu pris : l\'offre, la valeur, la prise datee par le registre, le verdict', () => {
  const library = { [libraryKey('gog', 'hades')]: { store: 'gog', id: 'hades', ts: T - 2 * DAY, status: 'claimed', wsrc: 'store' } };
  const p = buildPassport({ row: row(), library });
  assert.deepEqual(kinds(p), [FACT.OFFERED, FACT.WORTH, FACT.OUTCOME, FACT.VERDICT]);
  assert.deepEqual(fact(p, FACT.OFFERED), { kind: FACT.OFFERED, from: T - 3 * DAY, to: T - DAY });
  assert.equal(fact(p, FACT.WORTH).source, 'store');
  assert.equal(fact(p, FACT.OUTCOME).ts, T - 2 * DAY, 'le jour de la prise est celui du registre, pas celui du figement');
  assert.equal(fact(p, FACT.VERDICT).known, true);
  assert.equal(p.title, 'Hades');
  assert.equal(p.store, 'gog');
});

test('sans registre, la prise retombe sur la date de l\'issue ; une offre ratee n\'a pas de date de prise', () => {
  assert.equal(fact(buildPassport({ row: row() }), FACT.OUTCOME).ts, T);
  const manque = buildPassport({ row: row({ outcome: OUTCOMES.MISSED, verdict: null }) });
  assert.equal(fact(manque, FACT.OUTCOME).ts, null);
  assert.equal(fact(manque, FACT.OUTCOME).outcome, OUTCOMES.MISSED);
  assert.equal(fact(manque, FACT.VERDICT), undefined, 'pas de verdict, pas de ligne');
});

test('la provenance de la valeur n\'est dite que si le registre la connait', () => {
  assert.equal(fact(buildPassport({ row: row() }), FACT.WORTH).source, null);
  const library = { [libraryKey('gog', 'hades')]: { ts: T, wsrc: 'aggregator' } };
  assert.equal(fact(buildPassport({ row: row(), library }), FACT.WORTH).source, 'aggregator');
  const bizarre = { [libraryKey('gog', 'hades')]: { ts: T, wsrc: 'rumeur' } };
  assert.equal(fact(buildPassport({ row: row(), library: bizarre }), FACT.WORTH).source, null);
});

test('rien n\'est invente : une source absente ne donne pas son fait', () => {
  const p = buildPassport({ row: row({ firstSeen: null, end: null, worth: null, verdict: null }) });
  assert.deepEqual(kinds(p), [FACT.OUTCOME]);
  const vide = buildPassport({});
  assert.deepEqual(vide, { title: '', store: null, facts: [] });
  assert.deepEqual(buildPassport({ row: 'texte' }).facts, []);
});

test('le carnet : la ligne n\'est citee que pour un jeu pris, et l\'empreinte est raccourcie', () => {
  const ledger = { entries: [{ n: 41, store: 'gog', id: 'hades', kind: 'taken', hash: 'abcdef0123456789' }, { n: 42, store: 'epic', id: 'hades', hash: 'ffff' }] };
  const l = fact(buildPassport({ row: row(), ledger }), FACT.LEDGER);
  assert.deepEqual(l, { kind: FACT.LEDGER, n: 41, hash: 'abcdef01' }, 'le meme identifiant sur un autre magasin n\'est pas ce jeu');
  assert.equal(fact(buildPassport({ row: row({ outcome: OUTCOMES.MISSED }), ledger }), FACT.LEDGER), undefined);
  assert.equal(fact(buildPassport({ row: row({ id: 'slug:hades' }), ledger }), FACT.LEDGER).n, 41, 'le prefixe d\'identifiant ne change pas le jeu');
});

test('la note Steam : celle du jeu, pas une autre', () => {
  const offer = { title: 'Hades', store: 'steam', storeId: '1145360' };
  const ratings = { [ratingKey(offer)]: { score: 9, positive: 90, total: 100, at: T } };
  const p = buildPassport({ row: row({ store: 'steam', id: '1145360' }), ratings });
  assert.equal(fact(p, FACT.RATING).rating.score, 9);
  assert.equal(fact(buildPassport({ row: row({ store: 'steam', id: '999' }), ratings }), FACT.RATING), undefined);
  const sans = { [ratingKey(offer)]: { none: true, at: T } };
  assert.equal(fact(buildPassport({ row: row({ store: 'steam', id: '1145360' }), ratings: sans }), FACT.RATING), undefined);
});

test('ce qui revient : seulement a partir de deux passages', () => {
  assert.equal(fact(buildPassport({ row: row(), times: 0 }), FACT.TIMES), undefined);
  assert.equal(fact(buildPassport({ row: row(), times: 1 }), FACT.TIMES), undefined);
  assert.equal(fact(buildPassport({ row: row(), times: 3 }), FACT.TIMES).count, 3);
  assert.equal(fact(buildPassport({ row: row(), times: 2.5 }), FACT.TIMES), undefined);
});

test('le backlog et la note de l\'utilisateur', () => {
  const annotations = { [annotationKey('gog', 'hades')]: { status: STATUS.PLAYING, note: 'a finir avant noel' } };
  const p = buildPassport({ row: row(), annotations });
  assert.equal(fact(p, FACT.BACKLOG).status, STATUS.PLAYING);
  assert.equal(fact(p, FACT.NOTE).note, 'a finir avant noel');
  const rien = buildPassport({ row: row(), annotations: { [annotationKey('gog', 'hades')]: { status: 'inconnu' } } });
  assert.equal(fact(rien, FACT.BACKLOG), undefined);
  assert.equal(fact(rien, FACT.NOTE), undefined);
});

test('un verdict hors vocabulaire est signale, pas cache', () => {
  assert.equal(fact(buildPassport({ row: row({ verdict: 'nouveau_motif' }) }), FACT.VERDICT).known, false);
});

test('chaque verdict qui vaut « pris » a ses mots, et chaque mot existe dans toutes les langues', () => {
  for (const v of TAKING_VERDICTS) assert.ok(VERDICT_KEYS[v], v);
  const dossiers = ['en', 'fr', 'de', 'es', 'it', 'pt_BR', 'pl', 'ru', 'tr', 'zh_CN'];
  for (const d of dossiers) {
    const m = JSON.parse(readFileSync(new URL(`../_locales/${d}/messages.json`, import.meta.url), 'utf8'));
    for (const k of [...Object.values(VERDICT_KEYS), ...Object.values(BACKLOG_KEYS)]) assert.ok(m[k] && m[k].message, `${d} : ${k}`);
  }
});

test('le passeport ne porte ni code, ni adresse de compte : seuls des champs de la ligne y entrent', () => {
  const p = buildPassport({ row: row({ code: 'AAAA-BBBB', email: 'a@b.fr', session: 'secret' }) });
  const texte = JSON.stringify(p);
  for (const interdit of ['AAAA-BBBB', 'a@b.fr', 'secret']) assert.ok(!texte.includes(interdit), interdit);
});

/* ---------------------------------------------------------------- cablage */

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('la page Historique : un bouton par jeu, un bloc construit a l\'ouverture, jamais d\'innerHTML', () => {
  const js = sansCommentaires(lire('pages/historique.js'));
  assert.match(js, /passportToggle\(li, r, passages \? passages\.count : 0\);/);
  assert.match(js, /bouton\.setAttribute\('aria-expanded', String\(ouvert\)\);/);
  assert.match(js, /const OUVERTS = new Set\(\);/, 'un passeport ouvert reste ouvert quand la page se redessine');
  assert.doesNotMatch(js, /innerHTML/);
  assert.match(js, /KEY_LEDGER, KEY_RATINGS, KEY_ANNOTATIONS\]/, 'la page lit le carnet, les notes et le backlog');
});

test('chaque phrase du passeport existe dans les dix langues, avec les memes variables', () => {
  const cles = {
    passportToggle: 0, passportToggleHint: 0, passportOffered: 2, passportSeen: 1, passportEnded: 1, passportWorth: 1,
    passportWorthStore: 1, passportWorthAggregator: 1, passportTaken: 1, passportMissed: 0, passportUnknown: 0,
    passportVerdict: 1, passportLedger: 2, passportBacklog: 1, passportNote: 1,
  };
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
