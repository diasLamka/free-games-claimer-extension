# ClaimMyGames -- extension Chrome / Firefox

Recuperation automatique des jeux gratuits sur Epic Games Store, GOG et Amazon
Luna, et reperage sur Steam. Extension Chrome / Edge / Firefox (Manifest V3),
en francais, anglais, allemand, espagnol (Espagne et Amerique latine), italien,
portugais (Bresil), polonais, russe, turc et chinois (simplifie et traditionnel).
Le userscript Tampermonkey d'origine n'est plus produit depuis la 2.48.1 : son
moteur tourne desormais dans l'extension, par `content/gm-shim.js`.

Ce qui n'est pas encore fait, et pourquoi, est dans `ROADMAP.md`.

**L'appli Android** vit dans `android/` : une vraie appli (Kotlin, Jetpack
Compose), qui embarque le moteur de recuperation de l'extension au caractere
pres. Voir `android/README.md`. **L'APK se telecharge dans les releases du
depot** (tag `app-vX.Y.Z`), publie par `.github/workflows/android.yml`.

**L'interface** (2.86.0) suit la meme charte que l'appli : noir ou blanc, un
seul accent jaune cyber, traits epais et ombres dures, Archivo Black et Space
Mono. Tout tient dans `pages/brut.css`, chargee apres le style de chaque page ;
les polices sont dans `pages/fonts/`, avec leur licence.

**Le relais** (2.87.0) fait se parler l'extension et l'appli : celui qui est
allume recupere, l'autre ne retente pas (`watch/relay.js`, chiffre de bout en
bout, par ntfy). **L'anti-doublon** previent, sur la fiche d'un jeu payant,
qu'il est deja a vous ailleurs (`watch/owned-guard.js`).

**La synchro entre ordinateurs** (2.153.0) : memes jeux, memes listes, memes
filtres et reglages sur chaque PC. Reglages -> Avance -> Synchroniser mes
ordinateurs : l'un montre un code, l'autre le saisit. Chiffre de bout en bout,
par le meme relais (`watch/pc-sync.js`), et par un dossier partage pour des PC
qui ne se croisent jamais (`watch/sync-folder.js`).

**Vos gouts** (2.99.0) : ce que vous jouez, finissez ou ecartez fait un profil
(les etiquettes des joueurs Steam qui reviennent dans vos jeux) ; les offres
qui lui ressemblent portent **Pour vous**, la notification dit de quoi elles se
rapprochent, et « Ce soir je joue a... » les met devant (`watch/taste.js`).
Lu sans cookie : des numeros de jeux, jamais un titre.

**La maison** (2.116.0) : l'extension peut prevenir votre Home Assistant d'un
jeu gratuit qui tombe -- une lampe qui clignote, un capteur « jeux a prendre »,
une annonce sur une enceinte. Un webhook, un seul sens, jamais un code ni un
cookie ; `http` seulement sur le reseau local (`watch/homeassistant.js`,
guide dans `docs/home-assistant.md`).

**Les grandes saisons** (2.117.0) : les quinze jours de cadeaux de fin d'annee,
Epic offre un jeu CHAQUE JOUR a la meme heure. La veille ajoute alors une regle
quotidienne a celle du jeudi, du 15 decembre au 2 janvier par defaut (dates
modifiables dans Veille de fond), et attend le lendemain d'une suite de trois
ouvertures d'un jour d'ecart (`watch/schedule/seasons.js`). Elle dit QUAND
regarder, jamais QUEL jeu.

