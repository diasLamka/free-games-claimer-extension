/* Huit jaquettes de jeux INVENTES, dessinees en SVG, pour les images des magasins.
 * Aucune marque, aucun vrai jeu : une fiche ne doit rien emprunter a un editeur. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const police = readFileSync(fileURLToPath(new URL('../../pages/fonts/archivo-black-400.woff2', import.meta.url))).toString('base64');

/** Un hasard qui rend toujours la meme chose : deux constructions donnent la meme image. */
function hasard(graine) {
  let h = graine;
  return (a = 0, b = 1) => { h = (h * 1103515245 + 12345) % 2147483648; return a + (h / 2147483648) * (b - a); };
}
const fois = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const degrade = (id, ...c) => `<linearGradient id="${id}" x2="0" y2="1">${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient>`;
const halo = (id, c) => `<radialGradient id="${id}"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;

function etoiles(r, n, hauteur) {
  return fois(n, () => `<circle cx="${r(0, 640).toFixed(0)}" cy="${r(0, hauteur).toFixed(0)}" r="${r(0.6, 2).toFixed(1)}" fill="#fff" opacity="${r(0.3, 1).toFixed(2)}"/>`);
}

/** Le titre, en lettres de jaquette : une ombre epaisse, puis la lettre. */
function titre(lignes, { x = 320, y, taille = 62, couleur = '#fff', ombre = '#000', ancre = 'middle', pente = 0 }) {
  return lignes.map((l, i) => {
    const pose = `x="${x}" y="${y + i * taille * 0.92}" font-size="${taille}" text-anchor="${ancre}"`;
    return `<g transform="skewY(${pente})"><text ${pose} fill="${ombre}" stroke="${ombre}" stroke-width="12" stroke-linejoin="round" transform="translate(4 5)">${l}</text><text ${pose} fill="${couleur}">${l}</text></g>`;
  }).join('');
}

function engrenage(x, y, r, dents, couleur, coeur) {
  const d = fois(dents, (i) => `<rect x="${-r * 0.14}" y="${-r * 1.22}" width="${r * 0.28}" height="${r * 0.4}" rx="2" transform="rotate(${(360 / dents) * i})"/>`);
  return `<g transform="translate(${x} ${y})" fill="${couleur}">${d}<circle r="${r}"/><circle r="${r * 0.62}" fill="${coeur}"/><circle r="${r * 0.24}"/>${fois(3, (i) => `<rect x="${-r * 0.07}" y="${-r * 0.7}" width="${r * 0.14}" height="${r * 1.4}" transform="rotate(${i * 60})"/>`)}</g>`;
}

const SCENES = {
  'neon-harbor': (r) => ({
    defs: degrade('ciel', '#12063a', '#5a1a8c', '#ff4fa3') + degrade('eau', '#2a0d5c', '#0a0424') + halo('h', '#ff9be0'),
    corps: `<rect width="640" height="250" fill="url(#ciel)"/>${etoiles(r, 50, 110)}<circle cx="455" cy="150" r="150" fill="url(#h)" opacity=".55"/><circle cx="455" cy="150" r="62" fill="#ffe3c2"/>
${fois(15, (i) => { const x = i * 46 - 10, h = r(60, 165), y = 250 - h; return `<rect x="${x}" y="${y}" width="${r(38, 52)}" height="${h}" fill="${i % 2 ? '#1a0b47' : '#24105c'}"/>${fois(Math.floor(h / 18), (k) => fois(3, (m) => (r() > 0.45 ? `<rect x="${x + 7 + m * 12}" y="${y + 10 + k * 17}" width="6" height="8" fill="${['#ffe14d', '#4df3ff', '#ff6ad5'][Math.floor(r(0, 3))]}"/>` : '')))}`; })}
<rect y="250" width="640" height="110" fill="url(#eau)"/>${fois(46, () => `<rect x="${r(0, 620)}" y="${r(256, 356)}" width="${r(14, 70)}" height="2.5" fill="${['#ff6ad5', '#4df3ff', '#ffd08a'][Math.floor(r(0, 3))]}" opacity="${r(0.25, 0.8)}"/>`)}
<path d="M70 268H232L206 306H98Z" fill="#090320"/><rect x="118" y="234" width="66" height="36" fill="#150a3a"/><rect x="126" y="242" width="14" height="12" fill="#ffe14d"/><rect x="148" y="242" width="14" height="12" fill="#ffe14d"/><path d="M150 234V190L196 228Z" fill="#4df3ff" opacity=".85"/><rect x="84" y="274" width="130" height="4" fill="#ff4fa3"/>`,
    titre: titre(['NEON', 'HARBOR'], { x: 28, y: 84, ancre: 'start', taille: 72, couleur: '#4df3ff', ombre: '#1b0650' }),
  }),
  'clockwork-orchard': (r) => ({
    defs: degrade('ciel', '#ffcf6b', '#ff8d4a', '#d8453a') + halo('h', '#fff3c4'),
    corps: `<rect width="640" height="360" fill="url(#ciel)"/><circle cx="320" cy="210" r="230" fill="url(#h)" opacity=".7"/><path d="M0 268Q160 214 330 262T640 240V360H0Z" fill="#a3322f"/>
