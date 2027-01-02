/* L'appel des magasins, a l'ecran : une case par source, en bande de chantier tant qu'elle se fait attendre, qui bascule sur
 * OK ou KO a sa vraie reponse. Le modele est dans watch/roll-call.js ; ici, du DOM et rien d'autre. */
import { ANSWER } from '../watch/roll-call.js';
import { calm } from './tampon.js';

/** Le nom d'une case : court, comme sur l'appli. Une source sans nom court est « Divers » (l'agregateur). */
const SHORT = Object.freeze({
  'epic-api': 'EPIC', gog: 'GOG', steam: 'STEAM', luna: 'LUNA', 'epic-mobile': 'MOBILE', fab: 'FAB', indiegala: 'INDIEGALA',
});

/** La reponse bascule comme un volet ; une source muette secoue sa case. Par poses tenues, une seule fois. */
export const FLAP = Object.freeze([{ transform: 'rotateX(-90deg)' }, { transform: 'none' }]);
export const SHAKE = Object.freeze(['-5px', '4px', '-2px', '0'].map((x) => ({ transform: `translateX(${x})`, easing: 'step-end' })));

export function paintRoll(host, view, { t, doc = document, still = calm() }) {
  const names = view.cells.map((c) => c.name).join(' ');
  if (host.dataset.names !== names) {
    host.dataset.names = names;
    host.textContent = '';
    for (const c of view.cells) {
      const cell = doc.createElement('div');
      const label = doc.createElement('span');
      const state = doc.createElement('b');
      label.className = 'roll-name';
      label.textContent = SHORT[c.name] || t('rollOthers');
      state.className = 'roll-state';
      cell.append(label, state);
      host.append(cell);
    }
  }
  view.cells.forEach((c, i) => {
    const cell = host.children[i];
    const turned = cell.dataset.state === ANSWER.WAIT && c.state !== ANSWER.WAIT;
    if (cell.dataset.state === c.state) return;
    cell.dataset.state = c.state;
    cell.className = `roll-cell ${c.state}`;
    const state = cell.children[1];
    state.textContent = c.state === ANSWER.WAIT ? '' : c.state === ANSWER.OK ? 'OK' : 'KO';
    if (!turned || still) return;
    if (c.state === ANSWER.OK) state.animate(FLAP, { duration: 220, easing: 'steps(6)' });
    else cell.animate(SHAKE, { duration: 200 });
  });
}
