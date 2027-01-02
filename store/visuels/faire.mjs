/* Les images des fiches Chrome et Firefox.
 *
 *   node store/visuels/faire.mjs
 *   node store/visuels/faire.mjs --jaquettes <dossier>   les jaquettes en PNG, pour VitrineScreenshotTest (appli Android)
 *   node store/visuels/faire.mjs --github <dossier>      les images du README, avec les captures rendues par ce test
 *
 * Ecrit docs/images/ (5 captures par langue, 2 tuiles, l'icone de fiche) et store/visuels/visuels.html, la meme chose
 * dans une page autonome avec un bouton par image. Vraie interface, jeux inventes, aucun nom de navigateur : les memes
 * images servent aux deux magasins.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

import { captures, navigateur } from './captures.mjs';
import { jaquette, TITRES } from './jaquettes.mjs';
import { LOGOS } from '../../lib/store-logos.js';

const racine = new URL('../../', import.meta.url);
const lire = (p) => readFileSync(new URL(p, racine));
const police = (f) => `url(data:font/woff2;base64,${lire(`pages/fonts/${f}`).toString('base64')})`;
const svg = (x) => `data:image/svg+xml;base64,${Buffer.from(x).toString('base64')}`;
const ICONE = svg(lire('icons/icon.svg'));

export const TEXTES = {
  en: {
    t1: 'Free games,<br>claimed<br>for you', s1: 'Epic and Amazon Luna on their own. GOG and Steam one click away.',
    t2: 'Stop missing free games', avant: 'Before', apres: 'After', s2a: 'Four stores to check. You forget, it ends.', s2b: 'One list. Epic and Luna claimed on their own.', rate: 'Ended', pris: 'Claimed',
    t3: 'See what<br>ends first', s3: 'Every giveaway, soonest to end on top.', n3a: 'Time left', n3b: 'Price you save',
    t4: 'You set<br>the rules', s4: 'GOG and Steam stay off until you say so. Filters skip DLC, adult or AI-made games.',
    t5: 'Free.<br>No ads.<br>No tracking.', p5: [['No account to create', 'It uses your open store sessions.'], ['Nothing is sent to us', 'We do not even have a server.'], ['Open source', 'Anyone can read the code.']], c5: ['Add it', 'Sign in to your stores', 'Done'],
    tuile: 'Free games,<br>claimed for you',
  },
  fr: {
    t1: 'Les jeux<br>offerts, pris<br>pour vous', s1: 'Epic et Amazon Luna tout seuls. GOG et Steam à un clic.',
    t2: 'Ne ratez plus un jeu offert', avant: 'Avant', apres: 'Après', s2a: 'Quatre magasins à surveiller. On oublie, c’est fini.', s2b: 'Une seule liste. Epic et Luna récupérés tout seuls.', rate: 'Terminé', pris: 'Récupéré',
    t3: 'Voyez ce qui<br>finit bientôt', s3: 'Tous les jeux offerts, les plus urgents en premier.', n3a: 'Temps restant', n3b: 'Prix économisé',
    t4: 'C’est vous<br>qui décidez', s4: 'GOG et Steam restent coupés tant que vous ne dites pas oui. Des filtres écartent DLC, jeux adultes ou faits par IA.',
    t5: 'Gratuit.<br>Sans pub.<br>Sans pistage.', p5: [['Aucun compte à créer', 'Elle utilise vos magasins connectés.'], ['Rien ne nous est envoyé', 'Nous n’avons même pas de serveur.'], ['Code source ouvert', 'Tout le monde peut le lire.']], c5: ['Ajoutez-la', 'Connectez vos magasins', 'C’est prêt'],
  },
};

const STYLE = `@font-face{font-family:A;src:${police('archivo-black-400.woff2')}}@font-face{font-family:M;src:${police('space-mono-400.woff2')}}@font-face{font-family:M;font-weight:700;src:${police('space-mono-700.woff2')}}
.v,.v *{margin:0;padding:0;box-sizing:border-box}.v{position:relative;overflow:hidden;font-family:M;color:#000;background:#e6ff00}.v>*{position:absolute}
.c{width:1280px;height:800px}.petite{width:440px;height:280px}.large{width:1400px;height:560px}
.v h1{font:400 84px/1 A;letter-spacing:-.02em}.v p{font-size:29px;line-height:1.38}.noir{background:#000;color:#fff}.noir h1{color:#e6ff00}
.marque{display:flex;align-items:center;gap:16px;font:400 30px/1 A}.marque img{width:60px;height:60px}.noir .marque img{border-radius:22%;box-shadow:0 0 0 3px #e6ff00}
.cadre{border:6px solid #000;box-shadow:14px 14px 0 #000;background:#000}.noir .cadre{border-color:#fff;box-shadow:14px 14px 0 #e6ff00}
.coupe{background-repeat:no-repeat}.jaq{border:6px solid #000;box-shadow:9px 9px 0 #000;background-size:cover;display:block}
.tampon{position:absolute;left:50%;top:68%;font:400 40px/1 A;padding:10px 16px;border:5px solid;white-space:nowrap;text-transform:uppercase;transform:translate(-50%,-50%) rotate(-9deg)}
.etiq{font:700 24px/1 M;background:#e6ff00;color:#000;padding:13px 17px;border:4px solid #000;white-space:nowrap}
.bande{display:inline-block;font:400 34px/1 A;padding:11px 18px;text-transform:uppercase}`;

/** Un morceau d'une longue capture, agrandi `k` fois : le meme fichier sert a tous les decoupages. */
const coupe = (classe, z, k) => `<div class="coupe ${classe}" style="width:${z.w * k}px;height:${z.h * k}px;background-size:${400 * k}px auto;background-position:${-z.x * k}px ${-z.y * k}px"></div>`;
const pose = (x, y, quoi, plus = '', classe = '') => `<div class="${classe}" style="left:${x}px;top:${y}px;${plus}">${quoi}</div>`;
const jaq = (nom, l, plus = '', dedans = '') => `<div class="jaq j-${nom}" style="width:${l}px;height:${Math.round((l * 9) / 16)}px;position:relative;${plus}">${dedans}</div>`;
const use = (mot, couleurs) => `<span class="tampon" style="${couleurs}">${mot}</span>`;
const marque = (x, y) => pose(x, y, `<img src="${ICONE}" alt="">ClaimMyGames`, '', 'marque');