${[[110, 1], [545, 1.08], [325, 0.62]].map(([x, s]) => `<g transform="translate(${x} 320) scale(${s})"><path d="M-15 0C-10 -60 -18 -96 -48 -126L-36 -132C-16 -112 -8 -100 0 -84C8 -106 20 -120 42 -134L50 -126C22 -100 12 -62 17 0Z" fill="#4a1a1c"/>${fois(9, () => `<ellipse cx="${r(-70, 70)}" cy="${r(-190, -130)}" rx="${r(34, 50)}" ry="${r(26, 38)}" fill="${['#5b7f2e', '#7a9b36', '#48692a'][Math.floor(r(0, 3))]}"/>`)}${engrenage(-52, -148, 20, 9, '#ffd24a', '#8c4a17')}${engrenage(38, -172, 25, 10, '#ffb52e', '#7a3b12')}${engrenage(58, -122, 15, 8, '#ffe07a', '#8c4a17')}${engrenage(-12, -124, 13, 8, '#ffcf3f', '#7a3b12')}</g>`).join('')}
<path d="M0 312Q200 284 400 314T640 304V360H0Z" fill="#5e1b22"/>${engrenage(250, 348, 34, 12, '#d98a24', '#5e1b22')}${engrenage(312, 356, 22, 10, '#ffb52e', '#5e1b22')}`,
    titre: titre(['CLOCKWORK', 'ORCHARD'], { y: 74, taille: 64, couleur: '#fff6d8', ombre: '#6d1d1d' }),
  }),
  'paper-kingdoms': () => ({
    defs: degrade('ciel', '#bfe9ff', '#fdf3df') + '<filter id="o" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-opacity=".38"/></filter>',
    corps: `<rect width="640" height="360" fill="url(#ciel)"/><g filter="url(#o)"><circle cx="520" cy="86" r="44" fill="#ffd34f"/></g><g filter="url(#o)" fill="#fff"><path d="M40 96a24 24 0 0 1 46-10 20 20 0 0 1 36 10z"/><path d="M420 150a20 20 0 0 1 38-8 17 17 0 0 1 30 8z"/></g>
<g filter="url(#o)"><path d="M0 250L120 170 230 236 360 150 490 232 640 166V360H0Z" fill="#8fc7d8"/></g>
<g filter="url(#o)"><path d="M214 320V196H232V180H244V196H262V180H274V196H290V148L320 96 350 148V196H366V180H378V196H396V180H408V196H426V320Z" fill="#f4694c"/><path d="M308 320V272a12 12 0 0 1 24 0V320Z" fill="#7c2338"/><rect x="312" y="160" width="16" height="24" rx="8" fill="#7c2338"/><path d="M320 96V62L356 74 320 84" fill="#ffd34f"/><rect x="240" y="224" width="14" height="22" rx="7" fill="#7c2338"/><rect x="386" y="224" width="14" height="22" rx="7" fill="#7c2338"/></g>
<g filter="url(#o)"><path d="M0 290Q110 232 232 288T470 284 640 262V360H0Z" fill="#4fa58a"/></g><g filter="url(#o)"><path d="M0 326Q150 286 320 324T640 306V360H0Z" fill="#2c6e63"/></g>
<g filter="url(#o)" fill="#1f5148"><path d="M70 322L96 246 122 322Z"/><path d="M112 328L132 268 152 328Z"/><path d="M528 318L556 240 584 318Z"/></g>`,
    titre: titre(['PAPER KINGDOMS'], { y: 58, taille: 50, couleur: '#fff', ombre: '#7c2338' }),
  }),
  'star-courier': (r) => ({
    defs: degrade('ciel', '#04101f', '#0d2f4f', '#17607a') + '<linearGradient id="p" x2="1" y2="1"><stop stop-color="#ffb36b"/><stop offset="1" stop-color="#c22f5f"/></linearGradient>' + halo('h', '#7ffcff'),
    corps: `<rect width="640" height="360" fill="url(#ciel)"/>${etoiles(r, 130, 360)}<g transform="translate(500 120)"><path d="M-150 30A150 34 -14 0 1 150 -40" fill="none" stroke="#ffd9a0" stroke-width="12" opacity=".5"/><circle r="88" fill="url(#p)"/><path d="M-84 -22Q0 6 86 -18M-80 30Q0 62 78 36" stroke="#fff" stroke-opacity=".22" stroke-width="13" fill="none"/><path d="M150 -40A150 34 -14 0 1 -150 30" fill="none" stroke="#ffe9c4" stroke-width="12"/></g>
