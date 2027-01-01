/* Les captures de la vraie interface, nourrie de jeux inventes (jaquettes.mjs), dans un Chrome sans fenetre et sans reseau. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createPreviewServer } from '../../build/preview.mjs';
import { makeOffer, STATES } from '../../watch/offer.js';
import { KEYS } from '../../watch/storage.js';
import { KEY_LIBRARY, makeEntry } from '../../watch/library.js';
import { jaquette } from './jaquettes.mjs';

const HEURE = 3600e3;
const JOUR = 24 * HEURE;
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// Titre, magasin, temps restant, prix.
const OFFERTS = [
  ['Neon Harbor', 'epic', 5 * HEURE + 12 * 60e3, 19.99], ['Star Courier', 'epic', 2 * JOUR + 3 * HEURE, 24.99], ['Paper Kingdoms', 'gog', 3 * JOUR + 7 * HEURE, 9.99],
  ['Moss & Iron', 'amazon', 6 * JOUR + 2 * HEURE, 29.99], ['Deep Lantern', 'steam', 8 * JOUR + 9 * HEURE, 14.99],
];
// Titre, magasin, pris il y a, prix.
const PRIS = [['Tiny Volcano', 'epic', 3 * HEURE, 12.99], ['Ghost Tram', 'gog', 2 * JOUR, 19.99], ['Clockwork Orchard', 'amazon', 5 * JOUR, 24.99]];
const ADRESSES = {
  epic: (s) => `https://store.epicgames.com/p/${s}`, gog: (s) => `https://www.gog.com/game/${s}`,
  steam: () => 'https://store.steampowered.com/app/480/', amazon: (s) => `https://luna.amazon.com/claims/${s}`,
};

function donnees(langue) {
  const now = Date.now();
  const prix = (p) => (langue === 'fr' ? `${String(p).replace('.', ',')} €` : `$${p}`);
  const image = (t) => `https://cdn1.epicgames.com/demo/${slug(t)}.svg`;
  return {
    [KEYS.OFFERS]: Object.fromEntries(OFFERTS.map(([t, m, reste, p]) => [`${m}:${slug(t)}`, {
      ...makeOffer({
        source: m === 'epic' ? 'epic-api' : m, sourceId: slug(t), store: m, storeId: slug(t), title: t, url: ADRESSES[m](slug(t)),
        end: now + reste + 55e3, worth: prix(p), keepable: true, image: image(t), seenAt: now - 2 * HEURE, updatedAt: now - HEURE,
      }),
      state: STATES.CONFIRMED, catalogKey: `${m}:${slug(t)}`, seen: true,
    }])),
    [KEY_LIBRARY]: Object.fromEntries(PRIS.map(([t, m, age, p]) => [`${m}:${slug(t)}`, makeEntry({
      store: m, id: slug(t), title: t, url: ADRESSES[m](slug(t)), worth: prix(p), wsrc: 'store', image: image(t), ts: now - age, status: 'claimed',
    })])),
    [KEYS.SETTINGS]: { autonomousClaim: true, gogAutoClaim: false },
    'veille:ui': { onboarded: true },
    'veille:etat': { lastCycle: now - 4 * 60e3 },
    'veille:pays': langue === 'fr' ? 'FR' : 'US',
    'veille:langue': langue === 'fr' ? 'fr-FR' : 'en-US',
  };
}

/** Un Chrome jetable, pilote par son protocole : aucune dependance a installer. */
export async function navigateur() {
  const profil = mkdtempSync(join(tmpdir(), 'visuels-'));
  const chemin = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const proc = spawn(chemin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', '--hide-scrollbars', '--disable-lcd-text', 'about:blank'], { stdio: 'ignore' });
  let adresse = null;
  for (let i = 0; i < 80 && !adresse; i++) {
    await pause(250);
    try { const [port, suite] = readFileSync(join(profil, 'DevToolsActivePort'), 'utf8').trim().split('\n'); adresse = `ws://127.0.0.1:${port.trim()}${suite.trim()}`; } catch { /* pas encore pret */ }
  }
  if (!adresse) { proc.kill(); throw new Error('Chrome n\'a pas demarre (variable CHROME : son chemin)'); }
  const prise = new WebSocket(adresse);
  await new Promise((r) => { prise.onopen = r; });
  let n = 0;
  const attente = new Map();
  const envoyer = (method, params = {}, sessionId = undefined) => new Promise((ok, non) => {
    const id = ++n;
    attente.set(id, (m) => (m.error ? non(new Error(`${method} : ${m.error.message}`)) : ok(m.result)));
    prise.send(JSON.stringify({ id, method, params, sessionId }));
  });
  prise.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); return; }
    if (m.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = m.params;
    const svg = request.url.includes('/demo/') ? jaquette(request.url.split('/').pop().replace('.svg', '')) : null;
    const reponse = svg
      ? envoyer('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }], body: Buffer.from(svg).toString('base64') }, m.sessionId)
      : envoyer('Fetch.failRequest', { requestId, errorReason: 'Failed' }, m.sessionId);
    reponse.catch(() => {});
  };
  return {
    async page(largeur, hauteur, echelle = 1) {
      const { targetId } = await envoyer('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await envoyer('Target.attachToTarget', { targetId, flatten: true });
      const x = (m, p) => envoyer(m, p, sessionId);
      await x('Page.enable');
      await x('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
      await x('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: echelle, mobile: false });
      const js = async (expression) => {
        const r = await x('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
        return r.result.value;
      };
      return {
        js,
        async aller(url, attendre = 2500) { await x('Page.navigate', { url }); await pause(attendre); },
        async transparente() { await x('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); },
        async photo(clip, format = { format: 'png' }) { return (await x('Page.captureScreenshot', { ...format, captureBeyondViewport: true, ...(clip ? { clip: { scale: 1, ...clip } } : {}) })).data; },
      };
    },
    async fin() { await envoyer('Browser.close').catch(() => {}); await pause(600); proc.kill(); rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
  };
}

/** Ni numero de version (il vieillit), ni animation, et toutes les jaquettes chargees avant la photo. */
const PREPARE = `const s=document.createElement('style');s.textContent='#version{visibility:hidden!important}*{animation:none!important;transition:none!important}';document.head.append(s);
document.querySelectorAll('img').forEach(i=>{i.loading='eager'});`;
const CHARGEES = `for(let i=0;i<40;i++){const l=[...document.querySelectorAll('.game img')];if(l.length&&l.every(x=>x.complete&&x.naturalWidth))break;await new Promise(r=>setTimeout(r,150))}await new Promise(r=>setTimeout(r,300));`;
const REGLAGES = `document.getElementById('tab-settings').click();document.querySelectorAll('#pane-settings .fold').forEach(f=>{f.open=f.contains(document.getElementById('autonomous'))});document.querySelectorAll('#fold-claim details').forEach(f=>{f.open=true});`;
const RECTS = `const R=(e)=>{const b=e.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,w:b.width,h:b.height}};`;

/**
 * Deux longues photos par langue : l'onglet Jeux et les Reglages, avec la place de ce qu'on y decoupera.
 * @returns {{jeux: {image, h, cartes, fin}, reglages: {image, h, prendre, adulte}}}
 */
export async function captures(chrome, langue) {
  const serveur = createPreviewServer({ data: donnees(langue), lang: langue });
  await new Promise((r) => { serveur.listen(0, '127.0.0.1', r); });
  const adresse = `http://127.0.0.1:${serveur.address().port}/pages/popup.html`;
  const vue = async (avant, rects) => {
    const p = await chrome.page(400, 600, 3);
    await p.aller(adresse);
    await p.js(`(async()=>{${PREPARE}${CHARGEES}${avant}await new Promise(r=>setTimeout(r,500))})()`);
    const places = await p.js(`(()=>{${RECTS}return {h:document.documentElement.scrollHeight,${rects}}})()`);
    const image = await p.photo({ x: 0, y: 0, width: 400, height: places.h }, { format: 'webp', quality: 92 });
    return { ...places, image: `data:image/webp;base64,${image}` };
  };
  try {
    const [jeux, reglages] = await Promise.all([
      vue('', "cartes:[...document.querySelectorAll('#games .game')].map(R),fin:R(document.getElementById('timecode'))"),
      vue(REGLAGES, "prendre:R(document.getElementById('fold-claim')),adulte:R(document.getElementById('skip-adult').closest('label'))"),
    ]);
    return { jeux, reglages };
  } finally { serveur.close(); }
}
