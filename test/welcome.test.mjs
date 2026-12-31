/* Le parcours d'accueil (2.129.0) : qui le voit, et ou il en est.
 *
 * Trois gestes -- se connecter, essayer sans rien prendre, prendre un premier jeu --, lus dans
 * les donnees que la veille tient deja (sessions, essai a blanc, registre). Le calcul est pur ;
 * le popup n'ajoute que l'affichage et les boutons.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { welcome, welcomeFlags, STEPS } from '../watch/welcome.js';
import { SESSION } from '../watch/session.js';
import { DRY } from '../watch/dry-run.js';

const T = 1_790_000_000_000;
const pris = (title, extra = {}) => ({ store: 'epic', id: title, title, ts: T, status: 'claimed', ...extra });
const biblio = (...e) => Object.fromEntries(e.map((x, i) => [`k${i}`, x]));
const session = (status) => ({ status, at: T });

test('une installation vide voit le parcours, une fois marquee', () => {
  assert.deepEqual(welcomeFlags({}, {}), { welcomeSeen: true });
  assert.deepEqual(welcomeFlags(undefined, undefined), { welcomeSeen: true });
  assert.equal(welcomeFlags({ welcomeSeen: true }, {}), null, 'deja marque : rien a ecrire');
});

test('un utilisateur qui a deja des jeux n\'est pas accueilli', () => {
  assert.deepEqual(welcomeFlags({}, biblio(pris('Hades'))), { onboarded: true });
  assert.deepEqual(welcomeFlags({}, biblio(pris('Hades', { status: 'redeemed' }))), { onboarded: true });
  assert.deepEqual(welcomeFlags({}, biblio(pris('Hades', { status: 'failed' }))), { welcomeSeen: true }, 'un echec n\'est pas un jeu pris');
});

test('un premier jeu pris PENDANT le parcours ne le fait pas passer pour un ancien', () => {
  const ui = { welcomeSeen: true };
  assert.equal(welcomeFlags(ui, biblio(pris('Hades'))), null);
  assert.equal(welcome({ ui, library: biblio(pris('Hades')) }).visible, true, 'il felicite au lieu de disparaitre');
});

test('un parcours ferme ne revient pas', () => {
  assert.equal(welcomeFlags({ onboarded: true }, {}), null);
  assert.equal(welcome({ ui: { onboarded: true } }).visible, false);
});

test('les magasins demandes sont ceux qu\'on reclame pour ces reglages', () => {
  const sans = welcome({ ui: {}, behaviour: { gogAutoClaim: true } }).steps[0];
  assert.deepEqual(sans.rows.map((r) => r.store).sort(), ['epic', 'gog']);
  const avec = welcome({ ui: {}, behaviour: { steamAutoClaim: true, gogAutoClaim: true } }).steps[0];
  assert.deepEqual(avec.rows.map((r) => r.store).sort(), ['epic', 'gog', 'steam']);
  const suivis = welcome({ ui: {}, behaviour: { watchedStores: ['epic'] } }).steps[0];
  assert.deepEqual(suivis.rows.map((r) => r.store), ['epic'], 'un magasin qu\'on ne suit pas n\'est pas demande');
});

test('connecte = au moins une session mesuree ok et aucune deconnectee', () => {
  const etape = (sessions) => welcome({ ui: {}, behaviour: { gogAutoClaim: true }, sessions }).steps[0];
  assert.equal(etape({}).done, false, 'jamais mesure : pas fait');
  assert.equal(etape({ epic: session(SESSION.UNKNOWN), gog: session(SESSION.UNKNOWN) }).done, false, 'inconnu n\'est pas connecte');
  assert.equal(etape({ epic: session(SESSION.OK), gog: session(SESSION.UNKNOWN) }).done, true);
  assert.equal(etape({ epic: session(SESSION.OK), gog: session(SESSION.OUT) }).done, false, 'une session perdue reste a faire');
  assert.equal(etape({ epic: session(SESSION.OK), gog: session(SESSION.OK) }).done, true);
});

test('l\'essai a blanc : fait une fois lu, sans compter les magasins sans jeu', () => {
  const essai = (dryRun) => welcome({ ui: {}, behaviour: {}, dryRun }).steps[1];
  assert.equal(essai(null).done, false);
  assert.equal(essai({ at: T, running: true, results: { epic: { status: DRY.RUNNING } } }).done, false, 'en cours : pas fait');
  assert.equal(essai({ at: T, running: true, results: {} }).running, true);
  const e = essai({ at: T, results: {
    epic: { status: DRY.READY }, gog: { status: DRY.NO_BUTTON }, steam: { status: DRY.NOTHING }, amazon: { status: DRY.LOGIN },
  } });
  assert.equal(e.done, true);
  assert.equal(e.total, 3, 'NOTHING ne compte ni pour ni contre');
  assert.deepEqual(e.ready, ['epic']);
  assert.deepEqual(e.attention, ['gog'], 'un bouton introuvable est a regarder ; une connexion manquante est l\'etape 1');
  assert.equal(essai({ at: T, results: { epic: { status: DRY.OWNED } } }).ready.length, 1, 'deja au compte = la page est reconnue');
});

test('un essai ou aucun magasin n\'avait de jeu est fait, et dit qu\'il n\'y avait rien', () => {
  const e = welcome({ ui: {}, behaviour: {}, dryRun: { at: T, results: { epic: { status: DRY.NOTHING } } } }).steps[1];
  assert.equal(e.done, true);
  assert.equal(e.total, 0);
});

test('le premier jeu : le plus recent du registre, les echecs ne comptent pas', () => {
  const f = (library) => welcome({ ui: {}, library }).steps[2];
  assert.equal(f({}).done, false);
  assert.equal(f(biblio(pris('Rate', { status: 'failed' }))).done, false);
  const x = f(biblio(pris('Ancien', { ts: T - 1000 }), pris('Recent', { ts: T })));
  assert.equal(x.done, true);
  assert.equal(x.title, 'Recent');
  assert.equal(f(biblio(pris('Code', { status: 'redeemed' }))).done, true);
});

test('la progression et l\'etape en avant', () => {
  const w0 = welcome({ ui: {} });
  assert.equal(w0.done, 0);
  assert.equal(w0.total, 3);
  assert.equal(w0.current, STEPS.STORES);
  assert.equal(w0.complete, false);

  const w1 = welcome({ ui: {}, sessions: { epic: session(SESSION.OK), gog: session(SESSION.OK) } });
  assert.equal(w1.done, 1);
  assert.equal(w1.current, STEPS.TEST);

  const w3 = welcome({
    ui: { welcomeSeen: true },
    sessions: { epic: session(SESSION.OK), gog: session(SESSION.OK) },
    dryRun: { at: T, results: { epic: { status: DRY.READY } } },
    library: biblio(pris('Hades')),
  });
  assert.equal(w3.done, 3);
  assert.equal(w3.complete, true);
  assert.equal(w3.current, null);
});

test('des donnees abimees ne font jamais jeter le parcours', () => {
  assert.doesNotThrow(() => welcome({ ui: null, sessions: null, behaviour: null, dryRun: { at: T, results: 'x' }, library: null }));
  assert.doesNotThrow(() => welcome({ ui: {}, sessions: { epic: 'x' }, dryRun: { at: T, results: { epic: null } }, library: { a: null, b: null, c: pris('X') } }));
  assert.doesNotThrow(() => welcomeFlags({}, { a: null }));
});

/* Une popup Chrome ne depasse pas 600 px. Le guide de la premiere mise en route en demandait 1 039 (2.142.0). */
test('la premiere mise en route tient sur une page : une etape ouverte, et rien d\'autre autour', () => {
  const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const html = lire('pages/popup.html');
  const js = lire('pages/popup.js');
  assert.match(html, /\.onboard \.step:not\(\.open\) \.step-body \{ display: none; \}/);
  assert.match(html, /:root\[data-guide\] #pane-games > :not\(\.onboard, #scan-section, #free-section\) \{ display: none; \}/);
  assert.match(html, /<section id="free-section">/);
  assert.match(html, /:root\[data-guide\]\[data-tab="games"\] footer \{ display: none; \}/);
  assert.match(js, /toggleAttribute\('data-guide', w\.visible && !w\.complete && !EN_ONGLET\)/, 'fini, ou en grand : la page entiere');
  assert.match(js, /setAttribute\('aria-expanded', String\(open\)\)/);
  assert.match(js, /setAttribute\('aria-label', t\('welcomeClose'\)\)/, 'la croix dit ce qu\'elle fait');
  const verdicts = js.slice(js.indexOf('function welcomeStep('), js.indexOf('function openWelcomeStep('));
  assert.match(verdicts, /side\.append\(\.\.\.verdicts, body\)/, 'le resultat d\'une etape reste lisible une fois repliee');
});
