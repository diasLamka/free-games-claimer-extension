/* La mesure du total de commande Epic, cote moteur (2.132.0).
 *
 * Ce que ce fichier tient, dans l'ordre de ce qui compte :
 *
 *   1. la mesure ne decide RIEN : elle ne clique pas, ne refuse pas, et un clic qui avait lieu sans elle a lieu avec elle --
 *      meme avec un total non nul a l'ecran. C'est dit en toutes lettres, parce que le garde-fou qui viendra changera ce
 *      test, et ce jour-la il faudra que la difference soit voulue ;
 *   2. ce qu'elle lit : les boutons, les lignes « Total », leur nature (zero, non nul, illisible), les montants ;
 *   3. ce qu'elle ne dit pas : adresses electroniques, longues suites de chiffres ;
 *   4. son cout : une lecture par ecran, six au plus, au plus une toutes les deux secondes ;
 *   5. le chemin : frame -> cadre du dessus -> verdict, et ce que le cadre du dessus refuse d'ecouter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';
import { cleanReading } from '../watch/checkout-reading.js';

/* ----------------------------------------------------------------- DOM */

function feuille(texte, { visible = true } = {}) {
  return {
    textContent: texte,
    children: [],
    parentElement: null,
    offsetWidth: visible ? 80 : 0,
    offsetHeight: visible ? 20 : 0,
    getClientRects: () => (visible ? [{}] : []),
    getAttribute: () => null,
  };
}

/* Une ligne « libelle  valeur » : deux feuilles dans un meme conteneur. */
function ligne(libelle, valeur, opts = {}) {
  const a = feuille(libelle);
  const b = feuille(valeur);
  const row = { textContent: `${libelle} ${valeur}`, children: [a, b], parentElement: opts.parent || null, offsetWidth: 200, offsetHeight: 20 };
  a.parentElement = row;
  b.parentElement = row;
  return { row, feuilles: [a, b] };
}

function bouton(texte, { inactif = false } = {}) {
  const el = {
    recu: [],
    textContent: texte,
    id: '',
    className: '',
    disabled: inactif,
    offsetWidth: 120,
    offsetHeight: 40,
    getClientRects: () => [{}],
    getAttribute: () => null,
    closest: () => null,
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 40 }),
    dispatchEvent(ev) { el.recu.push(ev.type); return true; },
    click() { el.recu.push('click-natif'); },
  };
  return el;
}

const clics = (el) => el.recu.filter((t) => t === 'click' || t === 'click-natif').length;

/* L'ecran de la frame : un seul point de verite, route par selecteur (meme patron que epic-payment-frame.test.mjs). */
function ecran(sandbox, { boutons = [], feuilles = [], titres = [], champs = [], iframes = [] } = {}) {
  sandbox.document.querySelectorAll = (sel) => {
    if (sel.includes('role="dialog"')) return [];
    if (sel.includes('script[src]')) return [];
    if (sel === 'iframe') return iframes;
    if (sel.includes('input, select, textarea')) return champs;
    if (sel.includes('[role="button"]')) return boutons;
    if (sel.includes('h1,h2,h3')) return titres;
    if (sel.includes('span, div, p')) return feuilles;
    return [];
  };
  sandbox.document.querySelector = () => null;
}

const framePrestataire = (options = {}) => loadEngine({ frame: 'pci', hostname: 'payment-website-pci.ol.epicgames.com', pathname: '/purchase', ...options });
const sousIframe = (options = {}) => loadEngine({ frame: 'sub', hostname: 'store.epicgames.com', pathname: '/purchase', ...options });

/* Un hote qui capte ce que la frame dit au cadre du dessus. */
function captEnvois(sandbox) {
  const envoyes = [];
  sandbox.top.postMessage = (msg) => envoyes.push(msg);
  return envoyes;
}

const json = (x) => JSON.parse(JSON.stringify(x));

/* ------------------------------------------- 1. la mesure ne decide rien */

test('un total NON NUL a l\'ecran n\'empeche pas le clic : la mesure lit, elle ne garde pas', () => {
  const { fgc, sandbox } = framePrestataire();
  const valider = bouton('Valider la commande');
  const total = ligne('Total', '19,99 EUR');
  ecran(sandbox, { boutons: [valider], feuilles: total.feuilles });
  captEnvois(sandbox);

  assert.equal(fgc.epicPaymentFramePass(), true, 'le clic a lieu comme avant la mesure');
  assert.equal(clics(valider), 1);
  assert.equal(fgc.epicCheckoutMeasureCount(), 1, 'et la mesure a bien lu l\'ecran');
});

