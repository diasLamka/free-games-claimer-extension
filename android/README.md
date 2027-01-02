# ClaimMyGames -- l'appli Android

La meme chose que l'extension, sur le telephone, en **vraie appli** : ecrans
natifs (Kotlin, Jetpack Compose), veille de fond, notifications. Pas une page
web emballee.

## Ce qu'elle fait

| | |
|---|---|
| **Jeux gratuits** | Epic, GOG, Steam, Amazon et les autres magasins (GamerPower), les jeux mobiles d'Epic, ce qu'Epic annonce pour la suite. Jaquette, valeur, temps restant, note Steam. |
| **Veille de fond** | Toutes les 1, 3, 6 ou 12 heures, ecran eteint, et a l'heure exacte de la prochaine ouverture annoncee par Epic. |
| **Notifications** | Un jeu par notification, avec sa jaquette et un bouton **Recuperer** ; le souhait qui passe gratuit passe devant ; un rappel le dernier jour. |
| **Recuperation** | Epic, GOG, Amazon Luna : **le moteur de l'extension**, au caractere pres, joue dans une vraie page du magasin. Steam en option, comme dans l'extension. |
| **Ecran eteint** (1.2.0) | En option : pendant la veille de fond, la page du magasin s'ouvre sans s'afficher et le jeu est pris, sans ouvrir l'appli. Un captcha n'est jamais resolu : une notification t'appelle. |
| **Relais avec le PC** (1.2.0) | Associe a l'extension par un QR code : celui qui est allume recupere, l'autre ne retente pas. Chiffre de bout en bout, par ntfy. |
| **Tes gouts** (1.14.0) | **Pour toi** sur les offres qui ressemblent aux jeux que tu aimes, une ligne dans la notification (« Proche de tes gouts : Roguelike, 2D. »), et « Ce soir je joue a... » les met devant. Le profil vient de l'extension (sa sauvegarde le porte : elle sait combien tu as joue) ou de tes etats sur le telephone. Seuls des numeros de jeux partent vers Steam, sans cookie. |
| **Silence intelligent** (1.15.0) | Reglages, sous « Tes gouts » : un nouveau jeu qui ne te ressemble pas attend le resume (a l'heure choisie, ou 20 h) au lieu de sonner. Tes souhaits, les deuxiemes chances et ce qui te ressemble sonnent tout de suite ; au moindre doute aussi. Coupe par defaut. |
| **Widget « Gratuit maintenant »** (1.16.0) | Sur l'ecran d'accueil (4 x 2) : le jeu gratuit qui finit le premier, en grand, avec son compte a rebours qui defile tout seul ; les deux suivants dessous, un bouton « Recuperer » pour tout prendre. Il ne montre que ce que tu n'as pas encore (registre, collection Steam), jamais le butin d'agregateur, et se redessine a chaque passage de la veille. |
| **La tuile** (1.46.0) | Dans les reglages rapides d'Android (a tirer du haut de l'ecran) : le nombre de jeux gratuits a prendre, et un appui lance « Tout recuperer » -- le meme geste que le bouton du widget, mene par l'appli sous tes yeux. Rien ne tourne dans la tuile, rien ne part sans ton appui. |
| **Connexions confirmees par la page** (1.17.0) | Steam et Epic renouvellent leur session quand leur PAGE se charge ; lire les cookies ou l'API ne suffit donc pas et concluait « pas connecte » a un compte connecte, jusqu'a ce qu'on l'ouvre a la main. La veille charge maintenant la page du compte (sans fenetre) avant de croire un « non » ; un « inconnu » ne bloque plus la recuperation en fond, et seule une page qui renvoie vers la connexion dit « perdue ». Les Reglages deviennent un sommaire : tout est plie, texte en moins, et « A propos » porte les versions et la confidentialite. |
| **Epic : « deja recupere » a tort** (1.17.1) | Le moteur lisait « Dans la bibliotheque » n'importe ou dans la page Epic (la carte d'un autre jeu suffisait) et ecrivait « deja recupere » pour un jeu qu'on n'avait pas. Il lit maintenant le bouton d'achat de la fiche du jeu, voit un captcha niche dans la fenetre d'achat, et une recuperation demandee a l'ecran repart de la page au lieu de croire sa memoire. |
| **Navigateur adaptatif, GOG en deux pages** (1.18.0) | Sur GOG, la fiche d'un jeu en giveaway (« Go to giveaway ») mene a une seconde page (« Ajouter a la bibliotheque ») : le moteur lit maintenant la page, suit le lien dans le meme onglet, reprend sur la page suivante, ne touche jamais a ce qui coute de l'argent, ne tient une reussite que sur une preuve et retient ce qui a marche. Meme moteur que l'extension. |
| **Le moteur se repare avec toi** (1.21.0) | Quand un magasin change son bouton et que le moteur ne le reconnait plus, la page reste ouverte dans le panneau : un toucher sur le bon bouton, et il s'en souvient (la forme du bouton aussi, pas seulement son mot). En fond, une notification te le demande. Meme moteur que l'extension. |
| **Piège ou bonne affaire ?** (1.22.0) | Une lettre de A à D sous chaque jeu offert ; un appui donne les raisons (gratuit de toute façon, démo, DLC sans son jeu de base, valeur gonflée, avis Steam). Dans « Récupérés », le grand chiffre dit ce qui est vérifié, à confirmer, écarté. Même calcul que l'extension. |
| **L'accueil plus clair** (1.25.0, 1.26.0) | Plus de bouton « Récupérer » sur les jeux, ni de « Tout récupérer » sur l'accueil depuis la 1.26.0 (« Récupérer maintenant » vit dans Réglages › Récupération) ; **trois façons de poser les jeux** — grandes tuiles, liste, grille — choisies d'un toucher à gauche des magasins ; la **mise à jour** à la une de l'accueil (un bandeau, un bouton) et **automatique** en fond, une fois qu'Android l'a autorisée. |
| **Santé** (1.26.0) | Réglages › Santé : par magasin, la session, la dernière récupération, le dernier échec depuis, ce qui attend, et si le contrôle du compte (GOG, Epic) s'est laissé lire. Epic est maintenant interrogé avant l'onglet, comme GOG. |
| **L'autonomie** (1.38.0) | Le telephone recupere seul depuis la 1.2.0 (« Ecran eteint », coupe par defaut) ; l'onglet Recuperation dit maintenant s'il le **peut vraiment** : « Il recupere seul », « avec des freins » ou « ne recupere pas seul », avec ce qui le freine (session perdue, verification humaine jamais resolue, Android qui retarde la veille) et ce qu'il a pris **sans toi** sur 14 jours. |
| **Luna en fond** (1.39.0) | Luna n'a pas d'API : la recuperation de fond lit maintenant la liste de ses offres dans une page sans ecran (au plus une fois par heure, jamais un clic) puis prend chaque fiche comme les autres. « Tout recuperer » la lit aussi. |
| **Le rapport d'echec** (1.37.0) | Quand une recuperation echoue, l'appli garde ce que la page montrait : son adresse (sans parametres), son titre, le debut de son texte -- nettoye de toute adresse electronique et de tout jeton -- et une capture quand la page etait a l'ecran. Dans l'onglet Recuperation, **« Rapport »** les montre et **copie** le texte a coller dans un message. Sur le telephone seulement, jamais sauvegarde ; se coupe avec le carnet de preuves. |
| **Simuler, et garder une preuve** (1.34.0) | Dans l'onglet Récupération, **« Simuler »** montre, dans l'ordre, ce que « Tout récupérer » ferait maintenant, sans rien ouvrir : ce qui serait pris, ce qui s'arrêterait faute de connexion au magasin, ce qui attend une vérification humaine. **Le carnet de preuves** garde une petite capture de la page de confirmation de chaque jeu récupéré (sur le téléphone seulement, jamais sauvegardée ni exportée, les 40 dernières), à rouvrir depuis « Récupérés récemment » ; se coupe ou s'efface. |
| **Les logos des magasins, et le choix des DLC** (1.33.0) | Epic, GOG, Steam, Humble, itch.io, Ubisoft, EA, Battle.net et Legacy Games s'affichent par leur logo (jaquettes, listes, filtres) ; Amazon s'affiche par le triangle de Luna ; Fab et les autres gardent leur nom. Deux nouveaux réglages (Réglages › Affichage) : montrer ou non **les DLC**, et montrer ou non **ce qui demande un jeu de base que tu n'as pas**. Logos : icônes de [Simple Icons](https://simpleicons.org) (CC0) ; les marques appartiennent à leurs propriétaires. |
| **Des réglages en menu, des textes courts** (1.32.0) | Les Réglages ne sont plus une longue liste repliable : un menu de rubriques (Santé, Comptes, Récupération, Veille, Notifications, Affichage, Relais PC, Famille, Données, À propos), chacune avec sa ligne de résumé et sa page ; un point d'alerte sur ce qui demande un regard. Une trentaine de textes d'aide ramenés à une phrase, le grand chiffre de l'accueil caché tant que rien n'est récupéré, les bandeaux sur une ligne. |
| **Le centre de récupération** (1.31.0, 1.31.1) | Un nouvel onglet « Récupération », dans la charte de l'appli : l'état et « Tout récupérer » en haut, puis ce que l'appli prendrait maintenant, ce qui attend (et quand elle réessaie), ce qui demande ton aide (connexion, vérification), **ce qu'elle ne prend pas et pourquoi**, et les derniers jeux récupérés avec leur date. |
| **La mise à jour depuis la notification** (1.30.0) | Un appui sur « Mise à jour disponible » ouvre l'accueil **et lance le téléchargement** ; une notification de progression (barre, non balayable) suit, et l'accueil montre une vraie barre de progression. La fenêtre d'installation d'Android prend ensuite le relais. |
| **Fab : les assets gratuits d'Epic** (1.29.0) | Modèles 3D, plugins, assets Unreal et Unity de la page « Limited-Time Free » de Fab : une section de l'écran des jeux avec la jaquette, la valeur de la licence Personnelle, le temps restant, et une notification quand une offre arrive. **Coupé par défaut** (Réglages › Veille › « Montrer les assets gratuits Fab »). Détectés et annoncés, jamais récupérés : un appui ouvre la fiche, où l'on ajoute l'asset soi-même. |
| **Les jeux qui déclarent de l'IA générative** (1.54.0) | Réglages › Récupération › « Règles d'écart Steam » › **« Écarter les jeux déclarant de l'IA générative »**, coupé au départ. La déclaration n'est que sur la **page** du jeu (pas dans la réponse groupée de Steam) : une page par jeu, lue sans cookie, **dix au plus par passage**, une pause entre deux, et seulement quand la case est cochée ; la déclaration est gardée un mois. Le jeu écarté reste sur l'accueil avec son motif (« IA générative déclarée »), et **« Récupérer quand même »** le prend. Jamais sur une ignorance : un contrôle d'âge, un jeu inconnu, une page illisible ou une panne de Steam n'écartent personne. La même règle que l'extension (2.137.0). |
| **On joue à quoi ensemble ?** (1.63.0) | Sous « Ce soir je joue à… » : envoie ta liste de jeux à plusieurs, ou colle celle d'un ami, pour voir les jeux en commun. Sans serveur. |
| **Deux alertes** (1.63.0) | Un souhait à son plus bas prix connu ; un jeu acheté sur Epic juste avant d'être offert (remboursement peut-être possible). |
| **Pas pour moi** (1.61.0) | Une croix sur la grande tuile (appui long en grille et en liste) range un jeu : il quitte l'accueil et n'est plus pris tout seul. « Annuler » tout de suite, « Réafficher » en bas de la liste. Sous la valeur récupérée, le résumé du jour mène à Récup. |
| **Récupérer depuis l'accueil** (1.60.0) | Chaque jeu prenable a son bouton **Récupérer** dans les trois affichages, et dès deux jeux un **Tout récupérer** en tête de liste. La première mise en route tient sur un écran : une étape ouverte à la fois. |
| **L'appel des magasins** (1.59.0) | Pendant une recherche, une case par source remplace le rond d'Android : elle bascule sur **OK** ou **KO** à la vraie réponse du magasin. Un jeu qui arrive sous tes yeux **sort de la fente** et sa jaquette se découvre par volets ; une récupération **poinçonne quatre cases** à ses vraies étapes ; un échec secoue la carte. Chaque geste se joue une fois, rien ne tourne au repos, et rien ne bouge si les animations du téléphone sont coupées. |
| **Les mises à jour se voient** (1.59.0) | Un bandeau en haut de **tous les onglets** (« Mettre à jour » ou « Plus tard »), un repère sur l'onglet Réglages, et une **notification** à chaque étape : disponible (rappel tous les trois jours), prête, installée, avec les nouveautés. L'appli cherche à l'ouverture, puis au retour quand la dernière recherche a plus de six heures, et deux fois par jour en fond. |
| **La veille se relance** (1.58.0) | Quand plus aucun passage n'a lieu, la sentinelle **relance** un passage léger (deux par jour au plus) avant de te prévenir, et l'alerte **nomme ce qui bloque** : batterie restreinte, charge, Wi-Fi, économiseur. Réglages › Veille propose un troisième choix de charge, **« De préférence en charge (24 h au plus) »** : la veille attend le chargeur, mais jamais plus d'une journée. Avec « seulement en charge », rien n'est lancé hors charge : tu es prévenu, c'est tout. Un bouton **exempte l'appli des limites de batterie**, sans permission nouvelle. Un essai promis (« dans quatre heures ») repart à son heure sans attendre le chargeur. |
| **Le tampon, et des boutons qui s'enfoncent** (1.57.0) | Quand un jeu devient récupéré sous tes yeux, le tampon s'abat sur sa carte et la valeur bascule, une fois. À l'appui, un bouton s'enfonce dans son ombre. Rien ne bouge en boucle, et rien ne bouge du tout si les animations du téléphone sont coupées. Le compte à rebours ne montre les secondes que dans la dernière heure. |
| **Tes codes à échanger** (1.56.0) | Un jeu Luna livré par un code (GOG surtout) s'affiche en haut de l'écran Récup : le code, **Copier** (marqué sensible), **Échanger** (la page officielle) et **« C'est fait »**, qui range le jeu dans la bibliothèque. Une notification prévient quand un code arrive, sans le code dedans, puis deux jours avant la date limite. Un code ne va **jamais** au journal, au diagnostic, au relais ni aux sauvegardes. |
| **Tes souhaits et tes marques suivent d'un appareil à l'autre** (1.55.0) | Réglages › Relais PC › **« Partager souhaits et marques avec le PC »**, coupé au départ et à cocher **des deux côtés** (l'extension 2.138.0 a la même case). Ce qui voyage : le titre de tes souhaits saisis à la main, la clé et l'état de chaque marque (à essayer, en cours, fini, abandonné, pas pour moi), chiffrés de bout en bout par le relais. **Jamais une note**, jamais une liste importée de Steam ou de GOG. Le dernier qui a modifié gagne, élément par élément ; un souhait retiré ne revient pas (pierre tombale gardée trente jours). Cocher la case relit les douze dernières heures du relais, puis envoie. Les mêmes scénarios que l'extension (`test/fixtures/partage.json`) sont rejoués par `SharedLibraryTest`. |
| **Dix-sept langues** (1.53.0) | L'appli parle maintenant sept langues de plus : **espagnol d'Amérique latine** (`values-b+es+419`, tiré de l'espagnol : celular, computadora, presionar), **chinois traditionnel** (`values-b+zh+Hant`, Taïwan et Hong Kong, tiré du chinois simplifié), **ukrainien, slovaque, slovène, vietnamien et arabe** — soit les **666 textes et les 8 pluriels** dans chacune, avec les formes de pluriel que leur grammaire exige (quatre en ukrainien et en slovaque, quatre en slovène, six en arabe, une en vietnamien). **L'arabe s'écrit de droite à gauche** : la mise en page suit (`supportsRtl`), les chiffres suivent la région du téléphone. « Ce soir » lit la fiche Steam en `latam`, `tchinese`, `ukrainian`, `vietnamese` ou `arabic` ; le slovaque et le slovène, que Steam ne propose pas, restent en anglais. **Traduit à la machine, sans relecture par un natif**. Les mêmes dix-sept langues que l'extension (2.135.0). |
| **Dix langues** (1.52.0) | L'appli parle maintenant italien, portugais (`values-pt`, Brésil comme Portugal), polonais, russe, turc et chinois simplifié, en plus du français, de l'anglais, de l'allemand et de l'espagnol : les **666 textes et les 8 pluriels** (le russe et le polonais ont quatre formes : 1 jeu, 2 jeux, 5 jeux…). La langue suivie est celle du téléphone, comme avant ; « Ce soir » lit la fiche Steam dans la langue. **Traduit à la machine, sans relecture par un natif** : une phrase qui sonne faux est un défaut à signaler. Les noms d'onglets tiennent sur 360 dp dans chaque langue (test). Les mêmes dix langues que l'extension (2.130.0). |
| **Le parcours d'accueil** (1.51.0) | Sur une installation vide, un encart en tête de l'accueil range en trois gestes ce qu'il faut pour que l'appli tourne seule : **se connecter** aux magasins (l'état de chaque compte, « Se connecter »), **la laisser veiller** (notifications autorisées, fond non bridé par Android, avec les boutons vers les réglages d'Android), puis **prendre un premier jeu**. Chaque étape dit où on en est ; « Passer le guide » le ferme pour de bon. Un utilisateur qui a déjà des jeux ne le voit jamais. Le même parcours que l'extension (2.129.0). |
| **Les règles d'écart Steam** (1.50.0) | Réglages › Récupération › « Règles d'écart Steam » : une note minimale (50 à 90 %), « Écarter le contenu adulte », des étiquettes à éviter (accès anticipé, horreur, gore, anime, visual novel, idle / clicker, jeux d'argent). Un jeu qui enfreint une règle n'est pas récupéré tout seul : il reste sur l'accueil avec son motif, et **« Récupérer quand même »** le prend d'un geste. Jamais sur une ignorance : un jeu que Steam ne décrit pas, une note sur moins de 20 avis ou une panne de Steam n'écartent personne. Une requête publique, sans cookie, pour cinquante jeux ; rien n'est demandé tant qu'aucune règle n'est active. Les mêmes règles que l'extension (2.128.0). |
| **Les rendez-vous n'attendent pas la charge** (1.49.9) | L'ouverture d'Epic, les passages qui suivent le dévoilement d'un jeu mystère et le résumé du jour ne sont plus retenus par « Veiller seulement en charge » (« Wi-Fi seulement » reste respecté) : seul le passage périodique, qui n'a pas d'heure, attend la charge. Les passages déjà posés sont remplacés une fois à l'ouverture de l'appli. |
| **La jaquette retentée après la mise à jour** (1.49.8) | Un jeu dont la jaquette n'avait pas été trouvée n'était pas recherché avant une semaine, même quand la recherche s'améliorait : l'échec porte maintenant la version de la recherche qui l'a noté, et une version plus récente le retente une fois. Les offres en cours passent avant le registre, la recherche a aussi lieu à l'ouverture de l'appli, et le diagnostic compte les jaquettes (sans jamais nommer un jeu). |
| **Des noms qui tiennent, une jaquette de plus** (1.49.7) | Sur un téléphone de 360 dp, « Souhaits » et « Réglages » (onglets du bas) et « Bientôt gratuit sur Epic » (titre de section) étaient coupés : les onglets se partagent maintenant la largeur selon leur nom, le titre de section rapetisse avant de couper, l'allemand a des noms courts. La jaquette d'un jeu qui n'a ni adresse connue ni nom identique sur Steam est cherchée sur la fiche Epic de même nom **pour tous les magasins** (Amazon Games compris), toujours vérifiée par le titre exact. Le diagnostic dit « overdue by … » quand le passage de fond est en retard sur ses contraintes. |
| **Veille de fond : pas sur batterie faible, et la jaquette qui manquait** (1.49.6) | Le passage périodique de la veille **attend la prochaine charge** quand la batterie est au niveau critique d'Android (environ 15 %) au lieu d'user ce qui reste ; les passages datés (l'ouverture d'Epic, le dévoilement d'un jeu mystère, le résumé du jour) ne glissent pas. Une installation qui a déjà la veille la remplace **une fois** (l'heure du prochain passage est gardée). Le diagnostic le dit déjà (`scheduler constraints: … battery not low yes`). Côté jaquettes : un jeu d'Epic introuvable sur Steam sous le même nom (« Warhammer 40,000: Space Marine - Master Crafted Edition » chez Epic, « Anniversary Edition » chez Steam) lit l'image de la **fiche Epic que son titre laisse deviner**, seulement si cette fiche porte exactement ce titre. |
| **Le jeu mystère dans ta langue** (1.49.5) | Epic annonce ses jeux mystère avec un titre de marketing en anglais, « Mystery Game 3 - Holiday Sale 2026 », trop long pour la ligne « Bientôt ». Ils s'affichent maintenant **« Jeu mystère 3 »** (et « Mystery game 3 », « Mystery-Spiel 3 », « Juego misterioso 3 » dans les trois autres langues de l'appli), dans la liste des ouvertures annoncées et dans le texte partagé. Seul l'affichage change : la donnée gardée reste celle d'Epic. Un vrai jeu dont le nom commence pareil (« Mystery Game Deluxe ») n'est pas touché. |
| **Pourquoi la veille ne tourne pas** (1.49.3, corrigée en 1.49.4 : à éviter sur Android 8 à 12) | Le diagnostic partageable (Réglages → Santé) dit maintenant : les réglages **Wi-Fi seulement** / **en charge seulement** (qui retiennent la veille jusqu'à la prochaine charge sur Wi-Fi), le **nombre de passages de fond par jour** sur quatorze jours (zéro quand il n'y en a pas eu), et ce que le **planificateur d'Android** en dit : son état, sa prochaine heure et **la raison de son dernier arrêt**. Sans batterie en plus : le compte part dans l'écriture que fait déjà chaque passage, et l'état du planificateur n'est lu que lorsque tu partages le diagnostic. |
| **Des jaquettes qui arrivent** (1.49.2) | Les images d'Epic sont demandées à la **taille de leur case** (43 Ko au lieu de 500 à 750) : sur une connexion lente, plus d'initiale à la place de la jaquette, ni de notification sans image. Une jaquette qui échoue est **retentée deux fois**, et un jeu d'Epic sans image lit celle de **sa propre page**. Côté interface : les onglets deviennent **Récup** et **Butin** (ils se confondaient), les boutons passent à la ligne au lieu d'être coupés, l'échec d'une récupération se lit en clair sur la carte, et le titre de l'accueil tient sur une ligne. |
| **Les jeux mystère d'Epic** (1.49.1) | Pendant les ventes de fin d'année, Epic offre un jeu caché par jour. Rien n'en est lisible avant l'ouverture ; après, l'agrégateur le publie cinq à sept minutes plus tard. L'appli repasse donc **8 et 20 minutes après chaque ouverture de jeu mystère** annoncée, au lieu de ne le voir qu'au passage suivant. |
| **Moins d'écritures, et des mesures** (1.49.0) | Le fichier d'état n'est plus réécrit à chaque lecture de cache : les cotes, prix, jaquettes et taux d'un passage de veille partent en **une seule écriture**, à la fin du passage, à l'arrêt de l'écran ou au plus tard vingt secondes après ; ce qui ne doit jamais se perdre (offres, réglages, ce qui a été annoncé ou récupéré) reste écrit tout de suite. Le **diagnostic à partager** (Réglages › Santé) gagne une section « performance » : taille et temps de lecture de l'état, nombre et durée des écritures, temps de démarrage -- des nombres, rien de personnel. |
| **Les prix de tes souhaits, comme dans l'extension** (1.48.0) | Réglages › Veille › « Prix des souhaits : clé IsThereAnyDeal » (facultatif). Avec ta clé gratuite (isthereanydeal.com/apps/my/), le meilleur prix par marchand et le plus bas historique viennent d'IsThereAnyDeal, dans la devise de ton pays, tels quels ; sans clé, ou si elle est refusée, CheapShark prend le relais. La clé est chiffrée par le Keystore, jamais dans l'état, l'export ni une sauvegarde. |
| **Une veille réglable, et une sauvegarde chiffrée** (1.28.0) | **Veille seulement en Wi-Fi / en charge** (Réglages › Veille). **Ce qu'Android fait de la veille**, dans Santé : arrêts du processus (« arrêtée à la main » : plus de travail ni d'alarme jusqu'à la prochaine ouverture), classe de veille, batterie restreinte, et un **guide par fabricant** (OnePlus, Xiaomi, Samsung, Huawei, Pixel…) ; ce que la veille coûte sur 24 h. **Sauvegarde complète chiffrée** (réglages, bibliothèque, souhaits, moteur, proches : un fichier `.fgcbak` que seule ta phrase de passe ouvre ; jamais de session de magasin) pour changer de téléphone, et **sauvegarde automatique** quotidienne dans le dossier de ton choix (les 7 dernières gardées). |
| **Une veille qu'on peut surveiller** (1.27.0) | Dans Réglages › Santé : le **journal des passages** de la veille (quand, pourquoi, ce qu'elle a trouvé, combien de temps, écran éteint ou non ; le même texte part dans `adb logcat -s FGC`), une **sentinelle** qui te prévient par notification quand plus aucun passage n'a lieu (deux fois et demie l'intervalle, trois heures au moins ; réglage coupable), un **diagnostic à partager** sans rien de personnel (ni cookies, ni comptes, ni titres), et un bouton **Tester la veille de fond** : un passage comme le vrai, dans le travail de fond, dont le résultat arrive en notification pendant que l'écran est éteint. |
| **Un jeu qu'on possède ne se récupère qu'une fois** (1.24.0) | Avant d'ouvrir la page d'un jeu GOG, l'appli demande à ton compte (la session de la page de connexion de l'appli) si le titre — identique, éditions près — est déjà à toi : si oui, rien n'est ouvert. « Montre-moi le bouton » n'est posé qu'une fois par offre (et jamais en fond), une page qui n'offre plus rien est confirmée deux fois avant de clore l'offre, et le panneau propose « C'est déjà à moi » / « Plus offert ». |
| **Ta soirée choisit le jeu** (1.23.0) | Dans « Ce soir je joue à… », la puce **Agenda** : l'appli lit les heures libres de ta soirée dans l'agenda du téléphone (début et fin des événements seulement, jamais les titres, rien ne quitte le téléphone) et propose le jeu qui y tient d'après le temps que les joueurs Steam y passent (estimation). Permission `READ_CALENDAR` demandée à ce toucher seulement. |
| **Mise a jour depuis l'appli** (1.20.0) | *Reglages → A propos* : chercher, telecharger, verifier (taille, SHA-256, signature) et installer la derniere version sans repasser par le navigateur ; une notification previent quand elle existe. Depot prive : un jeton GitHub en lecture seule, chiffre, facultatif. |
| **Adresses dans ta langue, Epic et Amazon adaptatifs** (1.19.0) | Les pages de GOG, Epic et Luna s'ouvrent dans la langue et le pays que tu as choisis (France : pages en francais, `luna.amazon.fr`), a la reclamation, au clic d'une notification et dans les listes. Epic et Amazon lisent maintenant la page comme GOG quand leur libelle change (sans jamais toucher a ce qui coute de l'argent), et le moteur apprend du bouton que tu as clique toi-meme. Meme moteur que l'extension. |
| **Nouveau logo** (1.14.1) | Le ticket jaune, la manette, FREE et la fleche de recuperation remplacent l'ancien coupon ambre : icone adaptative, icone thematique (Android 13+) et petite icone des notifications. |
| **Un seul resume par jour** (1.13.0) | Reglages : a l'heure choisie (8 h, 12 h, 18 h, 20 h), UNE notification rassemble les nouveaux jeux du jour. Les jeux souhaites et les deuxiemes chances sonnent tout de suite, comme le dernier jour, la derniere chance et « Plus tard ». Un jeu pris ou fini entre-temps n'y figure pas. |
| **Plus tard** (1.12.0) | Sur chaque notification de jeu : un bouton qui la fait revenir dans trois heures, au plus tard une heure avant la fin de l'offre (pas de bouton s'il reste moins de deux heures). Un jeu pris entre-temps ne sonne pas. |
| **Deuxieme chance** (1.12.0) | Un jeu deja offert que tu n'avais pas pris et qui revient est etiquete **2e chance**, passe devant le tout-venant et sa notification dit quand et ou tu l'avais rate. |
| **Ce soir a plusieurs** (1.12.0) | Une case dans « Ce soir je joue a... » : que des jeux qui se jouent a deux ou plus, d'apres les categories Steam. |
| **Raccourcis sur l'icone** (1.12.0) | Appui long sur l'icone : Recuperer maintenant, Ce soir je joue a..., Ajouter un souhait. |
| **Toute la famille** (1.9.0) | Reglages : ajoute tes proches, connecte leurs magasins (Epic, GOG, Amazon) a leur nom, et le telephone recupere pour chacun -- a l'ecran ou ecran eteint. Chaque personne a son profil WebView : ses cookies ne croisent jamais les tiens. Steam et le relais avec le PC restent a ton compte. Il faut une « Android System WebView » recente. |
| **Ce soir je joue a...** (1.8.0) | Onglet Recuperes, et un **widget** pour l'ecran d'accueil : UN jeu de ta pile pour le temps que tu as (une heure, une soiree, un week-end), avec la note Steam, le format que lui donnent les joueurs, le Steam Deck. « Un autre », « J'y joue », « Pas pour moi ». Ta collection vient de la sauvegarde de l'extension. |
| **Attends, il sera offert** (1.7.0) | Onglet Souhaits : pour chaque jeu attendu, ses chances de passer gratuit (fortes, moyennes, faibles) et pourquoi -- deja offert, un editeur qui offre, l'age du jeu, son prix. Les meilleures chances en tete. Une estimation, jamais un pourcentage. |
| **Mon annee en image** (1.6.0) | Onglet Recuperes : l'annee en une image (valeur, jeux, magasins, les plus chers, le mois record), a partager d'un geste. La meme que celle de l'extension. |
| **Derniere chance** (1.5.0) | En option : un jeu de tes souhaits finit dans moins de 3 h sans etre a toi, le telephone sonne comme un reveil, meme en silencieux, jusqu'a ce que tu le touches. |
| **Le PC a besoin de toi** (1.4.0) | Un captcha arrete le PC pendant que tu es dehors : le telephone sonne, tu touches « Finir ici », tu fais la verification sur le telephone et le jeu est pris, avec la session du telephone. Dans l'autre sens, un captcha ecran eteint fait retenter le jeu au PC. |
| **Comptes** | Connexion une fois dans l'appli ; les sessions restent sur le telephone. Google et Facebook refusent les connexions dans une appli : l'appli s'arrete avant et guide (mot de passe Epic). |
| **Souhaits** | A la main, ou en **partageant** une fiche de jeu depuis n'importe quelle appli (Reddit, Discord, navigateur) : l'appli dit aussitot si le jeu est gratuit, deja attendu, ou deja a toi -- et sur quel magasin, y compris ce que le PC a pris. |
| **Avec l'extension** | Import de sa sauvegarde (historique, souhaits, listes Steam/GOG) ; export d'un fichier que « Restaurer » de l'extension fusionne. |
| **Langues** | Dix-sept : francais, anglais, allemand, espagnol, italien, portugais, polonais, russe, turc, chinois simplifie (1.52.0), **espagnol d'Amerique latine, chinois traditionnel, ukrainien, slovaque, slovene, vietnamien, arabe** (1.53.0, l'arabe de droite a gauche) -- celle du telephone. Les treize dernieres sont **traduites a la machine, sans relecture par un natif** : une phrase qui sonne faux est un defaut a signaler. |
| **Tous les ecrans** (1.3.0) | Petit telephone, grande police, paysage, pliable, tablette : la mise en page suit la fenetre (voir plus bas). |