**Le signalement en un geste** (2.118.0, appli 1.45.0) : sur un echec, le bouton
« Signaler » ouvre un ticket GitHub deja rempli avec le rapport (codes, adresses
electroniques et parametres d'adresse retires). Rien ne part avant votre clic sur
« Submit new issue », et le ticket est public : relisez-le
(`watch/failure-report.js`).

**La hotte** (2.119.0) : un code en double (le jeu est deja a vous) se range a part
avec « A offrir », avec un QR code a faire scanner et la mention « Donne ». Un code
est un porteur : la hotte reste sur l'ordinateur, dans aucune sauvegarde, aucune
alerte, jamais dans le relais (`watch/hotte.js`).

**Le compte a rebours** (2.120.0) : deux heures avant l'ouverture d'Epic, une passe verifie
les sessions, le relais et l'alerte telephone, et ne dit RIEN si tout va bien. Une
notification par ouverture, seulement quand quelque chose cloche (`watch/preflight.js`).

**Le souffle** (2.121.0) : l'extension apprend, sur votre machine, a quelles heures chaque
magasin vous a pose des defis, et decale les recuperations qui peuvent attendre (l'offre
finit dans plus d'un jour) vers une heure plus calme -- douze heures au plus, jamais sans
assez de donnees, jamais au-dela de la fin de l'offre, jamais pour un geste de votre part.
Un defi n'est jamais contourne : on choisit seulement l'heure (`watch/breath.js`).

**Le bouclier anti-arnaque** (2.122.0) : « Cette page » dit si la page ouverte se fait passer pour
Epic, Steam ou GOG -- adresse qui imite la vraie, fausse page de connexion, promesses de cadeaux --,
sans aucune permission de plus. En option, une case l'applique a toutes les pages (acces facultatif
a tous les sites, retire en decochant). Calcule sur la machine ; les sites officiels ne declenchent
jamais rien (`watch/shield.js`, `content/shield.js`).


**Deuxieme chance** (2.98.0) : un jeu que vous aviez rate et qui revient
est etiquete, passe devant le tout-venant et s'annonce a part, avec la date et
le magasin de la fois d'avant (`secondChance` dans `watch/recurrence.js`). 

**Ce soir je joue a...** (2.95.0) : UN jeu de votre pile jamais lancee,
pour le temps que vous avez -- une heure, une soiree, un week-end --, d'apres
la note Steam, le format que lui donnent les joueurs et le Steam Deck
(`watch/tonight.js`). Depuis la 2.98.0, une case « A plusieurs » ne garde que
les jeux qui se jouent a deux ou plus.

**Attendez, il sera offert** (2.94.0) : dans « Vos souhaits », les chances
de chaque jeu attendu de passer gratuit, et pourquoi (`watch/odds.js`).

**Les prix de vos souhaits** (2.124.0, coupe par defaut) : sous chaque souhait, le meilleur prix
du moment, le marchand, la remise et le plus bas jamais vu, en euros comme dans l'appli. Avec votre
cle gratuite IsThereAnyDeal (isthereanydeal.com/apps/my/), ce sont ses prix ; sans cle, ceux de
CheapShark, en dollars lus en euros au taux du jour. La cle reste sur votre machine, hors de toute
sauvegarde ; aucune permission de plus (`watch/prices.js`).

**Votre annee en image** (2.93.0) : la valeur, les jeux, les magasins, les
plus chers, en une image a partager (`watch/year.js`, `lib/year-card.js`).

**Les DLC gratuits de vos jeux Steam** (2.92.0) : trouves parmi les jeux de
Ma collection, montres dans le popup ; Steam les ajoute depuis son application
(`watch/steam-dlc.js`).

**Le scanner de page** (2.91.0) : « Cette page » dans le popup dit quels jeux
la page ouverte cite, et ce que vous en avez (`watch/page-scan.js`).

**La signature** (2.88.0), commune a l'extension et a l'appli : le jeu offert
en billet poinconne et perfore, le tampon « RECUPERE » de travers, la bande
timecode de la prochaine fin d'offre (fin de `pages/brut.css`).

**Le parcours d'accueil** (2.129.0) : sur une installation vide, un encart en haut de « Jeux » range
en trois gestes ce qu'il faut pour que tout tourne -- se connecter a ses magasins (l'etat des sessions,
avec « Se connecter » et « Verifier »), essayer sans rien prendre (l'essai a blanc), puis prendre un premier
jeu (« Tout recuperer »). Chaque etape dit ou on en est, la premiere pas faite est en jaune, et l'encart se
ferme quand on veut (« Passer le guide ») ou quand tout est fait (« C'est bon »). Un utilisateur qui a deja
des jeux dans son registre ne le voit jamais.

**Ce qui a change depuis la derniere reussite** (2.131.0) : l'extension garde, par magasin, la page de
sa derniere reussite (adresse, titre, debut du texte -- nettoyes, en local, jamais dans une sauvegarde ni un
relais). Quand une recuperation echoue, « Ce qui vous attend » la compare a la page de l'echec : l'endroit
qui a change, le titre, une phrase disparue ou apparue (le nom du jeu, les chiffres et les prix sont
ecartes de la comparaison). C'est une indication, pas un diagnostic -- « aucune difference visible » veut
dire que le defaut est probablement ailleurs. Les memes lignes partent dans « Copier le rapport » et dans
« Signaler » (`watch/failure-diff.js`).

**La mesure du total de commande Epic** (2.132.0) : l'extension confirme une commande Epic qu'elle croit gratuite
sans avoir lu son total. Avant d'ecrire un garde-fou, elle regarde ce qu'Epic montre vraiment : a chaque
recuperation, les frames d'achat notent leurs boutons, leurs lignes « Total » (zero, non nul ou illisible) et leurs
montants, et le journal en garde une ligne par lecture (« mesure commande Epic »). Rien ne change dans ce qui est
clique ou refuse ; adresses electroniques et longs numeros sont masques, et rien ne sort de l'appareil
(`watch/checkout-reading.js`, `docs/specs/2026-12-18-epic-total-mesure.md`).

**Le passeport du jeu** (2.131.0) : dans Historique, la chevron au bout d'une ligne ouvre tout ce que l'extension
sait de CE jeu -- la fenetre de l'offre, sa valeur (lue sur le magasin ou estimee), le jour ou il est entre
dans le compte, le dernier etat, la ligne du carnet, la note Steam, le nombre de passages, le backlog et
votre note. Un fait qu'on ne connait pas n'a pas de ligne (`watch/passport.js`).

**Dix-sept langues** (2.130.0, 2.134.0, 2.135.0) : en plus du francais, de l'anglais, de l'allemand et de l'espagnol,
l'interface parle italien, portugais (Bresil), polonais, russe, turc, chinois simplifie, espagnol d'Amerique latine,
chinois traditionnel, ukrainien, slovaque, slovene, vietnamien et arabe (ecrit de droite a gauche). Le choix est dans
Reglages > Apparence > Langue ; « Langue du navigateur » suit le navigateur, region comprise (un navigateur en `es-MX`
lit l'espagnol latino, en `zh-TW` ou `zh-HK` le chinois traditionnel). Ces traductions sont faites a la machine, sans
relecture par des natifs (le chinois traditionnel est tire du simplifie par OpenCC puis relu terme a terme) ; le robot
Telegram/ntfy ne comprend que le francais et l'anglais, l'aide des autres langues garde donc ses mots anglais : une
phrase qui sonne faux se corrige dans
`_locales/<langue>/messages.json` (une langue = un fichier, memes cles que l'anglais ; `npm run check`
refuse une cle manquante ou une variable $1 perdue). **L'appli Android parle les memes dix-sept langues** (1.53.0, celle du
telephone ; l'arabe y passe de droite a gauche) : voir `android/README.md`.

**Les regles d'ecart** (2.128.0) : une note Steam minimale, le contenu adulte, des etiquettes a
eviter -- coupees au depart, lues dans la fiche Steam du jeu (une requete, cinquante jeux). Un jeu ecarte
reste dans la liste avec son motif et se prend d'un clic (« Recuperer quand meme ») ; jamais ecarte sur une
ignorance (fiche absente, trop peu d'avis, panne de Steam) (`watch/steam-facts.js`, `watch/filters.js`).
**Les jeux qui declarent de l'IA generative** (2.137.0) s'ecartent de la meme facon : la declaration n'est que
sur la page du jeu, lue une page par jeu (dix par passage au plus, une fois par mois), et seulement si la case est cochee.

**Les souhaits et les marques suivent d'un appareil a l'autre** (2.138.0) : une fois le telephone associe, une case a part
(coupee au depart, a cocher des deux cotes) fait voyager vos souhaits saisis a la main et vos marques de jeu (a essayer, en
cours, fini, abandonne, pas pour moi), chiffres de bout en bout par le relais. Le dernier qui a modifie gagne, un souhait retire
ne revient pas ; les notes et les listes importees restent ou elles sont (`watch/shared-library.js`). L'appli a la meme
case depuis la 1.55.0 (Reglages > Relais PC).

**Le bon verdict pour le bon jeu** (2.139.0) : une seule page de recuperation a la fois, un verdict rattache a son jeu par
un numero d'ordre, et une liste d'offres fusionnee a chaque ecriture au lieu d'etre remplacee (`mergeCatalog`,
`watch/storage.js`). L'arret d'urgence est relu avant chaque jeu d'une serie. Un jeu Luna a code sans code affiche n'est
pas declare pris : sa fiche est relue.

**Un motif a chaque echec** (2.140.0) : le moteur pilote dit ce qui l'a arrete et a quelle etape (`noteOutcome`,
`src/core/08-history.js`), distingue « clic fait, achat non confirme » d'un bouton introuvable, relit une page avant de la
dire deconnectee, et recoit de nouveau un ordre perdu dans un rechargement (`orderLost`, `watch/claim.js`).

**Le jeudi a l'heure** (2.141.0) : le prochain reveil est recalcule apres la lecture des sources (`wakeInstant`,
`watch/cycle.js`), tient l'heure d'essai promise et l'ouverture annoncee par Epic, et ne depasse pas trente cycles par jour.

## Le moteur est genere

`content/free-games-claimer.js` **ne s'edite pas a la main**. Il est produit a
partir de `src/core/*.js` :

```
npm run build     # regenere les artefacts
npm run verify    # controle de non-regression (voir plus bas)
npm test          # build + tests unitaires
npm run check     # verify + test, a lancer avant de livrer
npm run package   # les deux archives publiables, dans dist/
npm run preview   # le vrai popup dans un navigateur, sur des donnees de demo
                  #   -- --chrome : une copie EN LECTURE de vos donnees Chrome
```

Les modules de `src/core` sont concatenes dans l'ordre de leur nom et vivent
tous dans **une seule portee** : l'IIFE est ouverte par `00-prologue.js` et
fermee par `99-epilogue.js`. Un module pris isolement n'est donc pas un script
valide, et le prefixe numerique est significatif.

Ce choix a une raison : il permet de decouper un fichier de 2750 lignes sans
reecrire un seul appel de fonction, donc sans risque de regression.

### Le controle de non-regression

`build/references/reference.json` designe une copie figee du moteur (`build/references/reference-v*.js`).
`npm run verify` reconstruit ce fichier a partir des modules et compare les
SHA256. Tant que les modules ne sont pas modifies, la reconstruction doit etre
**identique au bit pres**.

Une copie figee ne se modifie jamais. Quand une modification volontaire du moteur
fait diverger la reference, on en fige une nouvelle, avec son motif :

```
node build/build.mjs --freeze "motif"
node build/verify-rename.mjs --rebase "motif"
```

### Le navigateur adaptatif (GOG, Epic, Luna)

`src/core/17-adaptive-nav.js` ne cherche pas un libelle : il classe la page
(connexion, defi, jeu deja a vous, bouton qui prend, lien qui mene, fenetre de
confirmation, offre terminee) et choisit le controle dont le **sens** colle,
dans plusieurs langues, avec la structure de la page pour departager. Il suit
les liens du meme site de page en page (l'ordre en cours est ecrit dans
`sessionStorage` et repris par la page suivante), ne choisit JAMAIS ce qui parle
d'argent, ne tient une reussite que sur une preuve, et retient par magasin ce
qui a marche (`FGC_nav_<plateforme>`). Voir le CHANGELOG 2.100.0. Depuis la 2.101.0,
Epic et Luna s'en servent aussi quand leur libelle change (le paiement Epic reste
garde par ses listes figees), et le moteur apprend du libelle que VOUS avez clique
quand la page confirme ensuite que le jeu est a vous (`17-nav-demo.js`).

