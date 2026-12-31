  function dispatch() {
    if (IS_EPIC_PAYMENT_FRAME) {
      runEpicPaymentIframeModule().catch(function (err) {
        log('Epic Payment (iframe)', 'error', 'Erreur non interceptee.', err);
      });
      return;
    }

    var host = location.hostname;
    var result;
    try {
      if (host.indexOf('epicgames.com') !== -1) result = runEpicGamesModule();
      else if (host.indexOf('gog.com') !== -1 && !GM_getValue('FGC_gog_auto_mode', true)) {
        // Coupe dans les reglages (2.158.0) : la page GOG reste a l'utilisateur, sans un clic du moteur.
        log('GOG', 'info', 'Recuperation GOG coupee dans les reglages.');
        noteOutcome('failed', 'arret', 'recuperation GOG coupee');
        return Promise.resolve();
      }
      else if (host.indexOf('gog.com') !== -1) result = isGogRedeemPage(location.pathname) ? runGogRedeemModule() : runGogModule();
      else if (host.indexOf('luna.amazon.') !== -1 || host.indexOf('gaming.amazon.com') !== -1) result = runAmazonLunaModule();
      else {
        log('CORE', 'warn', 'Domaine non pris en charge par le dispatcher : ' + host);
        updateUiState('error', uiText('engUnsupportedDomain'));
        return;
      }
      // Rendue pour le mode pilote, qui doit savoir quand le module a fini.
      return Promise.resolve(result).catch(function (err) {
        // 'STOP' est un arret volontaire deja journalise par le module.
        if (err === 'STOP') { noteOutcome('failed', 'arret', 'arret d\'urgence'); return; }
        noteOutcome('failed', 'module', 'exception : ' + ((err && err.message) || err));
        log('CORE', 'error', 'Erreur non interceptee dans un module.', err);
        updateUiState('error', uiText('engError', err && err.message));
      });
    } catch (err) {
      noteOutcome('failed', 'module', 'exception : ' + ((err && err.message) || err));
      log('CORE', 'error', 'Erreur non interceptee dans le dispatcher principal.', err);
      updateUiState('error', uiText('engError', err.message));
    }
  }