## L'interface

Une charte brute, depuis la 1.1.0 : fond blanc ou noir selon le telephone,
une seule couleur d'accent -- **jaune cyber** `#E8FF00` --, bordures noires
de 3 dp, ombres pleines et decalees (noires sur fond blanc, jaunes sur fond
noir), angles droits, aucun degrade. Titres en Archivo Black, tout le reste
en Space Mono, embarquees dans l'APK (licence OFL, `assets/licences/`). La
mise en page est asymetrique a dessein : une carte sur deux decalee, le
compte des jeux en etiquette de travers, la note Steam en autocollant.

**La signature** (1.3.0), la meme que dans l'extension : chaque jeu offert
est un **billet**, poinconne sur les deux bords et perfore sous la jaquette ;
un **tampon** « RECUPERE », de travers, sur ce qui a ete pris ; une bande
**timecode** qui egrene la prochaine fin d'offre. C'est dans `ui/Signature.kt`.

Les composants de la charte sont dans `ui/Components.kt` (`brut`, `Tag`,
`BrutButton`, `BrutToggle`, `BrutField`, `SectionHeader`) et la palette dans
`ui/theme/Theme.kt`. Les ecrans se regardent sans telephone :

```
./gradlew testDebugUnitTest -Pscreens=true --tests '*ScreenshotTest*'
```

