/* La mesure du total de commande Epic, cote extension (2.132.0).
 *
 * Le moteur lit, le cadre du dessus joint, le worker ecrit au journal. Ce module ne decide rien : il nettoie, borne, met en
 * forme. Un message de frame est un message, pas une preuve -- c'est ce que les tests tiennent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MAX_READINGS, cleanReading, cleanReadings, readingLine, journalLines, summarise } from '../watch/checkout-reading.js';

const lecture = (extra = {}) => ({
  host: 'payment-website-pci.ol.epicgames.com',
  path: '/purchase',
  depth: 2,
  role: 'pci',
  buttons: ['Place order', 'Cancel'],
  heads: ['Order summary'],
  totals: [{ l: 'Total', v: '0,00 EUR', k: 'zero' }],
  amounts: ['19,99 EUR', '0,00 EUR'],
  inputs: 0,
  frames: 0,
  ...extra,
});

test('une lecture propre ressort telle quelle', () => {
  assert.deepEqual(cleanReading(lecture()), lecture());
});

test('ce qui n\'est pas une lecture n\'en devient pas une', () => {
  for (const x of [null, undefined, 'texte', 42, [], [lecture()]]) assert.equal(cleanReading(x), null, String(x));
});

test('les adresses electroniques et les longues suites de chiffres sont masquees partout', () => {
  const r = cleanReading(lecture({
    buttons: ['Pay with joe@example.com', 'Carte 4970101234567890'],
    heads: ['Bonjour joe@example.com'],
    totals: [{ l: 'Total', v: '0,00 EUR joe@example.com', k: 'zero' }],
    amounts: ['commande 123456789'],
  }));
  const tout = JSON.stringify(r);
  assert.ok(!/joe@example/.test(tout), tout);
  assert.ok(!/\d{5,}/.test(tout), tout);
});

test('les montants courants passent : quatre chiffres au plus', () => {
  const r = cleanReading(lecture({ amounts: ['1.299,00 EUR', '1299'] }));
  assert.deepEqual(r.amounts, ['1.299,00 EUR', '1299']);
});

test('chaque liste et chaque texte est borne', () => {
  const r = cleanReading(lecture({
    host: 'h'.repeat(500),
    path: 'p'.repeat(500),
    buttons: Array.from({ length: 40 }, (_, i) => `bouton ${'x'.repeat(200)}${i}`),
    heads: Array.from({ length: 9 }, () => 't'.repeat(200)),
    totals: Array.from({ length: 9 }, () => ({ l: 'Total', v: 'v'.repeat(200), k: 'zero' })),
    amounts: Array.from({ length: 30 }, (_, i) => `${i},00 EUR ${'m'.repeat(100)}`),
  }));
  assert.ok(r.host.length <= 60 && r.path.length <= 40);
  assert.ok(r.buttons.length <= 10 && r.buttons.every((b) => b.length <= 60));
  assert.ok(r.heads.length <= 3 && r.heads.every((h) => h.length <= 40));
  assert.ok(r.totals.length <= 4 && r.totals.every((t) => t.v.length <= 30));
  assert.ok(r.amounts.length <= 6 && r.amounts.every((m) => m.length <= 30));
});

test('une nature de total inconnue devient illisible, jamais zero', () => {
  /* Un message forge qui dit "zero" sans l'etre ne passe pas : seuls les deux mots du moteur sont admis. */
  const r = cleanReading(lecture({ totals: [{ l: 'Total', v: '9,99', k: 'gratuit' }, { l: 'Total', v: '', k: undefined }] }));
  assert.deepEqual(r.totals.map((t) => t.k), ['illisible', 'illisible']);
});

test('un role inconnu devient la sous-iframe, les compteurs sont bornes', () => {
  const r = cleanReading(lecture({ role: 'admin', depth: 5000, inputs: -50, frames: 'beaucoup' }));
  assert.equal(r.role, 'sub');
  assert.equal(r.depth, 99);
  assert.equal(r.inputs, -1);
  assert.equal(r.frames, 0);
});

test('un verdict porte douze lectures au plus, et rien d\'autre qu\'une liste', () => {
  assert.equal(cleanReadings(Array.from({ length: 40 }, () => lecture())).length, MAX_READINGS);
  for (const x of [null, undefined, 'x', { 0: lecture() }, 7]) assert.deepEqual(cleanReadings(x), [], String(x));
  assert.equal(cleanReadings([lecture(), null, 'x', lecture()]).length, 2, 'les entrees inutilisables sont ecartees');
});

test('la ligne dit la frame, les boutons, les totaux et les montants, et tient dans une entree de journal', () => {
  const ligne = readingLine(lecture());
  assert.ok(ligne.startsWith('pci payment-website-pci.ol.epicgames.com/purchase prof 2'), ligne);
  assert.ok(ligne.includes('boutons : Place order ; Cancel'), ligne);
  assert.ok(ligne.includes('titres : Order summary'), ligne);
  assert.ok(ligne.includes('totaux : Total=0,00 EUR [zero]'), ligne);
  assert.ok(ligne.includes('montants : 19,99 EUR ; 0,00 EUR'), ligne);
  assert.ok(ligne.endsWith('champs 0, iframes 0'), ligne);
  assert.ok(ligne.length <= 395);
});

