/* Le tampon : la recompense, quand une offre passe a « recupere » sous les yeux.
   Le popup se reconstruit en entier : on reconnait les cartes de l'ancien rendu
   que le catalogue dit maintenant prises, on les tamponne avant de les retirer.
   A l'ouverture il n'y a pas d'ancienne carte : rien ne se rejoue jamais.
   Seul `transform` bouge ; rien en mouvement reduit. */

const WON = new Set(['claimed', 'redeemed']);
const played = new Set();

export function calm(win = globalThis) {
  return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Les cartes du rendu precedent dont l'offre vient d'etre prise. Chacune une seule fois. */
export function wonCards(cards, catalog) {
  return cards.filter((card) => {
    const key = card.dataset.key;
    const offer = catalog && catalog[key];
    if (!offer || !WON.has(offer.verdict) || played.has(key)) return false;
    played.add(key);
    return true;
  });
}

/* FRAPPE : 220 ms, l'elan, l'impact, une pose ecrasee, une pose de rebond. */
export const SLAM = [
  { transform: 'scale(2.2) rotate(-21deg)', offset: 0, easing: 'cubic-bezier(.5,0,1,.6)' },
  { transform: 'scale(.88) rotate(-8deg)', offset: 0.55, easing: 'steps(1,end)' },
  { transform: 'scale(1.07) rotate(-6.5deg)', offset: 0.76, easing: 'steps(1,end)' },
  { transform: 'scale(1) rotate(-8deg)', offset: 1 },
];
/* La carte encaisse dans son ombre, au moment de l'impact (120 ms). */
export const SHOCK = [
  { transform: 'translate(4px,4px)', offset: 0, easing: 'steps(1,end)' },
  { transform: 'translate(4px,4px)', offset: 0.34, easing: 'steps(1,end)' },
  { transform: 'translate(-1px,-1px)', offset: 0.67, easing: 'steps(1,end)' },
  { transform: 'none', offset: 1 },
];
/* Le temps de lire le tampon avant que la liste se refasse. */
export const HOLD_MS = 600;

export function playStamp(cards, label, doc = globalThis.document) {
  /* Pli ferme ou autre onglet : rien a tamponner, rien a attendre -- les chiffres basculeront quand meme.
     `offsetParent` ne voit pas un pli ferme, `checkVisibility` si. */
  cards = cards.filter((c) => (c.checkVisibility ? c.checkVisibility() : c.offsetParent !== null));
  if (!cards.length) return Promise.resolve();
  for (const card of cards) {
    const stamp = doc.createElement('span');
    stamp.className = 'stamp ok slam';
    stamp.textContent = label;
    card.append(stamp);
    stamp.animate(SLAM, { duration: 220 });
    card.animate(SHOCK, { duration: 130, delay: 120 });
  }
  return new Promise((resolve) => setTimeout(resolve, HOLD_MS));
}

/** Un chiffre qui a change bascule, comme un volet. Le texte final est deja pose. */
export function flipChanged(avant) {
  for (const [node, texte] of avant) {
    if (node.textContent === texte || !node.textContent) continue;
    node.animate([
      { transform: 'scaleY(.08)', offset: 0, easing: 'steps(1,end)' },
      { transform: 'scaleY(.4)', offset: 0.33, easing: 'steps(1,end)' },
      { transform: 'scaleY(.8)', offset: 0.67, easing: 'steps(1,end)' },
      { transform: 'none', offset: 1 },
    ], { duration: 104 });
  }
}
