/* L'avis « appareil non compatible » d'Epic sur une fiche Android ouverte depuis un PC (2.150.0). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEngine } from './harness.mjs';

const { fgc } = loadEngine();

/** Une boite de dialogue minimale : un texte, des boutons. */
function page(text, ...labels) {
  const box = { textContent: `${text} ${labels.join(' ')}`, parentElement: null };
  const buttons = labels.map((label) => ({ textContent: label, parentElement: box }));
  return { buttons, root: { querySelectorAll: () => buttons } };
}

test('le bouton « Continuer » est trouve, que la phrase dise l\'appareil avant ou apres', () => {
  for (const [text, label] of [
    ['Ce produit n\u2019est pas compatible avec votre appareil.', 'Continuer'],
    ['Appareil non compatible', 'Continuer'],
    ['Votre appareil n\'est pas pris en charge', 'Continuer quand m\u00eame'],
    ['Device not supported', 'Continue'],
    ['This product is not compatible with your device.', 'CONTINUE'],
    ['Dieses Ger\u00e4t ist nicht kompatibel.', 'Weiter'],
  ]) {
    const p = page(text, 'Annuler', label);
    assert.equal(fgc.findDeviceNoticeButton(p.root), p.buttons[1], text);
  }
});

test('aucun autre « Continuer » n\'est touche', () => {
  for (const p of [
    page('Contenu reserve aux adultes. Voulez-vous continuer ?', 'Continuer'),
    page('Votre appareil a ete reconnu.', 'Continuer'),
    page('Ce produit n\'est pas compatible avec votre appareil.', 'Acheter'),
    page(`Appareil non compatible ${'x'.repeat(900)}`, 'Continuer'),
  ]) {
    assert.equal(fgc.findDeviceNoticeButton(p.root), null);
  }
});