### Le claimer qui se repare seul

Trois niveaux. **La forme** : un controle qui a pris un jeu est retenu avec sa
structure (marque de test, cible, classes lisibles, forme de l'adresse), et un
controle de meme forme est reconnu sous un mot nouveau -- sans jamais passer devant
un interdit (argent, panier, abonnement, installer, lancer...). **Le sens**, par le
vocabulaire du navigateur adaptatif. **Votre clic** : quand le moteur lit la page
sans reconnaitre de bouton, verdict `needs_teaching`, l'onglet remonte avec un
bandeau, et UN clic prouve par « le jeu est a vous » apprend le bouton ; le worker
referme l'onglet et reessaie. Voir le CHANGELOG 2.102.0.

### Un jeu qu'on possede ne se recupere qu'une fois

Depuis la 2.106.0, une offre n'est plus redemandee a l'infini. **Le magasin est
interroge avant tout onglet** : sur GOG, la bibliotheque du compte (une page, avec
votre session) dit si le titre -- identique, editions pres -- est deja a vous ; sur Epic
(depuis la 2.107.0), l'historique des commandes du compte (trois pages au plus, une
fois par cycle) ; Steam lit deja sa liste de jeux possedes a chaque veille ; sinon
l'extension ne sait pas, et la page tranche comme avant. **« Montrez-moi le bouton »
n'est pose qu'une fois par offre**, et seulement s'il y a un controle a montrer : une
page qui n'offre plus rien (offre finie, jeu deja a vous dont la page ne dit que
« Jouer ») donne le verdict `gone`, confirme deux fois a des heures d'ecart avant de
clore l'offre. Le bandeau propose aussi **« C'est deja a moi »** et **« Plus offert »**.
Ce que le magasin ou vous avez dit posseder est garde a part (`veille:deja`, hors
bilan et hors carnet). Voir le CHANGELOG 2.106.0 et 2.107.0.

### Piege ou bonne affaire ?

Chaque jeu offert recoit une lettre de **A** a **D** (`watch/bargain.js`), avec ses
raisons en infobulle : gratuit de toute facon, demo, DLC sans son jeu de base, valeur
annoncee gonflee par un site tiers (comparee au prix Steam, en dollars) d'un cote ;
bonne note Steam et valeur confirmee de l'autre. **A exige les deux.** Sans donnee
qui compte, la note est « ? » -- elle ne devine pas. Sous le grand chiffre du tableau
de bord : ce qui est *verifie*, *a confirmer* et *ecarte*. Meme reglage que les notes
Steam, sans cookie. Voir le CHANGELOG 2.103.0.

### Le bot Telegram qui repond