function planches(l, cap) {
  const t = TEXTES[l];
  const J = `jeux-${l}`;
  const R = `reglages-${l}`;
  const [c1, c2, c3] = cap.jeux.cartes;
  const marge = (c, m = 5) => ({ x: c.x - m, y: c.y - m, w: c.w + 2 * m + 3, h: c.h + 2 * m + 5 });
  const zoom = { x: 8, y: cap.jeux.fin.y - 8, w: 384, h: c1.y + c1.h + 14 - cap.jeux.fin.y };
  const k3 = 700 / zoom.h;
  const z3 = { x: 1232 - zoom.w * k3, y: 50 };
  const dans = (x, y) => [z3.x + 6 + (x - zoom.x) * k3, z3.y + (y - zoom.y) * k3];
  const pr = cap.reglages.prendre;
  const regle = { x: 0, y: pr.y - 10, w: 400, h: cap.reglages.adulte.y + cap.reglages.adulte.h + 14 - pr.y };
  const k4 = Math.min(1.62, 700 / regle.h);
  return [
    ['1', `<div class="v c">${marque(72, 66)}${pose(72, 196, `<h1 style="font-size:78px">${t.t1}</h1>`)}${pose(72, 520, `<p>${t.s1}</p>`, 'width:500px')}
${pose(978, 120, coupe(J, marge(c2), 0.7), 'transform:rotate(6deg)', 'cadre')}${pose(972, 424, coupe(J, marge(c3), 0.7), 'transform:rotate(-5deg)', 'cadre')}
${pose(610, 74, coupe(J, { x: 0, y: 0, w: 400, h: c1.y + c1.h + 12 }, 1), '', 'cadre')}</div>`],
    ['2', `<div class="v c" style="background:#fff">${pose(640, 0, '', 'width:640px;height:800px;background:#e6ff00')}${pose(0, 0, `<h1 style="font-size:66px;color:#e6ff00">${t.t2}</h1>`, 'width:1280px;height:168px;background:#000;display:flex;align-items:center;justify-content:center')}
${pose(60, 212, `<span class="bande" style="background:#000;color:#fff">${t.avant}</span>`)}${pose(700, 212, `<span class="bande" style="background:#000;color:#e6ff00">${t.apres}</span>`)}
${pose(56, 306, jaq('clockwork-orchard', 330, 'filter:grayscale(1) contrast(.8)', use(t.rate, 'color:#000;background:#fff')), 'transform:rotate(-5deg)')}${pose(252, 446, jaq('ghost-tram', 340, 'filter:grayscale(1) contrast(.8)', use(t.rate, 'color:#000;background:#fff')), 'transform:rotate(4deg)')}
${pose(700, 300, jaq('star-courier', 330, '', use(t.pris, 'color:#e6ff00;background:#000;border-color:#e6ff00')))}${pose(886, 454, jaq('neon-harbor', 340, '', use(t.pris, 'color:#e6ff00;background:#000;border-color:#e6ff00')))}
${pose(60, 690, `<p style="font-size:26px">${t.s2a}</p>`, 'width:530px')}${pose(700, 690, `<p style="font-size:26px;font-weight:700">${t.s2b}</p>`, 'width:530px')}</div>`],
    ['3', (() => {
      const [, yt] = dans(0, cap.jeux.fin.y + cap.jeux.fin.h / 2);
      const [xp, yp] = dans(c1.x + 8, c1.y + c1.h - 46);
      return `<div class="v c noir">${marque(72, 66)}${pose(72, 196, `<h1>${t.t3}</h1>`)}${pose(72, 400, `<p>${t.s3}</p>`, 'width:500px')}
${pose(z3.x, z3.y, coupe(J, zoom, k3), '', 'cadre')}${pose(1206, yt - 28, t.n3a, 'transform:translateX(-100%);background:#fff;font-size:22px', 'etiq')}
${pose(xp - 8, yp - 17, '', `width:${102 * k3}px;height:${31 * k3}px;border:6px solid #000`)}${pose(z3.x - 60, yp + 1, '', `width:${xp - z3.x + 54}px;height:6px;background:#000;box-shadow:0 0 0 3px #e6ff00`)}${pose(z3.x - 50, yp - 24, t.n3b, 'transform:translateX(-100%);font-size:28px', 'etiq')}</div>`;
    })()],
    ['4', `<div class="v c">${marque(72, 66)}${pose(72, 220, `<h1 style="font-size:76px">${t.t4}</h1>`)}${pose(72, 410, `<p>${t.s4}</p>`, 'width:470px')}${pose(Math.round(1222 - regle.w * k4), Math.round(400 - (regle.h * k4) / 2), coupe(R, regle, k4), '', 'cadre')}</div>`],
    ['5', `<div class="v c noir">${marque(72, 66)}${pose(72, 206, `<h1 style="font-size:${l === 'en' ? 86 : 78}px;line-height:1.1">${t.t5}</h1>`)}
${t.p5.map(([a, b], i) => pose(660, 82 + i * 164, `<b style="font:400 31px/1.1 A;display:block;margin-bottom:12px">${a}</b><span style="font-size:22px;line-height:1.3;display:block">${b}</span>`, 'width:540px;height:138px;background:#fff;color:#000;padding:26px 26px 0;box-shadow:10px 10px 0 #e6ff00')).join('')}
${pose(0, 620, t.c5.map((x, i) => `<span style="display:flex;align-items:center;gap:16px"><i style="font:400 32px/56px A;width:56px;height:56px;text-align:center;background:#000;color:#e6ff00">${i + 1}</i>${x}</span>`).join(''), 'width:1280px;height:180px;background:#e6ff00;color:#000;display:flex;align-items:center;justify-content:space-between;padding:0 72px;font:400 33px/1 A')}</div>`],
  ].map(([n, html]) => ({ nom: `capture-${n}-${l}`, l: 1280, h: 800, html }));
}