test('la mesure ne clique rien a elle seule', () => {
  const { fgc, sandbox } = framePrestataire();
  const valider = bouton('Valider la commande');
  const annuler = bouton('Annuler');
  ecran(sandbox, { boutons: [valider, annuler], feuilles: ligne('Total', '0,00 EUR').feuilles });
  captEnvois(sandbox);

  fgc.epicCheckoutMeasure();

  assert.equal(clics(valider), 0);
  assert.equal(clics(annuler), 0);
  assert.equal(fgc.epicPaymentFrameState().actions, 0);
});

test('une mesure qui ne peut pas parler au cadre du dessus ne coute pas le clic', () => {
  const { fgc, sandbox } = framePrestataire();
  const valider = bouton('Valider la commande');
  ecran(sandbox, { boutons: [valider] });
  sandbox.top.postMessage = () => { throw new Error('cadre ferme'); };

  assert.equal(fgc.epicPaymentFramePass(), true);
  assert.equal(clics(valider), 1);
});

test('un ecran que le DOM refuse de decrire ne coute pas le clic non plus', () => {
  const { fgc, sandbox } = sousIframe();
  const ajouter = bouton('Ajouter à la bibliothèque');
  ecran(sandbox, { boutons: [ajouter] });
  const route = sandbox.document.querySelectorAll;
  sandbox.document.querySelectorAll = (sel) => {
    if (sel.includes('span, div, p') || sel.includes('h1,h2,h3') || sel.includes('input, select')) throw new Error('DOM ferme');
    return route(sel);
  };
  captEnvois(sandbox);

  assert.equal(fgc.epicPaymentFramePass(), true);
  assert.equal(clics(ajouter), 1);
});

test('la liste de ce qu\'une sous-iframe a le droit de cliquer n\'a pas bouge', () => {
  /* La mesure ne touche pas aux listes : "Valider la commande" reste reservee a la frame du prestataire. */
  const { fgc, sandbox } = sousIframe();
  const valider = bouton('Valider la commande');
  ecran(sandbox, { boutons: [valider], feuilles: ligne('Total', '0,00 EUR').feuilles });
  captEnvois(sandbox);

  assert.equal(fgc.epicPaymentFramePass(), false);
  assert.equal(clics(valider), 0);
});

/* --------------------------------------------------------- 2. la lecture */

test('une ligne Total a zero est lue comme zero, avec sa valeur', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, { boutons: [bouton('Place order')], feuilles: ligne('Total', '0,00 EUR').feuilles, titres: [feuille('Order summary')] });

  const r = json(fgc.epicCheckoutReading());
  assert.deepEqual(r.totals, [{ l: 'Total', v: '0,00 EUR', k: 'zero' }]);
  assert.deepEqual(r.buttons, ['Place order']);
  assert.deepEqual(r.heads, ['Order summary']);
  assert.equal(r.role, 'pci');
  assert.equal(r.host, 'payment-website-pci.ol.epicgames.com');
  assert.equal(r.path, '/purchase');
});

test('une ligne Total non nulle est lue comme non nulle', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, { feuilles: ligne('Total', '19,99 EUR').feuilles });
  assert.equal(json(fgc.epicCheckoutReading()).totals[0].k, 'nonzero');
});

test('le libelle Total se reconnait dans la langue de la page, avec ou sans deux-points', () => {
  const { fgc, sandbox } = framePrestataire();
  for (const mot of ['Total', 'Total :', 'Order total', 'Gesamtsumme', 'Totale', 'Toplam', 'Razem', 'Итого', '合計']) {
    ecran(sandbox, { feuilles: ligne(mot, '0,00').feuilles });
    const r = json(fgc.epicCheckoutReading());
    assert.equal(r.totals.length, 1, mot);
    assert.equal(r.totals[0].k, 'zero', mot);
  }
});

test('un mot qui n\'est pas un total n\'en est pas un', () => {
  const { fgc, sandbox } = framePrestataire();
  for (const mot of ['Sous-total', 'Totally free', 'Subtotal', 'TVA incluse']) {
    ecran(sandbox, { feuilles: ligne(mot, '19,99 EUR').feuilles });
    assert.equal(json(fgc.epicCheckoutReading()).totals.length, 0, mot);
  }
});

test('"Gratuit" ou "Free" dans la ligne Total vaut zero', () => {
  const { fgc, sandbox } = framePrestataire();
  for (const mot of ['Free', 'Gratuit', 'Kostenlos']) {
    ecran(sandbox, { feuilles: ligne('Total', mot).feuilles });
    assert.equal(json(fgc.epicCheckoutReading()).totals[0].k, 'zero', mot);
  }
});