<g transform="translate(250 244) rotate(-16)"><ellipse cx="-118" rx="120" ry="24" fill="url(#h)" opacity=".9"/><path d="M-70 -14L-190 0 -70 14Z" fill="#d8ffff"/><path d="M-80 -34L20 -36 122 0 20 36 -80 34Z" fill="#f2f4f7"/><path d="M-80 0H122L20 36-80 34Z" fill="#b9c4d2"/><path d="M-50 -34L-92 -86-20 -36Z" fill="#ff5a3c"/><path d="M-50 34L-92 86-20 36Z" fill="#c93a24"/><path d="M28 -20L78 -3 28 0Z" fill="#0c2b45"/><rect x="-62" y="-12" width="58" height="24" fill="#ffd23f"/><path d="M-62 -12L-33 4-4 -12" fill="none" stroke="#0c2b45" stroke-width="4"/></g>`,
    titre: titre(['STAR', 'COURIER'], { x: 26, y: 78, ancre: 'start', taille: 66, couleur: '#ffd23f', ombre: '#04101f' }),
  }),
  'moss-iron': (r) => ({
    defs: degrade('ciel', '#d7f0c0', '#7fbf8a', '#2f6b55') + halo('h', '#fbffd8'),
    corps: `<rect width="640" height="360" fill="url(#ciel)"/><circle cx="440" cy="96" r="190" fill="url(#h)"/>${fois(16, (i) => `<rect x="${i * 44 + r(-12, 12)}" y="0" width="${r(10, 24)}" height="330" fill="#2f6b55" opacity="${r(0.2, 0.5)}"/>`)}
<g transform="translate(440 210)"><path d="M-92 -52H92L108 92H-108Z" fill="#5d6d72"/><path d="M-92 -52H0V92H-108Z" fill="#72858a"/><rect x="-56" y="-142" width="112" height="82" rx="14" fill="#72858a"/><path d="M0 -142H42a14 14 0 0 1 14 14V-74a14 14 0 0 1 -14 14H0Z" fill="#5d6d72"/><rect x="-42" y="-116" width="84" height="26" rx="13" fill="#16282b"/><circle cx="-19" cy="-103" r="9" fill="#c8ff4d"/><circle cx="19" cy="-103" r="9" fill="#c8ff4d"/><path d="M-92 -44L-142 -20-152 84-114 86-106 10Z" fill="#657679"/><path d="M92 -44L142 -20 152 84 114 86 106 10Z" fill="#4f5e62"/><circle cy="14" r="27" fill="#16282b"/><circle cy="14" r="17" fill="#c8ff4d"/><path d="M-60 -142Q-38 -164-14 -150T36 -152 62 -134L58 -118Q40 -132 20 -126T-22 -124-58 -118Z" fill="#4f8f2e"/><path d="M-98 -52Q-60 -72-30 -56T38 -58 96 -50L92 -30Q60 -42 32 -30T-30 -32-96 -26Z" fill="#5da035"/><g fill="#ffdf5a"><circle cx="-34" cy="-148" r="5"/><circle cx="34" cy="-146" r="5"/><circle cx="62" cy="-50" r="5"/></g></g>
<path d="M0 300Q120 262 262 300T520 296 640 280V360H0Z" fill="#1f4a35"/>${fois(44, () => { const x = r(0, 640), h = r(18, 50); return `<path d="M${x} 360Q${x + 4} ${360 - h} ${x + r(-16, 18)} ${346 - h}Q${x + 10} ${360 - h} ${x + 11} 360Z" fill="${r() > 0.5 ? '#2f7040' : '#14362a'}"/>`; })}`,
    titre: titre(['MOSS', '&amp; IRON'], { x: 28, y: 92, ancre: 'start', taille: 72, couleur: '#f4ffd6', ombre: '#1f4a35' }),
  }),
  'deep-lantern': (r) => ({
    defs: degrade('ciel', '#0f8a9c', '#0a4d70', '#04172e') + '<linearGradient id="f"><stop stop-color="#fff3a8" stop-opacity=".95"/><stop offset="1" stop-color="#fff3a8" stop-opacity="0"/></linearGradient>',
    corps: `<rect width="640" height="360" fill="url(#ciel)"/>${fois(6, (i) => `<path d="M${i * 120 - 40} 0h50l-90 360h-90z" fill="#fff" opacity=".05"/>`)}<path d="M282 206L640 96V330Z" fill="url(#f)"/>