rend chaque ecran, clair et sombre, sur les offres du moment, dans
`app/build/screenshots/` -- dont huit formats d'ecran (captures `D-*`).

### Tous les ecrans

La mise en page suit la **largeur de la fenetre**, pas le type d'appareil --
une appli en ecran partage est une fenetre etroite sur une tablette :

| Fenetre | Navigation | Jeux |
|---|---|---|
| moins de 600 dp (telephone en portrait) | onglets en bas | une colonne |
| 600 a 1000 dp (paysage, pliable ouvert) | **rail** sur le cote | deux colonnes |
| 1000 dp et plus (tablette) | rail | trois colonnes |

Les reglages et les souhaits tiennent dans une colonne de 760 dp au plus,
centree : une ligne de texte reste lisible. L'appli n'impose aucune
orientation et suit la rotation, le pliage et l'ecran partage sans perdre ce
qui est a l'ecran.

**Grande police** (jusqu'a 200 %) : les titres retrecissent plutot que de
couper un mot, le bouton d'un compte passe sous son nom, les libelles
d'onglet tiennent sur une ligne. **Accessibilite** : cibles tactiles de
48 dp, onglets et choix annonces comme tels par TalkBack, titres d'ecran
marques comme en-tetes, boutons-icones decrits. Bord a bord : les barres
systeme et les encoches ne cachent rien.

## Le moteur est celui de l'extension

`content/free-games-claimer.js` et `watch/steam-claim.js` sont **recopies a
chaque build** dans l'APK (`copyEngine`, dans `app/build.gradle.kts`) : on ne
les edite jamais ici. L'appli les injecte dans la page du magasin, dans toutes
ses frames -- iframe de paiement d'Epic comprise --, comme le script de contenu
de l'extension (`WebViewCompat.addDocumentStartJavaScript`).

Le moteur parle a l'appli par un canal (`fgcNative`, `WebViewCompat.addWebMessageListener`)
que `app/src/main/assets/engine/android-shim.js` habille en `chrome.runtime` et
`GM_*` : le protocole est celui de `watch/claim.js` -- suis-je pilote, pret,
ordre de reclamer, verdict. Une correction de selecteur dans l'extension
profite donc a l'appli au build suivant, sans une ligne de Kotlin.

Les sources de decouverte (`sources/`) sont un portage Kotlin de
`watch/sources/*.js`. Leurs tests (`app/src/test`) lisent **les memes
captures** que ceux de l'extension (`test/fixtures`) et verifient les memes
attentes.

## Ce qu'elle ne fait pas encore

- **Se connecter avec Google ou Facebook dans l'appli.** C'est interdit par
  Google et Facebook (connexion dans une page integree a une appli). Pour Epic :
  poser un mot de passe sur le compte (bouton « Creer mon mot de passe Epic »),
  la connexion Google restant active partout ailleurs.
- **Récupérer les assets de Fab.** Ils sont détectés et annoncés ; l'ajout à la bibliothèque se fait sur la fiche, à la main. Le bouton d'ajout n'a jamais
  été observé connecté (ROADMAP, entrée 6), et cliquer à l'aveugle sur une boutique n'est pas une option.
- **Echanger les codes GOG / Amazon.** Un code arrive dans le verdict, mais
  l'echange reste a faire dans l'extension.
- **La recuperation ecran eteint n'a pas encore ete vue sur un vrai
  telephone** : elle est construite et testee hors appareil ; la premiere nuit
  dira si Epic se comporte dans une page non affichee comme dans un onglet
  d'arriere-plan de Chrome.

## Construire

```
cd android
./gradlew testDebugUnitTest   # les tests, sur les captures de l'extension
./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

Il faut un JDK 17+ et le SDK Android (plateforme 36). Le workflow
`.github/workflows/android.yml` fait la meme chose a chaque push qui touche
l'appli ou le moteur. **Publier une version** : ecrire ses
nouveautes (`whats_new_text` dans `tools/strings*.py`, puis `WhatsNew.VERSION` ;
un test le verifie), changer `versionName` (et
`versionCode`, +1) dans `app/build.gradle.kts` et pousser sur `main` : le
workflow cree la release `app-vX.Y.Z`, tag compris, avec l'APK signe.

Les textes des dix-sept langues sont generes depuis une seule table (`tools/strings.py` pour fr/en/de/es, `tools/strings_more.py` pour
it/pt/pl/ru/tr/zh, `tools/strings_more2.py` pour es_419, zh_TW, uk, sk, sl, vi, ar) : `python3 tools/strings.py app/src/main/res`.

### Tester sur emulateur

Les tests unitaires tournent sur Robolectric, une simulation. Ceux de `app/src/androidTest` tournent sur un VRAI Android (un
emulateur) : ce que le systeme fait des raccourcis, des widgets, des notifications, du travail de fond et des intents recus par
l'activite exportee, et le renommage de fichiers d'Android. Le workflow `.github/workflows/android-emulator.yml` les lance a chaque
push, sur Android 11 et 14 ; il ne bloque pas la release.

Sur ce PC, une fois (l'accelerateur materiel de Windows, WHPX, doit etre disponible : `emulator -accel-check`) :

```
sdkmanager --install emulator "system-images;android-34;google_apis;x86_64" "system-images;android-30;google_apis;x86_64"
avdmanager create avd -n fgc-api34 -k "system-images;android-34;google_apis;x86_64" -d pixel_6
avdmanager create avd -n fgc-api30 -k "system-images;android-30;google_apis;x86_64" -d pixel_6
```

Dans un `.bat` ou PowerShell, le `;` du nom d'image doit etre protege : `'"system-images;android-34;google_apis;x86_64"'`.

Puis, a chaque fois :

```
powershell -File android\tools\emulator.ps1                            # Android 14
powershell -File android\tools\emulator.ps1 -Avd fgc-api30 -Port 5556  # Android 11
```

Le script demarre l'appareil s'il ne tourne pas et lance Gradle contre lui SEUL (`ANDROID_SERIAL`) : Gradle installe l'appli avant les
tests, et un telephone branche verrait sa vraie appli remplacee et ses donnees effacees. Les tests refusent d'ailleurs de tourner
ailleurs que sur un emulateur (`EmulatorOnly`). Ne lance jamais `connectedDebugAndroidTest` a la main avec un telephone branche.

### Verifier un telephone

Pour regarder ce que fait l'appli sur un VRAI telephone (une jaquette qui manque, une veille qui ne tourne pas), sans rien y installer :

```
android\tools\phone-check.cmd                                          # double-clic, telephone deja connecte a adb
powershell -File android\tools\phone-check.ps1 -Connect 192.168.1.20:37215   # adb sans fil : l'adresse de « Debogage sans fil »
powershell -File android\tools\phone-check.ps1 -Pair 192.168.1.20:41234 -PairCode 123456 -Connect 192.168.1.20:37215   # la premiere fois
```

`adb` n'a pas a etre dans le PATH : le script le retrouve (celui du SDK de `emulator.ps1`, ou d'Android Studio), ou propose de telecharger les
`platform-tools` de Google (une dizaine de Mo, rien a installer). Le telephone doit avoir le **debogage sans fil** (Parametres > Options pour
les developpeurs). Il y a DEUX adresses : celle du dialogue « Appairer l'appareil avec un code » (avec son code, `-Pair` et `-PairCode`, une seule fois)
et celle de l'ecran principal « Debogage sans fil » (`-Connect`).

Le script ne fait que LIRE : il n'installe rien, n'efface rien, ne change aucun reglage (a l'inverse de `emulator.ps1`, qui installe l'appli de
test et ne doit jamais viser un telephone). Il ouvre l'appli, attend que tu ailles a l'ecran du probleme, puis ecrit dans `fgc-check-<date>` :

- `rapport.txt` : le telephone et la version de l'appli, la batterie (niveau, economiseur, tranche de veille, optimisation), les travaux que le
  planificateur d'Android connait pour l'appli (contraintes requises et satisfaites : c'est ainsi qu'on voit si « batterie non faible » est posee),
  les pastilles-lettre a l'ecran (une jaquette absente s'affiche en une seule lettre), et le journal de l'appli. Les cles, jetons et liens de
  webhook y sont masques ;
- `ecran.png` et `ecran.xml` : la capture et le texte de l'ecran. Ils montrent tes jeux : relis avant de partager.

L'etat de l'appli (`etat.json`) n'est pas lisible par adb (l'appli publiee n'est pas « debuggable ») : pour cela, **Reglages > Sante >
Partager le diagnostic**.

### La cle de signature

La cle qui signe l'APK doit rester la meme d'une version a l'autre : c'est ce
qui permet d'installer une mise a jour par-dessus l'ancienne sans rien perdre.
Quiconque la detient peut signer une « mise a jour » de l'appli, donc **elle
n'est plus dans le depot** : elle vit dans les secrets du workflow
(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`), que `android.yml` ecrit dans `android/keystore/` le
temps du build. Ce dossier est ignore par git, et `test/android-keystore.test.mjs`
echoue si une cle y revient. Le workflow verifie en plus que l'APK porte
nos empreintes (`SIGNING_SHA256`, `SIGNING_ORIGIN_SHA256`) avant de rien deposer ;
sans les secrets (un fork), il construit un APK non signe et ne publie rien.