test('un total qui porte deux montants, ou aucun chiffre, est illisible : on ne devine pas', () => {
  const { fgc, sandbox } = framePrestataire();
  for (const valeur of ['0,00 EUR 19,99 EUR', 'bientot']) {
    ecran(sandbox, { feuilles: ligne('Total', valeur).feuilles });
    assert.equal(json(fgc.epicCheckoutReading()).totals[0].k, 'illisible', valeur);
  }
});

test('une ligne sans valeur a cote du libelle est illisible, pas zero', () => {
  const { fgc, sandbox } = framePrestataire();
  const seul = feuille('Total');
  seul.parentElement = { textContent: 'Total', children: [seul], parentElement: null };
  ecran(sandbox, { feuilles: [seul] });
  const r = json(fgc.epicCheckoutReading());
  assert.equal(r.totals[0].k, 'illisible');
  assert.equal(r.totals[0].v, '');
});

test('un conteneur qui porte tout le recapitulatif n\'est pas une ligne : on s\'arrete avant', () => {
  const { fgc, sandbox } = framePrestataire();
  const etiquette = feuille('Total');
  const resume = { textContent: 'Total Sous-total 19,99 EUR Remise -19,99 EUR TVA 0,00 EUR Frais divers', children: [etiquette], parentElement: null };
  etiquette.parentElement = resume;
  ecran(sandbox, { feuilles: [etiquette] });
  const r = json(fgc.epicCheckoutReading());
  assert.equal(r.totals[0].k, 'illisible', 'un total deduit d\'un recapitulatif entier serait faux');
});

test('les montants hors ligne Total sont releves : c\'est ainsi qu\'un libelle inconnu se voit', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, { feuilles: [feuille('19,99 EUR'), feuille('0,00 EUR'), feuille('Bonjour'), feuille('19,99 EUR')] });
  assert.deepEqual(json(fgc.epicCheckoutReading()).amounts, ['19,99 EUR', '0,00 EUR'], 'sans doublon, sans texte');
});

test('un element cache n\'est pas lu', () => {
  const { fgc, sandbox } = framePrestataire();
  const cache = ligne('Total', '19,99 EUR');
  cache.feuilles.forEach((f) => { f.offsetWidth = 0; f.offsetHeight = 0; f.getClientRects = () => []; });
  ecran(sandbox, { feuilles: cache.feuilles, boutons: [bouton('Place order'), Object.assign(bouton('Cache'), { offsetWidth: 0, offsetHeight: 0, getClientRects: () => [] })] });
  const r = json(fgc.epicCheckoutReading());
  assert.equal(r.totals.length, 0);
  assert.deepEqual(r.buttons, ['Place order']);
});

test('un bouton inactif est lu comme tel : "Pay now" grise n\'est pas "Pay now"', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, { boutons: [bouton('Pay now', { inactif: true }), bouton('Annuler')] });
  assert.deepEqual(json(fgc.epicCheckoutReading()).buttons, ['Pay now (inactif)', 'Annuler']);
});

test('les champs et les iframes de l\'ecran sont comptes : une frame carte bancaire se reconnait', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, { champs: [{}, {}, {}], iframes: [{}] });
  const r = json(fgc.epicCheckoutReading());
  assert.equal(r.inputs, 3);
  assert.equal(r.frames, 1);
});

test('la profondeur de la frame est lue, et -1 quand elle ne l\'est pas', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, {});
  /* Dans le harnais, window.parent n'existe pas : la lecture le dit sans lever d'erreur. */
  assert.equal(json(fgc.epicCheckoutReading()).depth, -1);
  const haut = {};
  haut.top = haut;
  const milieu = { top: haut, parent: haut };
  const bas = { top: haut, parent: milieu };
  sandbox.window = bas;
  assert.equal(json(fgc.epicCheckoutReading()).depth, 2);
});

/* ------------------------------------------------------ 3. ce qu'elle tait */

test('adresses electroniques et longues suites de chiffres sont masquees avant l\'envoi', () => {
  const { fgc, sandbox } = framePrestataire();
  ecran(sandbox, {
    boutons: [bouton('Payer avec joe@example.com'), bouton('Carte se terminant par 4970101234567890')],
    titres: [feuille('Commande 123456789')],
    feuilles: ligne('Total', '0,00 EUR 987654321').feuilles,
  });
  const tout = JSON.stringify(fgc.epicCheckoutReading());
  assert.ok(!/joe@example/.test(tout), tout);
  assert.ok(!/\d{5,}/.test(tout), tout);
});

