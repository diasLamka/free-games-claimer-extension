/* Envoyer l'extension a Mozilla par son API, sans passer par le site.
 *
 *   node store/envoyer-firefox.mjs             relit tout ici, sans reseau
 *   node store/envoyer-firefox.mjs --essai     depose l'archive et lit le controle automatique ; rien n'est publie
 *   node store/envoyer-firefox.mjs --envoyer   cree la fiche, ou ajoute une version si elle existe : PUBLIC des que Mozilla accepte
 *
 * La cle se cree sur https://addons.mozilla.org/developers/addon/api/key/ et vit HORS du depot, dans
 * ~/mozilla-cle.txt (ou MOZILLA_CLE) : deux lignes, `issuer=` et `secret=`. Elle n'est jamais affichee.
 * API : https://mozilla.github.io/addons-server/topics/api/addons.html
 */
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const RACINE = new URL('../', import.meta.url);
const BASE = process.env.MOZILLA_API || 'https://addons.mozilla.org/api/v5/';
const mode = process.argv[2] || '';
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const octets = (p) => readFileSync(new URL(p, RACINE));
const texte = (p) => octets(p).toString('utf8').replace(/\r\n/g, '\n');

/* ------------------------------------------------------------- la fiche */

/** Les lignes coupees a la main pour etre lues ici se recollent ; listes et titres en capitales restent seuls. */
function recoller(t) {
  const lignes = [];
  for (const l of t.split('\n')) {
    const avant = lignes[lignes.length - 1];
    if (avant && avant.trim() && l.trim() && !l.startsWith('- ') && avant !== avant.toUpperCase()) lignes[lignes.length - 1] = `${avant.trimEnd()} ${l.trim()}`;
    else lignes.push(l);
  }
  return lignes.join('\n');
}
const blocs = (p) => [...texte(p).matchAll(/```\n([\s\S]*?)\n```/g)].map((m) => m[1]);

function fiche() {
  const manifeste = JSON.parse(texte('manifest.firefox.json'));
  const v = manifeste.version;
  const [resume, notes] = blocs('store/firefox.md');
  const [courtFr, longFr] = blocs('store/listing-fr.md');
  const [vieEn, vieFr] = texte('store/privacy.md').split('\n---\n').map((x) => x.replace(/^\[(Version française|English version)\].*\n/gm, '').trim());
  const depot = 'https://github.com/diasLamka/free-games-claimer-extension';
  return {
    version: v,
    id: manifeste.browser_specific_settings.gecko.id,
    extension: `dist/claimmygames-firefox-v${v}.zip`,
    source: `dist/claimmygames-firefox-code-source-v${v}.zip`,
    icone: 'icons/icon128.png',
    captures: [1, 2, 3, 4, 5].map((n) => `docs/images/capture-${n}-en.png`),
    notes,
    licence: 'GPL-3.0-only',
    infos: {
      name: { 'en-US': 'ClaimMyGames', fr: 'ClaimMyGames' },
      summary: { 'en-US': resume, fr: courtFr },
      description: { 'en-US': recoller(blocs('store/listing-en.md')[1]), fr: recoller(longFr) },
      homepage: { 'en-US': depot },
      categories: { firefox: ['games-entertainment', 'alerts-updates'] },
      default_locale: 'en-US',
      is_experimental: false,
      requires_payment: false,
    },
    aide: { 'en-US': `${depot}/issues` },
    vie: { 'en-US': vieEn, ...(vieFr ? { fr: vieFr } : {}) },
  };
}

function relire(f) {
  const soucis = [];
  for (const p of [f.extension, f.source, f.icone, ...f.captures]) if (!existsSync(new URL(p, RACINE))) soucis.push(`fichier absent : ${p}`);
  for (const [l, t] of Object.entries(f.infos.summary)) if (!t || t.length > 250) soucis.push(`resume ${l} : ${t ? t.length : 0} caracteres, 250 au plus`);
  for (const [l, t] of Object.entries(f.infos.description)) if (!t || t.length < 200) soucis.push(`description ${l} vide ou trop courte`);
  if (!f.notes || f.notes.length > 3000) soucis.push(`notes de relecture : ${f.notes ? f.notes.length : 0} caracteres, 3000 au plus`);
  if (!f.vie['en-US']) soucis.push('politique de confidentialite absente');
  return soucis;
}

/* --------------------------------------------------------------- l'acces */

