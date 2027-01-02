  function spacedText(el) {
    if (!el) return '';
    var out = [];
    (function walk(node) {
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.nodeType === 3) {
          var t = String(k.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (t) out.push(t);
        } else if (k.nodeType === 1) {
          walk(k);
        }
      }
    })(el);
    return out.length ? out.join(' ') : String(el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function nearestCard(el) {
    var node = el;
    for (var i = 0; i < 6 && node; i++) {
      if (node.getAttribute && node.getAttribute('data-a-target') === 'item-card') return node;
      if (node.matches && node.matches('article, li, [class*="card" i], [class*="offer" i]')) return node;
      node = node.parentElement;
    }
    return el.closest('div') || el.parentElement || el;
  }

  function cardTitle(card) {
    if (!card) return null;
    var heading = card.querySelector('h1, h2, h3, h4, [data-a-target="item-card-detail-footer-primary-text"], [class*="title" i]');
    return (heading && heading.textContent && heading.textContent.trim()) || null;
  }

  /* L'image de la carte (2.153.7) : la plus grande, en https. Elle se charge parfois en differe : srcset et data-src
     la donnent alors avant l'affichage. La veille verifie l'hote. */
  function cardImage(card) {
    var best = null;
    var bestArea = -1;
    Array.prototype.slice.call((card && card.querySelectorAll('img')) || []).forEach(function (img) {
      var set = String((img.getAttribute && (img.getAttribute('srcset') || img.getAttribute('data-srcset'))) || '').trim().split(/\s+/)[0];
      var url = [img.currentSrc, img.src, img.getAttribute && img.getAttribute('data-src'), set].filter(function (u) { return /^https:\/\//i.test(u || ''); })[0];
      var area = (img.offsetWidth || 0) * (img.offsetHeight || 0);
      if (url && area > bestArea) { best = url; bestArea = area; }
    });
    return best;
  }

  function lunaModalRoot() {
    return document.querySelector('[role="dialog"], [aria-modal="true"], [data-a-target*="modal" i]') || null;
  }

  function findLunaLinkAccountElement() {
    var explicit = document.querySelector('[data-a-target="LinkAccountButton"], [data-a-target="link-account-modal"], [class*="LinkAccount" i]');
    if (explicit && (explicit.offsetWidth || explicit.offsetHeight)) return explicit;
    var root = lunaModalRoot() || document.querySelector('[data-a-target="buy-box"]') || document;
    return findActionElement(root, LUNA_LINK_ACCOUNT_PATTERNS, { mustBeEnabled: false });
  }

  function findLunaRevealedCode() {
    var explicit = document.querySelector('[data-a-target="ClaimStateClaimCodeContent"], [data-a-target*="ClaimCode" i], [data-a-target*="copy-code" i]');
    if (explicit) {
      var code0 = parseRedeemCode(explicit.value || explicit.textContent);
      if (code0) return code0;
    }
    var root = lunaModalRoot() || document.querySelector('[data-a-target="buy-box"]') || document;
    var candidates = Array.prototype.slice.call(root.querySelectorAll('input[type="text"], input[readonly], code, [class*="code" i], [class*="key" i]'));
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el.tagName === 'INPUT' && el.type === 'search') continue;
      var code = parseRedeemCode(el.value || el.textContent);
      if (code) return code;
    }
    return null;
  }

  function lunaSuccessVisible(scopeEl) {
    if (document.querySelector('.thank-you-title, [data-a-target*="success" i], [data-a-target*="ClaimStateClaimed" i]')) return true;
    var modal = lunaModalRoot();
    var scopes = [modal, scopeEl].filter(Boolean);
    return scopes.some(function (s) { return lunaClaimedText(spacedText(s)); });
  }

  // Observe la page apres le clic sur "Obtenir le jeu" jusqu'a un resultat
  // identifiable : code affiche, succes, liaison de compte requise, etape
  // intermediaire "Complete Claim" (cliquee une fois), reconnexion, captcha.
  // Magasins ou un "succes" n'a de valeur qu'accompagne d'un code a echanger.
  var LUNA_CODE_STORES = { gog: true, microsoft: true, legacy: true, unknown: true };

  // Le code d'un magasin a code peut tarder apres le message de succes.
  var LUNA_CODE_WAIT_MS = 20000;

  /* before : ce que la fiche disait AVANT le clic (2.163.0). "Peut etre reclame jusqu'au..." ressemble a un succes :
     s'il etait deja la, il faut que le bouton soit parti, ou qu'une fenetre neuve le dise. */
  function lunaReadBefore(buyBox, cta) {
    return { said: lunaSuccessVisible(buyBox), modal: lunaModalRoot(), cta: cta };
  }

  function lunaNewSuccess(buyBox, before) {
    if (!lunaSuccessVisible(buyBox)) return false;
    if (!before || !before.said) return true;
    var modal = lunaModalRoot();
    if (modal && modal !== before.modal && lunaClaimedText(spacedText(modal))) return true;
    var cta = before.cta;
    return !cta || cta.isConnected === false || !(cta.offsetWidth || cta.offsetHeight) || !lunaClaimLabelAllowed(cta);
  }

  function watchLunaClaimOutcome(buyBox, timeout, store, linkBefore, before) {
    var started = Date.now();
    var completeClicked = false;
    var completeBlocked = false;
    var successSince = 0;
    return new Promise(function (resolve, reject) {
      function tick() {
        try {
          if (isLunaReauthVisible()) { reject(new Error('MANUAL_LOGIN_REQUIRED')); return; }
          var challenge = detectSecurityChallenge();
          if (challenge) { reject(new Error('Defi de securite (' + challenge.type + ') detecte apres le clic.')); return; }

          var code = findLunaRevealedCode();
          if (code) { resolve({ type: 'code', code: code }); return; }

          // Liaison requise seulement si un element NOUVEAU apparait (la fiche
          // -epic affiche deja un bouton "Associer un compte" avant tout clic).
          var linkEl = findLunaLinkAccountElement();
          if (linkEl && linkEl !== linkBefore) { resolve({ type: 'needs_link' }); return; }

          if (!completeClicked && !completeBlocked) {
            var root = lunaModalRoot() || buyBox || document;
            var completeBtn = findActionElement(root, LUNA_COMPLETE_PATTERNS, { mustBeEnabled: true });
            if (completeBtn) {
              log('Amazon Luna', 'info', 'Etape intermediaire "' + actionText(completeBtn) + '" detectee, clic.');
              /* Le drapeau ne se pose QUE si le clic a eu lieu : un clic
                 refuse ne doit pas faire croire que l'etape a ete franchie.
                 Et on ne reessaie pas a chaque battement -- l'anti-rafale
                 refuserait sans rien apporter, en remplissant le journal. */
              if (robustClick(completeBtn)) {
                completeClicked = true;
                setTimeout(tick, 1200);
                return;
              }
              completeBlocked = true;
              log('Amazon Luna', 'warn', 'Etape intermediaire non cliquee (clic refuse) : l\'observation continue sans elle.');
            }
          }

          if (lunaNewSuccess(buyBox, before)) {
            if (!LUNA_CODE_STORES[store]) { resolve({ type: 'claimed' }); return; }
            // Magasin a code : on laisse au code le temps d'apparaitre apres le succes.
            if (!successSince) successSince = Date.now();
            // Pas de code, pas de "pris" : on le dira, et la fiche sera relue.
            if (Date.now() - successSince > LUNA_CODE_WAIT_MS) { resolve({ type: 'no_code' }); return; }
            setTimeout(tick, 500);
            return;
          }

          if (Date.now() - started > timeout) { resolve({ type: 'timeout' }); return; }
          setTimeout(tick, 500);
        } catch (e) {
          reject(e);
        }
      }
      setTimeout(tick, 800);
    });
  }

