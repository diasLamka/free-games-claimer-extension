  function lunaListUrl() {
    return location.origin + CONFIG.lunaClaimsPath;
  }

  // Cartes de la page liste -> offres { id, url, title, store, button, card, hasCta, collected }
  function collectLunaOffers(rootEl) {
    var root = rootEl || document.querySelector('[data-a-target="offer-list-FGWP_FULL"]') || document.querySelector('[data-a-target="offer-list-FGWP"]') || document;
    var cards = Array.prototype.slice.call(root.querySelectorAll('[data-a-target="item-card"]'));
    if (!cards.length) {
      var anchors = Array.prototype.slice.call(root.querySelectorAll('a[href*="/claims/"][href*="/dp/"]'));
      var seenCards = [];
      anchors.forEach(function (a) {
        var c = nearestCard(a);
        if (seenCards.indexOf(c) === -1) seenCards.push(c);
      });
      cards = seenCards;
    }
    var seen = {};
    var offers = [];
    cards.forEach(function (card) {
      if (card.querySelector('[data-a-target="LunaOffer"]')) return;
      var link = card.querySelector('a[data-a-target="FGWPOffer"]') || card.querySelector('a[href*="/claims/"][href*="/dp/"]');
      var button = card.querySelector('button[data-a-target="FGWPOffer"]');
      var href = link ? link.href : null;
      var id = extractLunaOfferId(href);
      var text = spacedText(card);
      var hasCta = !!(card.querySelector('[data-a-target="FGWPOffer"]') || findActionElement(card, LUNA_CLAIM_PATTERNS, { mustBeEnabled: false }));
      if (!id && !button) return;
      var title = cardTitle(card);
      var key = id || lunaCardKey(title, text);
      if (seen[key]) return;
      seen[key] = true;
      offers.push({
        id: key,
        url: href ? href.split('?')[0] : null,
        title: title || text.slice(0, 60),
        // Le titre lu dans la carte, et lui seul, entre dans l'historique : le
        // repli sur le texte embarque le libelle du bouton.
        knownTitle: title,
        store: href ? detectLunaStore(href, '') : 'amazon',
        image: cardImage(card),
        button: button,
        card: card,
        hasCta: hasCta,
        collected: !hasCta && lunaClaimedText(text)
      });
    });
    return offers;
  }

  // Le motif d'un clic de carte que rien n'a confirme : relu par settleLunaCollected.
  var LUNA_CLICK_UNCONFIRMED = 'clic fait, achat non confirme (carte)';

  /* La carte dit "recupere", et l'historique garde un clic de l'extension reste
     sans confirmation : c'est NOTRE prise, constatee au passage suivant. Sans
     cela elle serait notee "deja a vous" et manquerait au bilan. La carte prise
     porte un lien de fiche que la carte a prendre n'avait pas : l'entree est
     cherchee sous ses deux identites, et une seule est gardee. */
  function settleLunaCollected(PLATFORM, o) {
    var history = getHistory(PLATFORM);
    var keys = [lunaHistoryKey(o.id)];
    var byTitle = lunaHistoryKey(lunaCardKey(o.knownTitle, ''));
    if (o.knownTitle && byTitle !== keys[0]) keys.push(byTitle);
    var clicked = keys.filter(function (k) {
      return history[k] && history[k].status === 'failed' && history[k].reason === LUNA_CLICK_UNCONFIRMED;
    });
    if (!clicked.length) return false;
    clicked.forEach(function (k) { removeHistoryEntry(PLATFORM, k); });
    saveHistoryEntry(PLATFORM, keys[0], 'claimed', 'Amazon Games', o.knownTitle);
    log(PLATFORM, 'info', 'OK Reclame, confirme par la liste : ' + o.title);
    return true;
  }

  /* La prise par le bouton d'une carte n'est confirmee que par CETTE carte
     (relue : la page peut l'avoir redessinee), ou par une fenetre apparue apres
     le clic et qui nomme le jeu. Un message de succes ailleurs sur la page peut
     etre celui d'un autre jeu, ou dater d'avant le clic. */
  function lunaCardWatcher(o) {
    var alreadySaid = lunaClaimedText(spacedText(o.card));
    var modalBefore = lunaModalRoot();
    var name = String(o.knownTitle || '').toLowerCase();
    return function () {
      if (!alreadySaid && lunaClaimedText(spacedText(o.card))) return true;
      var fresh = collectLunaOffers().filter(function (c) {
        return c.id === o.id || (name && String(c.knownTitle || '').toLowerCase() === name);
      })[0];
      if (fresh && fresh.collected) return true;
      var modal = lunaModalRoot();
      if (!modal || modal === modalBefore || !name) return false;
      var said = spacedText(modal);
      return said.toLowerCase().indexOf(name) !== -1 && lunaClaimedText(said);
    };
  }

  function finishLunaBatch(PLATFORM) {
    var batch = getLunaBatch();
    var summary = 'Luna : ' + batch.claimed + ' reclame(s), ' + batch.codes + ' code(s), ' + batch.skipped + ' ignore(s), ' + batch.failed + ' echec(s)';
    var summaryText = uiText('engLunaSummary', batch.claimed, batch.codes, batch.skipped, batch.failed);
    updateUiState(batch.failed > 0 && batch.claimed + batch.codes === 0 ? 'error' : 'ok', summaryText);
    log(PLATFORM, 'info', 'Serie Luna terminee. ' + summary + '.');
    if (batch.total > 0) notifyUser('Free Games Claimer -- Amazon Luna', summaryText);
    setAutoCooldown('luna', batch.failed > 0 ? CONFIG.autoFailureCooldownMs : CONFIG.autoIdleCooldownMs);

    var gogCodes = getPendingRedeemCodes('gog').filter(function (c) { return (c.attempts || 0) < CONFIG.gogRedeemMaxAttempts; });
    if (gogCodes.length && !batch.gogHandoffDone) {
      batch.gogHandoffDone = true;
      saveLunaBatch(batch);
      log(PLATFORM, 'info', gogCodes.length + ' code(s) GOG en attente : ouverture de ' + CONFIG.gogRedeemUrl + ' pour l\'echange automatique.');
      notifyUser('Free Games Claimer -- GOG', uiText('engNotifyGogCodesOpen', gogCodes.length));
      openInTab(gogRedeemUrl(), true);
    }
    saveLunaQueue([]);
    // Fin de serie : compteurs remis a zero pour que le lot ne soit pas rejoue
    // lors d'une visite ulterieure d'une fiche hors serie dans ce meme onglet.
    saveLunaBatch({ total: 0, claimed: 0, codes: 0, skipped: 0, failed: 0, gogHandoffDone: batch.gogHandoffDone });
  }

  function advanceLunaQueue(PLATFORM, currentId) {
    var queue = getLunaQueue().filter(function (o) { return o && o.id !== currentId; });
    saveLunaQueue(queue);
    if (queue.length) {
      log(PLATFORM, 'info', queue.length + ' fiche(s) restante(s), navigation vers : ' + queue[0].title + ' (' + queue[0].url + ')');
      updateUiState('running', uiText('engLunaRemaining', queue.length));
      setTimeout(function () { location.assign(queue[0].url); }, 1200);
      return;
    }
    if (!isLunaClaimsListPage(location.pathname)) {
      var batch = getLunaBatch();
      if (batch.total > 0) {
        log(PLATFORM, 'info', 'Derniere fiche traitee, retour sur la liste des offres.');
        try { sessionStorage.setItem('FGC_luna_finish_pending', '1'); } catch (e) {}
        setTimeout(function () { location.assign(lunaListUrl()); }, 1500);
        return;
      }
    }
    finishLunaBatch(PLATFORM);
  }

  function handleLunaClaimOutcome(PLATFORM, offerId, title, store, outcome) {
    var key = lunaHistoryKey(offerId);
    var label = lunaStoreLabel(store);

    if (outcome.type === 'no_code') {
      saveHistoryEntry(PLATFORM, key, 'code_missing', 'code non affiche', title);
      bumpLunaBatch('failed');
      log(PLATFORM, 'error', '"' + title + '" (' + label + ') : succes affiche mais aucun code. La fiche sera relue, sans nouveau clic.');
      updateUiState('error', uiText('engLunaFailed', title));
      return;
    }

    if (outcome.type === 'claimed') {
      saveHistoryEntry(PLATFORM, key, 'claimed', label, title);
      bumpLunaBatch('claimed');
      log(PLATFORM, 'info', 'OK Reclame : "' + title + '" (' + label + ').');
      updateUiState('ok', uiText('engLunaClaimed', title));
      return;
    }

    if (outcome.type === 'code') {
      var code = outcome.code;
      var deadline = findLunaCodeDeadline();
      var copied = copyToClipboard(code);
      bumpLunaBatch('codes');
      if (store === 'gog') {
        addPendingRedeemCode({ store: 'gog', code: code, title: title, offerId: offerId, ts: Date.now(), attempts: 0, deadline: deadline });
        // Le FAIT, pas le secret : le code vit dans FGC_pending_codes, qui
        // sait le retirer une fois echange. L'historique, lui, n'est jamais
        // purge et part dans l'export -- un porteur y dormait pour toujours,
        // en double, sans que rien ne le relise.
        saveHistoryEntry(PLATFORM, key, 'code_pending_gog', 'code en attente d\'echange', title);
        log(PLATFORM, 'info', 'Code GOG pour "' + title + '" : ' + code + (copied ? ' (copie dans le presse-papiers)' : '') + '. Echange automatique sur gog.com/redeem a la fin de la serie.');
        updateUiState('ok', uiText('engLunaGogCode', title));
        return;
      }
      addPendingRedeemCode({ store: store, code: code, title: title, offerId: offerId, ts: Date.now(), attempts: CONFIG.gogRedeemMaxAttempts, deadline: deadline });
      saveHistoryEntry(PLATFORM, key, 'code_copied', label + (deadline ? ' (avant le ' + deadline + ')' : ''), title);
      var redeemUrl = redeemUrlFor(store);
      var msg = 'Code ' + label + ' pour "' + title + '" : ' + code + (copied ? ' (copie dans le presse-papiers).' : '.') + (deadline ? ' A utiliser avant le ' + deadline + '.' : '') + (redeemUrl ? ' Collez-le sur ' + redeemUrl : ' Collez-le sur le site de ' + label + '.');
      log(PLATFORM, 'info', msg);
      updateUiState('ok', uiText('engLunaCodeCopied', label, title));
      /* La notification en morceaux : chacun se traduit. Plus de "cliquez
         pour ouvrir" -- dans l'extension, un clic sur la notification n'a
         jamais rien ouvert. */
      var notice = [uiText('engNotifyLunaCode', label, title, code)];
      if (copied) notice.push(uiText('engNotifyCopied'));
      if (deadline) notice.push(uiText('engNotifyDeadline', deadline));
      notice.push(redeemUrl ? uiText('engNotifyPasteAt', redeemUrl) : uiText('engNotifyPasteOnSite', label));
      notifyUser('Free Games Claimer -- Amazon Luna', notice, 20000);
      return;
    }

    if (outcome.type === 'needs_link') {
      saveHistoryEntry(PLATFORM, key, 'needs_link', label, title);
      bumpLunaBatch('skipped');
      log(PLATFORM, 'warn', '"' + title + '" : liaison du compte ' + label + ' requise (parametres Luna > Associer un compte). Offre passee.');
      notifyUser('Free Games Claimer -- Amazon Luna', uiText('engNotifyLunaLink', title, label));
      updateUiState('error', uiText('engLunaLinkNeeded', label, title));
      return;
    }

    var attempts = recordLunaFailure(offerId, 'clic fait, achat non confirme (' + outcome.type + ')', title);
    bumpLunaBatch('failed');
    log(PLATFORM, 'error', 'ECHEC pour "' + title + '" (' + label + ') : aucun resultat identifiable apres le clic (essai ' + attempts + '/' + CONFIG.lunaMaxAttemptsPerOffer + ').');
    updateUiState('error', uiText('engLunaFailed', title));
  }

