/* La veille s'arretait avec la derniere fenetre.
 *
 * Le depot n'avait aucune infrastructure de permission optionnelle : pas de
 * clef `optional_permissions` dans les deux manifestes, pas un seul appel a
 * `permissions.request`, et la note du popup annoncait « seulement tant que
 * Chrome est ouvert » en dur, sans jamais proposer autre chose.
 *
 * Une nuance honnete, et elle vaut d'etre ecrite : la PREDICTION, elle, ne se
 * degrade pas pendant l'absence -- au-dela de vingt-quatre heures elle compte
 * l'observation sans la situer. Le manque est la couverture, pas
 * l'apprentissage.
 */
import { originPattern as homeOriginPattern } from '../watch/homeassistant.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import {
  OPTIONAL, PERMISSION, declaresOptional, describeBackground,
} from '../watch/permissions.js';

/* Le chemin se RESOUT depuis ce fichier, il ne s'ecrit pas.
 *
 * Un chemin absolu passe sur la machine ou il a ete ecrit et nulle part
 * ailleurs : ces trois tests etaient verts en local et rouges des le premier
 * push, sur une machine dont le disque ne s'appelle pas pareil. `import.meta.url`
 * connait sa propre position, et c'est la seule reference qui voyage. */
const manifeste = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));

/* -------------------------------------------------------- les manifestes */

test('Chrome declare la permission de fond comme optionnelle', () => {
  /* Demander une permission absente du manifeste echoue -- silencieusement
     dans certaines versions de Chrome, ce qui est le pire cas : la case se
     coche et rien ne change. */
  assert.ok(declaresOptional(manifeste('manifest.json'), OPTIONAL.BACKGROUND));
});

test('Firefox ne la declare pas, et c\'est voulu', () => {
  /* Il ne l'implemente pas. La declarer y ferait apparaitre une case a cocher
     sans effet, ce qui est pire qu'une case absente : elle ferait croire que
     la veille tourne. Meme raisonnement que `offscreen`, deja absent la-bas. */
  assert.equal(declaresOptional(manifeste('manifest.firefox.json'), OPTIONAL.BACKGROUND), false);
});

test('elle n\'est PAS dans les permissions obligatoires', () => {
  /* Une permission du manifeste s'accepte en bloc a l'installation. Celle-ci
     doit rester un choix pose apres coup, et retirable. */
  assert.ok(!manifeste('manifest.json').permissions.includes(OPTIONAL.BACKGROUND));
});

/* ------------------------------------------------------------ l'affichage */

test('accordee : on le dit, et la case reste decochable', () => {
  const d = describeBackground({ granted: true, supported: true });

  assert.equal(d.state, PERMISSION.GRANTED);
  assert.equal(d.toggle, true, 'ce qui s\'accorde se retire');
});

test('pas encore accordee : on la propose', () => {
  const d = describeBackground({ granted: false, supported: true });

  assert.equal(d.state, PERMISSION.OFFERED);
  assert.equal(d.toggle, true);
});

test('plateforme qui l\'ignore : aucune case, et une phrase qui l\'explique', () => {
  /* Cocher sans effet est la pire des trois situations : la case fait croire
     que la veille tourne pendant que le navigateur est ferme. */
  const d = describeBackground({ granted: false, supported: false });

  assert.equal(d.state, PERMISSION.UNSUPPORTED);
  assert.equal(d.toggle, false);
  assert.ok(d.note, 'une phrase, pas un silence');
});

test('chaque etat porte sa propre phrase', () => {
  /* Trois etats et deux phrases voudraient dire qu'on en confond deux. */
  const notes = [
    describeBackground({ granted: true }).note,
    describeBackground({ granted: false }).note,
    describeBackground({ supported: false }).note,
  ];

  assert.equal(new Set(notes).size, 3);
});

/* ------------------------------------- les hotes demandes (2.47.0) */

import { declaresOptionalOrigin } from '../watch/permissions.js';
import { GAMES_ORIGIN } from '../watch/playtime.js';
import { originPattern, newTopicUrl } from '../watch/phone.js';