**Depuis la 1.26.1, une nouvelle cle** (secrets `ANDROID_NEXT_KEYSTORE_*`), par
**rotation** : `android/signing/lineage.bin` (publique : des certificats) relie
l'ancienne cle (`72:1A:F7:…:45:C5`, celle des versions jusqu'a la 1.26.0) a la
nouvelle (`28:C8:87:…:01:A8`). Le workflow signe avec l'ancienne puis resigne avec
la chaine (`apksigner sign --next-signer --lineage`). **Android 13 et plus adoptent la
nouvelle cle ; Android 9 a 12 gardent l'ancienne** (reglage par defaut d'apksigner,
la rotation y ayant eu des bugs) : **l'ancienne cle doit donc rester dans les secrets,
pour toujours.** Elle n'a pas la capacite de retour en arriere : sur un telephone passe
a la nouvelle, elle ne peut plus signer de mise a jour. `Install.sameApp` accepte un APK
dont la chaine contient le certificat installe (`signersAccepted`) ; la 1.26.0, elle,
exigeait des certificats identiques et refuse donc la 1.26.1 **sur Android 13 et plus** :
une installation a la main, une fois (voir le CHANGELOG). Sur Android 9 a 12 l'APK porte
l'ancienne cle, et la mise a jour dans l'appli marche comme avant.

