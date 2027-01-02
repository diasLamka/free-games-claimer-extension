/* Le lanceur : ce que l'extension dit et fait sur la page d'un magasin, dans
 * un seul bouton.
 *
 * Jusqu'a la 2.50.0, deux scripts posaient chacun leur boite dans le coin bas
 * droit de la page : le moteur (son etat, « Claim », « Auto hebdo ») et la
 * surcouche des fiches (« deja a vous sur GOG »). Sur une fiche Epic, les deux
 * se chevauchaient, et masquaient ce que la page affichait dessous.
 *
 * Il n'y a plus qu'un element : l'icone de l'extension, qui arrive en glissant
 * depuis le bord de la fenetre. Un clic ouvre un panneau ; un glisser la pose
 * n'importe ou, et la position est retenue. Si le bouton d'une AUTRE extension
 * occupe deja la place, elle se met a cote (2.52.0). Une pastille compte ce
 * qu'il y a a lire, un point dit ou en est le moteur, et une bulle breve
 * annonce ce qui vient d'arriver -- puis s'efface d'elle-meme.
 *
 * CINQ REGLES, chacune une facon de ne pas nuire a une page qu'on ne possede
 * pas. Les quatre premieres viennent de la surcouche.
 *
 *  1. AUCUN innerHTML. Tout se construit par noeuds et textContent : le titre
 *     affiche vient d'une API tierce.
 *
 *  2. TOUJOURS SUR UN MAGASIN, AILLEURS SEULEMENT S'IL A QUELQUE CHOSE A
 *     DIRE. Sur les pages des magasins que l'extension couvre -- Steam, Epic,
 *     GOG, Luna --, le bouton est la meme sans rien a dire de la page : son
 *     panneau montre ce qui est gratuit en ce moment et ouvre le tableau de
 *     bord (2.67.0). Jusque-la, une fiche Steam inconnue de l'extension ne
 *     recevait rien, et l'accueil de Steam jamais rien : on cherchait le
 *     bouton sans le trouver. Ailleurs (le reste de *.epicgames.com), il
 *     n'existe que si le moteur tourne ou si la fiche a quelque chose a dire.
 *
 *  3. CE SCRIPT NE RECLAME RIEN. Les deux commandes du panneau appellent le
 *     moteur, qui les offrait deja par ses propres boutons : lui seul agit.
 *     Ce script n'ecrit qu'une cle, la position du bouton.
 *
 *  4. RIEN DE LISIBLE PAR LA PAGE. Tout vit dans une racine d'ombre FERMEE :
 *     les scripts du magasin voient qu'un element existe, pas ce qu'il dit.
 *     L'etat du moteur, lui, s'ecrivait jusqu'ici dans le DOM ordinaire.
 *
 *  5. LE STYLE PAR PROPRIETE, jamais par feuille. Une feuille injectee peut
 *     changer le rendu de la page, et la politique de securite de certaines
 *     pages la refuse ; une propriete posee par script passe partout. Les
 *     survols et l'animation se font donc en script.
 *
 * Le moteur parle au lanceur par `window.FGC_PAGE_UI`. Les scripts de contenu
 * de l'extension partagent un monde isole que la page ne voit pas : c'est
 * deja par la que gm-shim.js sert le moteur.
 */