<g transform="translate(190 212)"><rect x="-22" y="-84" width="52" height="40" rx="8" fill="#e8a317"/><path d="M6 -84V-112H30" stroke="#e8a317" stroke-width="9" fill="none"/><ellipse rx="112" ry="52" fill="#ffc52e"/><path d="M-112 0A112 52 0 0 0 112 0Z" fill="#dd8f12"/><g fill="#062a44" stroke="#fff0b8" stroke-width="6"><circle cx="-36" r="17"/><circle cx="14" r="17"/></g><circle cx="76" r="24" fill="#fffbe0" stroke="#a8620a" stroke-width="7"/><path d="M-104 0L-146 -32V32Z" fill="#a8620a"/></g>
${fois(26, () => `<circle cx="${r(20, 620)}" cy="${r(20, 320)}" r="${r(2, 7)}" fill="none" stroke="#bff6ff" stroke-width="1.6" opacity="${r(0.3, 0.8)}"/>`)}<g fill="#ff7a59"><path d="M470 196q22-18 44 0-22 18-44 0m40 0l16-11v22z"/><path d="M540 246q18-14 36 0-18 14-36 0m33 0l13-9v18z"/></g>
<path d="M0 326L60 292 130 330 220 302 330 338 430 300 540 334 640 296V360H0Z" fill="#020c1a"/>${fois(10, (i) => `<path d="M${i * 68 + 20} 360q-14-34 0-60 14 26 4 60z" fill="#0d6b66"/>`)}`,
    titre: titre(['DEEP LANTERN'], { y: 66, taille: 62, couleur: '#fff3a8', ombre: '#04223a' }),
  }),
  'tiny-volcano': (r) => ({
    defs: degrade('ciel', '#3a1c5e', '#b8407a', '#ffb06a') + degrade('mer', '#3b6fc9', '#1b2f6e') + halo('h', '#ffdd6e'),
    corps: `<rect width="640" height="270" fill="url(#ciel)"/><circle cx="330" cy="130" r="150" fill="url(#h)" opacity=".75"/>${fois(9, (i) => `<circle cx="${330 + Math.sin(i) * 62 + r(-24, 24)}" cy="${94 - i * 12}" r="${26 + i * 2.4}" fill="#5b3a63" opacity=".8"/>`)}