test('un ecran sans ligne Total le dit : c\'est la reponse a "ou est-il ?"', () => {
  const ligne = readingLine(lecture({ totals: [], amounts: [], buttons: [] }));
  assert.ok(ligne.includes('totaux : aucun'), ligne);
  assert.ok(ligne.includes('montants : aucun'), ligne);
  assert.ok(ligne.includes('boutons : aucun'), ligne);
});

test('un total a la valeur introuvable montre un point d\'interrogation', () => {
  assert.ok(readingLine(lecture({ totals: [{ l: 'Total', v: '', k: 'illisible' }] })).includes('Total=? [illisible]'));
});

test('la ligne la plus chargee tient encore dans une entree de journal', () => {
  const pleine = lecture({
    host: 'h'.repeat(60), path: 'p'.repeat(40),
    buttons: Array.from({ length: 10 }, () => 'b'.repeat(60)),
    heads: Array.from({ length: 3 }, () => 't'.repeat(40)),
    totals: Array.from({ length: 4 }, () => ({ l: 'Total', v: 'v'.repeat(30), k: 'nonzero' })),
    amounts: Array.from({ length: 6 }, () => 'm'.repeat(30)),
  });
  assert.ok(readingLine(pleine).length <= 395);
});

test('une entree de journal par lecture : un message qui se cherche, un detail qui se lit', () => {
  const lignes = journalLines([lecture(), lecture({ role: 'sub', host: 'store.epicgames.com', depth: 1 })], 'Cardpocalypse');
  assert.equal(lignes.length, 2);
  assert.equal(lignes[0].message, 'mesure commande Epic (Cardpocalypse) 1/2');
  assert.equal(lignes[1].message, 'mesure commande Epic (Cardpocalypse) 2/2');
  assert.ok(lignes[1].details.startsWith('sub store.epicgames.com/purchase prof 1'));
});

test('sans nom de jeu, le message n\'ouvre pas de parentheses vides ; sans lecture, aucune ligne', () => {
  assert.equal(journalLines([lecture()], '')[0].message, 'mesure commande Epic 1/1');
  assert.deepEqual(journalLines([], 'X'), []);
  assert.deepEqual(journalLines(undefined, 'X'), []);
});

test('le nom du jeu est lui aussi nettoye et borne', () => {
  const m = journalLines([lecture()], 'Jeu joe@example.com ' + 'x'.repeat(200))[0].message;
  assert.ok(!m.includes('joe@example'), m);
  assert.ok(m.length < 120, String(m.length));
});

test('le resume compte les totaux lus, par nature', () => {
  const lectures = [
    lecture({ totals: [{ l: 'Total', v: '0,00 EUR', k: 'zero' }] }),
    lecture({ totals: [{ l: 'Total', v: '19,99 EUR', k: 'nonzero' }, { l: 'Total', v: '', k: 'illisible' }] }),
    lecture({ totals: [] }),
  ];
  assert.deepEqual(summarise(lectures), { readings: 3, totals: 3, zero: 1, nonzero: 1, unreadable: 1 });
  assert.deepEqual(summarise(undefined), { readings: 0, totals: 0, zero: 0, nonzero: 0, unreadable: 0 });
});

/* ----------------------------------------------------------- le cablage */

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sansCommentaires = (x) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('le cycle ecrit une ligne de journal par lecture, et une panne d\'ecriture ne casse pas la reclamation', () => {
  const cycle = sansCommentaires(lire('watch/cycle.js'));
  assert.match(cycle, /import \{ journalLines \} from '\.\/checkout-reading\.js';/);
  assert.match(cycle, /if \(Array\.isArray\(r\.checkout\) && r\.checkout\.length\) \{\s*try \{\s*for \(const line of journalLines\(r\.checkout, displayTitle\(offer\.title\)\)\) record\('info', line\.message, line\.details\);\s*\} catch \(e\) \{ record\('warn', 'mesure de la commande non journalisee', e\); \}/);
});

test('la mesure ne decide rien : elle n\'entre ni dans le verdict, ni dans le rapport d\'echec, ni dans une sauvegarde', () => {
  /* Elle vit au journal, local, et nulle part ailleurs. Le jour ou un garde-fou la lira, ce test dira qu'il faut le dire. */
  for (const f of ['watch/failure-report.js', 'watch/failure-diff.js', 'watch/full-backup.js', 'watch/auto-backup.js', 'watch/relay.js', 'watch/alert-model.js', 'watch/notify-policy.js', 'watch/outcomes.js']) {
    const src = lire(f);
    assert.ok(!src.includes('checkout-reading') && !src.includes('journalLines'), f);
  }
});

test('le moteur qui mesure n\'a pas de chemin vers un clic', () => {
  /* Le bloc de mesure ne nomme ni robustClick, ni click(), ni dispatchEvent : lire n'est pas agir. */
  const moteur = lire('src/core/11-epic-payment.js').replace(/\r\n/g, '\n');
  const debut = moteur.indexOf('LA MESURE DU TOTAL DE COMMANDE');
  const fin = moteur.indexOf('// Une passe. Rend true quand elle a REELLEMENT clique quelque chose.');
  assert.ok(debut > 0 && fin > debut);
  const bloc = sansCommentaires(moteur.slice(debut, fin));
  for (const interdit of ['robustClick', '.click(', 'dispatchEvent', 'submit(', 'location.href =', 'location.assign']) {
    assert.ok(!bloc.includes(interdit), interdit);
  }
});
