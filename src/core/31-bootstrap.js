  // ---------------------------------------------------------------------------
  // Mode pilote : la veille a ouvert cet onglet
  // ---------------------------------------------------------------------------
  //
  // Ouvert par l'orchestrateur, le moteur ne demarre PAS tout seul : il
  // s'annonce et attend un ordre. Sans cela, deux logiques se disputeraient le
  // meme bouton -- le mode auto habituel et la reclamation pilotee.
  //
  // Seul le service worker connait l'identifiant de cet onglet : c'est donc a
  // lui qu'on pose la question. Sous Tampermonkey, chrome.runtime n'existe pas,
  // la reponse est "non pilote", et rien ne change.
  //
  // Le VERDICT ne demande aucune plomberie nouvelle : les modules ecrivent deja
  // une entree d'historique avec le vocabulaire attendu (claimed, failed,
  // needs_link, bad_url...). Le mode pilote se contente de guetter cette
  // entree, ce qui evite d'instrumenter quatre modules.

  var PILOT_POLL_MS = 500;

  function askIfPiloted(then) {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        then(false);
        return;
      }
      chrome.runtime.sendMessage({ type: 'fgc-suis-je-pilote' }, function (rep) {
        try { void chrome.runtime.lastError; } catch (e) {}
        then(!!(rep && rep.piloted));
      });
    } catch (e) {
      then(false);
    }
  }

  /* CE QUE LA PAGE MONTRAIT (2.111.0). Un echec dit son motif ; il ne disait pas ce que la page affichait, et c'est elle qui
     montre qu'une phrase de GOG a change. On joint donc, aux seuls verdicts d'echec, un extrait borne : l'adresse sans
     parametres, le titre, six cents caracteres du texte principal. Le nettoyage (adresses electroniques, jetons) se fait chez
     celui qui le garde -- watch/failure-report.js pour l'extension. */
  var PILOT_FAILURE_VERDICTS = ['failed', 'challenge', 'needs_login', 'needs_teaching'];
  /* ET CE QU'ELLE MONTRAIT QUAND CA MARCHAIT (2.131.0). Un echec se lit contre la derniere reussite du meme magasin : c'est
     la comparaison des deux pages qui montre ce que le magasin a change (watch/failure-diff.js). On joint donc le meme extrait
     aux deux verdicts de prise ; l'extension le nettoie avant de le garder, et le garde en local, hors de toute sauvegarde. */
  var PILOT_REFERENCE_VERDICTS = ['claimed', 'redeemed'];

  function pageSnapshot() {
    try {
      var root = document.querySelector('main, [role="main"]') || document.body;
      return {
        url: String(location.href).split(/[?#]/)[0],
        title: String(document.title || '').slice(0, 160),
        text: String((root && root.innerText) || '').replace(/\s+/g, ' ').trim().slice(0, 600)
      };
    } catch (e) { return null; }
  }

  // Le numero de l'ordre en cours : tout verdict le renvoie tel quel.
  var pilotOrderId = null;
  var pilotTeachMode;

  function sendToPilot(message) {
    if (message && message.type === 'fgc-verdict' && pilotOrderId) message.orderId = pilotOrderId;
    if (message && message.type === 'fgc-verdict' && !message.page
        && (PILOT_FAILURE_VERDICTS.indexOf(message.verdict) !== -1 || PILOT_REFERENCE_VERDICTS.indexOf(message.verdict) !== -1)) {
      var snap = pageSnapshot();
      if (snap) message.page = snap;
    }
    /* Ce que les frames d'achat ont LU du total de commande (2.132.0) : une mesure, jamais une decision. Le verdict la
       porte tel quel et la vide, pour que le suivant ne la reprenne pas. */
    if (message && message.type === 'fgc-verdict' && !message.checkout && epicCheckoutReadings.length) {
      message.checkout = epicCheckoutReadings.slice();
      epicCheckoutReadings.length = 0;
    }
    try {
      chrome.runtime.sendMessage(message, function () {
        try { void chrome.runtime.lastError; } catch (e) {}
      });
    } catch (e) {}
  }

  // Empreinte de l'historique de la plateforme : sert a reperer l'entree que la
  // reclamation vient d'ecrire, sans savoir a l'avance sous quelle cle.
  function historyFingerprint(platform) {
    var histo = getHistory(platform);
    var fingerprint = {};
    Object.keys(histo).forEach(function (k) {
      fingerprint[k] = (histo[k] && histo[k].ts) || 0;
    });
    return fingerprint;
  }

  /* L'historique est partage entre les onglets : seule une entree de LA cible vaut
     verdict. Epic : le slug de l'ordre ou celui d'arrivee ; Luna : la fiche ; ailleurs
     (GOG, cle = titre lu en route) : ce que cet onglet a ecrit lui-meme. */
  function pilotKey(platform, href) {
    if (platform === 'Epic Games') {
      var slug = extractEpicSlug(href);
      return slug ? epicHistoryKeyForSlug(slug) : null;
    }
    if (platform === 'Amazon Luna' && isLunaOfferDetailPage(location.pathname)) {
      return lunaHistoryKey(extractLunaOfferId(href) || href.split('?')[0]);
    }
    return null;
  }

  function freshEntry(platform, before, startKey) {
    var histo = getHistory(platform);
    var here = pilotKey(platform, location.href);
    var keys = Object.keys(histo).filter(function (k) {
      return (startKey || here) ? (k === startKey || k === here) : !!ownHistoryWrites[platform + '|' + k];
    });
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var e = histo[k];
      if (!e || !e.ts) continue;
      if (!(k in before) || e.ts > before[k]) {
        var reason = e.status === 'needs_link' ? 'liaison du compte requise : ' + (e.reason || '') : (e.reason || null);
        return { key: k, statusLine: e.status, reasonText: reason, ts: e.ts };
      }
    }
    return null;
  }

  var PILOT_SETTLE_MS = 3000;
  var PILOT_DONE_STATUSES = { claimed: true, redeemed: true, code_copied: true, code_pending_gog: true, skipped: true };

  // L'entree d'historique de la fiche ouverte, quand elle est deja traitee.
  //
  // Le verdict pilote est une entree NOUVELLE. Un jeu que le moteur sait deja
  // pris n'en produit aucune -- il n'y a rien a faire -- et l'orchestrateur
  // attendait alors tout son budget pour conclure "failed, delai depasse" :
  // un echec affiche pour un jeu qui est bel et bien au compte.
  function standingEntry(platform, href) {
    var key = null;
    if (platform === 'Epic Games') {
      var slug = extractEpicSlug(href);
      key = slug ? epicHistoryKeyForSlug(slug) : null;
    } else if (platform === 'Amazon Luna') {
      var offerId = extractLunaOfferId(href);
      key = offerId ? lunaHistoryKey(offerId) : null;
    }
    if (!key) return null;
    var e = getHistory(platform)[key];
    if (!e || !PILOT_DONE_STATUSES[e.status]) return null;
    // La fiche ouverte propose encore de l'obtenir : elle a raison contre une vieille ligne (2.163.0).
    if (platform === 'Epic Games' && isEpicGameUnownedOnCurrentPage()) return null;
    return {
      key: key,
      statusLine: e.status,
      reasonText: e.status === 'claimed' ? 'ALREADY_CLAIMED' : (e.reason || null)
    };
  }

  // Le module a-t-il fini pour de bon ? Rendu depuis PILOT_SETTLE_MS, et
  // aucune execution Epic ou Luna encore en cours : un module deja lance rend
  // tout de resumedOrder une promesse resolue pendant que l'autre travaille encore,
  // et conclure a ce moment-la annoncerait un echec avant la reclamation.
  function pilotSettled(moduleDoneAt, now) {
    return !!moduleDoneAt && now - moduleDoneAt >= PILOT_SETTLE_MS && !epicModuleRunSince && !lunaModuleRunSince;
  }

  // Le motif d'un module fini sans rien noter. Volontairement pas dans les
  // motifs "de notre fait" du canari (watch/canary.js) : un bouton introuvable
  // finit exactement ainsi, et c'est le magasin qui a bouge.
  var PILOT_EMPTY_REASON = 'le module a termine sans rien noter';

  /* UN ECHEC QUE L'UTILISATEUR PEUT REPARER (2.102.0).
   *
   * Le moteur a lu la page, la session est bonne, aucun defi -- et pourtant il ne
   * reconnait aucun bouton (ou rien que le moteur sache cliquer). C'est le cas
   * ou le magasin a change sa page : plutot qu'un echec silencieux, on le dit
   * (needs_teaching), l'onglet remonte, et UN clic de l'utilisateur apprend au
   * moteur le bon bouton (17-nav-demo.js). Une fois toutes les six heures par
   * magasin au plus. */
  var TEACHABLE_REASON = /introuvable|inattendu|non reconnu|aucune etape|bouton/i;

  /* "mode" : false = ne jamais demander (personne devant l'ecran : la recuperation
     de fond de l'appli) ; 'now' = demander sans attendre les six heures
     (l'utilisateur est la) ; autre chose = la regle habituelle. */
  function teachRequest(platform, reasonText, mode) {
    if (mode === false) return null;
    if (!demoPlatform() || isEpicNotFoundPage(location.pathname)) return null;
    /* Seulement ce que l'utilisateur pourrait montrer (2.106.0) : sans un seul
       controle enseignable, la question n'a pas de reponse. */
    var labels = navTeachableLabels(8);
    if (!labels.length) return null;
    if (!teachBegin(platform, mode === 'now')) return null;
    return {
      type: 'fgc-verdict',
      verdict: 'needs_teaching',
      reasonText: (reasonText || PILOT_EMPTY_REASON) + ' | boutons : ' + labels.join(' / ').slice(0, 160),
      plateforme: platform
    };
  }

  /* RIEN A PRENDRE ICI (2.106.0).
   *
   * Une page lue, sans defi, sans connexion a refaire, et qui ne propose AUCUN
   * controle qu'on pourrait montrer : "offre terminee", ou un jeu deja a vous dont
   * la page ne dit plus que "Jouer", ou une page qui ne vend plus que "Acheter".
   * Avant la 2.106.0 le moteur demandait alors "montrez-moi le bouton" -- et le
   * redemandait, sans fin, pour un jeu qu'on avait deja. Il le dit maintenant tel
   * quel (verdict gone) : le worker confirme une seconde fois, puis cesse.
   *
   * Une page vide ou en erreur n'est pas "rien a prendre" : il faut qu'elle ait
   * l'air d'une vraie page de magasin (au moins trois controles), sinon c'est un
   * echec comme avant, qui sera retente. */
  var PILOT_GONE_REASON = 'rien a prendre sur cette page';

  function pageOffersNothing() {
    if (!demoPlatform() || isEpicNotFoundPage(location.pathname)) return false;
    if (navLastOutcome === 'ended') return true;
    return navCandidates().length >= 3 && navTeachableLabels(1).length === 0;
  }

  function goneVerdict(platform) {
    return { type: 'fgc-verdict', verdict: 'gone', reasonText: PILOT_GONE_REASON, plateforme: platform };
  }

  function runClaimOrder(budgetMs, force, teachMode, orderId) {
    var platform = platformNameForHost(location.hostname);
    pilotOrderId = orderId || null;
    pilotTeachMode = teachMode;
    pilotOutcome = null;
    epicCtaClicked = false;
    enginePiloted = true;
    var startKey = pilotKey(platform, location.href);
    var onList = platform === 'Amazon Luna' && isLunaClaimsListPage(location.pathname);
    lunaListResult = null;
    if (force) navForceRecheck = true;
    // Un ordre sur une page Epic est expres : le moteur peut y lire une fiche que le flux ne liste pas (2.115.0).
    if (platform === 'Epic Games') markEpicClaimOrdered();
    /* Une recuperation FORCEE (le geste de l'utilisateur) ne se fie pas a la
       memoire du moteur (2.99.7) : voir epicForceRecheck. */
    if (force && platform === 'Epic Games') {
      epicForceRecheck = true;
      var slugForce = extractEpicSlug(location.href);
      if (slugForce) removeHistoryEntry(platform, epicHistoryKeyForSlug(slugForce));
    }
    // De meme pour la fiche Luna -- sauf un code attendu, qu'on relit sans racheter.
    if (force && platform === 'Amazon Luna' && startKey) {
      var forced = getHistory(platform)[startKey];
      if (forced && forced.status !== 'code_missing') removeHistoryEntry(platform, startKey);
    }
    var before;
    var debut;
    var moduleDoneAt = 0;

    /* Deux arrets nets, avant meme d'essayer : inutile de cliquer sur une page
       deconnectee, et un defi demande un humain. Mais une page qui finit de
       s'installer montre parfois l'un ou l'autre : relu a 2 s, puis 5 s de plus
       pour un controle qui passe seul. */
    function blocker() {
      return isLikelyLoggedOut() ? 'needs_login' : detectSecurityChallenge() ? 'challenge' : null;
    }

    function confirmBlocker() {
      setTimeout(function () {
        var still = blocker();
        if (!still) { start(); return; }
        if (still === 'needs_login') { block(still); return; }
        setTimeout(function () {
          var last = blocker();
          if (last) block(last); else start();
        }, 5000);
      }, 2000);
    }

    function block(verdict) {
      sendToPilot({ type: 'fgc-verdict', verdict: verdict, plateforme: platform,
        reasonText: verdict === 'needs_login' ? 'session : connexion demandee' : 'session : defi de securite' });
    }

    if (blocker()) confirmBlocker(); else start();

    function start() {
    before = historyFingerprint(platform);
    debut = Date.now();
    var markDone = function () { moduleDoneAt = Date.now(); };
    Promise.resolve(dispatch()).then(markDone, markDone);

    var timer = setInterval(function () {
      // Une entree nouvelle d'abord ; a defaut, et seulement une fois le
      // module termine, l'entree deja la. Le delai laisse passer une ecriture
      // tardive, qui dirait mieux ce qui vient de se passer.
      var settled = pilotSettled(moduleDoneAt, Date.now());
      var found = onList ? null : freshEntry(platform, before, startKey);
      // La liste : un seul verdict, quand toutes les cartes a prendre sont traitees.
      if (onList && settled && lunaListResult) {
        found = { statusLine: lunaListResult.verdict, reasonText: lunaListResult.reason };
      }
      /* Un defi a l'ecran passe AVANT une entree d'historique deja la (2.99.7) :
         "deja recupere" dit sur une page qui demande un humain, c'est exactement
         ce qui cachait le captcha. Une entree NOUVELLE, elle, est un fait. */
      if (!found && settled && !detectSecurityChallenge()) found = standingEntry(platform, location.href);
      // Rien de pris, ni maintenant ni avant : le module dit lui-meme pourquoi il n'a rien ecrit.
      if (!found && settled && pilotOutcome && !detectSecurityChallenge()) {
        clearInterval(timer);
        var why = pilotOutcome;
        var shown = why.teach ? (pageOffersNothing() ? goneVerdict(platform) : teachRequest(platform, why.reason, teachMode)) : null;
        sendToPilot(shown || { type: 'fgc-verdict', verdict: why.verdict, reasonText: why.reason, plateforme: platform });
        return;
      }
      if (found) {
        clearInterval(timer);
        // Un echec de bouton que l'utilisateur peut reparer d'un clic : on le demande.
        var teachable = !onList && found.statusLine === 'failed' && TEACHABLE_REASON.test(String(found.reasonText || ''));
        var ask = teachable ? teachRequest(platform, found.reasonText, teachMode) : null;
        // Un bouton introuvable sur une page qui n'offre plus rien : l'offre est finie (ou le jeu est a vous).
        if (!ask && teachable && pageOffersNothing()) {
          sendToPilot(goneVerdict(platform));
          return;
        }
        sendToPilot(ask || {
          type: 'fgc-verdict',
          verdict: found.statusLine,
          key: found.key,
          reasonText: found.reasonText,
          plateforme: platform
        });
        return;
      }
      if (detectSecurityChallenge()) {
        clearInterval(timer);
        sendToPilot({ type: 'fgc-verdict', verdict: 'challenge', plateforme: platform });
        return;
      }
      // Fini, rien de nouveau, rien de deja traite, pas de defi : c'est un
      // echec, et l'attendre jusqu'au bout du budget -- cinq minutes -- ne
      // changerait que le moment ou on le dit. Meme verdict qu'a l'expiration,
      // pour que le recul et le canari le lisent comme avant.
      if (settled) {
        clearInterval(timer);
        sendToPilot(pageOffersNothing() ? goneVerdict(platform)
          : (teachRequest(platform, PILOT_EMPTY_REASON, teachMode)
            || { type: 'fgc-verdict', verdict: 'failed', reasonText: PILOT_EMPTY_REASON + ' (etape : module ' + platform + ')', plateforme: platform }));
        return;
      }
      if (Date.now() - debut > budgetMs) {
        clearInterval(timer);
        sendToPilot({ type: 'fgc-verdict', verdict: 'failed', reasonText: 'delai depasse', plateforme: platform });
      }
    }, PILOT_POLL_MS);
    }
  }

  // ---------------------------------------------------------------------------
  // Essai a blanc (2.64.0) : lire la page comme pour reclamer, sans cliquer
  // ---------------------------------------------------------------------------
  //
  // Ordonne par le bouton "Tester la recuperation" du popup. Le moteur fait
  // ce qu'il fait avant son premier clic -- session, defi de securite, bouton
  // reconnu -- et s'arrete la. Il rend ce qu'il a vu : le libelle du bouton
  // qu'il aurait clique, ou, faute de mieux, ceux qu'il a vus a la place.
  //
  // C'est la reponse a la question que le canari ne pose qu'apres coup. Le
  // canari compte les echecs de vraies reclamations ; ici, l'utilisateur
  // demande AVANT qu'un jeu soit rate. Le bogue GOG de la 2.62.0 -- chaque
  // jeu pris pour un DLC -- n'aurait pas ete vu ainsi, mais un libelle qui
  // change, la panne la plus frequente du changelog, l'aurait ete.
  //
  // AUCUN CLIC. Ce bloc n'appelle que des lectures : findActionElement,
  // findShortestActionElement, collectLunaOffers, visibleActionLabels,
  // isLikelyLoggedOut, detectSecurityChallenge. Un test verifie que
  // robustClick n'y apparait pas.

  var INSPECT_WAIT_MS = 15000;

  // Ce qu'il faut chercher sur cette page : le signe "deja possede" et le
  // bouton qu'on aurait clique. null quand la page n'est pas une page de
  // reclamation que le moteur connait.
  function inspectionTargets() {
    var host = location.hostname;
    var enabled = function (el) { return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true'; };
    if (host.indexOf('epicgames.com') !== -1) {
      if (isEpicNotFoundPage(location.pathname)) return null;
      return {
        owned: function () { return epicOwnedHere(); },
        claim: function () {
          return findActionElement(document, EPIC_LIBRARY_PATTERNS, { mustBeEnabled: true })
            || findActionElement(document, EPIC_MAIN_CTA_PATTERNS)
            || findShortestActionElement(document, EPIC_LIBRARY_LOOSE_PATTERNS)
            // Lecture seule : le bouton que le SENS designerait (libelle inconnu).
            || epicAdaptiveClaimButton('Epic Games');
        }
      };
    }
    if (host.indexOf('gog.com') !== -1) {
      if (isGogRedeemPage(location.pathname)) return null;
      return {
        owned: function () { return navOwnedEvidence(); },
        claim: function () {
          // Lecture seule : le bouton knownButton, sinon celui que le sens designe, sinon le lien qui y mene.
          var knownButton = findActionElement(document, GOG_CLAIM_PATTERNS);
          if (knownButton) return knownButton;
          var memoire = navMemoryRead('GOG');
          var best = navBest('claim', memoire) || navBest('goto', memoire);
          return best ? best.el : null;
        }
      };
    }
    if (host.indexOf('luna.amazon.') !== -1) {
      if (isLunaOfferDetailPage(location.pathname)) {
        var lunaCta = function () {
          var box = document.querySelector('[data-a-target="buy-box"]');
          if (!box) return null;
          return { box: box, cta: box.querySelector('[data-a-target="buy-box_call-to-action"]') || findActionElement(box, LUNA_CLAIM_PATTERNS, { mustBeEnabled: true }) };
        };
        return {
          owned: function () {
            var r = lunaCta();
            return r && !enabled(r.cta) && lunaClaimedText(spacedText(r.box)) ? r.box : null;
          },
          claim: function () {
            var r = lunaCta();
            return r && enabled(r.cta) ? r.cta : null;
          },
          allowed: lunaClaimLabelAllowed
        };
      }
      if (isLunaClaimsListPage(location.pathname)) {
        return {
          owned: function () {
            var offers = collectLunaOffers();
            return offers.length && offers.every(function (o) { return o.collected; }) ? offers[0].card : null;
          },
          claim: function () {
            var offers = collectLunaOffers().filter(function (o) { return !o.collected && o.hasCta; });
            if (!offers.length) return null;
            return offers[0].button || offers[0].card.querySelector('[data-a-target="FGWPOffer"]') || offers[0].card;
          },
          allowed: lunaClaimLabelAllowed
        };
      }
    }
    return null;
  }

  function inspectPage(then) {
    var platform = platformNameForHost(location.hostname);
    function done(verdict, el, extra) {
      var r = { type: 'fgc-inspection', verdict: verdict, plateforme: platform, url: String(location.href).split(/[?#]/)[0] };
      if (el) r.label = actionText(el).slice(0, 80);
      if (extra) Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
      then(r);
    }

    // Les deux arrets nets de la reclamation, dans le meme ordre.
    if (isLikelyLoggedOut()) { done('needs_login'); return; }
    if (document.querySelector('[data-a-target="sign-in-button"]')
      || (location.hostname.indexOf('luna.amazon.') !== -1 && isLunaReauthVisible())) { done('needs_login'); return; }
    if (detectSecurityChallenge()) { done('challenge'); return; }
    if (location.hostname.indexOf('luna.amazon.') !== -1) rememberLunaHost();

    var targets = inspectionTargets();
    if (!targets) { done('wrong_page', null, { visible: visibleActionLabels(8) }); return; }

    var owned = false;
    waitForElement(function () {
      var o = targets.owned();
      if (o) { owned = true; return o; }
      return targets.claim();
    }, { timeout: INSPECT_WAIT_MS, interval: 500 }).then(function (el) {
      if (owned) { done('owned', el); return; }
      // Les memes garde-fous qu'au clic : un libelle qui parle d'argent, ou
      // que la liste Luna n'autorise pas, aurait ete refuse.
      var text = actionText(el);
      if (looksPaid(text) || (targets.allowed && !targets.allowed(el))) {
        done('refused', el, { visible: visibleActionLabels(8) });
        return;
      }
      done('ready', el);
    }, function () {
      if (detectSecurityChallenge()) { done('challenge'); return; }
      if (isLikelyLoggedOut()) { done('needs_login'); return; }
      done('no_button', null, { visible: visibleActionLabels(8) });
    });
  }

  // La liste des offres Luna (2.114.0), pour la source Luna de la veille : ce que la page propose, carte par carte.
  // AUCUN CLIC, AUCUNE NAVIGATION : seulement des lectures, et un clic d'avant qu'elles confirment (settleLunaCollected). Les memes arrets nets que la reclamation, dans le meme ordre.
  var LUNA_LIST_MAX = 60;

  function readLunaList(then) {
    var platform = 'Amazon Luna';
    function done(verdict, offers) {
      then({ type: 'fgc-liste', verdict: verdict, plateforme: platform, url: String(location.href).split(/[?#]/)[0], offers: offers || [] });
    }
    if (location.hostname.indexOf('luna.amazon.') === -1) { done('wrong_page'); return; }
    if (isLikelyLoggedOut() || document.querySelector('[data-a-target="sign-in-button"]') || isLunaReauthVisible()) { done('needs_login'); return; }
    if (detectSecurityChallenge()) { done('challenge'); return; }
    if (!isLunaClaimsListPage(location.pathname)) { done('wrong_page'); return; }
    rememberLunaHost();
    waitForElement(lunaListRoot, { timeout: CONFIG.lunaOffersWaitTimeout }).catch(function () { return null; }).then(function () {
      if (detectSecurityChallenge()) { done('challenge'); return; }
      if (isLikelyLoggedOut() || isLunaReauthVisible()) { done('needs_login'); return; }
      var cards = collectLunaOffers();
      if (getLunaDlcEnabled()) {
        var lootRoot = document.querySelector('[data-a-target="offer-list-IN_GAME_LOOT"]');
        if (lootRoot) cards = cards.concat(collectLunaOffers(lootRoot));
      }
      var offers = cards.slice(0, LUNA_LIST_MAX).map(function (o) {
        if (o.collected) settleLunaCollected(platform, o);
        return {
          id: o.id,
          title: o.knownTitle || o.title,
          url: o.url,
          store: o.store,
          image: o.image || null,
          hasButton: !!o.button,
          hasCta: !!o.hasCta,
          collected: !!o.collected
        };
      });
      done(offers.length ? 'ok' : 'empty', offers);
    });
  }

  function listenForOrders() {
    try {
      chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
        if (!msg) return;
        if (msg.type === 'fgc-liste-luna') {
          sendResponse({ recu: true });
          readLunaList(sendToPilot);
          return true;
        }
        if (msg.type === 'fgc-inspecte') {
          sendResponse({ recu: true });
          inspectPage(sendToPilot);
          return true;
        }
        if (msg.type !== 'fgc-reclame') return;
        sendResponse({ recu: true });
        runClaimOrder(msg.budgetMs || 5 * 60 * 1000, msg.force === true, msg.teach, msg.orderId);
        return true;
      });
    } catch (e) {}
  }

  function startPiloted() {
    enginePiloted = true;
    log('CORE', 'info', 'Onglet pilote par la veille : le moteur attend un ordre.');
    listenForOrders();
    var resumedOrder = navOrderPending();
    var resumes = !!resumedOrder && resumedOrder.platform === platformNameForHost(location.hostname);
    // resume : cette page reprend l'ordre d'elle-meme, il ne faut pas le lui redonner.
    sendToPilot({ type: 'fgc-pret', url: location.href, resume: resumes });
    /* Une reclamation qui a change de page (2.100.0) : l'ordre a ete ecrit avant
       de partir, et personne ne le renverra a CETTE page -- l'onglet est le meme,
       le verdict attendu aussi. On le reprend ici, avec ce qui reste du budget. */
    // Une demande "montrez-moi le bouton" en cours : la page suivante continue d'ecouter vos clics.
    if (teachState()) startDemoLearning();
    if (resumes) {
      log('CORE', 'info', 'Reprise de la reclamation apres changement de page (etape ' + resumedOrder.hops + ').');
      runClaimOrder(Math.max(30000, resumedOrder.deadline - Date.now()), resumedOrder.force === true, resumedOrder.teach, resumedOrder.orderId);
    }
  }

  // run_at document_idle peut injecter le script APRES l'evenement load : un
  // simple addEventListener('load') ne partait alors jamais, et le moteur ne
  // demarrait pas -- page rapide, page en cache, petite iframe de paiement.
  function whenLoaded(fn) {
    if (document.readyState === 'complete') fn();
    else window.addEventListener('load', fn);
  }

  if (IS_EPIC_PAYMENT_FRAME) {
    whenLoaded(function () { setTimeout(dispatch, 800); });
  } else {
    whenLoaded(function () {
      askIfPiloted(function (piloted) {
        if (piloted) { startPiloted(); return; }
        demarrerNormalement();
      });
    });
  }

  function demarrerNormalement() {
    setTimeout(function () {
      injectFloatingButton();
      updateUiState('idle', uiText('engReady'));
      scheduleEpicAutoWatcher();
      startEpicPostPurchaseModalWatcher();
      var pauseEpic = autoCooldownRemaining('epic');
      var pauseLuna = autoCooldownRemaining('luna');
      if (pauseEpic || pauseLuna) log('CORE', 'info', 'Delai de repos en cours -- Epic : ' + (pauseEpic ? formatDelay(pauseEpic) : 'pret') + ', Luna : ' + (pauseLuna ? formatDelay(pauseLuna) : 'pret') + '.');
      scheduleLunaAutoWatcher();
      scheduleGogRedeemWatcher();
      startDemoLearning();
    }, 1500);
  }

  // Hook de test (inactif dans Tampermonkey) : expose les fonctions pures
  // (URL Epic, offres Luna, codes GOG) a un harnais Node qui les verifie
  // contre de vraies reponses / de vrais extraits de page.