<path d="M172 276L282 138H378L488 276Z" fill="#5a3346"/><path d="M330 138H378L488 276H360Z" fill="#43243a"/><path d="M282 138H378L398 166 376 190 360 168 342 214 322 172 302 188 264 162Z" fill="#ff7a2e"/><path d="M290 138H370L360 152H300Z" fill="#ffe36e"/>${fois(18, () => { const a = r(-1.1, 1.1), d = r(30, 120); return `<circle cx="${330 + Math.sin(a) * d}" cy="${138 - Math.cos(a) * d}" r="${r(3, 8)}" fill="${r() > 0.5 ? '#ffe36e' : '#ff7a2e'}"/>`; })}
<rect y="264" width="640" height="96" fill="url(#mer)"/><ellipse cx="330" cy="276" rx="212" ry="20" fill="#ffd98f"/><g stroke="#6b3f2a" stroke-width="8" fill="none"><path d="M188 274q-4-36 10-60"/><path d="M470 274q6-34-8-56"/></g><g fill="#3fae6a"><path d="M198 214q-38-12-50 14 26-12 50-14 2 24-10 42 24-14 10-42 28 0 40 22 4-34-40-22 10-26 34-22-26-14-34 22z"/><path d="M462 218q-34-12-46 12 24-10 46-12 2 22-8 38 22-12 8-38 26 0 36 20 4-30-36-20z"/></g>${fois(16, () => `<rect x="${r(0, 600)}" y="${r(300, 352)}" width="${r(20, 60)}" height="3" rx="1.5" fill="#fff" opacity=".45"/>`)}`,
    titre: titre(['TINY VOLCANO'], { y: 340, taille: 58, couleur: '#ffe36e', ombre: '#3a1c5e' }),
  }),
  'ghost-tram': (r) => ({
    defs: degrade('ciel', '#0b1524', '#22405a', '#6c9aa0') + halo('h', '#fff6c9') + '<linearGradient id="b" x2="0" y2="1"><stop stop-color="#cfe9e6" stop-opacity="0"/><stop offset="1" stop-color="#cfe9e6" stop-opacity=".75"/></linearGradient>',
    corps: `<rect width="640" height="360" fill="url(#ciel)"/><circle cx="96" cy="84" r="34" fill="#f3f7e4"/><circle cx="110" cy="76" r="31" fill="#15283c"/>${fois(12, (i) => { const h = r(70, 170), x = i * 56 - 8; return `<path d="M${x} 320V${320 - h}l26-26 26 26V320Z" fill="#0f2033" opacity=".85"/>${r() > 0.5 ? `<rect x="${x + 18}" y="${338 - h}" width="11" height="15" fill="#ffd97a" opacity=".7"/>` : ''}`; })}
<path d="M0 116Q320 138 640 108" stroke="#0a1320" stroke-width="3" fill="none"/><g transform="translate(350 226)"><path d="M0 -102V-88M-22 -104H22" stroke="#0a1320" stroke-width="6"/><rect x="-162" y="-90" width="324" height="152" rx="22" fill="#2b8c86"/><rect x="-162" y="0" width="324" height="62" rx="18" fill="#e9dcb4"/><rect x="-162" y="-8" width="324" height="13" fill="#123a3e"/>${fois(5, (i) => `<rect x="${-142 + i * 59}" y="-68" width="46" height="50" rx="6" fill="#ffe9a0"/>`)}<path d="M-24 -18v-22q0-16 13-16t13 16v22l-6.500-7-6.500 7-6.500-7z" fill="#fff"/><circle cx="-16" cy="-40" r="2.600" fill="#123a3e"/><circle cx="-6" cy="-40" r="2.600" fill="#123a3e"/><circle cx="138" cy="32" r="13" fill="#fffbe0"/><circle cx="138" cy="32" r="84" fill="url(#h)" opacity=".8"/><circle cx="-92" cy="66" r="19" fill="#0a1320"/><circle cx="92" cy="66" r="19" fill="#0a1320"/></g>
<rect y="296" width="640" height="64" fill="#0d1a29"/><path d="M0 312H640M0 330H640" stroke="#7fa6aa" stroke-width="3"/><rect y="220" width="640" height="140" fill="url(#b)"/>`,
    titre: titre(['GHOST TRAM'], { y: 78, x: 372, taille: 62, couleur: '#e6fff9', ombre: '#0b1524' }),
  }),
};

export const TITRES = Object.keys(SCENES);

/** `nue` : sans son titre, pour l'appli, qui pose le logo du magasin a cet endroit. */
export function jaquette(slug, { nue = false } = {}) {
  const faire = SCENES[slug];
  if (!faire) return null;
  const s = faire(hasard(slug.length * 7919 + slug.charCodeAt(0)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="1280" height="720"><defs><style>@font-face{font-family:J;src:url(data:font/woff2;base64,${police})}text{font-family:J}</style>${s.defs}</defs>${s.corps}${nue ? '' : s.titre}</svg>`;
}