(function () {
  'use strict';

  /* Une seule fois par page -- deux entrees du manifeste qui le citeraient
     l'executeraient deux fois -- et dans le cadre principal seulement. */
  if (window.FGC_PAGE_UI && typeof window.FGC_PAGE_UI.engine === 'function') return;
  try { if (window.top !== window.self) return; } catch (e) { return; }

  var api = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;

  var KEY_POSITION = 'veille:lanceur';
  /* Les preferences d'affichage du popup, dont le theme (2.70.0). Lues ici,
     jamais ecrites : le popup en est le seul ecrivain. */
  var KEY_UI = 'veille:ui';
  var TAILLE = 40;
  var ECART = 10;
  var BORD = 12;
  var BULLE_MS = 6000;
  var X_DEFAUT = 1;
  var Y_DEFAUT = 0.7;
  /* La recherche d'une place libre : par pas de 16 px, jamais a plus de
     480 px de la place voulue -- au-dela, mieux vaut rester ou l'on est. */
  var PAS = 16;
  var RAYON_MAX = 480;
  /* L'air laisse entre le bouton et celui d'un voisin. */
  var ESPACE = 6;
  /* La navigation sans rechargement (2.70.1). Le chemin se relit au rythme du
     moteur (CONFIG.pollInterval) ; le titre de la nouvelle page, toutes les
     400 ms, au plus douze fois. */
  var GUET_MS = 1500;
  var PAS_TITRE_MS = 400;
  var ESSAIS_TITRE = 12;
  var RELECTURE_MS = 2500;

  /* Les couleurs du popup (pages/brut.css, 2.166.0) : noir, blanc, jaune, des bords francs et une ombre dure. Le panneau
     etait reste au violet et aux arrondis d'avant le changement de style. */
  var SOMBRE = {
    fond: '#000000', bord: '#FFFFFF', texte: '#FFFFFF', doux: '#B8B8B8', ambre: '#E8FF00',
    eteint: '#000000', idle: '#B8B8B8', running: '#E8FF00', ok: '#E8FF00', error: '#FF5A5A',
    carte: '#1C1C1C', rose: '#FF5A5A', jade: '#E8FF00',
    bouton: '#E8FF00', boutonSurvol: '#FFFFFF', boutonTexte: '#000000',
    pastilleFond: '#FFFFFF', pastilleTexte: '#000000', ombre: '#E8FF00', schema: 'dark',
  };
  var CLAIR = {
    fond: '#FFFFFF', bord: '#000000', texte: '#000000', doux: '#4D4D4D', ambre: '#000000',
    eteint: '#FFFFFF', idle: '#4D4D4D', running: '#E8FF00', ok: '#000000', error: '#C21515',
    carte: '#EDEDED', rose: '#C21515', jade: '#000000',
    bouton: '#E8FF00', boutonSurvol: '#000000', boutonTexte: '#000000',
    pastilleFond: '#000000', pastilleTexte: '#FFFFFF', ombre: '#000000', schema: 'light',
  };

  /* La palette en cours. Chaque couleur est posee a la construction : changer
     de palette, c'est reconstruire (appliquerTheme). */
  var C = SOMBRE;
  /* Les polices du popup (2.167.0). Leurs fichiers ne sont pas ouverts aux pages : le worker envoie leurs octets, la premiere
     fois que le panneau ou la bulle se montre. Sans elles, celles du systeme. */
  var POLICE = '"CMG Mono",ui-monospace,Consolas,Menlo,monospace';
  var MONO = POLICE;
  var TITRE = '"CMG Display","Arial Black",system-ui,sans-serif';
  /* Une carte est un billet blanc dans les deux themes, comme dans le popup. */
  var PAPIER = '#FFFFFF';
  var ENCRE = '#000000';
  var JAUNE = '#E8FF00';

  /* Les libelles, par nom. Ceux du worker d'abord : ils suivent la langue
     choisie dans les reglages. Sans reponse, ceux du navigateur. Les cles
     sont recopiees de watch/lookup.js (LAUNCHER_LABELS), et un test verifie
     que les deux listes n'ont pas diverge. */
  var CLES = {
    button: 'launcherButton',
    close: 'sentinelClose',
    claim: 'claimAll',
    autoEpic: 'epicAutoLabel',
    autoLuna: 'lunaAutoLabel',
    dashboard: 'dashboardOpen',
    thisPage: 'launcherThisPage',
    freeNow: 'launcherFreeNow',
    seeAll: 'launcherSeeAll',
    dlc: 'tagDlc',
    freeLeft: 'launcherFreeLeft',
    freeNoEnd: 'launcherFreeNoEnd',
    cardLeft: 'launcherCardLeft',
    cardNoEnd: 'launcherCardNoEnd',
    nothing: 'launcherNothing',
    claimed: 'stampClaimed',
    owned: 'stampOwned',
  };

  var etat = {
    moteur: null,
    statut: 'idle',
    message: '',
    lignes: [],
    /* Le genre de chaque fait, dans l'ordre des lignes (owned, freeNow...). */
    faits: [],
    magasinsFaits: [],
    /* Le jeu de la page s'il est offert, et ce qui est gratuit en ce moment
       (2.62.0) : voir watch/lookup.js, pageGame et freeNowList. */
    jeu: null,
    /* Le meme jeu, s'il est deja a vous (2.166.0) : il se montre au lieu de se reclamer. Voir pageOwned. */
    aMoi: null,
    /* La note Steam du jeu de la fiche (2.82.0) : { text, tone }, ou null. */
    note: null,
    libre: { total: 0, offers: [] },
    libelles: {},
    /* Les phrases du moteur, en modeles ($1..$4), envoyees par le worker. */
    modeles: {},
    ouvert: false,
    pos: { x: X_DEFAUT, y: Y_DEFAUT },
    bulleFaits: false,
  };

  var hote = null;
  var ui = {};
  /* Ou le bouton se tient vraiment, en pixels. Ce n'est pas toujours la place
     voulue (etat.pos) : un voisin peut l'occuper. */
  var place = null;
  var minuterieBulle = null;
  var generationBulle = 0;
  var minuterieVoisins = null;
  var observateur = null;
  var pulsation = null;
  var glisse = null;
  var ignorerClic = false;
  var dernierStatut = 'idle';
  /* Jusqu'a quand l'arrivee se joue : la bulle attend qu'elle soit finie. */
  var arriveeJusqua = 0;
  /* La page lue : son chemin, son numero (une reponse d'une page precedente
     est ignoree), le titre envoye au worker, et le guet de son titre. */
  var chemin = location.pathname;
  var pageCourante = 0;
  var titreDemande = null;
  var minuterieTitre = null;

  /* ------------------------------------------------------------ outils */

  function libelle(nom) {
    var v = etat.libelles[nom];
    if (typeof v === 'string' && v) return v;
    try { v = api.i18n.getMessage(CLES[nom]); } catch (e) { v = ''; }
    return v || '';
  }

  /**
   * Un texte du moteur, dans la langue du lecteur (2.55.0).
   *
   * Le moteur n'envoie plus de phrase : une piece { key, args }, ou plusieurs.
   * Le modele vient du worker (langue choisie dans les reglages) ; a defaut,
   * du navigateur. Une chaine -- moteur d'avant -- passe telle quelle, et une
   * cle sans traduction s'affiche en clair : une cle visible est un defaut
   * qu'on signale, un texte vide un defaut qui se cache.
   */
  function composer(m) {
    if (typeof m === 'string') return m;
    if (Array.isArray(m)) return m.map(composer).filter(Boolean).join(' ');
    if (!m || typeof m.key !== 'string') return '';
    var args = Array.isArray(m.args) ? m.args.map(String) : [];
    var modele = etat.modeles[m.key];
    if (typeof modele !== 'string') {
      var navigateur = '';
      try { navigateur = api.i18n.getMessage(m.key, args); } catch (e) { navigateur = ''; }
      return navigateur || m.key;
    }
    return modele.replace(/\$(\d)/g, function (tout, d) {
      var v = args[Number(d) - 1];
      return v === undefined ? '' : v;
    });
  }

  function el(tag, style, texte) {
    var n = document.createElement(tag);
    if (style) n.style.cssText = style;
    if (texte !== undefined && texte !== null) n.textContent = texte;
    return n;
  }

  function svg(tag, attrs) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, String(attrs[k]));
    }
    return n;
  }

  function survol(n, dedans, dehors) {
    n.addEventListener('mouseenter', dedans);
    n.addEventListener('mouseleave', dehors);
    n.addEventListener('focus', dedans);
    n.addEventListener('blur', dehors);
  }

  /* Un anneau au clavier seulement : `all:initial` retire celui du navigateur,
     et un anneau a chaque clic de souris serait du bruit. */
  function anneauFocus(n, couleur) {
    n.addEventListener('focus', function () {
      var clavier = true;
      try { clavier = n.matches(':focus-visible'); } catch (e) {}
      if (clavier) { n.style.outline = '2px solid ' + couleur; n.style.outlineOffset = '2px'; }
    });
    n.addEventListener('blur', function () { n.style.outline = ''; });
  }

  function mouvementReduit() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  /* La fenetre SANS ses barres de defilement : innerWidth les compte, et le
     bouton se posait dessous. clientWidth ne les compte pas -- sauf en mode
     de compatibilite, ou il mesure le document entier ; on garde alors le
     plus petit des deux. */
  function mesure(client, inner, defaut) {
    if (client > 0 && inner > 0) return Math.min(client, inner);
    return client > 0 ? client : inner > 0 ? inner : defaut;
  }
  function hauteur() {
    var d = document.documentElement;
    return mesure(d && d.clientHeight, window.innerHeight, 600);
  }
  function largeur() {
    var d = document.documentElement;
    return mesure(d && d.clientWidth, window.innerWidth, 800);
  }

  /** L'icone de l'extension : le logo (tools/icons.mjs, niveau « simple »), en
      aplats -- un degrade ou un masque passent par des references #id, que les
      racines d'ombre resolvent mal selon le navigateur. Les encoches sont
      peintes de la couleur du fond. La geometrie est celle de icons/icon.svg :
      un test les compare. */
  var LOGO = {
    jaune: '#E8FF00', encre: '#0A0A0A', blanc: '#FFFFFF',
    ticket: 'M170 292H854A44 44 0 0 1 898 336V692A44 44 0 0 1 854 736H170A44 44 0 0 1 126 692V336A44 44 0 0 1 170 292Z',
    manette: 'M92 20H336A92 92 0 0 1 424 118L440 210A44 44 0 0 1 356 232L334 178H94L72 232A44 44 0 0 1 -12 210L4 118A92 92 0 0 1 92 20Z',
  };
  function icone() {
    var s = svg('svg', { viewBox: '0 0 1024 1024', width: TAILLE, height: TAILLE, 'aria-hidden': 'true', focusable: 'false' });
    s.style.display = 'block';
    s.appendChild(svg('rect', { width: 1024, height: 1024, rx: 226, fill: LOGO.encre }));
    var zoom = svg('g', { transform: 'translate(512 512) scale(1.16) translate(-512 -512)' });
    var penche = svg('g', { transform: 'rotate(-5 512 512)' });
    penche.appendChild(svg('path', { transform: 'translate(24 24)', fill: LOGO.blanc, d: LOGO.ticket }));
    penche.appendChild(svg('path', { fill: LOGO.jaune, d: LOGO.ticket }));
    penche.appendChild(svg('circle', { cx: 126, cy: 514, r: 58, fill: LOGO.encre }));
    penche.appendChild(svg('circle', { cx: 898, cy: 514, r: 58, fill: LOGO.encre }));
    penche.appendChild(svg('line', {
      x1: 694, y1: 322, x2: 694, y2: 706, stroke: LOGO.encre, 'stroke-width': 10, 'stroke-dasharray': '26 18',
    }));
    var manette = svg('g', { transform: 'translate(188 383) scale(1.04)' });
    manette.appendChild(svg('path', { fill: LOGO.encre, d: LOGO.manette }));
    manette.appendChild(svg('rect', { x: 64, y: 52, width: 24, height: 76, rx: 4, fill: LOGO.jaune }));
    manette.appendChild(svg('rect', { x: 38, y: 78, width: 76, height: 24, rx: 4, fill: LOGO.jaune }));
    manette.appendChild(svg('circle', { cx: 290, cy: 62, r: 18, fill: LOGO.jaune }));
    manette.appendChild(svg('circle', { cx: 332, cy: 102, r: 18, fill: LOGO.jaune }));
    penche.appendChild(manette);
    zoom.appendChild(penche);
    s.appendChild(zoom);
    return s;
  }

  /* ------------------------------------------------------------ position */

  function borne(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function fraction(v) { return typeof v === 'number' && v >= 0 && v <= 1; }

  /* La place voulue est retenue en FRACTIONS de la zone ou le bouton peut se
     tenir, pas en pixels : une fenetre agrandie ou reduite le garde au meme
     endroit relatif, et jamais dehors. */
  function versPixels(pos) {
    return {
      left: BORD + borne(pos.x, 0, 1) * Math.max(0, largeur() - TAILLE - 2 * BORD),
      top: BORD + borne(pos.y, 0, 1) * Math.max(0, hauteur() - TAILLE - 2 * BORD),
    };
  }

  function versFraction(px) {
    var w = largeur() - TAILLE - 2 * BORD;
    var h = hauteur() - TAILLE - 2 * BORD;
    return {
      x: w > 0 ? borne((px.left - BORD) / w, 0, 1) : X_DEFAUT,
      y: h > 0 ? borne((px.top - BORD) / h, 0, 1) : Y_DEFAUT,
    };
  }

  function dansLaFenetre(px) {
    return {
      left: borne(px.left, BORD, Math.max(BORD, largeur() - TAILLE - BORD)),
      top: borne(px.top, BORD, Math.max(BORD, hauteur() - TAILLE - BORD)),
    };
  }

  /** Le bouton est-il dans la moitie droite ? Le panneau et la bulle s'ouvrent
      alors vers la gauche : du cote ou il y a de la place. */
  function versLaGauche() {
    return place.left - BORD > largeur() - place.left - TAILLE - BORD;
  }

  function poser(px, doux) {
    if (!hote) return;
    place = dansLaFenetre(px);
    hote.style.transition = doux && !mouvementReduit() ? 'left .28s ease,top .28s ease' : 'none';
    hote.style.left = Math.round(place.left) + 'px';
    hote.style.top = Math.round(place.top) + 'px';
  }

  /** Relit la place retenue, puis appelle `puis` -- lue ou non, sauf si
      l'extension n'est plus joignable : un bouton sans elle ne ferait rien. */
  function lirePosition(puis) {
    var fait = false;
    function ensuite() { if (!fait && puis) { fait = true; puis(); } }
    try {
      api.storage.local.get(KEY_POSITION, function (items) {
        void api.runtime.lastError;
        var p = items && items[KEY_POSITION];
        if (p && fraction(p.y)) {
          // Avant la 2.52.0, seule la hauteur etait retenue : le bouton vivait au bord droit.
          etat.pos = { x: fraction(p.x) ? p.x : X_DEFAUT, y: p.y };
          if (hote) { poser(versPixels(etat.pos), false); adapter(); }
        }
        ensuite();
      });
    } catch (e) { /* contexte invalide apres une mise a jour : on se tait */ }
  }

  function sauverPosition() {
    var o = {};
    o[KEY_POSITION] = { x: Math.round(etat.pos.x * 1000) / 1000, y: Math.round(etat.pos.y * 1000) / 1000 };
    try { api.storage.local.set(o, function () { void api.runtime.lastError; }); } catch (e) {}
  }

  /* ------------------------------------------------------------ les voisins */

  /**
   * D'autres extensions posent, elles aussi, un bouton flottant : Dealabs, un
   * comparateur de prix, une bulle d'aide. Le lanceur ne se pose pas dessus.
   * Si la place voulue est prise, il prend la place libre la plus proche, et
   * il y revient de lui-meme quand le voisin s'en va.
   *
   * On ne voit pas l'interieur des autres extensions : leurs racines d'ombre
   * sont fermees, comme la notre. On voit ce que le navigateur dit d'un point
   * de l'ecran (`elementsFromPoint`). Un point est pris quand ce qui s'y
   * trouve au premier plan FLOTTE :
   *
   *  - fixe, lui ou un parent, et de taille modeste -- un bouton, une bulle,
   *    pas un en-tete pleine largeur ni une fenetre modale, qu'on ne pourrait
   *    de toute facon pas eviter ;
   *  - ou pose a la racine du document et dessinant HORS de sa propre boite :
   *    la signature d'une racine d'ombre au contenu fixe, la facon dont les
   *    extensions s'installent.
   *
   * La page elle-meme -- un texte, une image, un bloc qui defile -- ne compte
   * pas : le bouton reste la ou vous l'avez mis.
   */
  function flottant(e, x, y, memo) {
    if (memo.has(e)) return memo.get(e);
    var oui = false;
    var r = e.getBoundingClientRect();
    var aLaRacine = e.parentNode === document.body || e.parentNode === document.documentElement;
    if (aLaRacine && !(x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) {
      oui = true;
    } else {
      for (var n = e; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        var style = null;
        try { style = window.getComputedStyle(n); } catch (err) { break; }
        if (style && style.position === 'fixed') {
          var b = n.getBoundingClientRect();
          oui = b.width <= Math.min(420, largeur() * 0.5) && b.height <= Math.min(420, hauteur() * 0.6);
          break;
        }
      }
    }
    memo.set(e, oui);
    return oui;
  }

  /* Une grille de 4 x 4 points, sur le bouton et sur une marge autour : deux
     boutons ne se touchent pas, et un petit voisin ne passe pas entre deux
     points. */
  function libre(px, memo) {
    if (typeof document.elementsFromPoint !== 'function') return true;
    var cote = TAILLE + 2 * ESPACE;
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        var x = px.left - ESPACE + (i * cote) / 3;
        var y = px.top - ESPACE + (j * cote) / 3;
        var pile = document.elementsFromPoint(x, y) || [];
        /* Seul compte le premier plan, le lanceur mis a part. */
        for (var k = 0; k < pile.length; k++) {
          var e = pile[k];
          if (e === hote) continue;
          if (e !== document.body && e !== document.documentElement && flottant(e, x, y, memo)) return false;
          break;
        }
      }
    }
    return true;
  }

  /** La place libre la plus proche de celle voulue : le long du meme bord
      d'abord (au-dessus, au-dessous), puis de cote. */
  function placeLibre(voulu) {
    var memo = new Map();
    var depart = dansLaFenetre(voulu);
    if (libre(depart, memo)) return depart;
    for (var r = PAS; r <= RAYON_MAX; r += PAS) {
      var essais = [[0, -r], [0, r], [-r, 0], [r, 0]];
      for (var k = 0; k < essais.length; k++) {
        var c = dansLaFenetre({ left: depart.left + essais[k][0], top: depart.top + essais[k][1] });
        if (libre(c, memo)) return c;
      }
    }
    return depart;
  }

  /**
   * Remettre le bouton a la place libre la plus proche de celle voulue.
   * `retenir` : cette place devient la place voulue (apres un glisser).
   * Jamais pendant un glisser, ni panneau ouvert : il ne bouge pas sous la main.
   */
  function adapter(retenir) {
    clearTimeout(minuterieVoisins);
    minuterieVoisins = null;
    if (!hote || etat.ouvert || glisse) return;
    var cible = placeLibre(versPixels(etat.pos));
    if (!place || Math.abs(cible.left - place.left) > 1 || Math.abs(cible.top - place.top) > 1) poser(cible, true);
    if (retenir === true) { etat.pos = versFraction(cible); sauverPosition(); }
  }

  function planifierAdaptation() {
    clearTimeout(minuterieVoisins);
    minuterieVoisins = setTimeout(adapter, 250);
  }

  /* La fenetre change : le bouton reste dedans tout de suite, et retrouve sa
     place (ou la plus proche de libre) un instant apres. */
  function redimensionner() {
    if (!hote) return;
    poser(place, false);
    planifierAdaptation();
  }

  /* Les voisins arrivent souvent apres nous. Les extensions s'installent a la
     racine du document : on n'observe que CES ajouts-la, jamais la page
     entiere. Certaines s'affichent sans rien ajouter (une classe qui change
     dans leur racine) : deux regards de plus, puis on s'en remet au reste. */
  function surveillerVoisins() {
    window.addEventListener('resize', redimensionner);
    if (typeof MutationObserver === 'function') {
      observateur = new MutationObserver(planifierAdaptation);
      observateur.observe(document.body, { childList: true });
      if (document.documentElement) observateur.observe(document.documentElement, { childList: true });
    }
    setTimeout(planifierAdaptation, 1500);
    setTimeout(planifierAdaptation, 5000);
  }

  /* ------------------------------------------------------------ animations */

  /* Toutes passent par l'API d'animation, pas par une feuille (regle 5), et
     toutes se reduisent a un fondu quand le systeme demande moins de
     mouvement. */
  function animer(n, images, options) {
    if (!n || typeof n.animate !== 'function') return null;
    if (mouvementReduit()) images = [{ opacity: 0 }, { opacity: 1 }];
    try { return n.animate(images, options); } catch (e) { return null; }
  }

  /** L'arrivee : le bouton glisse depuis le bord le plus proche, depasse un peu
      sa place et s'y pose. Assez pour qu'on le remarque, une seule fois. */
  function arrivee() {
    var aGauche = place.left + TAILLE / 2 < largeur() / 2;
    var loin = aGauche ? -(place.left + TAILLE + 8) : largeur() - place.left + 8;
    var rebond = aGauche ? 6 : -6;
    var a = animer(ui.bouton, [
      { transform: 'translateX(' + loin + 'px) scale(.8)', opacity: 0 },
      { transform: 'translateX(' + rebond + 'px) scale(1.06)', opacity: 1, offset: 0.7 },
      { transform: 'translateX(0) scale(1)', opacity: 1 },
    ], { duration: 620, easing: 'cubic-bezier(.2,.9,.25,1)' });
    if (a) arriveeJusqua = Date.now() + 520;
  }

  /** Une pastille ou un point qui apparait : il eclot. */
  function eclore(n, delai) {
    animer(n, [
      { transform: 'scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'scale(1)' },
    ], { duration: 300, delay: delai || 0, easing: 'ease-out', fill: 'backwards' });
  }

  /* ------------------------------------------------------------ construction */

  function construire() {
    if (hote) return;
    /* Sans racine d'ombre (navigateur trop ancien), on se tait plutot que
       d'exposer ce qu'on sait dans le DOM de la page. */
    if (!document.body || typeof document.body.attachShadow !== 'function') return;

    hote = document.createElement('div');
    hote.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:' + TAILLE + 'px;height:' + TAILLE
      + 'px;z-index:2147483646';
    var racine = hote.attachShadow({ mode: 'closed' });

    var bouton = el('button', 'all:initial;position:relative;display:block;width:' + TAILLE + 'px;height:' + TAILLE
      + 'px;border-radius:11px;cursor:pointer;touch-action:none;box-shadow:0 0 0 2px #000,0 4px 14px rgba(0,0,0,.35);'
      + 'transition:transform .12s ease,box-shadow .12s ease');
    bouton.type = 'button';
    bouton.setAttribute('aria-haspopup', 'dialog');
    bouton.appendChild(icone());
    survol(bouton,
      function () { bouton.style.transform = 'scale(1.06)'; bouton.style.boxShadow = '0 0 0 2px #000,0 6px 18px rgba(0,0,0,.45)'; },
      function () { bouton.style.transform = ''; bouton.style.boxShadow = '0 0 0 2px #000,0 4px 14px rgba(0,0,0,.35)'; });
    anneauFocus(bouton, C.ambre);

    /* La pastille : combien la fiche a de choses a dire. */
    var pastille = el('span', 'position:absolute;top:-6px;left:-6px;min-width:16px;height:16px;padding:0 3px;'
      + 'box-sizing:border-box;border-radius:8px;border:2px solid ' + C.fond + ';background:' + C.pastilleFond + ';color:'
      + C.pastilleTexte + ';font:700 9px/12px ' + POLICE + ';text-align:center;display:none');
    pastille.setAttribute('aria-hidden', 'true');
    bouton.appendChild(pastille);

    /* Le point : ou en est le moteur. */
    var point = el('span', 'position:absolute;right:-3px;bottom:-3px;width:10px;height:10px;border-radius:50%;'
      + 'border:2px solid ' + C.fond + ';display:none');
    point.setAttribute('aria-hidden', 'true');
    bouton.appendChild(point);

    /* La bulle (2.62.0) : une petite carte -- la vignette du jeu ou l'icone,
       une ligne forte, une ligne douce --, plus un bandeau de texte. */
    var bulle = el('div', 'position:absolute;top:50%;transform:translateY(-50%);box-sizing:border-box;'
      + 'width:max-content;max-width:300px;padding:8px 12px 8px 8px;cursor:pointer;'
      + 'background:' + PAPIER + ';color:' + ENCRE + ';border:3px solid ' + ENCRE + ';font:11.5px/1.35 ' + POLICE
      + ';box-shadow:4px 4px 0 ' + C.ombre + ';display:none;align-items:center;gap:10px');
    bulle.setAttribute('role', 'status');
    bulle.addEventListener('click', function () { ouvrir(); });

    var panneau = construirePanneau();

    racine.appendChild(bouton);
    racine.appendChild(bulle);
    racine.appendChild(panneau.boite);

    bouton.addEventListener('pointerdown', debutGlisse);
    bouton.addEventListener('pointermove', pendantGlisse);
    bouton.addEventListener('pointerup', finGlisse);
    bouton.addEventListener('pointercancel', function () { glisse = null; });
    bouton.addEventListener('click', function () {
      if (ignorerClic) { ignorerClic = false; return; }
      if (etat.ouvert) fermer(); else ouvrir();
    });

    ui = { bouton: bouton, pastille: pastille, point: point, bulle: bulle, panneau: panneau };
    document.body.appendChild(hote);
    poser(versPixels(etat.pos), false);
    adapter();
    arrivee();
    surveillerVoisins();
  }

  /* ------------------------------------------------------------ briques */

  /* La vignette d'un jeu, ou sa premiere lettre si l'image manque ou echoue.
      `no-referrer` : le CDN d'un magasin n'apprend pas quelle page on lisait. */
  /** Une image qui echoue laisse la place a `secours`. */
  function image(url, style, secours) {
    var img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.style.cssText = style;
    img.addEventListener('error', function () { var p = img.parentNode; img.remove(); if (p) p.appendChild(secours()); });
    img.src = url;
    return img;
  }

  /** La petite image d'une ligne, entiere, ou l'initiale du jeu sur fond jaune. */
  function vignette(url, titre, l, h) {
    var boite = el('span', 'flex:none;align-self:stretch;position:relative;display:block;width:' + l + 'px;min-height:' + h
      + 'px;overflow:hidden;background:' + ENCRE);
    var lettre = function () {
      return el('span', 'position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;background:'
        + JAUNE + ';color:' + ENCRE + ';font:900 ' + Math.round(h * 0.42) + 'px/1 ' + TITRE, String(titre || '?').trim().charAt(0).toUpperCase());
    };
    boite.appendChild(url ? image(url, 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;display:block', lettre) : lettre());
    return boite;
  }

  /** L'image de la carte, entiere et sans rien dessus : le titre dessine dedans se lit. Sans image, le titre en grand. */
  function jaquette(url, titre) {
    var boite = el('div', 'background:' + ENCRE + ';border-bottom:2px dashed ' + ENCRE);
    var nom = function () {
      return el('div', 'padding:22px 12px;background:' + JAUNE + ';color:' + ENCRE + ';font:900 20px/1.1 ' + TITRE
        + ';text-align:center;text-transform:uppercase;overflow-wrap:anywhere', titre);
    };
    boite.appendChild(url ? image(url, 'display:block;width:100%;height:auto;max-height:190px;aspect-ratio:auto 16/9;object-fit:contain', nom) : nom());
    return boite;
  }

  /** Les deux poincons du billet, au bout de la perforation. */
  function poincon(gauche) {
    return el('span', 'position:absolute;top:-10px;' + (gauche ? 'left' : 'right') + ':-11px;box-sizing:border-box;width:18px;height:18px;'
      + 'border-radius:50%;background:' + C.fond + ';border:3px solid ' + ENCRE + ';clip-path:inset(0 ' + (gauche ? '0 0 50%' : '50% 0 0') + ')');
  }

  /** Le magasin : son logo sur un pave noir, ou son nom faute de logo. */
  function etiquette(offre) {
    var t = el('span', 'flex:none;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:0 5px;background:'
      + ENCRE + ';color:' + PAPIER + ';font:700 10px/1.2 ' + MONO + ';text-transform:uppercase');
    var nom = offre.storeLabel || offre.store;
    if (!offre.logo) { t.textContent = nom; return t; }
    t.setAttribute('role', 'img');
    t.setAttribute('aria-label', nom);
    t.title = nom;
    var cote = /^epic/.test(offre.store) ? 20 : 14;
    var s = svg('svg', { viewBox: offre.logo[0], width: cote, height: cote, 'aria-hidden': 'true', focusable: 'false' });
    s.appendChild(svg('path', { d: offre.logo[1], fill: PAPIER }));
    t.appendChild(s);
    return t;
  }

  /** Le tampon du popup : jaune, bord noir, penche. Jamais sur l'image ni sur le titre : il a sa place en bas de la carte. */
  function tampon(texte, petit) {
    return el('span', 'flex:none;box-sizing:border-box;padding:' + (petit ? '2px 5px' : '3px 9px') + ';background:' + JAUNE + ';color:' + ENCRE
      + ';border:' + (petit ? '2px solid ' : '3px double ') + ENCRE + ';font:900 ' + (petit ? 9 : 13) + 'px/1.3 ' + TITRE
      + ';text-transform:uppercase;white-space:nowrap' + (petit ? '' : ';box-shadow:2px 2px 0 ' + ENCRE + ';transform:rotate(-4deg)'), texte);
  }

  /** « DLC », dans une pastille : un DLC se lit comme tel. */
  function pastilleDlc() {
    return el('span', 'flex:none;font:700 10px/1.3 ' + MONO + ';padding:1px 5px;border:2px solid ' + ENCRE + ';color:' + ENCRE, libelle('dlc') || 'DLC');
  }

  /** Le temps qui reste, colore comme les anneaux du popup. */
  function temps(texte, urgence) {
    var inconnue = urgence === 'unknown';
    return el('span', 'flex:none;box-sizing:border-box;font:700 11px/1.3 ' + MONO + ';padding:3px 6px;white-space:nowrap;'
      + (inconnue ? 'background:' + PAPIER + ';color:' + ENCRE + ';border:2px dashed ' + ENCRE
        : 'background:' + ENCRE + ';color:' + (urgence === 'calm' ? PAPIER : JAUNE)), texte);
  }

  /** Un titre de section : petites capitales, et un compte a droite. */
  function titreSection(texte, compte) {
    var t = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 10px');
    t.appendChild(el('span', 'padding:4px 8px;background:' + C.texte + ';color:' + C.fond + ';font:900 11px/1.2 ' + TITRE
      + ';text-transform:uppercase', texte));
    if (compte) t.appendChild(el('span', 'font:700 12px/1 ' + MONO + ';color:' + C.ambre, String(compte)));
    return t;
  }

  /** Un bouton rond a icone, pour l'en-tete. */
  function boutonIcone(dessin, action) {
    var b = el('button', 'all:initial;display:flex;align-items:center;justify-content:center;width:26px;height:26px;'
      + 'cursor:pointer;color:' + C.doux);
    b.type = 'button';
    b.appendChild(dessin);
    b.addEventListener('click', action);
    survol(b, function () { b.style.color = C.texte; b.style.background = C.carte; },
      function () { b.style.color = C.doux; b.style.background = ''; });
    anneauFocus(b, C.ambre);
    return b;
  }

  function trait(d) {
    var s = svg('svg', { viewBox: '0 0 16 16', width: 15, height: 15, 'aria-hidden': 'true', focusable: 'false' });
    s.appendChild(svg('path', { d: d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }

  function miniIcone(taille) {
    var s = icone();
    s.setAttribute('width', String(taille));
    s.setAttribute('height', String(taille));
    return s;
  }

  /** Le tableau de bord : une page de magasin ne peut pas ouvrir une page
      d'extension, le worker s'en charge (fgc-open-dashboard). */
  function ouvrirTableau() {
    try { api.runtime.sendMessage({ type: 'fgc-open-dashboard' }, function () { void api.runtime.lastError; }); } catch (e) {}
    fermer();
  }

  function construirePanneau() {
    var boite = el('div', 'position:absolute;box-sizing:border-box;width:340px;background:' + C.fond
      + ';color:' + C.texte + ';border:3px solid ' + C.bord + ';font:12px/1.45 ' + POLICE
      + ';box-shadow:5px 5px 0 ' + C.ombre + ';overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:' + C.bord + ' ' + C.fond + ';color-scheme:' + C.schema + ';text-align:left;display:none');
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-label', 'ClaimMyGames');

    /* L'en-tete : l'icone, le nom, le tableau de bord et la fermeture. */
    var tete = el('div', 'position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:10px 10px 10px 12px;'
      + 'background:' + C.fond + ';border-bottom:3px solid ' + C.bord);
    tete.appendChild(miniIcone(22));
    tete.appendChild(el('span', 'flex:1;min-width:0;font:900 14px/1 ' + TITRE,
      'ClaimMyGames'));
    var grand = boutonIcone(trait('M9.5 2.5h4v4M13.5 2.5 8.5 7.5M6.5 13.5h-4v-4M2.5 13.5l5-5'), ouvrirTableau);
    var fermerBtn = boutonIcone(trait('M4 4l8 8M12 4l-8 8'), function () { fermer(); ui.bouton.focus(); });
    tete.appendChild(grand);
    tete.appendChild(fermerBtn);
    boite.appendChild(tete);

    var corps = el('div', 'display:flex;flex-direction:column;gap:14px;padding:12px');
    boite.appendChild(corps);

    /* 1. Sur cette page : le jeu en carte, puis les autres faits. */
    var page = el('div', 'display:none');
    var pageTitre = el('div', '');
    var carte = el('div', 'display:none;flex-direction:column;overflow:hidden;margin:0 4px 14px 0;background:' + PAPIER + ';color:' + ENCRE
      + ';border:3px solid ' + ENCRE + ';box-shadow:5px 5px 0 ' + C.ombre);
    var faits = el('div', 'display:none');
    page.appendChild(pageTitre);
    page.appendChild(carte);
    page.appendChild(faits);
    corps.appendChild(page);

    /* 2. Le moteur : son etat, reclamer, la bascule automatique. */
    var actions = el('div', 'display:none');
    var statut = el('div', 'display:none;align-items:flex-start;gap:8px;margin-bottom:10px');
    var statutPoint = el('span', 'flex:none;width:8px;height:8px;margin-top:6px;border-radius:50%');
    var statutTexte = el('span', 'min-width:0;overflow-wrap:anywhere');
    statut.appendChild(statutPoint);
    statut.appendChild(statutTexte);
    var reclamer = el('button', 'all:initial;display:block;box-sizing:border-box;width:100%;padding:10px 12px;'
      + 'border:3px solid ' + ENCRE + ';box-shadow:4px 4px 0 ' + (C === SOMBRE ? PAPIER : ENCRE) + ';background:' + C.bouton + ';color:' + C.boutonTexte + ';text-transform:uppercase;font:700 13px/1.2 ' + MONO
      + ';text-align:center;cursor:pointer');
    reclamer.type = 'button';
    reclamer.addEventListener('click', function () {
      if (etat.moteur) etat.moteur.claim();
    });
    survol(reclamer, function () { reclamer.style.background = C.boutonSurvol; reclamer.style.color = C.boutonSurvol === '#000000' ? '#FFFFFF' : C.boutonTexte; },
      function () { reclamer.style.background = C.bouton; reclamer.style.color = C.boutonTexte; });

    var auto = el('button', 'all:initial;display:flex;align-items:center;justify-content:space-between;gap:10px;'
      + 'box-sizing:border-box;width:100%;margin-top:10px;padding:2px 0;color:' + C.texte + ';font:13px/1.35 ' + POLICE
      + ';cursor:pointer');
    auto.type = 'button';
    auto.setAttribute('role', 'switch');
    var autoTexte = el('span', 'min-width:0');
    var rail = el('span', 'flex:none;position:relative;box-sizing:border-box;width:36px;height:20px;border:2px solid ' + C.bord + ';transition:background .15s');
    var curseur = el('span', 'position:absolute;top:0;left:0;width:16px;height:16px;'
      + 'background:' + C.bord + ';transition:transform .15s, background .15s');
    rail.appendChild(curseur);
    auto.appendChild(autoTexte);
    auto.appendChild(rail);
    auto.addEventListener('click', function () {
      var a = etat.moteur && etat.moteur.auto;
      if (!a) return;
      a.set(!a.get());
      mettreAJour();
    });
    anneauFocus(auto, C.ambre);
    anneauFocus(reclamer, C.texte);
    actions.appendChild(statut);
    actions.appendChild(reclamer);
    actions.appendChild(auto);
    corps.appendChild(actions);

    /* 3. Gratuit en ce moment : les memes offres que le popup. */
    var liste = el('div', 'display:none');
    corps.appendChild(liste);

    /* 4. Rien de tout cela : le panneau le dit plutot que de s'ouvrir vide. */
    var vide = el('div', 'display:none;color:' + C.doux + ';font-size:12.5px');
    corps.appendChild(vide);

    return {
      boite: boite, fermer: fermerBtn, grand: grand, page: page, pageTitre: pageTitre, carte: carte, faits: faits,
      statut: statut, statutPoint: statutPoint, statutTexte: statutTexte, actions: actions, reclamer: reclamer,
      auto: auto, autoTexte: autoTexte, rail: rail, curseur: curseur, liste: liste, vide: vide,
    };
  }

  function detruire() {
    fermer();
    cacherBulle(true);
    if (pulsation) { pulsation.cancel(); pulsation = null; }
    window.removeEventListener('resize', redimensionner);
    if (observateur) { observateur.disconnect(); observateur = null; }
    clearTimeout(minuterieVoisins);
    if (hote) hote.remove();
    hote = null;
    place = null;
    ui = {};
  }

  /* ------------------------------------------------------------ rendu */

  /* Les magasins ou le bouton est toujours la (regle 2). Le reste de
     *.epicgames.com -- compte, portail des developpeurs -- n'en est pas. */
  function surUnMagasin() {
    var h = location.hostname;
    return /^store\.epicgames\.com$/.test(h) || /^(www\.)?gog\.com$/.test(h)
      || /^store\.steampowered\.com$/.test(h) || /^luna\.amazon\./.test(h) || /^gaming\.amazon\.com$/.test(h);
  }

  function visible() { return !!etat.moteur || !!etat.aMoi || etat.lignes.length > 0 || surUnMagasin(); }

  function mettreAJour() {
    if (!visible()) { if (hote) detruire(); return; }
    construire();
    if (!hote) return;

    var nom = libelle('button') || 'ClaimMyGames';
    ui.bouton.setAttribute('aria-label', nom);
    ui.bouton.title = nom;
    ui.bouton.setAttribute('aria-expanded', etat.ouvert ? 'true' : 'false');

    var n = etat.lignes.length;
    var avait = ui.pastille.style.display === 'block';
    /* Un jeu deja a vous ici : une coche, sans rien ouvrir. Sinon, le nombre de choses a dire. */
    var pris = !!(etat.aMoi && etat.aMoi.here);
    ui.pastille.textContent = pris ? '✓' : n ? String(n) : '';
    ui.pastille.style.display = pris || n ? 'block' : 'none';
    ui.pastille.style.background = pris ? C.bouton : C.pastilleFond;
    ui.pastille.style.color = pris ? C.boutonTexte : C.pastilleTexte;
    if ((pris || n) && !avait) eclore(ui.pastille, 450);

    var actif = etat.moteur && etat.statut !== 'idle';
    ui.point.style.display = actif ? 'block' : 'none';
    ui.point.style.background = C[etat.statut] || C.idle;
    if (actif && etat.statut !== dernierStatut && etat.statut !== 'running') eclore(ui.point, 0);
    dernierStatut = etat.statut;
    pulser(actif && etat.statut === 'running');

    remplirPanneau();
  }

  function pulser(oui) {
    if (!oui) { if (pulsation) { pulsation.cancel(); pulsation = null; } return; }
    if (pulsation || mouvementReduit() || typeof ui.point.animate !== 'function') return;
    pulsation = ui.point.animate(
      [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.45)', opacity: 0.45 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 1200, iterations: Infinity });
  }

  /** « Gratuit sur Steam · encore 6 h 04 », ou sans fin connue -- pour la
      bulle. Dans la carte, qui montre deja le magasin : « Gratuit · encore
      6 h 04 ». */
  function ligneGratuit(jeu, court) {
    var modele = court ? libelle(jeu.end === null ? 'cardNoEnd' : 'cardLeft')
      : libelle(jeu.end === null ? 'freeNoEnd' : 'freeLeft');
    if (!modele) return jeu.left;
    return court ? modele.replace('$1', jeu.left)
      : modele.replace('$1', jeu.storeLabel || jeu.store).replace('$2', jeu.left);
  }

  var SIGNES = { owned: ['✓', 'jade'], claimed: ['✓', 'jade'], missed: ['!', 'rose'], recurring: ['↻', 'ambre'], freeNow: ['●', 'ambre'] };
  /* La couleur de la note Steam, selon son echelle (2.82.0). */
  var NOTE_TEINTES = { good: 'jade', mixed: 'ambre', bad: 'rose' };

  function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function remplirPanneau() {
    var p = ui.panneau;
    p.fermer.setAttribute('aria-label', libelle('close') || 'Close');
    p.fermer.title = libelle('close');
    p.grand.setAttribute('aria-label', libelle('dashboard') || 'Dashboard');
    p.grand.title = libelle('dashboard');

    /* 1. Sur cette page. */
    var jeu = etat.jeu;
    var aMoi = etat.aMoi;
    var montre = aMoi || jeu;
    vider(p.carte);
    p.carte.style.display = montre ? 'flex' : 'none';
    if (montre) {
      p.carte.appendChild(jaquette(montre.image, montre.title));
      var info = el('div', 'position:relative;min-width:0;display:flex;flex-direction:column;gap:6px;padding:11px 12px 10px');
      info.appendChild(poincon(true));
      info.appendChild(poincon(false));
      info.appendChild(el('div', 'font:900 15px/1.2 ' + TITRE + ';text-transform:uppercase;overflow-wrap:anywhere', montre.title));
      if (aMoi) {
        if (aMoi.line) info.appendChild(el('div', 'font:700 12px/1.4 ' + MONO + ';overflow-wrap:anywhere', aMoi.line));
        if (aMoi.account) info.appendChild(el('div', 'font:12px/1.4 ' + MONO + ';overflow-wrap:anywhere', aMoi.account));
      }
      var meta = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px');
      meta.appendChild(etiquette(montre));
      if (montre.dlc) meta.appendChild(pastilleDlc());
      var fin = aMoi ? tampon(libelle(aMoi.taken ? 'claimed' : 'owned')) : temps(ligneGratuit(jeu, true), jeu.urgency);
      // Jamais hors de la carte : la pastille passe a la ligne plutot.
      if (!aMoi) { fin.style.flex = '0 1 auto'; fin.style.whiteSpace = 'normal'; }
      fin.style.marginLeft = 'auto';
      meta.appendChild(fin);
      info.appendChild(meta);
      p.carte.appendChild(info);
    }

    /* Les autres faits : ce que la carte ne dit pas deja. */
    vider(p.faits);
    var montres = 0;
    /* La note Steam d'abord (2.82.0) : ce qu'en pensent les joueurs. Elle ne
       compte pas parmi les faits -- presque chaque fiche en a une. */
    if (etat.note) {
      var teinte = NOTE_TEINTES[etat.note.tone] || 'doux';
      var ligneNote = el('div', 'display:flex;align-items:flex-start;gap:8px');
      ligneNote.appendChild(el('span', 'flex:none;width:16px;height:16px;margin-top:1px;border-radius:50%;display:flex;'
        + 'align-items:center;justify-content:center;font:700 14px/1 ' + POLICE + ';color:' + C[teinte], '★'));
      ligneNote.appendChild(el('span', 'min-width:0;overflow-wrap:anywhere;font-size:12.5px', etat.note.text));
      p.faits.appendChild(ligneNote);
    }
    var avecNote = etat.note ? 1 : 0;
    for (var i = 0; i < etat.lignes.length; i++) {
      var genre = etat.faits[i] || '';
      if (jeu && genre === 'freeNow' && etat.magasinsFaits[i] === jeu.store) continue;
      var signe = SIGNES[genre] || ['•', 'doux'];
      var ligne = el('div', 'display:flex;align-items:flex-start;gap:8px' + (montres || avecNote ? ';margin-top:6px' : ''));
      ligne.appendChild(el('span', 'flex:none;width:16px;height:16px;margin-top:1px;border-radius:50%;display:flex;'
        + 'align-items:center;justify-content:center;font:700 14px/1 ' + POLICE + ';color:' + C[signe[1]], signe[0]));
      ligne.appendChild(el('span', 'min-width:0;overflow-wrap:anywhere;font-size:12.5px', etat.lignes[i]));
      p.faits.appendChild(ligne);
      montres++;
    }
    p.faits.style.display = montres || avecNote ? 'block' : 'none';
    vider(p.pageTitre);
    if (montre || montres || avecNote) p.pageTitre.appendChild(titreSection(libelle('thisPage') || ''));
    p.page.style.display = montre || montres || avecNote ? 'block' : 'none';

    /* 2. Le moteur, sauf au repos : « pret » n'apprend rien. */
    var dire = etat.moteur && etat.statut !== 'idle' && etat.message;
    p.statut.style.display = dire ? 'flex' : 'none';
    p.statutPoint.style.background = C[etat.statut] || C.idle;
    p.statutTexte.textContent = dire ? composer(etat.message) : '';
    p.actions.style.display = etat.moteur ? 'block' : 'none';
    p.reclamer.textContent = libelle('claim') || 'Claim';
    /* Deja a vous ici : il n'y a rien a reclamer sur cette fiche. */
    p.reclamer.style.display = aMoi && aMoi.here ? 'none' : 'block';

    var a = etat.moteur && etat.moteur.auto;
    p.auto.style.display = a ? 'flex' : 'none';
    if (a) {
      var on = !!a.get();
      p.autoTexte.textContent = libelle(a.kind === 'luna' ? 'autoLuna' : 'autoEpic');
      p.auto.setAttribute('aria-checked', on ? 'true' : 'false');
      p.rail.style.background = on ? C.bouton : C.eteint;
      p.curseur.style.background = on ? '#000000' : C.bord;
      p.curseur.style.transform = on ? 'translateX(16px)' : '';
    }

    /* 3. Gratuit en ce moment, sans le jeu de la page -- la carte le montre. */
    vider(p.liste);
    var offres = (etat.libre.offers || []).filter(function (o) {
      return !(montre && o.title === montre.title && o.store === montre.store);
    });
    p.liste.style.display = offres.length ? 'block' : 'none';
    if (offres.length) {
      p.liste.appendChild(titreSection(libelle('freeNow') || '', etat.libre.total));
      for (var j = 0; j < offres.length; j++) p.liste.appendChild(rangee(offres[j]));
      var tout = el('button', 'all:initial;display:block;box-sizing:border-box;width:calc(100% - 4px);margin:4px 0 4px;padding:9px 12px;'
        + 'border:3px solid ' + ENCRE + ';box-shadow:4px 4px 0 ' + C.ombre + ';background:' + PAPIER + ';color:' + ENCRE + ';text-transform:uppercase;font:700 12px/1.2 ' + MONO
        + ';text-align:center;cursor:pointer', libelle('seeAll') || 'See all');
      tout.type = 'button';
      tout.addEventListener('click', ouvrirTableau);
      survol(tout, function () { tout.style.background = JAUNE; },
        function () { tout.style.background = PAPIER; });
      anneauFocus(tout, C.ambre);
      p.liste.appendChild(tout);
    }

    var rien = !montre && !montres && !etat.moteur && !offres.length;
    p.vide.style.display = rien ? 'block' : 'none';
    p.vide.textContent = rien ? (libelle('nothing') || 'No free games right now.') : '';
  }

  /** Une offre de la liste : un lien vers sa fiche, dans un nouvel onglet. */
  function rangee(o) {
    var r = el(o.url ? 'a' : 'div', 'all:initial;box-sizing:border-box;display:flex;align-items:center;width:calc(100% - 4px);margin:0 0 10px;'
      + 'background:' + PAPIER + ';color:' + ENCRE + ';border:3px solid ' + ENCRE + ';box-shadow:4px 4px 0 ' + C.ombre + ';font:12px/1.3 ' + POLICE
      + ';cursor:' + (o.url ? 'pointer' : 'default') + ';text-decoration:none');
    if (o.url) {
      r.href = o.url;
      r.target = '_blank';
      r.rel = 'noopener noreferrer';
      survol(r, function () { r.style.background = JAUNE; }, function () { r.style.background = PAPIER; });
      anneauFocus(r, C.ambre);
    }
    var art = vignette(o.image, o.title, 100, 54);
    art.style.borderRight = '3px solid ' + ENCRE;
    r.appendChild(art);
    var corps = el('span', 'min-width:0;flex:1;display:flex;flex-direction:column;gap:5px;padding:6px 7px');
    corps.appendChild(el('span', 'display:block;overflow-wrap:anywhere;text-transform:uppercase;font:900 11.5px/1.2 ' + TITRE, o.title));
    var meta = el('span', 'display:flex;align-items:center;gap:5px;flex-wrap:wrap');
    meta.appendChild(etiquette(o));
    if (o.dlc) meta.appendChild(pastilleDlc());
    var fin = o.owned ? tampon(libelle('owned'), true) : temps(o.left, o.urgency);
    fin.style.marginLeft = 'auto';
    meta.appendChild(fin);
    corps.appendChild(meta);
    r.appendChild(corps);
    return r;
  }

  /* ------------------------------------------------------------ panneau */

  var policesDemandees = false;
  function chargerPolices() {
    if (policesDemandees || typeof window.FontFace !== 'function' || !document.fonts) return;
    policesDemandees = true;
    try {
      api.runtime.sendMessage({ type: 'fgc-fonts' }, function (r) {
        void api.runtime.lastError;
        var liste = r && Array.isArray(r.fonts) ? r.fonts : [];
        liste.forEach(function (f) {
          try {
            var brut = atob(f.data);
            var octets = new Uint8Array(brut.length);
            for (var i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
            document.fonts.add(new window.FontFace(f.family, octets.buffer, { weight: f.weight }));
          } catch (e) { /* celles du systeme suffisent */ }
        });
      });
    } catch (e) { /* contexte invalide apres une mise a jour */ }
  }

  function ouvrir() {
    if (!hote || etat.ouvert) return;
    chargerPolices();
    cacherBulle(true);
    etat.ouvert = true;
    var boite = ui.panneau.boite;

    /* Du cote ou il y a le plus de place, horizontalement comme verticalement :
       jamais hors de la fenetre, ou que le bouton ait ete pose. */
    var gauche = versLaGauche();
    var dispo = gauche ? place.left - ECART - BORD : largeur() - place.left - TAILLE - ECART - BORD;
    boite.style.left = gauche ? 'auto' : (TAILLE + ECART) + 'px';
    boite.style.right = gauche ? (TAILLE + ECART) + 'px' : 'auto';
    boite.style.maxWidth = Math.max(180, dispo) + 'px';

    var h = hauteur();
    var bas = place.top + TAILLE / 2 > h / 2;
    if (bas) {
      boite.style.top = 'auto';
      boite.style.bottom = '0';
      boite.style.maxHeight = Math.max(120, place.top + TAILLE - BORD) + 'px';
    } else {
      boite.style.bottom = 'auto';
      boite.style.top = '0';
      boite.style.maxHeight = Math.max(120, h - place.top - BORD) + 'px';
    }
    boite.style.transformOrigin = (gauche ? 'right ' : 'left ') + (bas ? 'bottom' : 'top');
    boite.style.display = 'block';
    animer(boite, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
    mettreAJour();
    document.addEventListener('pointerdown', clicDehors, true);
    document.addEventListener('keydown', echap, true);
    // Les « encore 6 h 04 » ont vieilli depuis la derniere lecture.
    ask();
  }

  function fermer() {
    if (!etat.ouvert) return;
    etat.ouvert = false;
    if (ui.panneau) ui.panneau.boite.style.display = 'none';
    if (ui.bouton) ui.bouton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', clicDehors, true);
    document.removeEventListener('keydown', echap, true);
  }

  /* Un clic dans la racine fermee arrive au document avec l'hote pour cible. */
  function clicDehors(e) {
    if (hote && !hote.contains(e.target)) fermer();
  }

  function echap(e) {
    if (e.key !== 'Escape') return;
    var dedans = document.activeElement === hote;
    fermer();
    if (dedans && ui.bouton) ui.bouton.focus();
  }

  /* ------------------------------------------------------------ bulle */

  /**
   * La bulle : `texte`, et au-dessus, en fort, `titre` s'il y en a un. A
   * gauche, la vignette `jeu` s'il y en a une, sinon l'icone. `ton` colore la
   * ligne douce : une reussite en vert, un echec en rouge.
   */
  function montrerBulle(texte, ton, titre, jeu) {
    if (!hote || etat.ouvert || !texte) return;
    chargerPolices();
    /* Le bouton d'abord, la bulle ensuite : pas les deux dans le meme geste. */
    var reste = arriveeJusqua - Date.now();
    if (reste > 0) { setTimeout(function () { arriveeJusqua = 0; montrerBulle(texte, ton, titre, jeu); }, reste); return; }
    var b = ui.bulle;
    generationBulle++;
    var gauche = versLaGauche();
    var dispo = gauche ? place.left - ECART - BORD : largeur() - place.left - TAILLE - ECART - BORD;
    vider(b);
    b.appendChild(jeu ? vignette(jeu.image, jeu.title, 64, 34) : miniIcone(22));
    var textes = el('span', 'min-width:0;display:flex;flex-direction:column;gap:1px');
    if (titre) {
      textes.appendChild(el('span', 'display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-transform:uppercase;font:900 12px/1.3 ' + TITRE,
        titre));
    }
    var couleur = ton === 'error' ? CLAIR.rose : ENCRE;
    textes.appendChild(el('span', 'display:block;color:' + couleur, texte));
    b.appendChild(textes);
    b.style.left = gauche ? 'auto' : (TAILLE + ECART) + 'px';
    b.style.right = gauche ? (TAILLE + ECART) + 'px' : 'auto';
    b.style.maxWidth = Math.max(160, Math.min(300, dispo)) + 'px';
    var deja = b.style.display === 'flex';
    b.style.display = 'flex';
    if (!deja) {
      animer(b, [
        { opacity: 0, transform: 'translate(' + (gauche ? 8 : -8) + 'px,-50%)' },
        { opacity: 1, transform: 'translate(0,-50%)' },
      ], { duration: 200, easing: 'ease-out' });
    }
    clearTimeout(minuterieBulle);
    minuterieBulle = setTimeout(cacherBulle, BULLE_MS);
  }

  /** `net` : sans fondu (le panneau s'ouvre, le bouton part). */
  function cacherBulle(net) {
    clearTimeout(minuterieBulle);
    minuterieBulle = null;
    var b = ui.bulle;
    if (!b || b.style.display === 'none') return;
    var gen = ++generationBulle;
    var fondu = net === true ? null : animer(b, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in' });
    if (!fondu) { b.style.display = 'none'; return; }
    /* Une bulle montree pendant le fondu ne doit pas etre effacee a sa fin. */
    fondu.onfinish = function () { if (gen === generationBulle) b.style.display = 'none'; };
  }

  /* ------------------------------------------------------------ glisser */

  function debutGlisse(e) {
    if (e.button !== 0 || !place) return;
    glisse = { x0: e.clientX, y0: e.clientY, depart: { left: place.left, top: place.top }, bouge: false };
    try { ui.bouton.setPointerCapture(e.pointerId); } catch (x) {}
  }

  function pendantGlisse(e) {
    if (!glisse) return;
    var dx = e.clientX - glisse.x0;
    var dy = e.clientY - glisse.y0;
    if (!glisse.bouge && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
    if (!glisse.bouge) {
      glisse.bouge = true;
      fermer();
      cacherBulle(true);
      ui.bouton.style.cursor = 'grabbing';
    }
    poser({ left: glisse.depart.left + dx, top: glisse.depart.top + dy }, false);
  }

  function finGlisse() {
    if (!glisse) return;
    var bouge = glisse.bouge;
    glisse = null;
    if (!bouge) return;
    ui.bouton.style.cursor = 'pointer';
    /* Lache sur le bouton d'une autre extension : il se pousse a cote, et
       c'est cette place-la qui est retenue. */
    etat.pos = versFraction(place);
    adapter(true);
    /* Le relachement d'un glisser produit aussi un clic : il ne doit pas
       ouvrir le panneau. S'il ne vient pas, le drapeau tombe tout seul. */
    ignorerClic = true;
    setTimeout(function () { ignorerClic = false; }, 0);
  }

  /* ------------------------------------------------------------ le moteur */

  var STATUTS = { idle: 1, running: 1, ok: 1, error: 1 };

  window.FGC_PAGE_UI = {
    /** Le moteur declare ce qu'il sait faire : reclamer, et peut-etre une
        bascule automatique ({ kind: 'epic'|'luna', get, set }). */
    engine: function (spec) {
      var auto = spec && spec.auto;
      etat.moteur = spec && typeof spec.claim === 'function'
        ? {
          claim: spec.claim,
          auto: auto && typeof auto.get === 'function' && typeof auto.set === 'function' ? auto : null,
        }
        : null;
      mettreAJour();
    },

    /** Ou en est le moteur. Une fin (reussite ou echec) s'annonce dans la
        bulle ; le reste attend qu'on ouvre le panneau. */
    status: function (statut, message) {
      etat.statut = STATUTS[statut] ? statut : 'idle';
      etat.message = message || '';
      mettreAJour();
      if (etat.moteur && (etat.statut === 'ok' || etat.statut === 'error')) montrerBulle(composer(etat.message), etat.statut);
      /* Une prise vient de finir ici : la fiche se relit, et le jeu passe a « Recupere ». */
      if (etat.statut === 'ok') {
        var page = pageCourante;
        setTimeout(function () { if (page === pageCourante) ask(); }, RELECTURE_MS + 500);
      }
    },
  };

  /* Avant de recharger l'extension, le worker demande si un onglet est en
     pleine reclamation (watch/self-update.js) : recharger couperait le moteur
     de son worker au milieu d'un jeu. Seule l'extension peut poser la
     question -- une page n'a pas acces a runtime.onMessage. */
  try {
    api.runtime.onMessage.addListener(function (msg, expediteur, repondre) {
      if (!msg || msg.type !== 'fgc-occupe') return;
      repondre({ occupe: etat.statut === 'running' });
    });
  } catch (e) { /* contexte invalide apres une mise a jour */ }

  /* ------------------------------------------------------------ la fiche */

  /**
   * Le titre du jeu, lu sur la page -- sur les trois magasins dont on sait lire
   * une fiche, et nulle part ailleurs. Un selecteur par magasin, et un repli
   * sur le titre du document : un rapprochement approximatif vaut mieux qu'un
   * silence, puisque le pire qui puisse arriver est de ne rien afficher.
   */
  function storeOfHost() {
    var h = location.hostname;
    if (/^store\.epicgames\.com$/.test(h)) return 'epic';
    if (/(^|\.)gog\.com$/.test(h)) return 'gog';
    if (/^store\.steampowered\.com$/.test(h) && /^\/app\//.test(location.pathname)) return 'steam';
    return null;
  }

  function pageTitle(store) {
    var sel = null;
    if (store === 'epic') sel = 'h1[data-testid="pdp-title"], h1';
    else if (store === 'gog') sel = 'h1.productcard-basics__title, h1';
    else if (store === 'steam') sel = '#appHubAppName, .apphub_AppName, h1';
    if (!sel) return '';

    var n = document.querySelector(sel);
    var texte = n && n.textContent ? n.textContent.replace(/\s+/g, ' ').trim() : '';
    if (texte) return texte;
    /* Le titre du document porte presque toujours le nom du jeu suivi du nom
       du magasin. On coupe au premier separateur usuel. */
    return String(document.title || '').split(/\s+[|–—-]\s+/)[0].trim();
  }

  function https(u) {
    return typeof u === 'string' && /^https:\/\/[^\s"'<>]{1,2000}$/.test(u) ? u : null;
  }

  /** Un logo recu du worker : une boite et un trace, rien d'autre. */
  function logoSur(l) {
    return Array.isArray(l) && typeof l[0] === 'string' && /^[\d. -]{7,40}$/.test(l[0]) && typeof l[1] === 'string'
      && l[1].length < 9000 && /^[MmLlHhVvCcSsQqTtAaZz\d\s,.-]+$/.test(l[1]) ? [l[0], l[1]] : null;
  }

  /** Une offre recue du worker, relue champ par champ. */
  function offreSure(o) {
    if (!o || typeof o.title !== 'string' || !o.title) return null;
    return {
      title: o.title.slice(0, 140),
      store: typeof o.store === 'string' ? o.store.slice(0, 30) : '',
      storeLabel: typeof o.storeLabel === 'string' ? o.storeLabel.slice(0, 60) : '',
      left: typeof o.left === 'string' ? o.left.slice(0, 40) : '',
      urgency: /^(hot|warm|calm|unknown)$/.test(o.urgency) ? o.urgency : 'unknown',
      end: typeof o.end === 'number' ? o.end : null,
      image: https(o.image),
      url: https(o.url),
      dlc: o.dlc === true,
      owned: o.owned === true,
      logo: logoSur(o.logo),
    };
  }

  /** Le jeu deja a vous, relu champ par champ lui aussi. */
  function possessionSure(o) {
    if (!o || typeof o.title !== 'string' || !o.title || typeof o.line !== 'string') return null;
    return {
      title: o.title.slice(0, 140),
      store: typeof o.store === 'string' ? o.store.slice(0, 30) : '',
      storeLabel: typeof o.storeLabel === 'string' ? o.storeLabel.slice(0, 60) : '',
      here: o.here === true,
      taken: o.taken === true,
      line: o.line.slice(0, 160),
      account: typeof o.account === 'string' ? o.account.slice(0, 80) : '',
      image: https(o.image),
      logo: logoSur(o.logo),
    };
  }

  /**
   * Ce que l'extension sait de cette fiche, et les mots pour le dire.
   *
   * Hors des fiches, la question part sans titre : le worker ne repond alors
   * que les libelles. Un titre vide ne correspond a rien.
   */
  function ask() {
    var store = storeOfHost();
    var titre = pageTitle(store);
    var pourPage = pageCourante;
    titreDemande = titre;
    try {
      api.runtime.sendMessage(
        { type: 'fgc-lookup', title: titre, store: store },
        function (reponse) {
          // Le worker peut dormir : une absence de reponse n'est pas une erreur.
          void api.runtime.lastError;
          if (!reponse) return;
          // Partie pour la page d'avant : ce qu'elle dit ne vaut plus ici.
          if (pourPage !== pageCourante) return;

          var libelles = {};
          var recus = reponse.labels || {};
          for (var nom in CLES) {
            if (typeof recus[nom] === 'string' && recus[nom]) libelles[nom] = recus[nom];
          }
          etat.libelles = libelles;

          var modeles = {};
          var recu = reponse.engine || {};
          for (var cle in recu) {
            if (/^eng[A-Za-z0-9]+$/.test(cle) && typeof recu[cle] === 'string') modeles[cle] = recu[cle].slice(0, 300);
          }
          etat.modeles = modeles;

          var facts = Array.isArray(reponse.facts) ? reponse.facts : [];
          var lignes = Array.isArray(reponse.lines) && reponse.lines.length === facts.length ? reponse.lines : [];
          etat.lignes = [];
          etat.faits = [];
          etat.magasinsFaits = [];
          for (var i = 0; i < lignes.length; i++) {
            if (typeof lignes[i] !== 'string' || !lignes[i]) continue;
            etat.lignes.push(lignes[i]);
            etat.faits.push(facts[i] && typeof facts[i].kind === 'string' ? facts[i].kind : '');
            etat.magasinsFaits.push(facts[i] && typeof facts[i].store === 'string' ? facts[i].store : '');
          }
          /* Le jeu de la page et la liste (2.62.0). Ce sont les donnees de
             l'extension, mais elles traversent une page tierce : chaque champ
             est relu, et une adresse qui n'est pas https ne sert pas. */
          etat.aMoi = possessionSure(reponse.owned);
          etat.jeu = etat.aMoi ? null : offreSure(reponse.game);
          /* La note Steam de la fiche (2.82.0) : une phrase et un ton, relus. */
          var note = reponse.rating || null;
          etat.note = note && typeof note.text === 'string' && note.text && /^(good|mixed|bad)$/.test(note.tone)
            ? { text: note.text.slice(0, 80), tone: note.tone } : null;
          var libre = reponse.free || {};
          var offres = Array.isArray(libre.offers) ? libre.offers.map(offreSure).filter(Boolean).slice(0, 8) : [];
          etat.libre = { total: typeof libre.total === 'number' ? libre.total : offres.length, offers: offres };

          mettreAJour();
          /* La premiere fois qu'une fiche a quelque chose a dire, on le dit
             une fois, brievement ; ensuite la pastille suffit. Un jeu offert
             se dit avec sa vignette et le temps qui reste. */
          if ((etat.aMoi || etat.lignes.length) && !etat.bulleFaits) {
            etat.bulleFaits = true;
            // La bulle n'a pas de tampon : elle dit « deja a vous » en toutes lettres, avec la date s'il y en a une.
            var aMoi = etat.aMoi;
            if (aMoi) montrerBulle(aMoi.here && !aMoi.taken ? [libelle('owned'), aMoi.line].filter(Boolean).join(' · ') : aMoi.line, 'ok', aMoi.title, aMoi);
            else if (etat.jeu) montrerBulle(ligneGratuit(etat.jeu), 'ambre', etat.jeu.title, etat.jeu);
            else montrerBulle(etat.lignes[0], 'ambre');
          }
        },
      );
    } catch (e) { /* contexte invalide apres une mise a jour : on se tait */ }
  }

  /* ------------------------------------------------------------ le theme */

  var themeChoisi = 'system';

  function paletteVoulue() {
    if (themeChoisi === 'light') return CLAIR;
    if (themeChoisi === 'dark') return SOMBRE;
    try { return window.matchMedia('(prefers-color-scheme: light)').matches ? CLAIR : SOMBRE; } catch (e) { return SOMBRE; }
  }

  /** Le theme du popup -- 'system', 'light' ou 'dark' -- applique au lanceur.
      Ce qui est affiche est reconstruit : chaque couleur y est posee une fois. */
  function appliquerTheme(theme) {
    if (theme === 'light' || theme === 'dark' || theme === 'system') themeChoisi = theme;
    var voulue = paletteVoulue();
    if (voulue === C) return;
    C = voulue;
    if (!hote) return;
    var ouvert = etat.ouvert;
    detruire();
    mettreAJour();
    if (ouvert && hote) ouvrir();
  }

  /** Le reglage tel que le popup l'ecrit : un objet, ou son texte JSON. */
  function themeDe(v) {
    var o = v;
    if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
    return o && typeof o.theme === 'string' ? o.theme : null;
  }

  try {
    api.storage.local.get(KEY_UI, function (items) {
      void api.runtime.lastError;
      appliquerTheme(themeDe(items && items[KEY_UI]));
    });
    if (api.storage.onChanged) {
      api.storage.onChanged.addListener(function (changes, zone) {
        if (zone === 'local' && changes[KEY_UI]) appliquerTheme(themeDe(changes[KEY_UI].newValue));
      });
    }
  } catch (e) { /* contexte invalide apres une mise a jour : on se tait */ }
  /* En theme systeme, le lanceur suit le systeme quand il change. */
  try {
    var requete = window.matchMedia('(prefers-color-scheme: light)');
    if (requete && typeof requete.addEventListener === 'function') {
      requete.addEventListener('change', function () { appliquerTheme(themeChoisi); });
    }
  } catch (e) {}

  /* Sur un magasin, le bouton n'attend pas le worker (regle 2) : il arrive
     des que sa place est relue, avec les libelles du navigateur, et la
     reponse les remplace : un worker qui dort ne le fait plus disparaitre. */
  lirePosition(function () { if (surUnMagasin()) mettreAJour(); });

  /* Les magasins rendent leur fiche cote client : le titre n'existe pas encore
     au moment ou ce script s'execute. Une seule relecture differee suffit, et
     elle evite un observateur permanent sur une page qu'on ne possede pas. */
  if (document.readyState === 'complete') ask();
  else window.addEventListener('load', ask, { once: true });
  setTimeout(function () { if (pageCourante === 0) ask(); }, RELECTURE_MS);

  /* ------------------------------------------------------------ la navigation */

  /* Epic change de page sans recharger (2.70.1). La fiche d'un jeu offert,
   * ouverte depuis l'accueil, gardait le bouton de l'accueil -- ni pastille ni
   * bulle -- jusqu'au prochain rechargement ; et depuis la 2.67.0 le bouton
   * reste sur toutes les pages, donc on le regardait.
   *
   * Seul le CHEMIN compte : Epic et Amazon reecrivent la query en permanence
   * (suivi, ?lang=), et le moteur a deja appris a l'ignorer
   * (src/core/29-spa-watch.js). Un script de contenu ne voit pas les
   * pushState de la page : le chemin se relit donc a intervalle, comme le
   * moteur le fait, et aussitot sur un retour arriere.
   *
   * Le titre arrive APRES l'adresse. Lire tout de suite, ce serait lire la
   * fiche d'avant et l'annoncer sur celle d'apres : on attend que le titre
   * lu change, au plus ESSAIS_TITRE fois, puis une relecture differee, comme
   * au chargement. Et une reponse partie pour l'ancienne page est ignoree.
   */
  function nouvellePage() {
    if (location.pathname === chemin) return;
    chemin = location.pathname;
    pageCourante++;
    var page = pageCourante;
    var avant = titreDemande;
    clearTimeout(minuterieTitre);

    etat.jeu = null;
    etat.aMoi = null;
    etat.lignes = [];
    etat.faits = [];
    etat.magasinsFaits = [];
    etat.bulleFaits = false;
    cacherBulle(true);
    mettreAJour();

    var restants = ESSAIS_TITRE;
    (function guetter() {
      minuterieTitre = null;
      if (page !== pageCourante) return;
      var titre = pageTitle(storeOfHost());
      if ((titre && titre !== avant) || --restants <= 0) {
        ask();
        setTimeout(function () { if (page === pageCourante) ask(); }, RELECTURE_MS);
        return;
      }
      minuterieTitre = setTimeout(guetter, PAS_TITRE_MS);
    }());
  }

  window.addEventListener('popstate', nouvellePage);
  (function guet() {
    if (!document.hidden) nouvellePage();
    setTimeout(guet, GUET_MS);
  }());
}());
