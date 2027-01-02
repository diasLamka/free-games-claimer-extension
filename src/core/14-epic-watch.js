  function scheduleEpicAutoWatcher() {
    if (location.hostname.indexOf('epicgames.com') === -1 || IS_EPIC_PAYMENT_FRAME) return;

    if (handleEpicNotFoundLanding()) return;

    // Arrivee sur la fiche produit vers laquelle processNext() a redirige (ou
    // dont la carte a ete cliquee) : on enchaine la reclamation sans attendre
    // un nouveau clic sur "Claim", et on saute la verification immediate pour
    // ne pas lancer deux fois le module.
    var pendingSlug = takeEpicPendingSlug();
    var currentSlug = extractEpicSlug(location.href);
    var landedOnPendingProduct = !!(pendingSlug && currentSlug && pendingSlug === currentSlug);
    if (landedOnPendingProduct) {
      log('Epic Games', 'info', 'Arrivee sur la fiche "' + currentSlug + '" via le script : lancement de la reclamation.');
      setTimeout(function () {
        updateUiState('running', uiText('engEpicClaiming'));
        runEpicGamesModule();
      }, 2000);
    } else {
      checkEpicWeeklyRotation({ auto: true });
    }

    setInterval(function () { checkEpicWeeklyRotation({ auto: true }); }, CONFIG.epicAutoCheckIntervalMs);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) checkEpicWeeklyRotation({ auto: true });
    });

    var cameFromAutoRedirect = false;
    try {
      cameFromAutoRedirect = sessionStorage.getItem('FGC_epic_auto_redirect') === '1';
      sessionStorage.removeItem('FGC_epic_auto_redirect');
    } catch (e) {}

    if (cameFromAutoRedirect && /\/free-games/.test(location.pathname)) {
      log('Epic Games', 'info', 'Arrivee via redirection automatique : lancement du claim sans action utilisateur.');
      setTimeout(function () {
        updateUiState('running', uiText('engAutoWeeklyRunning'));
        runEpicGamesModule();
      }, 2000);
    }
  }

  /* Un remerciement ne PROUVE rien (2.163.0) : "thank you" se lit dans la description d'un jeu comme dans une vraie
     confirmation. Ceux qui etaient la avant le clic ne comptent pas, et aucun ne compte tant que la fenetre d'achat est
     ouverte. Il met fin a l'attente ; c'est settleEpicProof (16-epic-run.js) qui decide. */
  var EPIC_THANKS_PATTERN = /thank you|merci pour votre commande|order confirm|commande confirmee|ajoute(e)? a votre bibliotheque|added to your library/i;
  var epicThanksBefore = [];

  function epicThanksTexts() {
    return Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3,p'))
      .map(function (n) { return n.textContent || ''; })
      .filter(function (t) { return EPIC_THANKS_PATTERN.test(t); });
  }

  function rememberEpicThanks() {
    epicThanksBefore = epicThanksTexts();
  }

  function waitForEpicPaymentCompletion() {
    epicLauncherModalSeen = false;
    return waitForElement(function () {
      handleEpicPostPurchaseModals();
      if (epicLauncherModalSeen) return document.body;

      // Un defi a resoudre ne se confirme pas en attendant : on le dit tout de suite (2.99.7).
      var defi = detectSecurityChallenge();
      if (defi) return { challenge: defi };

      var ownershipBtn = epicOwnedHere();
      if (ownershipBtn) return ownershipBtn;

      if (epicPurchaseOverlayOpen()) return null;
      var thanked = epicThanksTexts().some(function (t) { return epicThanksBefore.indexOf(t) === -1; });
      return thanked ? document.body : null;
    }, { timeout: CONFIG.epicPaymentCompletionTimeout, interval: 500, label: 'Epic: confirmation de paiement (iframe)' });
  }

  function isEpicGameUnownedOnCurrentPage() {
    return epicCtaState(true) === 'unowned';
  }