function tuiles() {
  const t = TEXTES.en;
  return [
    { nom: 'tuile-440x280', l: 440, h: 280, html: `<div class="v petite">${pose(26, 26, `<img src="${ICONE}" alt="" style="width:92px;height:92px;display:block">`)}${pose(134, 51, 'ClaimMyGames', 'font:400 34px/1.2 A;letter-spacing:-.02em')}${pose(0, 146, `<span>${t.tuile}</span>`, 'width:440px;height:134px;background:#000;color:#e6ff00;font:400 36px/1.12 A;display:flex;align-items:center;padding:0 28px')}</div>` },
    { nom: 'tuile-1400x560', l: 1400, h: 560, html: `<div class="v large">${pose(80, 74, `<img src="${ICONE}" alt="" style="width:92px;height:92px">ClaimMyGames`, 'font-size:46px;gap:22px', 'marque')}${pose(80, 228, `<h1 style="font-size:80px">${t.tuile}</h1>`)}${pose(80, 428, '<p style="font-weight:700">Epic · GOG · Amazon Luna · Steam</p>')}
${pose(800, 52, jaq('star-courier', 310), 'transform:rotate(-6deg)')}${pose(1058, 84, jaq('moss-iron', 310), 'transform:rotate(7deg)')}${pose(792, 290, jaq('deep-lantern', 310), 'transform:rotate(5deg)')}${pose(1050, 318, jaq('neon-harbor', 310), 'transform:rotate(-5deg)')}</div>` },
  ];
}

