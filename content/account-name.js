/* Le pseudo du compte ouvert sur la page d'un magasin (2.164.0).
 *
 * « Recupere » ne dit pas SUR QUEL compte, et quelqu'un qui en a deux s'en apercoit trop tard. Chaque magasin affiche
 * deja ce nom dans sa barre : on le lit la, sans requete ni clic.
 *
 * Il reste sur cet ordinateur : ni journal, ni rapport, ni relais, ni sauvegarde. Un pseudo, jamais un identifiant de
 * connexion ou une adresse -- un texte qui ressemble a une adresse est ignore.
 */
(function () {
  'use strict';
  try { if (window.top !== window.self) return; } catch (e) { return; }

  var api = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;
  var PREFIX = 'veille:compte:';
  var REFRESH_MS = 10 * 60 * 1000;
  var TRIES = 12;
  var host = location.hostname;
  var store = /(^|\.)epicgames\.com$/.test(host) ? 'epic' : /(^|\.)gog\.com$/.test(host) ? 'gog'
    : host === 'store.steampowered.com' ? 'steam' : null;
  if (!store) return;

  function clean(raw) {
    var s = String(raw || '').replace(/\s+/g, ' ').trim();
    return s && s !== 'null' && s.length <= 40 && s.indexOf('@') === -1 ? s : null;
  }

  /* { name } connecte, { out: true } quand la page DIT qu'il n'y a pas de compte, null si elle ne dit rien. */
  function read() {
    if (store === 'epic') {
      var nav = document.querySelector('egs-navigation');
      if (!nav) return null;
      if (nav.getAttribute('isloggedin') === 'false') return { out: true };
      var n = nav.getAttribute('isloggedin') === 'true' ? clean(nav.getAttribute('displayname')) : null;
      return n ? { name: n } : null;
    }
    var el = document.querySelector(store === 'gog' ? '#menuUsername' : '#account_pulldown');
    var name = el ? clean(el.textContent) : null;
    return name ? { name: name } : null;
  }

  var key = PREFIX + store;
  var tries = 0;
  function look() {
    var r = read();
    if (!r) { if (++tries < TRIES) setTimeout(look, 1000); return; }
    try {
      api.storage.local.get(key, function (all) {
        if (api.runtime.lastError) return;
        var old = (all && all[key]) || null;
        if (r.out) { if (old) api.storage.local.remove(key); return; }
        if (old && old.name === r.name && Date.now() - old.at < REFRESH_MS) return;
        var o = {}; o[key] = { name: r.name, at: Date.now() };
        api.storage.local.set(o);
      });
    } catch (e) { /* l'extension vient d'etre rechargee : rien a dire */ }
  }
  look();
})();