Pour signer a la main, poser `release.jks` et un `keystore.properties`
(`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) dans `android/keystore/` ;
la rotation se fait avec `release-next.jks` et `apksigner sign --ks release.jks
--next-signer --ks release-next.jks --lineage android/signing/lineage.bin`.
**Sauvegarder `android/keystore/` ailleurs (gestionnaire de mots de passe, cle USB) :**
les secrets GitHub ne se relisent pas, et sans la cle plus aucune mise a jour n'est possible.

**L'historique git garde l'ancienne copie de la cle** (commit `2129c04`). Avec la
rotation, l'ancienne cle ne peut plus signer de mise a jour pour un telephone passe
a la nouvelle (Android 13+) ; elle reste valable pour les Android 9 a 12.

## Installer

1. Telecharger l'APK sur le telephone : **github.com/diasLamka/free-games-claimer-extension/releases**,
   la derniere release `app-v...`, section *Assets*, le fichier `.apk`.
   Chrome previent qu'un APK « peut etre dangereux » : c'est vrai
   de tout APK, il suffit de le conserver.
2. L'ouvrir sur le telephone ; Android demande d'autoriser l'installation
   depuis cette source, la premiere fois. **Play Protect** peut dire qu'il ne
   connait pas l'appli et proposer de l'analyser : accepter l'analyse, puis
   installer. Ce n'est pas une detection, c'est l'absence d'historique -- voir
   `CONFORMITE.md` pour le reduire (enregistrement aupres de Google).
3. Ouvrir l'appli, autoriser les notifications, puis **Reglages → Comptes des
   magasins** : se connecter a Epic, GOG, Amazon (et Steam si l'option est
   activee).
4. Facultatif : **Reglages → Importer** la sauvegarde de l'extension, pour que
   le telephone connaisse ce que le PC a deja pris.
5. Facultatif : **Reglages → Relais avec le PC → Scanner le QR code** que le
   popup de l'extension affiche (Reglages → Relais avec le telephone).

### Mettre a jour

**Depuis la 1.20.0, l'appli se met a jour elle-meme** : *Reglages → A propos*
cherche la derniere release `app-v...`, la telecharge, verifie sa taille, son
SHA-256 et sa **signature** (celle de l'appli installee, sinon rien n'est
installe), puis la passe a Android, qui l'installe **par-dessus** l'ancienne,
sans rien perdre (sessions, historique, reglages). Une notification previent
(une fois par version, au plus une recherche par jour) ; rien ne s'installe en
arriere-plan.

Un reglage, une seule fois (et un second pour un depot prive) :

- **Autoriser l'appli a installer des applis** : Android ouvre son ecran
  (« Installer des applis inconnues »), on active *Autoriser depuis cette
  source*, puis on revient appuyer a nouveau.
- **Seulement pour une copie privee du depot** (celui-ci est public) : GitHub n'en
  montre pas les versions sans jeton : *A propos → Depot prive ? Jeton GitHub*. Un jeton a grain fin
  (GitHub → Settings → Developer settings → Fine-grained tokens), **pour ce
  depot seulement**, avec *Contents : Read-only* et rien d'autre. Il est
  chiffre par le Keystore Android, ne part que vers `api.github.com`, n'est ni
  exporte ni sauvegarde.

Sur Android 12 et plus, le systeme peut installer une mise a jour **sans demander**
quand l'appli est l'installateur d'origine de la version en place (et, depuis la 1.26.0,
qu'elle declare `UPDATE_PACKAGES_WITHOUT_USER_ACTION`, qui manquait). Une appli installee
par le navigateur ou un gestionnaire de fichiers demande donc **une fois** ; la mise a jour
suivante, faite par l'appli, peut se faire seule. Ailleurs, ou si Android en decide autrement,
il affiche sa fenetre « Mettre a jour cette appli ? » : un geste. Reglages > Mise a jour dit
ce qui est attendu. Le telechargement a la main (ci-dessus) reste possible.

Depuis la 1.25.0, la mise a jour est **sur l'accueil** (un bandeau et un bouton) et
**automatique** (reglage *Mise a jour automatique*, sur par defaut) : la veille de fond
cherche une fois par jour, apres les recuperations, puis telecharge, verifie et installe --
seulement si l'autorisation ci-dessus a ete donnee. Quand Android veut malgre tout un geste, une
notification « Mise a jour prete » porte sa fenetre.

## Les regles

L'appli suit les regles d'Android et de Google Play meme hors de Google Play :
permissions au strict minimum, aucune fenetre par-dessus les autres applis,
aucun service de premier plan, aucun captcha resolu, aucune connexion Google
dans une page integree, aucun identifiant emprunte a une autre appli. Le detail,
point par point : `CONFORMITE.md`.