/** Les images du README et l'apercu des liens : la meme charte, avec le telephone. `tel-1..3` : jeux, grille sombre, butin. */
function github(l) {
  const t = { en: ['Free games,<br>claimed for you', 'Browser extension + Android app', 'Your phone<br>does it too', 'Same games, same list, kept in sync with your computers.'],
    fr: ['Les jeux offerts,<br>pris pour vous', 'Extension + appli Android', 'Le téléphone<br>aussi', 'Les mêmes jeux, la même liste, à jour avec vos ordinateurs.'] }[l];
  const logo = (m) => `<svg viewBox="${LOGOS[m][0]}" style="width:34px;height:34px;display:block"><path d="${LOGOS[m][1]}" fill="#000"/></svg>`;
  const magasins = ['epic', 'gog', 'amazon', 'steam'].map((m) => `<span style="display:block;padding:12px;background:#fff;box-shadow:5px 5px 0 #e6ff00">${logo(m)}</span>`).join('');
  const tel = (n, x, y, k, plus = '') => pose(x, y, '', `width:${400 * k}px;height:${860 * k}px;background-size:cover;border:7px solid #000;box-shadow:0 0 0 4px #fff,16px 16px 0 4px #e6ff00;${plus}`, `tel-${n}`);
  const haut = (h, y) => `<div class="v noir" style="width:1280px;height:${h}px">${marque(64, y)}${pose(64, y + 100, `<h1 style="font-size:${l === 'en' ? 66 : 60}px;line-height:1.05">${t[0]}</h1>`)}
${pose(64, y + 260, `<p style="font-size:25px">${t[1]}</p>`)}${pose(64, y + 322, magasins, 'display:flex;gap:20px')}
${pose(716, 40, jaq('star-courier', 300, 'box-shadow:9px 9px 0 #e6ff00'), 'transform:rotate(-7deg)')}${pose(694, h - 232, jaq('neon-harbor', 300, 'box-shadow:9px 9px 0 #e6ff00'), 'transform:rotate(5deg)')}
${tel(1, 964, 44, 0.66)}</div>`;
  return [
    { nom: `github-banniere-${l}`, l: 1280, h: 500, html: haut(500, 52) },
    ...(l === 'en' ? [{ nom: 'github-apercu', l: 1280, h: 640, html: haut(640, 112) }] : []),
    { nom: `github-appli-${l}`, l: 1280, h: 720, html: `<div class="v" style="width:1280px;height:720px">${pose(56, 190, `<h1 style="font-size:${l === 'en' ? 50 : 46}px;line-height:1.08">${t[2]}</h1>`)}${pose(56, 330, `<p style="font-size:23px">${t[3]}</p>`, 'width:320px')}
${[1, 2, 3].map((n, i) => tel(n, 416 + i * 284, [88, 54, 88][i], 0.66, 'box-shadow:12px 12px 0 #000')).join('')}</div>` },
  ];
}