test('le moteur et l\'extension nettoient pareil : la meme entree, la meme lecture', () => {
  const { fgc } = framePrestataire();
  const hostile = {
    host: 'h'.repeat(300), path: '/' + 'p'.repeat(300), depth: 7000, role: 'admin',
    buttons: Array.from({ length: 30 }, (_, i) => `bouton joe@example.com ${i} 123456789 ${'x'.repeat(100)}`),
    heads: ['a', 'b', 'c', 'd', 'e'],
    totals: [{ l: 'Total', v: '12345678', k: 'zero' }, { l: 'x', v: 'y', k: 'bizarre' }, null, 'texte'],
    amounts: Array.from({ length: 12 }, (_, i) => `${i},00 EUR`),
    inputs: 'beaucoup', frames: -40,
  };
  assert.equal(JSON.stringify(fgc.epicCleanReading(hostile)), JSON.stringify(cleanReading(hostile)));
});

/* ------------------------------------------------------------ 4. son cout */

test('une lecture par ecran : le meme ecran, relu, n\'est pas redit', () => {
  const { fgc, sandbox } = framePrestataire();
  fgc.CONFIG.epicCheckoutMeasureEveryMs = 0;
  ecran(sandbox, { boutons: [bouton('Place order')], feuilles: ligne('Total', '0,00 EUR').feuilles });
  const envois = captEnvois(sandbox);

  fgc.epicCheckoutMeasure();
  fgc.epicCheckoutMeasure();
  fgc.epicCheckoutMeasure();
  assert.equal(envois.length, 1);
  assert.equal(fgc.epicCheckoutMeasureCount(), 1);

  ecran(sandbox, { boutons: [bouton('Continuer')], feuilles: ligne('Total', '0,00 EUR').feuilles });
  fgc.epicCheckoutMeasure();
  assert.equal(envois.length, 2, 'un ecran qui change est redit');
});

test('six lectures au plus par frame', () => {
  const { fgc, sandbox } = framePrestataire();
  fgc.CONFIG.epicCheckoutMeasureEveryMs = 0;
  const envois = captEnvois(sandbox);
  for (let i = 0; i < 20; i++) {
    ecran(sandbox, { boutons: [bouton(`Etape ${i}`)] });
    fgc.epicCheckoutMeasure();
  }
  assert.equal(envois.length, fgc.CONFIG.epicCheckoutMeasureMax);
  assert.equal(fgc.CONFIG.epicCheckoutMeasureMax, 6);
});

test('au plus une lecture toutes les deux secondes', () => {
  const { fgc, sandbox } = framePrestataire();
  assert.equal(fgc.CONFIG.epicCheckoutMeasureEveryMs, 2000);
  const envois = captEnvois(sandbox);
  ecran(sandbox, { boutons: [bouton('Etape 1')] });
  fgc.epicCheckoutMeasure();
  ecran(sandbox, { boutons: [bouton('Etape 2')] });
  fgc.epicCheckoutMeasure();
  assert.equal(envois.length, 1, 'la seconde, tout de suite apres, attend');
});

test('chaque passe de la sentinelle mesure, sans que les passes ne se multiplient en messages', () => {
  const { fgc, sandbox } = framePrestataire();
  fgc.CONFIG.epicPaymentFrameRetrySameMs = 999999;
  fgc.CONFIG.epicCheckoutMeasureEveryMs = 0;
  ecran(sandbox, { boutons: [bouton('Valider la commande')] });
  const envois = captEnvois(sandbox);
  for (let i = 0; i < 30; i++) fgc.epicPaymentFramePass();
  assert.equal(envois.length, 1, 'trente passes, un seul ecran, un seul message');
  assert.equal(envois[0].fgcCheckoutReading.role, 'pci');
});

/* ------------------------------------ 5. le chemin : frame -> haut -> verdict */

function cadreDuHaut() {
  const ecouteurs = [];
  const { fgc, sandbox } = loadEngine({ hostname: 'store.epicgames.com', pathname: '/en-US/p/cardpocalypse', addEventListener: (type, f) => { if (type === 'message') ecouteurs.push(f); } });
  const envoyes = [];
  sandbox.chrome = { runtime: { sendMessage: (m) => envoyes.push(m) } };
  const recoit = (origin, data) => ecouteurs.forEach((f) => f({ origin, data }));
  return { fgc, sandbox, envoyes, recoit };
}

const lecturePci = () => ({ host: 'payment-website-pci.ol.epicgames.com', path: '/purchase', depth: 2, role: 'pci', buttons: ['Place order'], heads: [], totals: [{ l: 'Total', v: '0,00 EUR', k: 'zero' }], amounts: [], inputs: 0, frames: 0 });