for (const f of ['manifest.json', 'manifest.firefox.json']) {
  test(`${f} declare chaque hote que le code demande`, () => {
    /* De la 2.39.0 a la 2.46.0, le temps de jeu demandait steamcommunity.com
       sans qu'aucun manifeste ne le declare : Chrome refusait, la page disait
       « acces refuse », et personne ne l'a jamais lu. */
    const m = manifeste(f);
    assert.ok(declaresOptionalOrigin(m, GAMES_ORIGIN), GAMES_ORIGIN);
    assert.ok(declaresOptionalOrigin(m, originPattern(newTopicUrl(new Array(20).fill(3)))), 'ntfy.sh');
    assert.ok(declaresOptionalOrigin(m, 'https://ntfy.example.org:8443/*'), 'un serveur ntfy prive');
  });
}

// Le clair (http) etait refuse par le manifeste lui-meme. Home Assistant (2.116.0)
// tourne en http sur le reseau local, souvent par une adresse IP, et un motif de
// manifeste ne sait pas dire « les adresses privees » : l'hote joker http devient
// une permission OPTIONNELLE, comme son pendant https. La garantie change de
// place, elle ne disparait pas :
//   - jamais accordee a l'installation (host_permissions n'a aucun http) ;
//   - le code ne demande un hote en clair que s'il est LOCAL (homeUrl) ;
//   - tout le reste -- ntfy, Discord, Telegram -- reste en https seulement.
test('le clair n\'est jamais accorde d\'office, ni demande hors du reseau local', () => {
  for (const f of ['manifest.json', 'manifest.firefox.json']) {
    const m = manifeste(f);
    assert.ok(!(m.host_permissions || []).some((h) => h.startsWith('http://')), `${f} : aucun http a l'installation`);
    assert.ok(!(m.permissions || []).some((p) => String(p).startsWith('http://')), f);
  }
  // Le telephone : https seulement, quel que soit le manifeste.
  assert.equal(originPattern('http://ntfy.sh/fgc-test'), null);
  assert.equal(originPattern('http://192.168.1.20/fgc-test'), null);
  // La maison : le clair seulement sur un hote local.
  const id = 'fgc-9f3a1c7e5b2d4a6c8e0f';
  assert.equal(homeOriginPattern(`http://example.com/api/webhook/${id}`), null);
  assert.equal(homeOriginPattern(`http://8.8.8.8:8123/api/webhook/${id}`), null);
  assert.equal(homeOriginPattern(`http://192.168.1.20:8123/api/webhook/${id}`), 'http://192.168.1.20/*');
});

test('les hotes optionnels ne sont pas des hotes d\'office', () => {
  /* « https://*\/* » en permission OBLIGATOIRE donnerait a l'extension toutes
     les pages du web des l'installation. Optionnel, il ne donne que ce que
     l'utilisateur accorde, un hote a la fois. */
  for (const f of ['manifest.json', 'manifest.firefox.json']) {
    assert.ok(!manifeste(f).host_permissions.includes('https://*/*'), f);
  }
});

/* ------------------------------------------- l'accord de Firefox (2.161.0) */

import { asksDataConsent, secretConsentGiven, secretConsentRemoved, withSecretConsent } from '../watch/permissions.js';
import { pushToPhone } from '../watch/phone.js';
import { pushHome } from '../watch/homeassistant.js';

test('Firefox declare ce qui part, et demande a part l\'envoi d\'une cle', () => {
  const gecko = manifeste('manifest.firefox.json').browser_specific_settings.gecko;
  // Pays, langue et titres partent vers les magasins des la premiere veille : « none » serait faux.
  assert.deepEqual(gecko.data_collection_permissions, { required: ['locationInfo', 'websiteContent'], optional: ['authenticationInfo'] });
  assert.ok(Number.parseInt(gecko.strict_min_version, 10) >= 140, 'avant 140, Firefox n\'affiche pas cette declaration');
  assert.deepEqual(withSecretConsent(manifeste('manifest.firefox.json'), { origins: ['https://ntfy.sh/*'] }),
    { origins: ['https://ntfy.sh/*'], data_collection: ['authenticationInfo'] });
});