/** Dans la page : dessine le visuel dans un canvas a sa taille exacte, puis l'enregistre en PNG sans couche alpha (Chrome la
    refuse, et `toBlob` en met toujours une) : trois octets par point, compresses par le navigateur. */
const EXPORT = `async function image(nom){const v=document.querySelector('[data-nom="'+nom+'"]'),n=v.firstElementChild,l=+v.dataset.l,h=+v.dataset.h;
const x=new XMLSerializer().serializeToString(n),css=document.getElementById('dessin').textContent;
const s='<svg xmlns="http://www.w3.org/2000/svg" width="'+l+'" height="'+h+'"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style><![CDATA['+css+']]></style>'+x+'</div></foreignObject></svg>';
const i=new Image();i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);await i.decode();await new Promise(r=>setTimeout(r,400));const c=document.createElement('canvas');c.width=l;c.height=h;c.getContext('2d',{alpha:false}).drawImage(i,0,0);return c}
const T=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n});
const bloc=(nom,d)=>{const o=new Uint8Array(12+d.length),v=new DataView(o.buffer);v.setUint32(0,d.length);o.set(new TextEncoder().encode(nom),4);o.set(d,8);let c=~0;for(let i=4;i<8+d.length;i++)c=T[(c^o[i])&255]^(c>>>8);v.setUint32(8+d.length,~c);return o};
async function png(c){const l=c.width,h=c.height,p=c.getContext('2d').getImageData(0,0,l,h).data,b=new Uint8Array(h*(1+l*3));let o=0;for(let y=0,i=0;y<h;y++){b[o++]=0;for(let x=0;x<l;x++,i+=4){b[o++]=p[i];b[o++]=p[i+1];b[o++]=p[i+2]}}
const z=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()),t=new Uint8Array(13),v=new DataView(t.buffer);v.setUint32(0,l);v.setUint32(4,h);t[8]=8;t[9]=2;
return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),bloc('IHDR',t),bloc('IDAT',z),bloc('IEND',new Uint8Array())],{type:'image/png'})}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const noms=b.dataset.tout!==undefined?[...document.querySelectorAll('[data-nom]')].map(v=>v.dataset.nom):[b.dataset.png];const dit=b.textContent;b.disabled=true;
for(const n of noms){b.textContent=n;const c=await image(n);const a=document.createElement('a');a.href=URL.createObjectURL(await png(c));a.download=n+'.png';a.click();await new Promise(r=>setTimeout(r,300))}b.textContent=dit;b.disabled=false})`;