test('le cadre du dessus garde ce que les frames d\'Epic lui disent, nettoye', () => {
  const { fgc, recoit } = cadreDuHaut();
  recoit('https://payment-website-pci.ol.epicgames.com', { fgcCheckoutReading: { ...lecturePci(), buttons: ['Pay joe@example.com'] } });
  recoit('https://store.epicgames.com', { fgcCheckoutReading: lecturePci() });
  const gardees = json(fgc.epicCheckoutReadings());
  assert.equal(gardees.length, 2);
  assert.ok(!JSON.stringify(gardees).includes('joe@example'));
});

test('il n\'ecoute que les hotes d\'Epic : une autre origine, un faux hote ou un message sans origine sont ignores', () => {
  const { fgc, recoit } = cadreDuHaut();
  recoit('https://evil.example.com', { fgcCheckoutReading: lecturePci() });
  recoit('https://epicgames.com.evil.example.com', { fgcCheckoutReading: lecturePci() });
  recoit('', { fgcCheckoutReading: lecturePci() });
  recoit('null', { fgcCheckoutReading: lecturePci() });
  assert.equal(fgc.epicCheckoutReadings().length, 0);
});

test('il ignore ce qui n\'est pas une lecture : texte, nombre, objet vide, autre message', () => {
  const { fgc, recoit } = cadreDuHaut();
  for (const data of ['texte', 42, null, {}, { fgcCheckoutReading: 'x' }, { fgcCheckoutReading: null }, { autre: true }]) {
    recoit('https://store.epicgames.com', data);
  }
  assert.equal(fgc.epicCheckoutReadings().length, 0);
});

test('il garde douze lectures au plus : les plus anciennes cedent', () => {
  const { fgc, recoit } = cadreDuHaut();
  for (let i = 0; i < 30; i++) recoit('https://store.epicgames.com', { fgcCheckoutReading: { ...lecturePci(), buttons: [`Etape ${i}`] } });
  const gardees = json(fgc.epicCheckoutReadings());
  assert.equal(gardees.length, 12);
  assert.deepEqual(gardees[11].buttons, ['Etape 29']);
  assert.deepEqual(gardees[0].buttons, ['Etape 18']);
});

test('le verdict emporte les lectures, tous verdicts confondus, puis les vide', () => {
  for (const verdict of ['claimed', 'failed', 'owned', 'challenge']) {
    const { fgc, envoyes, recoit } = cadreDuHaut();
    recoit('https://payment-website-pci.ol.epicgames.com', { fgcCheckoutReading: lecturePci() });
    fgc.sendToPilot({ type: 'fgc-verdict', verdict, plateforme: 'Epic Games' });
    assert.equal(envoyes[0].checkout.length, 1, verdict);
    assert.equal(envoyes[0].checkout[0].totals[0].k, 'zero', verdict);
    assert.equal(envoyes[0].verdict, verdict, 'le verdict lui-meme est intact');
    assert.equal(fgc.epicCheckoutReadings().length, 0, 'vide apres l\'envoi');
  }
});

test('sans lecture, le verdict n\'invente pas de champ ; un autre message n\'en emporte pas', () => {
  const { fgc, envoyes, recoit } = cadreDuHaut();
  fgc.sendToPilot({ type: 'fgc-verdict', verdict: 'claimed', plateforme: 'Epic Games' });
  assert.equal('checkout' in envoyes[0], false);

  recoit('https://store.epicgames.com', { fgcCheckoutReading: lecturePci() });
  fgc.sendToPilot({ type: 'fgc-inspection', verdict: 'failed' });
  assert.equal('checkout' in envoyes[1], false, 'une inspection n\'est pas un verdict');
  assert.equal(fgc.epicCheckoutReadings().length, 1, 'et elle ne vide rien');
});

test('un verdict qui porte deja ses lectures ne les remplace pas', () => {
  const { fgc, envoyes, recoit } = cadreDuHaut();
  recoit('https://store.epicgames.com', { fgcCheckoutReading: lecturePci() });
  fgc.sendToPilot({ type: 'fgc-verdict', verdict: 'claimed', plateforme: 'Epic Games', checkout: ['deja la'] });
  assert.deepEqual(envoyes[0].checkout, ['deja la']);
});

test('les frames d\'achat n\'ecoutent pas : elles parlent, elles ne gardent rien', () => {
  const ecouteurs = [];
  const { fgc } = framePrestataire({ addEventListener: (type, f) => { if (type === 'message') ecouteurs.push(f); } });
  assert.equal(ecouteurs.length, 0);
  assert.equal(fgc.epicCheckoutReadings().length, 0);
});