function cle() {
  const chemin = process.env.MOZILLA_CLE || join(homedir(), 'mozilla-cle.txt');
  if (!existsSync(chemin)) throw new Error(`cle absente : ${chemin}`);
  const lu = Object.fromEntries(readFileSync(chemin, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
  if (!lu.issuer || !lu.secret) throw new Error(`cle incomplete : ${chemin} attend issuer= et secret=`);
  return lu;
}

/** Un jeton d'une minute par demande, comme le veut Mozilla (HS256, cinq minutes au plus). */
function jeton({ issuer, secret }) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const corps = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: issuer, jti: randomUUID(), iat, exp: iat + 60 })}`;
  return `${corps}.${createHmac('sha256', secret).update(corps).digest('base64url')}`;
}

function client(acces) {
  return async function demander(methode, chemin, corps = undefined, { absentOk = false } = {}) {
    const formulaire = corps instanceof FormData;
    const r = await fetch(new URL(chemin, BASE), {
      method: methode,
      headers: { Authorization: `JWT ${jeton(acces)}`, ...(corps && !formulaire ? { 'Content-Type': 'application/json' } : {}) },
      body: corps && !formulaire ? JSON.stringify(corps) : corps,
      signal: AbortSignal.timeout(180000),
    });
    const t = await r.text();
    if (absentOk && r.status === 404) return null;
    if (!r.ok) throw new Error(`${methode} ${chemin} : ${r.status} ${t.slice(0, 900)}`);
    return t ? JSON.parse(t) : null;
  };
}

function formulaire(champs) {
  const f = new FormData();
  for (const [nom, v] of Object.entries(champs)) {
    if (v && v.fichier) f.append(nom, new Blob([octets(v.fichier)], { type: v.type }), v.fichier.split('/').pop());
    else f.append(nom, String(v));
  }
  return f;
}

/* --------------------------------------------------------------- l'envoi */

/** Depose l'archive et attend le controle automatique. Sans suite, Mozilla l'oublie : rien n'est publie. */
async function deposer(api, f) {
  let u = await api('POST', 'addons/upload/', formulaire({ upload: { fichier: f.extension, type: 'application/zip' }, channel: 'listed' }));
  for (let i = 0; i < 60 && !u.processed; i++) { await pause(Number(process.env.MOZILLA_PAUSE || 3000)); u = await api('GET', `addons/upload/${u.uuid}/`); }
  if (!u.processed) throw new Error('le controle automatique n\'a pas repondu en trois minutes');
  const messages = ((u.validation && u.validation.messages) || []);
  const compte = (type) => messages.filter((m) => m.type === type).length;
  console.log(`controle : ${u.valid ? 'accepte' : 'REFUSE'} -- ${compte('error')} erreur(s), ${compte('warning')} avertissement(s)`);
  for (const m of messages.filter((x) => x.type === 'error' || !u.valid)) console.log(`  ${m.type} ${m.file || ''}:${m.line || ''} ${m.message}`);
  if (!u.valid) throw new Error('archive refusee par le controle automatique');
  return u.uuid;
}

/** Une etape annexe ratee n'annule pas l'envoi : elle se dit, et se finit sur le site. */
async function annexe(nom, faire) {
  try { await faire(); console.log(`${nom} : fait`); return true; } catch (e) { console.log(`${nom} : A FINIR SUR LE SITE -- ${e.message}`); return false; }
}

async function envoyer(api, f) {
  const fiche = `addons/addon/${encodeURIComponent(f.id)}/`;
  const existe = await api('GET', fiche, undefined, { absentOk: true });
  const uuid = await deposer(api, f);
  const version = { upload: uuid, license: f.licence, compatibility: ['firefox'], approval_notes: f.notes };
  let v;
  if (existe) {
    v = await api('POST', `${fiche}versions/`, version);
    console.log(`version ${f.version} : ajoutee a la fiche existante`);
  } else {
    const cree = await api('POST', 'addons/addon/', { ...f.infos, version });
    v = cree.version || cree.latest_unlisted_version || cree.current_version;
    console.log(`fiche creee : ${cree.url || f.id}`);
  }
  // Tout de suite apres : Mozilla exige les sources, et l'API ne les prend pas dans la meme demande.
  const numero = (v && v.id) || `v${f.version}`;
  let ok = await annexe('code source', () => api('PATCH', `${fiche}versions/${numero}/`, formulaire({ source: { fichier: f.source, type: 'application/zip' } })));
  if (existe) return ok;
  ok = await annexe('politique de confidentialite', () => api('PATCH', `${fiche}eula_policy/`, { privacy_policy: f.vie })) && ok;
  ok = await annexe('adresse d\'aide', () => api('PATCH', fiche, { support_url: f.aide })) && ok;
  ok = await annexe('icone', () => api('PATCH', fiche, formulaire({ icon: { fichier: f.icone, type: 'image/png' } }))) && ok;
  for (const [i, c] of f.captures.entries()) {
    ok = await annexe(`capture ${i + 1}`, () => api('POST', `${fiche}previews/`, formulaire({ image: { fichier: c, type: 'image/png' }, position: i }))) && ok;
  }
  return ok;
}

try {
  const f = fiche();
  const soucis = relire(f);
  if (soucis.length) throw new Error(soucis.join('\n'));
  console.log(`ClaimMyGames ${f.version} (${f.id}) : fichiers et textes prets`);
  if (mode === '--essai' || mode === '--envoyer') {
    const api = client(cle());
    const moi = await api('GET', 'accounts/profile/');
    console.log(`compte : ${moi.display_name || '(sans nom public)'}`);
    if (mode === '--essai') await deposer(api, f);
    else if (!(await envoyer(api, f))) process.exitCode = 2;
  } else if (mode) throw new Error(`option inconnue : ${mode}`);
} catch (e) { console.error(`ECHEC : ${e.message}`); process.exitCode = 1; }