const chrome = await navigateur();
try {
  if (process.argv[2] === '--jaquettes') {
    for (const t of TITRES) {
      const p = await chrome.page(1280, 720);
      await p.js(`document.documentElement.innerHTML='<body style="margin:0"><img src="${svg(jaquette(t, { nue: true }))}" style="display:block">';document.images[0].decode()`);
      writeFileSync(join(process.argv[3], `${t}.png`), Buffer.from(await p.photo({ x: 0, y: 0, width: 1280, height: 720 }), 'base64'));
    }
    await chrome.fin();
    process.exit(0);
  }
  if (process.argv[2] === '--github') {
    for (const l of ['en', 'fr']) {
      const p = await chrome.page(1280, 800);
      const fonds = ['star-courier', 'neon-harbor'].map((n) => `.j-${n}{background-image:url(${svg(jaquette(n))})}`)
        .concat([1, 2, 3].map((n) => `.tel-${n}{background-image:url(data:image/png;base64,${readFileSync(join(process.argv[3], `appli-${n}-${l}.png`)).toString('base64')})}`)).join('');
      for (const v of github(l)) {
        await p.js(`document.documentElement.innerHTML=${JSON.stringify(`<head><style>${STYLE}${fonds}</style></head><body style="margin:0">${v.html}</body>`)};document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,1200)))`);
        writeFileSync(new URL(`docs/images/${v.nom}.png`, racine), Buffer.from(await p.photo({ x: 0, y: 0, width: v.l, height: v.h }), 'base64'));
        console.log(v.nom);
      }
    }
    await chrome.fin();
    process.exit(0);
  }
  const [en, fr] = [await captures(chrome, 'en'), await captures(chrome, 'fr')];
  const fonds = Object.entries({ en, fr }).flatMap(([l, c]) => [`.jeux-${l}{background-image:url(${c.jeux.image})}`, `.reglages-${l}{background-image:url(${c.reglages.image})}`])
    .concat(['neon-harbor', 'star-courier', 'moss-iron', 'deep-lantern', 'tiny-volcano', 'ghost-tram', 'clockwork-orchard'].map((n) => `.j-${n}{background-image:url(${svg(jaquette(n))})}`)).join('\n');
  const tous = [...planches('en', en), ...planches('fr', fr), ...tuiles()];
  const page = `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Images de ClaimMyGames</title><style id="dessin">${STYLE}\n${fonds}</style>
<style>body{margin:0;padding:32px;background:#ddd;font:16px/1.5 system-ui,sans-serif}section{margin:0 0 36px}.tete{display:flex;gap:16px;align-items:center;margin-bottom:10px}button{font:600 15px system-ui;background:#000;color:#e6ff00;border:0;padding:10px 16px;cursor:pointer}button:focus-visible{outline:3px solid #0057ff;outline-offset:2px}</style></head><body>
<h1>Images de ClaimMyGames</h1><p>Chaque bouton enregistre l’image à sa taille exacte. Les mêmes fichiers sont déjà dans <code>docs/images</code>.</p><p><button data-tout>Tout enregistrer</button></p>
${tous.map((v) => `<section><div class="tete"><button data-png="${v.nom}">Enregistrer</button><b>${v.nom}.png</b> ${v.l} × ${v.h}</div><div data-nom="${v.nom}" data-l="${v.l}" data-h="${v.h}">${v.html}</div></section>`).join('\n')}
<script>${EXPORT}</script></body></html>\n`;
  const fichier = new URL('visuels.html', import.meta.url);
  writeFileSync(fichier, page);

  const p = await chrome.page(1500, 900);
  await p.aller(pathToFileURL(fileURLToPath(fichier)).href, 2500);
  for (const v of tous) {
    const z = await p.js(`(()=>{const b=document.querySelector('[data-nom="${v.nom}"]').firstElementChild.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY}})()`);
    writeFileSync(new URL(`docs/images/${v.nom}.png`, racine), Buffer.from(await p.photo({ ...z, width: v.l, height: v.h }), 'base64'));
  }
  // L'icone de la fiche : 96 px de dessin, 16 px de vide autour, comme le demande Chrome.
  const i = await chrome.page(128, 128);
  await i.transparente();
  await i.js(`document.documentElement.innerHTML='<body style="margin:0;background:transparent"><img src="${ICONE}" style="display:block;width:96px;height:96px;margin:16px">';document.images[0].decode()`);
  writeFileSync(new URL('docs/images/icone-fiche-128.png', racine), Buffer.from(await i.photo({ x: 0, y: 0, width: 128, height: 128 }), 'base64'));
  console.log(`${tous.length + 1} images dans docs/images`);
} finally { await chrome.fin(); }
process.exit(0);
