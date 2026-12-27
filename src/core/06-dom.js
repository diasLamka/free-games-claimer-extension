  // ---------------------------------------------------------------------------
  // Garde-caisse
  // ---------------------------------------------------------------------------
  //
  // Un seul travail : empecher un clic de demarrer un parcours de PAIEMENT.
  //
  // La menace est reelle et documentee. Sur itch.io, le formulaire qui contient
  // le lien "No thanks, just take me to the downloads" contient AUSSI les
  // boutons de pourboire, le champ de prix et les boutons Stripe et PayPal :
  // un selecteur un peu large y demarre une caisse dans un onglet invisible.
  // Sur indiegala.com/store, un lien porte cartAddProduct en attribut onclick.
  //
  // Cette garde est centrale plutot que recopiee dans chaque module : c'est la
  // piece la plus rentable du lot, et la seule qu'on veuille impossible a
  // oublier. Elle refuse par defaut : mieux vaut rater une reclamation que
  // lancer un paiement.
  // La garde ne s'applique PAS aux trois magasins deja en production. Leur
  // parcours gratuit passe legitimement par un panier et une commande : Epic
  // fait cliquer "Ajouter au panier" puis "Valider la commande" sur un total a
  // zero. Une garde fondee sur ces mots casserait la reclamation qui marche.
  // Elle vise les magasins non eprouves, ou l'on ne connait pas encore le DOM.
  var PROVEN_HOSTS = /(^|\.)epicgames\.com$|(^|\.)gog\.com$|(^|\.)amazon\.[a-z.]+$/i;

  function checkoutGuardApplies() {
    try { return !PROVEN_HOSTS.test(location.hostname); } catch (e) { return true; }
  }

  // On ne bloque que sur des PREUVES DE PAIEMENT, jamais sur du vocabulaire :
  // un champ de montant, un bouton de prestataire, un pourboire, un panier
  // appele par attribut. Le mot "panier" seul ne prouve rien -- le parcours
  // gratuit d'Epic en est plein.
  var CHECKOUT_PROVIDER = /stripe|paypal|braintree|checkout_|donate|tip_|pourboire/i;
  var CHECKOUT_ONCLICK = /cartAddProduct|addToCart\s*\(|checkout/i;
  var CHECKOUT_FIELDS = 'input[name="price" i], .money_input, input[type="number"][name*="amount" i], input[name*="tip" i]';

  function isCheckoutButton(el) {
    if (!el) return false;
    try {
      var classe = el.className && el.className.baseVal !== undefined
        ? el.className.baseVal
        : (el.className || '');
      var signature = [el.id || '', classe, (el.getAttribute && el.getAttribute('data-testid')) || ''].join(' ');
      if (CHECKOUT_PROVIDER.test(signature)) return true;

      var onclick = (el.getAttribute && el.getAttribute('onclick')) || '';
      if (onclick && CHECKOUT_ONCLICK.test(onclick)) return true;

      // Un champ de montant a portee du clic : c'est le cas itch.io, ou le
      // formulaire du lien "No thanks" contient aussi les boutons de pourboire.
      var form = el.closest && el.closest('form');
      if (form && form.querySelector(CHECKOUT_FIELDS)) return true;
    } catch (e) {
      // Un selecteur refuse par le navigateur ne doit pas ouvrir la voie : dans
      // le doute, on refuse.
      return true;
    }
    return false;
  }

  // Arret d'urgence.
  //
  // Un seul point de controle, et il est ICI plutot que dans chaque module :
  // robustClick est le goulot par lequel passe tout ce que le moteur fait
  // d'irreversible. Un interrupteur pose plus haut laisserait passer le module
  // qu'on aurait oublie de brancher.
  //
  // La lecture doit etre SYNCHRONE, d'ou le prechargement dans ENGINE_KEYS de
  // gm-shim.js : une lecture asynchrone rendrait sa reponse apres le clic.
  function emergencyStopped() {
    try {
      return GM_getValue('FGC_kill_switch', false) === true;
    } catch (e) {
      // Stockage illisible : on ne bloque pas. Un arret d'urgence qui se
      // declenche tout seul serait un arret d'urgence qu'on desactive.
      return false;
    }
  }

  // Memoire des clics deja donnes.
  //
  // Le moteur cliquait le meme bouton a chaque passage de sonde tant qu'il
  // restait affiche. Vu de l'utilisateur : une rafale de clics la ou un seul
  // etait demande, et une fenetre d'achat qui reste figee parce qu'elle a
  // recu le clic suivant au milieu de son animation.
  //
  // WeakMap plutot qu'un tableau : un noeud retire du DOM ne doit pas rester
  // retenu par le journal des clics.
  var CLICK_MEMORY = (function () {
    try { return new WeakMap(); } catch (e) { return null; }
  })();

  function clickHistoryFor(el) {
    if (!CLICK_MEMORY) return null;
    var seen = CLICK_MEMORY.get(el);
    if (!seen) { seen = { count: 0, last: 0, warned: false }; CLICK_MEMORY.set(el, seen); }
    return seen;
  }

  // Trop tot, ou trop souvent ? Le repli est le meme : on ne clique pas.
  function isRepeatClick(el) {
    var seen = clickHistoryFor(el);
    if (!seen || !seen.count) return false;
    if (seen.count >= CONFIG.maxClicksPerElement) return true;
    return (Date.now() - seen.last) < CONFIG.clickCooldownMs;
  }

  /* Un libelle qui annonce une DEPENSE.
   *
   * Complement du garde-caisse, et non son doublon : celui-la regarde la
   * structure (champ de montant, bouton d'un prestataire) et s'efface sur les
   * magasins eprouves, ou le parcours gratuit passe legitimement par un panier
   * a zero. Celui-ci regarde ce qui est ECRIT sur le bouton, et vaut partout.
   *
   * Il existe parce qu'un bouton Luna est trouve par son attribut
   * "data-a-target", jamais par son texte : le jour ou Amazon rend
   * " S'abonner a Luna+ " ou " Acheter 19,99 EUR " dans la meme buy-box, rien
   * ne l'arretait. Les mots de panier en sont volontairement absents : Epic
   * fait cliquer "Ajouter au panier" sur un total a zero.
   */
  var PAID_LABEL = /\bacheter\b|\bbuy\b|\bpayer\b|\bpay now\b|\bs['\u2019]abonner\b|\bsubscribe\b|\babonnement\b|\bpr[e\u00e9]commander\b|\bpre-?order\b|\bupgrade\b|\d[\d\s.,]*\s*[\u20ac$\u00a3]|[\u20ac$\u00a3]\s*\d/i;

  function looksPaid(text) {
    return PAID_LABEL.test(String(text || ''));
  }

  function robustClick(el, options) {
    options = options || {};
    if (!el) return false;

    if (emergencyStopped()) {
      log('CORE', 'error', 'Clic REFUSE : arret d\'urgence actif.');
      return false;
    }

    /* Le libelle prime sur l'attribut qui a servi a trouver le bouton. Un
       "Acheter 19,99 EUR" ne se clique jamais, quel que soit le selecteur qui
       l'a designe et quel que soit l'hote. */
    if (looksPaid(actionText(el))) {
      log('CORE', 'error', 'Clic REFUSE : ce libelle annonce une depense.', {
        text: actionText(el).slice(0, 60)
      });
      return false;
    }

    /* "allowRepeat" : une SECONDE action, voulue, sur le meme noeud -- le cas
       de l'echange GOG, ou le bouton d'envoi peut etre relabellise en bouton
       de confirmation au lieu d'etre remplace. L'arret d'urgence, le
       garde-caisse et le refus des libelles payants, eux, s'appliquent
       toujours : ce n'est pas une porte de sortie, c'est une exception nommee. */
    if (!options.allowRepeat && isRepeatClick(el)) {
      var journal = clickHistoryFor(el);
      // Une seule ligne par bouton : l'avertissement doit rester lisible, pas
      // remplir la console au rythme des sondes.
      if (journal && !journal.warned) {
        journal.warned = true;
        // 'info', pas 'warn' : un reclic refuse est le fonctionnement NORMAL
        // de l'anti-rafale, pas une anomalie. Chrome compte chaque
        // console.warn d'un script de contenu comme une erreur dans
        // chrome://extensions -- une ligne de bon fonctionnement n'a rien a y
        // faire, et noie celles qui comptent.
        log('CORE', 'info', 'Clic ignore : "' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '" a deja ete clique ' + journal.count + ' fois. On laisse la page reagir.');
      }
      return false;
    }

    if (checkoutGuardApplies() && isCheckoutButton(el)) {
      log('CORE', 'error', 'Clic REFUSE : cet element ressemble a un parcours de paiement.', {
        id: el.id || null,
        classe: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || null,
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)
      });
      return false;
    }

    try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (e) {}

    var rect = el.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;

    // UN clic, c'est UN clic.
    //
    // La sequence se terminait par un evenement 'click' dispatche PUIS un
    // appel a el.click(), qui en dispatche un second : deux activations pour
    // un seul appel, sur un bouton qui n'en attend qu'une. Sur Epic, le
    // premier ouvre la fenetre d'achat et le second retombe dedans -- c'est
    // le symptome de la fenetre qui s'ouvre et reste figee, signale le
    // 2026-09-17. el.click() ne sert plus que de REPLI, quand le dispatch a
    // echoue (pas de constructeur d'evenement, element hors document).
    var dispatched = true;
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
      try {
        var EventCtor = type.indexOf('pointer') === 0 ? PointerEvent : MouseEvent;
        var init = {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          detail: 1,
          button: 0,
          buttons: type === 'pointerdown' || type === 'mousedown' ? 1 : 0,
          clientX: cx,
          clientY: cy
        };
        // Un PointerEvent sans pointerId ni isPrimary est ignore par certains
        // gestionnaires : ils le prennent pour un evenement de test.
        if (type.indexOf('pointer') === 0) {
          init.pointerId = 1;
          init.pointerType = 'mouse';
          init.isPrimary = true;
        }
        el.dispatchEvent(new EventCtor(type, init));
      } catch (e) {
        if (type === 'click') dispatched = false;
      }
    });

    if (!dispatched) {
      try { el.click(); } catch (e) {}
    }

    var seen = clickHistoryFor(el);
    if (seen) { seen.count++; seen.last = Date.now(); }
    return true;
  }

  var ACTION_WARN_SEEN = {};
  var ACTION_WARN_EVERY_MS = 5000;

  // Le libelle d'un controle, ramene a une forme comparable : Epic ecrit ses
  // libelles francais avec des espaces insecables et repartit le texte sur
  // plusieurs descendants, ce qui donne des blancs multiples dans textContent.
  // Un motif ancre en ^...$ echouait dessus alors que le bouton etait le bon.
  function actionText(el) {
    /* Tolerant a l'absence de noeud : cette fonction sert autant a decider
       qu'a journaliser, et un message d'erreur ne doit pas lever une erreur. */
    return ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  }

  function findActionElement(root, patterns, options) {
    options = options || {};
    var mustBeEnabled = options.mustBeEnabled !== false;
    var label = options.label || '';
    if (!root) return null;

    var candidates = Array.prototype.slice.call(root.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
    var found = candidates.find(function (el) {
      var text = actionText(el);
      if (!text) return false;
      var visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      if (!visible) return false;
      if (mustBeEnabled && (el.disabled || el.getAttribute('aria-disabled') === 'true')) return false;
      return patterns.some(function (p) { return p.test(text); });
    }) || null;

    if (!found && label) {
      /* Une fois par libelle et par tranche de cinq secondes.
       *
       * Ce message est appele depuis l'interieur d'une attente qui sonde
       * toutes les 300 ms : sans frein, un echec de douze secondes ecrit
       * quarante lignes identiques, et la ligne utile -- celle qui NOMME les
       * boutons vus -- se perd au milieu. Constate le 2026-09-17 sur une
       * capture de console. */
      var now = Date.now();
      if (!(ACTION_WARN_SEEN[label] > now - ACTION_WARN_EVERY_MS)) {
        ACTION_WARN_SEEN[label] = now;
        var sources = patterns.map(function (p) { return p.source; }).join(', ');
        // 'info' : ce message est emis PENDANT une attente, donc tant que le
        // bouton n'est pas encore apparu. C'est un temoin de recherche, pas
        // un echec -- l'echec, lui, est journalise quand l'attente expire.
        log('CORE', 'info', 'findActionElement("' + label + '") : aucun element visible ne correspond a [' + sources + ']');
      }
    }
    return found;
  }

  // Tous les candidats visibles et actifs qui portent un des motifs.
  function collectActionElements(root, patterns) {
    if (!root) return [];
    var candidates = Array.prototype.slice.call(root.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
    return candidates.filter(function (el) {
      var text = actionText(el);
      if (!text) return false;
      var visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      if (!visible) return false;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      return patterns.some(function (p) { return p.test(text); });
    });
  }

  // Le candidat au libelle le PLUS COURT. Sert avec des motifs non ancres :
  // un conteneur role="button" qui embarque le bouton et son paragraphe matche
  // aussi, mais le vrai bouton est celui qui ne porte que son libelle.
  function findShortestActionElement(root, patterns) {
    var all = collectActionElements(root, patterns);
    if (!all.length) return null;
    all.sort(function (a, b) {
      return actionText(a).length - actionText(b).length;
    });
    return all[0];
  }

  // Les libelles des controles visibles de la page, pour un message d'echec
  // qui DIAGNOSTIQUE : "bouton introuvable" n'apprend rien, "boutons vus :
  // Acheter, Liste de souhaits" dit exactement quel motif ajouter.
  function visibleActionLabels(limit) {
    var candidates = Array.prototype.slice.call(document.querySelectorAll('button, a[role="button"], div[role="button"], span[role="button"]'));
    var labels = [];
    for (var i = 0; i < candidates.length && labels.length < (limit || 8); i++) {
      var el = candidates[i];
      var visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      if (!visible) continue;
      var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 45) continue;
      if (labels.indexOf(text) === -1) labels.push(text);
    }
    return labels;
  }

  function findAllActionElements(root, patterns, options) {
    options = options || {};
    var mustBeEnabled = options.mustBeEnabled !== false;
    if (!root) return [];
    var candidates = Array.prototype.slice.call(root.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
    return candidates.filter(function (el) {
      var text = actionText(el);
      if (!text) return false;
      var visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      if (!visible) return false;
      if (mustBeEnabled && (el.disabled || el.getAttribute('aria-disabled') === 'true')) return false;
      return patterns.some(function (p) { return p.test(text); });
    });
  }

  function findCloseButton(container) {
    if (!container) return null;
    var explicit = container.querySelector('button[aria-label*="close" i], button[aria-label*="fermer" i], [role="button"][aria-label*="close" i], [role="button"][aria-label*="fermer" i]');
    if (explicit) return explicit;

    var candidates = Array.prototype.slice.call(container.querySelectorAll('button, [role="button"]'));
    var iconOnly = candidates.find(function (el) {
      var text = (el.textContent || '').trim();
      var visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      return visible && !text && (el.querySelector('svg') || el.querySelector('img'));
    });
    return iconOnly || null;
  }

  function findModalContainerFromHeading(heading) {
    if (!heading) return document;
    return heading.closest('[role="dialog"], [aria-modal="true"], [class*="modal" i], [class*="dialog" i]') || heading.parentElement || document;
  }

  var epicLauncherModalSeen = false;

  // Retrouve la modale Epic dont le texte porte le motif.
  //
  // D'abord par les titres -- h1 a h6 ET role="heading", parce qu'Epic a
  // change son balisage : la modale "droit de retractation" observee le
  // 2026-08-27 n'avait plus son titre dans h1-h3, et le guetteur, aveugle,
  // laissait la popup a l'utilisateur. Puis, en repli, par le texte entier
  // des conteneurs de dialogue : un titre rendu dans un <span> ou un <div>
  // stylise echappe a tout balayage de headings, quel qu'il soit.
  function findEpicModalByText(pattern) {
    var headings = Array.prototype.slice.call(
      document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')
    );
    var heading = headings.find(function (h) { return pattern.test(h.textContent || ''); });
    if (heading) return findModalContainerFromHeading(heading);

    var dialogs = Array.prototype.slice.call(
      document.querySelectorAll('[role="dialog"], [aria-modal="true"]')
    );
    return dialogs.find(function (d) { return pattern.test(d.textContent || ''); }) || null;
  }

  // La fenetre d'achat Epic est-elle deja ouverte ?
  //
  // Sert a ne pas recliquer le bouton d'acquisition par-dessus une fenetre qui
  // vient de s'ouvrir : withRetry rappelle la reclamation apres un echec, et
  // le clic de trop laissait la fenetre figee.
  function epicPurchaseOverlayOpen() {
    try {
      // Le conteneur d'achat d'Epic et SON iframe, pas "une iframe dont l'URL
      // contient payment" : ce dernier selecteur sert de repli apres un clic,
      // il serait trop large pour DECIDER de ne pas cliquer. Un faux positif
      // ici, c'est une reclamation qui n'a jamais lieu.
      if (document.querySelector('#webPurchaseContainer, iframe[src*="payment-website-pci" i]')) return true;

      // Une modale de fin d'achat reellement affichee. Le texte seul ne suffit
      // pas : une mention du droit de retractation en pied de page n'est pas
      // une fenetre ouverte.
      var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"]'));
      return dialogs.some(function (d) {
        var visible = !!(d.offsetWidth || d.offsetHeight || (d.getClientRects && d.getClientRects().length));
        if (!visible) return false;
        var text = d.textContent || '';
        return EPIC_WITHDRAWAL_HEADING_PATTERN.test(text) || EPIC_LAUNCHER_MODAL_HEADING_PATTERN.test(text);
      });
    } catch (e) {}
    return false;
  }

  // Les sondes repassent sur les memes modales : ces deux temoins bornent le
  // RECLIC (le premier clic peut n'avoir pas pris ; un par seconde n'est pas
  // une nouvelle chance). La memoire de robustClick ne suffit pas ici : React
  // remonte parfois un noeud neuf, que le journal des clics ne reconnait pas.
  var lastWithdrawalActionAt = 0;
  var lastLauncherActionAt = 0;

  function handleEpicPostPurchaseModals() {
    var now = Date.now();
    var modal1 = findEpicModalByText(EPIC_WITHDRAWAL_HEADING_PATTERN);

    /* Le repli du dernier recours sort de sa prison.
     *
     * Jusqu'ici il vivait DANS le "if (modal1 ...)" : si la modale n'etait pas
     * reconnue -- titre hors des h1-h6, conteneur sans role="dialog" -- le
     * repli qui aurait trouve le bouton n'etait jamais evalue. Un repli qui ne
     * se declenche que quand on n'en a pas besoin.
     *
     * Il s'applique desormais aussi sans modale reconnue, mais SOUS GARDE :
     * uniquement quand une fenetre d'achat est ouverte. Hors de ce contexte,
     * un bouton "J'accepte" de la page n'a rien a voir avec nous. */
    if (!modal1 && epicPurchaseOverlayOpen() && now - lastWithdrawalActionAt >= CONFIG.epicModalActionRetryMs) {
      var accordSeul = findShortestActionElement(document, EPIC_AGREE_LOOSE_PATTERNS);
      if (accordSeul) {
        lastWithdrawalActionAt = now;
        log('Epic Games', 'info', 'Fenetre d\'achat ouverte et bouton d\'accord "'
          + actionText(accordSeul) + '" visible sans modale reconnue : clic.');
        robustClick(accordSeul);
      }
    }

    // Le temoin de diagnostic est par MODALE, pas par page : global et jamais
    // remis a faux, il taisait tous les incidents apres le premier.
    if (!modal1) epicWithdrawalReported = false;

    if (modal1 && now - lastWithdrawalActionAt >= CONFIG.epicModalActionRetryMs) {
      /* Le repli non ancre, ici aussi -- troisieme endroit ou le meme piege
       * coute une version. Le textContent d'un bouton Epic concatene tous ses
       * descendants ; un motif en ^...$ echoue des qu'un span s'y glisse.
       *
       * Et un repli au niveau du DOCUMENT en dernier recours : le conteneur
       * deduit du titre ne contient pas forcement les boutons, selon la facon
       * dont Epic imbrique sa modale. On n'arrive ici que parce que la modale
       * de retractation est bien presente. */
      var agreeBtn = findActionElement(modal1, EPIC_AGREE_PATTERNS, { mustBeEnabled: true })
          || findShortestActionElement(modal1, EPIC_AGREE_LOOSE_PATTERNS)
          || findShortestActionElement(document, EPIC_AGREE_LOOSE_PATTERNS);
      if (agreeBtn) {
        lastWithdrawalActionAt = now;
        log('Epic Games', 'info', 'Popup "droit de retractation" detectee, clic sur "' + (agreeBtn.textContent || '').replace(/\s+/g, ' ').trim() + '".');
        robustClick(agreeBtn);
      } else if (!epicWithdrawalReported) {
        /* Une modale vue sans bouton reconnu est le pire des deux mondes : le
         * parcours s'arrete, et rien ne dit pourquoi. Une seule fois, sinon
         * le guetteur ecrit cette ligne chaque seconde pendant trois minutes. */
        epicWithdrawalReported = true;
        log('Epic Games', 'warn', 'Popup "droit de retractation" detectee, mais aucun bouton d\'accord reconnu. Boutons visibles : '
          + (visibleActionLabels(8).join(' | ') || 'aucun'));
      }
    }

    var modal2 = findEpicModalByText(EPIC_LAUNCHER_MODAL_HEADING_PATTERN);
    if (modal2) {
      epicLauncherModalSeen = true;
      if (now - lastLauncherActionAt < CONFIG.epicModalActionRetryMs) return true;
      lastLauncherActionAt = now;
      var closeBtn = findCloseButton(modal2);
      if (closeBtn) {
        log('Epic Games', 'info', 'Popup "Lanceur Epic Games installe ?" detectee (= succes), fermeture via la croix.');
        robustClick(closeBtn);
      } else {
        log('Epic Games', 'warn', 'Popup "Lanceur" detectee mais pas de croix de fermeture trouvee, tentative via la touche Echap.');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }
      return true;
    }
    return false;
  }

  // Veille bornee : un balayage des titres chaque seconde a vie sur chaque
  // onglet Epic ouvert etait inutile hors reclamation.
  var epicWithdrawalReported = false;
  var epicModalWatcherId = 0;
  var epicModalWatcherUntil = 0;
  var epicModalWatcherHardStop = 0;

  /* UN SEUL GUETTEUR, ET IL SAIT DANS QUELLE FRAME IL TOURNE.
   *
   * La garde "if (IS_EPIC_PAYMENT_FRAME) return" est levee : c'est elle qui
   * laissait la frame d'achat sans surveillance des que son module a tir
   * unique avait fini (2026-09-17, "MindCop"). Mais la lever ne suffit pas,
   * il faut AIGUILLER -- les deux passes ne font pas le meme travail et ne
   * doivent jamais echanger leurs roles :
   *
   *   - handleEpicPostPurchaseModals ne doit JAMAIS tourner dans la frame
   *     d'achat. findModalContainerFromHeading degenere en "document" quand
   *     rien de mieux ne matche : dans une frame qui EST la modale, "modale
   *     trouvee" deviendrait "le mot retractation apparait quelque part", y
   *     compris dans la mention legale affichee sous le recapitulatif. Son
   *     repli ultime au niveau du document court-circuiterait la liste des
   *     boutons autorises, qui vit dans 11-epic-payment.js. Et sa seconde
   *     branche envoie Echap ou clique une croix : le geste exactement
   *     contre-indique au milieu d'une commande.
   *   - epicPaymentFramePass ne doit JAMAIS tourner dans le cadre du dessus,
   *     ou il cliquerait "Ajouter a la bibliotheque" sur la fiche produit en
   *     dehors de tout parcours de reclamation. */
  function epicPostPurchasePass() {
    return IS_EPIC_PAYMENT_FRAME ? epicPaymentFramePass() : handleEpicPostPurchaseModals();
  }

  function epicPurchaseStillOnScreen() {
    return IS_EPIC_PAYMENT_FRAME ? epicPaymentFrameAlive() : epicPurchaseOverlayOpen();
  }

  function epicModalWatchWindowMs() {
    return IS_EPIC_PAYMENT_FRAME ? CONFIG.epicPaymentFrameWatchDurationMs : CONFIG.epicModalWatchDurationMs;
  }

  // Une passe de la veille, sortie du setInterval pour etre testable : le
  // harnais neutralise setInterval, un guetteur ne se teste pas "en marche".
  /* L'avis " appareil non compatible " d'Epic (2.150.0) : une fiche Android ouverte depuis un PC l'affiche avant la commande,
   * et " Continuer " suffit. Vu en vrai le 27/12/2026. Deux mots exiges dans le meme bloc -- l'appareil ET son refus, dans un
   * ordre quelconque -- et le seul bouton "Continuer". */
  var DEVICE_WORD = /(appareil|device|ger[a\u00e4]t|dispositivo)/i;
  var DEVICE_REFUSED = /(incompatible|unsupported|(?:not|pas|non|nicht|no)[\s\u00a0]+(?:(?:currently|encore|actuellement|es|\u00e8)[\s\u00a0]+)?(?:supported|compatible|compatibile|kompatibel|unterst|pris[\s\u00a0]+en[\s\u00a0]+charge))/i;
  var DEVICE_CONTINUE = /^\s*(continue|continuer|continuar|continua|weiter)(\s+(anyway|quand\s+m[e\u00ea]me))?\s*$/i;

  function findDeviceNoticeButton(root) {
    var buttons = root && root.querySelectorAll ? root.querySelectorAll('button, [role="button"]') : [];
    for (var i = 0; i < buttons.length; i++) {
      if (!DEVICE_CONTINUE.test(buttons[i].textContent || '')) continue;
      var box = buttons[i].parentElement;
      for (var up = 0; box && up < 8; up++, box = box.parentElement) {
        var said = box.textContent || '';
        // Un bloc trop grand, c'est la page entiere : ses mots ne disent rien de ce bouton.
        if (said.length > 800) break;
        if (DEVICE_WORD.test(said) && DEVICE_REFUSED.test(said)) return buttons[i];
      }
    }
    return null;
  }

  var deviceNoticeClicked = null;

  function passDeviceNotice() {
    var button = typeof document.querySelectorAll === 'function' ? findDeviceNoticeButton(document) : null;
    if (!button || button === deviceNoticeClicked) return;
    deviceNoticeClicked = button;
    log('CORE', 'info', 'Avis d\'appareil non compatible : on continue (jeu mobile).');
    robustClick(button);
  }

  function epicPostPurchaseWatcherTick() {
    var t = Date.now();
    if (t < epicModalWatcherHardStop && epicPurchaseStillOnScreen()) {
      epicModalWatcherUntil = Math.min(t + epicModalWatchWindowMs(), epicModalWatcherHardStop);
    }
    if (t > epicModalWatcherUntil) {
      if (epicModalWatcherId) { clearInterval(epicModalWatcherId); epicModalWatcherId = 0; }
      log('CORE', 'info', 'Veille de fin d\'achat terminee ('
        + (IS_EPIC_PAYMENT_FRAME
            ? 'frame d\'achat, ' + epicPaymentActions + ' action(s), dernier ecran : ' + epicPaymentScreen
            : 'cadre principal') + ').');
      return false;
    }
    passDeviceNotice();
    epicPostPurchasePass();
    return true;
  }

  function startEpicPostPurchaseModalWatcher(durationMs) {
    var start = Date.now();
    epicModalWatcherUntil = Math.max(epicModalWatcherUntil, start + (durationMs || epicModalWatchWindowMs()));
    epicModalWatcherHardStop = Math.max(epicModalWatcherHardStop, start + CONFIG.epicModalWatchMaxDurationMs);
    if (epicModalWatcherId) return;
    epicModalWatcherId = setInterval(epicPostPurchaseWatcherTick, CONFIG.epicPostPurchaseModalPollMs);
  }