Ecrivez a votre bot Telegram : *etat*, *jeux*, *prends tout*, *pause 3* (mode
vacances), *reprise*, *pourquoi Hades*, *ce soir*, *stop* (arret d'urgence), *aide*.
Reglages -> Telephone -> Telegram -> « Le bot repond a mes messages » (coupe par
defaut). Il lit vos messages chaque minute (`getUpdates`, sans serveur chez nous) :
l'ordinateur doit etre allume et le navigateur ouvert. Il ne repond qu'a VOUS, en
discussion privee -- jamais dans un groupe ou un canal --, n'execute pas un message
vieux de plus de quinze minutes, et ne donne jamais un code, un jeton ou une adresse
de webhook. Voir le CHANGELOG 2.104.0.

### Le carnet et le gardien de bibliotheque

Chaque jeu pris ajoute une ligne a un **carnet** dont les lignes se tiennent par
leurs empreintes SHA-256 : modifier ou retirer une ligne se voit, et la verification
dit laquelle. Notez l'empreinte de tete ailleurs pour que le retrait des dernieres
lignes se voie aussi. C'est votre journal, **pas un recu signe par un magasin**. Le
**gardien** (coupe par defaut) relit chaque mois la collection que vous avez deja
importee et dit quel jeu pris n'y est plus, apres deux relectures. Voir le CHANGELOG
2.105.0.

### Les adresses dans votre langue

`watch/localize.js` met chaque adresse Epic, GOG et Luna dans la langue et le pays
du reglage (France : `/fr/`, `?lang=fr`, `luna.amazon.fr`) a l'ouverture de la
fenetre de reclamation, au clic d'une notification et au clic d'un lien des pages
de l'extension. Le moteur (`src/core/09-locale-urls.js`) et l'appli
(`sources/Localize.kt`) en tiennent une copie, gardee par
`android/app/src/test/resources/localize-golden.tsv` (`UPDATE_GOLDEN=1 npm test`
la regenere). Une session Luna vue sur un autre domaine l'emporte
(`FGC_luna_host`) ; Steam n'est pas touche.

### Trois contraintes verifiees a chaque build

Le build echoue si le code les enfreint, parce que les trois ont deja casse le
script en production :

| Contrainte | Pourquoi |
|---|---|
| ASCII pur | Les libelles accentues passent par `\uXXXX`. v2.3.0, v2.5.0 et v2.7.0 ont chacune corrige un motif non accentue qui ne matchait plus rien sur l'interface francaise. |
| Aucun template literal | Heritee du userscript : le linter de Tampermonkey ne lisait pas les backticks (v2.1.0). Gardee, parce que le moteur est verifie au bit pres contre sa copie figee. |
| Fins de ligne CRLF | Convention du projet. |

## Tests

```
npm test
```

`test/harness.mjs` charge le moteur genere dans un contexte `vm` muni du strict
minimum de navigateur, et rend les fonctions pures exposees par
`__FGC_EXPOSE_FOR_TESTS__` (`src/core/32-test-hook.js`). Aucune dependance :
`node --test` suffit.

`test/pure.test.mjs` couvre la logique ou vivent les vrais bugs : resolution des
slugs Epic, fenetres de promotion, routage des magasins Luna, lecture des codes
d'echange, classification des reponses GOG, delais de repos.

**Piege du harnais** : le moteur tourne dans un autre realm, ses tableaux et
objets n'ont pas les memes prototypes que ceux du test. `assert.deepEqual` de
`node:assert/strict` les rejette. Passer par `Array.from(...)` ou comparer champ
par champ.

## La veille de fond

Depuis la 2.8.0, l'extension detecte les jeux gratuits **sans qu'aucun onglet de
magasin soit ouvert**, et les reclame elle-meme dans une fenetre reduite
(reglage *reclamation autonome*, active par defaut).

Le code de veille vit dans `watch/`, en **ES modules**, et n'a rien a voir avec
le moteur de reclamation : celui-ci reste en ES5 concatene. Le service worker
est declare `"type": "module"`.

| Module | Role |
|---|---|
| `offer.js` | le modele : identite, normalisation, rapprochement, urgence |
| `catalog.js` | ce que la veille sait dans le temps : fusion, disparitions, retention |
| `schedule/clock.js` | horaires ancres sur un fuseau nomme, sans arithmetique sur les heures |
| `schedule/scheduler.js` | quand interroger quoi : plancher, creneaux chauds, poursuite, freins |
| `schedule/seasons.js` | les grandes saisons : une regle quotidienne bornee par dates (15 decembre - 2 janvier par defaut, modifiable), et la detection d'un jeu offert chaque jour |
| `sources/` | une source de decouverte par fichier, meme interface |
| `storage.js` | cles `veille:`, version de schema, verrou |
| `cycle.js` | l'enchainement complet d'un reveil |
| `claim.js` | reclamation pilotee : fenetre reduite, verdict, menage |
| `journal.js` | 500 entrees qui survivent a la mort du service worker |
| `canary.js` | compte les echecs de selecteur : un magasin qui a bouge le dit |
| `dry-run.js` | « Tester la recuperation » : la page d'un jeu offert, lue comme avant un clic -- sans clic |
| `backup.js` | les codes en attente, recopies dans la zone synchronisee |
| `library-sync.js` | le registre des jeux recuperes, d'un ordinateur a l'autre (en option) |
| `offscreen.js` | lire une page HTML depuis un contexte qui n'a pas de DOM |
| `sentinel.js` | quand proposer le repli, et comment il rend la main tout seul |
| `collection.js` | Ma collection : regrouper ce que chaque magasin dit que vous possedez |
| `collection-import.js` | lire les bibliotheques Steam, GOG et Epic, en lecture seule et a la demande |
| `steam-claim.js` | Steam en option : l'etape jouee dans la page, le rythme lent, et le jeu de base d'un DLC verifie avant tout envoi |
| `outcomes.js` | ce qui est passe, pris ou rate : l'issue figee a la fin de l'offre |
| `incidents.js` | une panne cesse d'etre un compteur : ouverture, reconstat, cloture |
| `health.js` | le tour d'inspection, hors du cycle -- il voit une veille arretee |
| `notify-actions.js` | quels boutons sur une notification, et ce qu'un index veut dire |
| `steam-weekends.js` | les week-ends gratuits de Steam : la page d'accueil designe, GetItems confirme et date -- montres, jamais reclames |
| `full-backup.js` | la sauvegarde complete et sa restauration : ce qui ne se reconstruit pas, fusionne sans rien ecraser -- jamais le telephone |
| `steam-ratings.js` | la note Steam des jeux offerts : le titre exact trouve par la recherche du magasin, puis le resume de ses evaluations, toutes langues -- relu une fois par semaine |
| `welcome.js` | le parcours d'accueil : qui le voit (jamais un utilisateur qui a deja des jeux) et ou il en est -- connexions, essai a blanc, premier jeu ; module pur, le popup branche les boutons sur les gestes existants |
| `steam-facts.js` | la fiche Steam d'un jeu pour les regles d'ecart (note minimale, contenu adulte, IA generative declaree, etiquettes a eviter) : une requete pour cinquante jeux, une page par jeu pour l'IA ; ne joue jamais sur une ignorance, et un jeu ecarte se prend d'un clic |
| `covers.js` | les jaquettes de « Deja recupere » que ni le catalogue ni le registre ne connaissent : cherchees une fois sur Steam, au titre exact |
| `omnibox.js` | la barre d'adresse : « fg » puis un titre -- gratuit, bientot, recupere, possede ou souhaite, en une suggestion par jeu |
| `vacation.js` | le mode vacances : le depart, et le resume du retour -- les lignes du recap du jeudi, comptees depuis le depart |
| `share-list.js` | « Copier la liste » : les jeux affiches, leur magasin, leur valeur, jusqu'a quand et leur lien, en texte simple a coller sur Discord ou WhatsApp |
| `context-wish.js` | le clic droit « Me prevenir quand ce jeu sera gratuit » : le titre lu sur la fiche Steam, Epic ou GOG (ou tire d'un lien), ajoute a la liste de souhaits |
| `auto-backup.js` | la sauvegarde de la semaine, deposee dans Telechargements/free-games-claimer, les quatre dernieres gardees ; le fichier de l'export a la main se construit ici aussi |
| `code-reminders.js` | un code bientot perime le dit : a sept jours, puis le dernier jour -- jamais le code lui-meme |
| `recap.js` | le recap du jeudi soir : recupere, a prendre soi-meme, rate, annonce -- une fois par semaine, jamais vide |
| `notify-image.js` | la jaquette du jeu dans la notification : telechargee sans cookies, recadree en 2:1, passee en `data:` -- ou rien |
| `wishlist.js` | ce que l'utilisateur attend, par TITRE : il survit a l'absence d'offre -- saisi, ou importe de ses listes Steam et GOG |
| `calendar.js` | l'agenda (.ics) : fins d'offres, offres annoncees, dernier jour des codes -- jamais le code |
| `alert-model.js` | la lecture commune des alertes : cartes de jeu, pannes, jeux mobiles, etiquettes -- Telegram et Discord ne font que les habiller |
| `discord-format.js` | les alertes Discord en cartes : liseré, titre-lien, jaquette, Markdown neutralise, aucune mention |
| `telegram-format.js` | les messages Telegram mis en page : icone du genre, logo du magasin, jaquette en photo, bouton pour le lien -- tout texte de magasin echappe |
| `failure-report.js` | le rapport d'echec (ce que la page montrait, nettoye) et le lien qui ouvre un ticket GitHub deja rempli |
| `failure-diff.js` | la page de la derniere reussite de chaque magasin, et ce qui a change entre elle et un echec (endroit, titre, phrases) -- en local, jamais sauvegardee |
| `passport.js` | le passeport d'un jeu : les faits de l'offre, de la prise, du carnet, de la note et du backlog, recoupes pour une ligne de l'Historique |
| `checkout-reading.js` | la mesure du total de commande Epic : ce que les frames d'achat ont lu (boutons, lignes Total, montants), nettoye et mis en lignes de journal -- une mesure, jamais une decision |
| `hotte.js` | la hotte : les codes en double rangees a part, a offrir par QR code -- jamais dans une sauvegarde ni une alerte |
| `preflight.js` | le compte a rebours : deux heures avant l'ouverture d'Epic, ce qui cloche (session perdue, relais muet, alerte telephone en panne) -- silence quand tout va bien |
| `pc-sync.js` | la synchro entre PC : ce qui part (une liste blanche), la fusion qui donne le meme resultat dans tous les ordres, la course entre deux PC -- jamais un code de rachat |
| `sync-folder.js` | le dossier partage choisi par l'utilisateur : un fichier chiffre par PC |
| `breath.js` | le souffle : les heures ou chaque magasin pose des defis (statistiques locales), et le decalage des recuperations qui peuvent attendre -- jamais un captcha contourne |
| `shield.js` | le bouclier : reconnaitre une page qui se fait passer pour Epic, Steam ou GOG (adresse imitee, fausse connexion, promesses) -- conservateur, calcule sur la machine |
| `phone.js` | l'alerte telephone par ntfy, Discord ou Telegram : pannes, defis, jeux attendus, recap -- jamais un code, jamais un cookie |
| `homeassistant.js` | l'alerte Home Assistant par webhook : nouveaux jeux, jeux pris, etat toutes les six heures -- http seulement en local, l'adresse (le secret) jamais journalisee |
| `sources/epic-mobile.js` | les jeux mobiles offerts par Epic : l'API de decouverte de l'appli, rubrique « mobile-*-free-game » -- detectes, jamais reclames ; leur prix normal et leur fiche sur le site d'Epic |
| `sources/fab.js` | les assets gratuits de Fab (« Limited-Time Free ») : le bloc de donnees embarque dans la page, lu sans compte ni cookie -- detectes, jamais reclames |
| `deck.js` | Steam Deck : verifie, jouable ou non, lu dans la reponse GetItems deja demandee |
| `epic-mobile.js` | la mesure V8 : ou Epic expose ses jeux mobiles gratuits -- elle resume, elle ne decide rien |
| `engine-text.js` | les phrases du moteur : il envoie une cle et ses valeurs, le lanceur et le worker composent dans la langue du lecteur |
| `self-update.js` | installee depuis un dossier : se recharge quand une version plus recente y arrive, jamais en pleine reclamation |
| `annotations.js` | le backlog : etat, note, tirage au sort parmi ce qu'on veut essayer |
| `history.js` | lire, filtrer et compter les issues : taux de capture, valeur ratee |
| `codes.js` | ou echanger un code, par magasin, et ou il en est |
| `permissions.js` | ce qui se demande apres l'installation, et ce qui s'affiche alors |
| `teaching.js` | apprendre un libelle de bouton, sans jamais apprendre a payer |
| `lookup.js` | ce que l'extension sait d'un titre, repondu a une page de magasin |
| `recurrence.js` | ce qui revient : les titres deja offerts plus d'une fois |
| `playtime.js` | le miroir : recupere contre lance, pour ce que Steam sait mesurer |
| `bridge.js` | la passerelle locale : l'instantane, et le cadrage de son protocole |

Trois regles de ce sous-systeme, chacune payee par un bug :

**Le fuseau d'une date se declare, il ne se devine pas.** `readDate` refuse une
date sans fuseau explicite. Les horodatages de gamerpower sont en heure de New
York : lus comme de l'UTC, ils decalaient tout de quatre heures, dans le sens
qui fait expirer les offres trop tot, sans lever la moindre erreur.

**Le verrou ne garantit rien, l'idempotence si.** Un bail bati sur `storage`
n'est pas un verrou correct : deux appelants qui relisent chacun avant que
l'autre n'ecrive passent tous les deux. La sureté vient de ce que le cycle est
rejouable -- la notification est conditionnee par un champ persiste, pas par le
resultat du cycle.

**On rearme avant de travailler.** Une alarme ponctuelle est detruite par le
navigateur au moment ou elle se declenche. Si le service worker meurt entre ce
moment et le `create()` suivant, plus rien ne relancerait jamais la veille.
D'ou l'alarme filet periodique, et le rearmement en tete de cycle.

## Arborescence

```
manifest.json               Chrome / Edge
manifest.firefox.json       Firefox
background.js               service worker (module ES) : relais + veille
_locales/                   textes de l'interface : fr, en, de, es, es_419, it, pt_BR, pl, ru, tr, zh_CN, zh_TW, uk, sk, sl, vi, ar (emplacement impose)

pages/                      les pages de l'extension, une paire .html / .js chacune
  popup                       le popup -- et, ouvert en grand, le tableau de bord (page d'options)
  collection                  Ma collection : vos jeux des quatre magasins, en une page
  historique                  ce qui est passe, pris ou rate, et ce que cela valait
  journal                     le journal de la veille, 500 entrees persistees
  sentinel                    le mode repli : reessayer une source en panne, sous surveillance
  diagnostics                 mesures V0-2, V0-3, V6-V7 et V8 : developpement seulement, hors des archives (remettre la permission offscreen pour V0-3 et V6-V7)
  offscreen-html              lecture de HTML pour le service worker, qui n'a pas de DOM
  probe-offscreen             la sonde hors ecran des diagnostics
content/                    ce qui s'injecte dans les pages de magasin
  free-games-claimer.js       le moteur -- GENERE depuis src/core, ne s'edite pas
  gm-shim.js                  passerelle GM_* -> API d'extension
  launcher.js                 le bouton sur la page : etat du moteur, faits de la fiche, commandes,
                              gratuit en ce moment ; sur toute page de Steam, Epic, GOG et Luna ;
                              deplacable, il s'ecarte des boutons des autres extensions
lib/                        partage par les pages, le worker et la veille
  dashboard.js                le popup se sait-il ouvert dans un onglet ? (tableau de bord)
  store-chips.js              les puces de magasin au-dessus des jeux
  month-chart.js              le graphique du Bilan : les jeux recuperes, mois par mois
  i18n.js                     traduction
  i18n-tables.js              tables de traduction -- GENEREES depuis _locales
  money.js                    montants et devises
icons/                      icon.svg et ses PNG 16/32/48/128, generes par tools/icons.mjs

watch/                      la veille de fond, en ES modules (voir plus haut)
  schedule/                   quand regarder : horloge, prediction, ordonnanceur
  sources/                    une source de decouverte par fichier
src/                        les sources du moteur
  core/                       34 modules ES5, concatenes dans l'ordre des noms
  meta/                       bandeau du fichier genere, tete v2.7.0 pour --verify

build/                      outils : build, controles, archives, apercu
  references/                 les temoins figes du moteur ; reference.json designe le courant
  pre-rename/                 le temoin du renommage francais -> anglais
test/                       tests unitaires (node --test), harnais et captures reelles
host/                       le programme de la passerelle locale, installe a la main
tools/                      maj-auto.ps1 : git pull du dossier, a la main ou toutes les heures (Windows)
store/                      fiches, permissions et confidentialite pour les magasins
docs/specs/                 design de la veille, constats V0 et V6-V7
.github/workflows/          check.yml a chaque push, release.yml sur un tag
dist/                       les archives produites, ignore par git

README.md  CHANGELOG.md  ROADMAP.md  SECURITY.md
```

## Installation

**Depuis une archive** -- `npm run package` ecrit dans `dist/` une archive par
navigateur. Un tag `vX.Y.Z` pousse sur le depot produit les memes archives sur
une release GitHub.

**Chrome / Edge, depuis les sources** -- `chrome://extensions` -> Mode
developpeur -> *Charger l'extension non empaquetee* -> choisir ce dossier.

### Mise a jour automatique d'une installation depuis les sources

Chargee depuis un dossier, l'extension ne se met pas a jour seule. Trois pieces
s'en chargent (2.53.0) :

1. **Le dossier suit GitHub.** Une fois, dans PowerShell, depuis ce dossier :

   ```
   powershell -ExecutionPolicy Bypass -File tools\maj-auto.ps1 -Installer
   ```

   Trois declencheurs, a votre nom, sans droits d'administrateur (2.54.0) :

   - **toutes les heures**, une tache planifiee ;
   - **a l'ouverture de session**, puis **des qu'une version est publiee** :
     un petit ecouteur demarre avec Windows, fait une mise a jour, puis
     attend une sonnette ntfy que GitHub fait retentir apres chaque check
     reussi sur `main`. Pour l'activer, ajoutez sur GitHub le secret
     `MAJ_NTFY` (Settings -> Secrets and variables -> Actions) avec l'adresse
     que `-Installer` affiche. Sans le secret, rien ne sonne et l'heure suffit ;
   - **le bouton « Mettre a jour maintenant »** du popup (Reglages -> Mise a
     jour) : l'extension appelle le relais que `-Installer` a declare a
     Chrome, Edge et Chromium, puis se recharge dans la foulee.

   Aucun ne touche a rien quand un fichier a ete modifie a la main, quand le
   dossier n'est pas sur `main`, ou quand l'historique local differe de celui
   de GitHub : ils l'ecrivent dans
   `%LOCALAPPDATA%\FreeGamesAutoClaimer\maj-auto.log` et s'arretent. Le
   message du popup et celui de la sonnette ne portent aucune commande : ils
   declenchent la meme mise a jour, et rien d'autre. Sans `-Installer`, une
   seule mise a jour, tout de suite ; `-Desinstaller` retire tout.

2. **L'extension se recharge d'elle-meme.** Toutes les cinq minutes, elle
   relit la version ecrite dans son `manifest.json` sur le disque. Plus
   recente que celle qui tourne : elle se recharge -- le bouton ⟳ de
   `chrome://extensions`, sans vous -- sauf si une reclamation est en cours ;
   elle attend alors la fin. Une notification dit la nouvelle version. Cela ne
   concerne que l'installation depuis un dossier : une version du Web Store se
   met a jour par le Store.

3. **Et si le dossier ne suit plus, elle le dit.** (2.142.0) Deux fois par jour
   au plus, elle lit la version publiee sur GitHub, sans cookie. Plus recente
   que la sienne : un bandeau en haut du popup, puis une notification si le
   dossier n'a pas suivi tout seul au bout de trois heures.

Un dossier clone avant la reecriture de l'historique (septembre 2026) ne peut
pas avancer : `git fetch` puis `git reset --hard origin/main`, une fois, si
rien n'y est a garder. Le script le dit dans son journal plutot que de le
faire a votre place.

**Firefox, depuis les sources** -- remplacer `manifest.json` par
`manifest.firefox.json`, puis `about:debugging#/runtime/this-firefox` ->
*Charger un module temporaire*. Un chargement permanent demande une extension
signee (compte AMO).

## Publication

`npm run package` produit deux archives a partir d'une **liste blanche
calculee**, jamais du contenu du dossier : le depot porte le moteur en deux
exemplaires, plus le build, les tests, les temoins figes et la documentation.

La liste part de deux sortes de points d'entree, et la seconde est celle qui
piege :

- ce qu'un manifeste designe (worker, scripts de contenu, popup, icones) ;
- ce qui s'ouvre **a l'execution** par `chrome.tabs.create` ou
  `chrome.offscreen.createDocument`, depuis une chaine litterale qu'aucun
  manifeste ne mentionne. Six pages sont dans ce cas.

Un garde refuse l'empaquetage tant qu'un `.js` ou un `.html` du depot n'est
joint par personne, et il tourne dans `npm run check`. Sans lui, une page
ajoutee demain marcherait en mode developpeur -- ou le dossier entier est
charge -- et **seulement la**.

Les archives sont reproductibles : l'horodatage interne est fige, donc deux
personnes qui empaquettent le meme commit obtiennent la meme empreinte
SHA256. C'est la promesse du controle de non-regression du moteur, etendue
jusqu'au fichier que l'utilisateur telecharge.

Ce qu'un magasin demande et que le code ne contient pas vit dans `store/` :
fiches en deux langues, justification par permission, politique de
confidentialite. La soumission elle-meme reste manuelle, et `store/README.md`
dit ce qui y attend encore une main humaine.

## Le popup

| Zone | Ce que vous y faites |
|---|---|
| Codes a echanger | copier un code, ouvrir la page d'echange, voir les jours restants |
| Magasins | etat (pret / en pause / auto desactive) et ouverture en un clic ; « Tester la recuperation » |
| Reglages | auto Epic, auto Luna, contenu en jeu (DLC), relance immediate |
| Dernieres recuperations | les 8 dernieres, toutes plateformes confondues |

**« fg » dans la barre d'adresse** (2.85.0) : tapez `fg`, un espace, puis un
titre. Chaque jeu qui correspond donne une suggestion qui dit le plus utile :
gratuit en ce moment (ou, jusqu'a quand), bientot gratuit, deja recupere
(quand), deja dans une bibliotheque importee, ou dans vos souhaits. La choisir
ouvre la fiche ; Entree sur le texte seul ouvre le tableau de bord, la
recherche remplie. Tout est lu dans l'extension : rien ne sort.

**Le mode vacances** (2.84.0, Reglages -> Notifications) : pour 3 a 30 jours,
notifications, alertes, rappels, recap et telephone se taisent -- la
recuperation, elle, continue. Comme la nuit, ce qui arrive est retenu, pas
perdu. Une bande ambre en haut du popup le rappelle, avec « Je suis de
retour » ; au retour, un seul message : ce qui a ete recupere pendant
l'absence, ce qui reste a prendre soi-meme, ce qui a ete rate.

**La page Historique refaite** (2.83.0, le bouton Historique du popup) :
chaque offre terminee en carte -- jaquette, magasin, valeur, date, et son
issue en icone (pris, rate, incertain ; le verdict au survol) --, groupee par
mois, chaque mois avec ses comptes. Des puces filtrent par issue et par
magasin, avec leur nombre ; la recherche et l'export CSV restent.

**La note Steam sur les fiches Epic et GOG** (2.82.0) : le panneau de la page
l'affiche en tete de « Sur cette page » -- « Steam : Tres positives (92 %) »,
etoile verte, orange ou rouge. Elle ne compte pas dans la pastille et ne fait
pas parler la bulle : presque chaque fiche en a une. Rien sur la fiche Steam,
qui montre deja la sienne ; « Notes Steam » dans Reglages -> Magasins la
coupe ici aussi.

**Les sections de Jeux et de Codes se replient** (2.81.0, puis 2.81.1 pour
toutes) : Vous attendent, Gratuit maintenant, A essayer ce week-end, Bientot,
Deja recupere (ferme par defaut) et Codes a echanger. Chaque titre garde son
compte, et le popup se souvient de ce qu'on a replie. Chaque
ligne a sa jaquette -- celle du catalogue ou du registre, sinon celle que la
recherche Steam trouve au titre exact, sinon l'initiale --, son magasin, et
son statut en icone : cercle coche (recupere), double coche (deja a vous),
cercle barre (ignore), croix (echec), horloge (en attente). Les mots restent
au survol.

**Copier la liste** (2.80.0), sous « Gratuit maintenant » : un texte pret a
coller sur Discord, WhatsApp ou un forum -- les jeux affiches (la recherche et
la puce de magasin comptent), leur magasin, leur valeur, jusqu'a quand, et
le lien ; puis ce qu'Epic annonce et les week-ends gratuits de Steam, s'il y
en a. Rien de personnel : ni ce que vous possedez, ni vos souhaits, ni vos
codes.

**Le clic droit « Me prevenir quand ce jeu sera gratuit »** (2.79.0), sur une
fiche Steam, Epic ou GOG -- ou sur un lien vers l'une d'elles, depuis
n'importe quelle page : le jeu rejoint la liste de souhaits, et une
notification le confirme. Deja attendu (a la main, ou par la liste Steam ou
GOG importee) ? Elle le dit. Gratuit en ce moment ? Elle dit ou, et un clic y
mene. Le jeu est reconnu par son titre normalise : ajoute depuis Steam, il
sera annonce en priorite le jour ou Epic l'offre.

**La note Steam** (2.78.0) : « 84 % positif » au bout de chaque jeu gratuit,
vert, orange ou rouge selon l'echelle de Steam -- « Tres positives · 84 % » en
entier quand la page est large, et le detail au survol. Aussi pour les
week-ends gratuits, et sur une seconde ligne de la notification d'un jeu
annonce seul. Toutes langues confondues : la fiche Steam montre parfois le
score de votre langue, a un ou deux points pres. Ni les jeux mobiles ni les
DLC ne sont cherches. Reglages -> Magasins -> « Notes Steam » la coupe.

**La sauvegarde automatique** (2.77.0, Reglages -> Sauvegarde) : une fois par
semaine, le fichier de la sauvegarde complete se depose tout seul dans
Telechargements/free-games-claimer -- les quatre derniers restent, le plus
ancien s'efface. Rien de neuf depuis la derniere ? Pas de nouveau fichier.
L'interrupteur demande a Chrome l'acces aux telechargements (et le rend quand
on le coupe) ; le premier fichier part tout de suite, et « Montrer le fichier »
ouvre son dossier. Elle attend la fin des heures calmes.

**Le grand chiffre du tableau de bord** (2.76.0) : en tete, ce que les jeux
recuperes par l'extension auraient coute -- la meme somme que le Bilan,
convertie de la meme facon --, le nombre de jeux, et ce que le mois en cours
y a ajoute. Seulement dans le tableau de bord : le popup garde sa place pour
les jeux.

**Les week-ends gratuits de Steam** (2.75.0) : une section « A essayer ce
week-end » dans l'onglet Jeux -- des jeux payants ouverts a tous quelques
jours, le temps qui reste, et le prix s'il est en promotion pour qui veut le
garder. Rien a recuperer : l'extension les montre, un clic ouvre la fiche.
Reglages -> Magasins -> « Week-ends gratuits Steam » les coupe.

**La sauvegarde complete** (2.74.0, Reglages -> Sauvegarde -> Exporter en
JSON) : le fichier emporte tout ce qui ne se reconstruit pas seul -- jeux
recuperes et leur historique, codes, listes de souhaits, collection, libelles
appris, reglages et preferences. « Importer » le relit et FUSIONNE : sur un
autre dossier, un autre PC ou apres une reinstallation (Chrome repart alors
d'un stockage vide), tout revient ; sur l'installation en cours, rien de ce qui
est deja la n'est perdu. L'alerte du telephone n'y est pas : son adresse est
un secret.

**Le rappel des codes** (2.73.0) : un code GOG ou Microsoft en attente, dont
la date limite approche, fait une notification a sept jours puis le dernier
jour -- une fois chacune, et sans jamais afficher le code. Il suit le canal des
alertes (Reglages -> Notifications) et les heures calmes.

**Le graphique du Bilan** (2.72.0) : les jeux recuperes sur douze mois, en
colonnes -- le plus haut mois et le mois en cours portent leur nombre ;
survol ou clavier donnent le nombre et la valeur de chaque mois, et « Voir en
tableau » les donne tous. Plus grand dans le tableau de bord.

**Le panneau des pages de magasin suit le theme** (2.70.0) choisi dans
Reglages -> Apparence : clair, sombre, ou celui du systeme -- et il change en
direct, meme ouvert.

**Les raccourcis clavier** (2.69.0), depuis n'importe quelle page du
navigateur : Alt+Maj+G ouvre l'extension, Alt+Maj+D le tableau de bord,
Alt+Maj+V lance une verification. Ce ne sont que des suggestions : Reglages ->
Raccourcis clavier montre ceux que le navigateur a vraiment attribues, et
mene a chrome://extensions/shortcuts pour les changer.

**Le recap du jeudi soir** (2.65.0, Reglages -> Notifications) : une
notification par semaine, a 18 h le jeudi -- une heure apres la rotation
d'Epic -- qui dit ce que la veille a recupere depuis le jeudi d'avant (et pour
quelle valeur), ce qui reste a prendre soi-meme (Steam sans l'option, jeux
mobiles, reclamation arretee sur une connexion), ce qui a ete rate et ce
qu'Epic annonce. Un ordinateur eteint le jeudi soir le recoit au reveil,
jusqu'au dimanche soir ; une semaine sans rien a dire n'envoie rien. Il suit
les heures calmes, et part aussi sur le telephone si l'alerte est active.

**Les alertes sur Discord ou Telegram** (2.71.0), au choix de ntfy dans
Reglages -> Notifications -> Alertes -> Service : l'adresse d'un webhook de
salon Discord, ou le jeton d'un bot Telegram et votre identifiant. Les memes
alertes, aux memes moments.

**Telegram en couleurs** (2.99.1) : chaque alerte a l'icone de son genre, un
titre en gras, une carte par jeu avec le logo de son magasin en emoji, la
jaquette en photo au-dessus, et le lien en vrai bouton dessous
(`watch/telegram-format.js`). Si Telegram refuse l'image, le message part sans
elle.

**Silence intelligent** (2.99.5) : un nouveau jeu qui ne ressemble pas a vos
gouts attend le resume au lieu de sonner ; vos souhaits, les deuxiemes chances
et ce qui vous ressemble sonnent tout de suite, et au moindre doute aussi
(`notForYou`, `deferredDue` dans `watch/taste.js`). Coupe par defaut.

**Discord en cartes** (2.99.3) : liseré de couleur, titre-lien, jaquette en grand,
memes logos que Telegram (`watch/discord-format.js`, sur le modele commun
`watch/alert-model.js`). Jamais de mention.

**Le logo du bot Telegram** (`docs/logo/`) : le logo de l'extension et de l'appli. Dans
Telegram : @BotFather, `/mybots`, votre bot, *Edit Bot*, *Edit Botpic*, puis
envoyez `telegram-bot-logo.png` (640 x 640). Le dessin source est le
`telegram-bot-logo.svg`.

**Tester la recuperation** (2.64.0), sous les sessions : pour chaque magasin
que l'extension reclame, la page d'un jeu offert en ce moment s'ouvre dans une
fenetre reduite, le moteur la lit comme juste avant son premier clic, et la
ligne dit ce qu'il a vu -- « Obtenir » trouve, deja dans la bibliotheque,
connexion requise, ou aucun bouton reconnu, avec les boutons vus a la place.
Rien n'est clique. C'est le moyen de savoir qu'un magasin a change sa page
avant qu'un jeu soit rate.

**Le tableau de bord** (2.58.0) est ce meme popup ouvert en grand : le bouton
en fleches de son en-tete, ou clic droit sur l'icone -> Options. Au-dela de
760 px de large, les volets se posent cote a cote -- les jeux en grille, les
codes et la veille (avec sa bande de 24 heures), les reglages -- et la page
se relit chaque minute. En dessous, il garde les onglets du popup. Une seule
page pour les deux : un reglage ajoute au popup est aussitot dans le tableau
de bord.

Les interrupteurs ecrivent les memes cles que le moteur (`FGC_epic_auto_mode`,
`FGC_luna_auto_mode`, `FGC_luna_claim_dlc`), et `content/gm-shim.js` ecoute
`storage.onChanged` : un interrupteur bascule dans le popup est pris en compte
immediatement par les onglets deja ouverts.

## Le moteur dans l'extension

Le moteur a ete ecrit pour Tampermonkey et parle encore l'API `GM_*` :
`content/gm-shim.js` la lui fournit sur les API de l'extension.

| Point | Dans l'extension |
|---|---|
| Commandes | le popup, ou la console de la page : `FGC.menu()` puis `FGC.run(3)` |
| Stockage | `chrome.storage.local` (cles du moteur prechargees a l'injection) |
| Notifications | `chrome.notifications` |
| Mises a jour | par archive ou par le magasin d'extensions |

## Icone

Le logo est un ticket jaune a encoches et pointille (l'offre), une manette (les
jeux), « FREE » en blocs (gratuit) et une fleche vers un bac (recuperer, le geste
que l'extension fait pour vous), sur fond noir avec l'ombre blanche decalee des
cartes de l'interface. Il n'existe qu'une source, `tools/icons.mjs`, qui ecrit
`icons/icon.svg` et ses PNG 16/32/48/128 (trois niveaux de detail : a 16 px, il
ne reste que le ticket et la manette), l'icone du lanceur sur les pages de
magasin, les vecteurs de l'appli Android (icone adaptative, thematique et
barre d'etat) et l'avatar du bot Telegram. `node tools/icons.mjs --png`
regenere tout (il faut Playwright). Aucun logo tiers.