test('Chrome recoit la demande telle quelle : data_collection la ferait rejeter', () => {
  const m = manifeste('manifest.json');
  assert.equal(asksDataConsent(m), false);
  assert.deepEqual(withSecretConsent(m, { origins: ['https://ntfy.sh/*'] }), { origins: ['https://ntfy.sh/*'] });
  assert.equal(asksDataConsent(null), false);
});

test('l\'accord retire se reconnait, et le worker coupe ce qui en depend', () => {
  assert.equal(secretConsentRemoved({ data_collection: ['authenticationInfo'] }), true);
  assert.equal(secretConsentRemoved({ origins: ['https://ntfy.sh/*'] }), false);
  assert.equal(secretConsentRemoved(undefined), false);
  const worker = readFileSync(new URL('../background.js', import.meta.url), 'utf8');
  assert.match(worker, /permissions\.onRemoved\.addListener/);
  assert.match(worker, /\[KEY_PHONE\] = \{ \.\.\.raw\[KEY_PHONE\], on: false \}/);
});

test('associer un ordinateur demande l\'acces avant toute lecture', () => {
  const popup = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  assert.match(popup, /pcsEl\('start'\)\.addEventListener\('click', async \(\) => \{\s*if \(!await askRelayHost\(pcsServer\)\)/);
});

/** Un navigateur de test : le manifeste, et l'accord qu'il a (ou l'erreur qu'il jette). */
const navigateur = (fichier, contient) => ({
  runtime: { getManifest: () => manifeste(fichier) },
  permissions: { contains: contient },
  storage: { local: { get: async () => ({}), set: async () => {} } },
});

test('sans l\'accord, aucune cle ni adresse privee ne part, meme si l\'option est restee allumee', async () => {
  const envois = [];
  const fetch = async (u) => { envois.push(u); return { ok: true, status: 200, text: async () => '', json: async () => ({}) }; };
  const tel = { service: 'ntfy', url: 'https://ntfy.sh/essai', token: '' };
  for (const contient of [async () => false, async () => { throw new Error('inconnu'); }, async () => undefined]) {
    const chrome = navigateur('manifest.firefox.json', contient);
    assert.equal(await secretConsentGiven(chrome), false);
    assert.equal((await pushToPhone({ chrome, fetch, target: tel, msg: { title: 'a', message: 'b' }, now: 1 })).ok, false);
    assert.equal((await pushHome({ chrome, fetch, target: { url: 'http://maison.local/api/webhook/x' }, corps: { event: 'test' }, now: 1 })).ok, false);
  }
  assert.deepEqual(envois, []);

  // Accord donne, ou navigateur qui ne demande rien a part : l'envoi a lieu.
  await pushToPhone({ chrome: navigateur('manifest.firefox.json', async () => true), fetch, target: tel, msg: { title: 'a', message: 'b' }, now: 1 });
  await pushToPhone({ chrome: navigateur('manifest.json', async () => { throw new Error('data_collection inconnu'); }), fetch, target: tel, msg: { title: 'a', message: 'b' }, now: 1 });
  assert.equal(envois.length, 2);
});

test('le bot et la cle IsThereAnyDeal relisent l\'accord avant de partir, et un refus coupe l\'option', () => {
  const worker = readFileSync(new URL('../background.js', import.meta.url), 'utf8');
  assert.equal((worker.match(/await secretConsentGiven\(api\)/g) || []).length, 3);
  assert.equal((worker.match(/itadKey\(raw\[KEY_ITAD\]\)/g) || []).length, 2, 'un nouvel usage de la cle passe par le meme controle');
  const popup = readFileSync(new URL('../pages/popup.js', import.meta.url), 'utf8');
  assert.match(popup, /writePhone\(cible && !accorde \? \{ \.\.\.patch, on: false \} : patch\)/);
  assert.match(popup, /writeHome\(homeUrl\(adresse\) && !accorde \? \{ url: adresse, on: false \}/);
});
