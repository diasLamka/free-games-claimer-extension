# Vos donnees

Ce fichier repond a une question posee le 2026-09-19 : « tout est chiffre, ou
sauvegarde de mon cote ? » La reponse courte tient en deux phrases.

**Rien n'est chiffre par l'extension. Tout vit chez vous.**

Ce qui suit dit exactement quoi, ou, et ce qui sort de la machine. Chaque
affirmation renvoie au code qui la porte, pour qu'elle reste verifiable quand
ce fichier aura vieilli.

## Ce qui est stocke, et ou

Tout est dans `chrome.storage.local` -- une base LevelDB **en clair** dans le
repertoire de profil du navigateur. Qui peut lire ce repertoire peut tout
lire.

| Espace | Cles | Contenu |
|---|---|---|
| Veille | `veille:*` (43 cles, `watch/storage.js`) | Catalogue d'offres, sante des sources, histogrammes de prediction, reglages, filtres, journal de 500 entrees, bibliotheque reclamee, collection importee, taux de change, issues des offres terminees (1000 au plus), incidents ouverts, liste de souhaits saisie, listes de souhaits Steam et GOG importees (identifiants et noms, 2000 au plus chacune), backlog, alerte telephone (adresse du sujet, jeton eventuel, dernier envoi), position du bouton sur les pages de magasin, dernier essai a blanc (ce que chaque page a montre), date du dernier recap du jeudi, codes deja rappeles avant leur date limite (le code et le niveau du rappel, rien d'autre), week-ends gratuits Steam en cours (titre, dates, prix public), fichiers de la sauvegarde automatique (nom, numero de telechargement, date, taille), notes Steam des jeux vus (appid, echelle, nombre d'avis positifs et total, 400 au plus), fiches de prix Steam des offres (depuis la 2.103.0, `veille:prix-steam` : type, gratuit ou non, prix de catalogue en dollars, jeu de base d'un DLC, 400 au plus, trente jours) et, dans le registre, d'ou venait la valeur de chaque jeu pris (le magasin ou un site tiers), jaquettes de « Deja recupere » (titre normalise, adresse de l'image Steam, appid, 600 au plus), le dernier depart en vacances deja resume (sa date de fin), les DLC gratuits de vos jeux Steam (depuis la 2.92.0 : pour chaque jeu lu, la liste de ses DLC sans prix ; pour chaque DLC verifie, son nom, son jeu, gratuit et sorti ou non ; les appids que vous possedez sur Steam, relus au plus toutes les six heures), les chances de vos souhaits (depuis la 2.94.0 : pour chaque souhait, sa fiche Steam -- appid, date de sortie, prix de catalogue, editeurs -- gardee trente jours) et les editeurs qui offrent des jeux (le nom du vendeur de chaque offre Epic vue, et les titres qu'il a offerts, 1500 editeurs au plus), et pour « Ce soir je joue a... » (depuis la 2.95.0) : pour chaque jeu de la pile, son format, sa note, sa categorie Steam Deck, s'il se joue a plusieurs (depuis la 2.98.0, lu dans les categories deja recues), ses dix etiquettes les plus fortes (depuis la 2.99.0) et sa vignette, gardes soixante jours, et l'appid trouve pour les titres hors Steam, et pour « Vos gouts » (depuis la 2.99.0, `veille:gouts`) : le profil (des numeros d'etiquettes Steam et leurs poids, jamais un titre), les dix etiquettes de chaque jeu lu -- vos jeux les plus joues, finis ou ecartes, et les offres en cours, 300 au plus, gardes soixante jours -- et le nom des etiquettes du profil, dans votre langue. Depuis la 2.106.0, `veille:deja` (les jeux que le compte d'un magasin ou vous avez dit posseder : le magasin et le titre normalise, la date et l'origine du constat, 500 au plus, quatorze mois ; ni code, ni adresse de compte ; dans la sauvegarde complete). Depuis la 2.105.0, `veille:carnet` (le journal chaine des jeux pris, 5000 lignes au plus) et `veille:gardien` (la relecture mensuelle de la bibliotheque : dates, et pour chaque jeu manquant son titre, son magasin et deux dates). Depuis la 2.104.0, `veille:bot` (la lecture du bot Telegram : decalage, heure, resultat, compteurs). Depuis la 2.99.1, la date du dernier tour d'inspection (`veille:inspection`, une heure : elle sert a reconnaitre un reveil de l'ordinateur). Le profil (sans le cache des jeux) suit la sauvegarde complete |
| Moteur | `FGC_*` (`content/gm-shim.js`, `src/core/`) | **Codes de rachat en attente**, historiques par plateforme, arret d'urgence, bascules, pays et langue, libelles de boutons appris et refuses |

Trois cles vivent dans `chrome.storage.session` et disparaissent a la
fermeture du navigateur : le verrou de cycle, les liens de notification, et la
liste des onglets pilotes.

## Ce qui peut quitter la machine

**Quatre choses, chacune coupee par defaut et par son propre interrupteur.**

Le reglage `syncCodes` (Reglages -> Sauvegarde, `watch/storage.js`) recopie
les codes en attente dans `chrome.storage.sync`, qui transite par votre compte
navigateur. Le chiffrement applique est alors celui de Chrome Sync ou de
Firefox Sync -- **pas le notre**, puisque nous n'en avons aucun.

Le reglage `syncLibrary` (meme section, depuis la 2.43.0) y recopie le
registre des jeux recuperes, reduit a quatre champs : magasin, identifiant,
titre, date (`watch/library-sync.js`). Aucun code, aucune valeur, aucun lien.
Il sert a ce qu'un autre ordinateur du meme compte ne rouvre pas ce qui est deja
pris. Le couper retire la copie du compte.

L'**alerte telephone** (Reglages -> Notifications, depuis la 2.47.0,
`watch/phone.js`) envoie a un serveur ntfy -- `ntfy.sh` par defaut, ou le
votre -- un titre et quelques lignes : une panne de l'extension, un defi de
securite en attente, le nom d'un jeu de votre liste de souhaits et le lien de
sa fiche, et depuis la 2.65.0 le recap du jeudi -- des titres de jeux et une
valeur, rien d'autre. **Jamais un code de rachat, jamais un cookie** (`credentials:
'omit'`). Sur `ntfy.sh`, qui connait le nom du sujet lit ces messages : le
bouton « Nouveau sujet » en tire un au hasard (cent bits). L'adresse et le
jeton vivent sous leur propre cle, `veille:telephone`, et non dans les
reglages -- que l'option de synchronisation des reglages recopierait dans le
compte du navigateur. Couper l'alerte retire aussi la permission de l'hote.

**Le carnet** (2.105.0, `watch/ledger.js`, `veille:carnet`) est un journal des jeux pris dont chaque
ligne porte l'empreinte SHA-256 de la precedente. Une ligne ne garde que : date, magasin, identifiant
du jeu, titre, statut, genre (pris ou constat), valeur et provenance de la valeur -- jamais un code de
rachat, une adresse, un compte ou un cookie. Il montre qu'une ligne a ete modifiee ou retiree ; il ne
prouve RIEN a un tiers (ce n'est pas un recu de magasin) et ne protege pas d'une reecriture complete
sans l'empreinte de tete notee ailleurs. L'export est un fichier local, rien ne part. **Le gardien de
bibliotheque** (`watch/library-watch.js`, `veille:gardien`) est COUPE par defaut : active, il relance
une fois par mois l'importation de la collection des magasins deja importes (Steam, GOG, Epic),
c'est-a-dire les memes requetes avec votre session que « Tout importer », vers les memes hotes ; il
ne garde que, par jeu manquant, le titre, le magasin et deux dates.

**Le bot qui repond** (2.104.0, `watch/bot.js`) lit vos messages Telegram et ne repond qu'a
la discussion PRIVEE dont le numero est celui des reglages -- l'expediteur compris.
Un groupe, un canal ou un `@nom` est refuse : n'importe quel membre y piloterait votre
recuperateur. Tout autre message est ignore sans reponse (le bot n'est pas un echo pour
des inconnus). Les gestes qu'il peut declencher sont ceux des boutons du popup : tout
recuperer, vacances, reprise, arret d'urgence -- jamais un achat, jamais un code. Une
reponse se compose de titres, de magasins, de durees et de liens https de fiches ; les
codes de rachat, les jetons et les adresses de webhook ne sont pas lus par ce module, et
ni le journal ni `veille:bot` n'ecrivent l'adresse de Telegram (elle porte le jeton). Un
message de plus de quinze minutes n'est pas execute (l'ordinateur dormait), au plus cinq
commandes par lecture et trente par heure, et le decalage de lecture est ecrit avant
d'agir : une commande est executee au plus une fois. `veille:bot` ne garde que le
decalage, l'heure et le resultat de la derniere lecture, deux compteurs et les heures des
dernieres commandes.

Depuis la 2.71.0, les memes alertes peuvent partir vers **un salon Discord**
(par l'adresse d'un webhook, `discord.com`) ou **Telegram** (par un bot a vous,
`api.telegram.org`) au lieu de ntfy. Meme contenu, memes moments, et le meme
sort pour le secret : l'adresse du webhook et le jeton du bot -- qui suffisent
a ecrire dans le salon ou au nom du bot -- vivent sous `veille:telephone`, ne
vont jamais au journal ni dans l'etat que lit le popup, et l'hote n'est
demande qu'une fois la configuration complete. Le texte part en JSON, sans
mention possible cote Discord (`allowed_mentions` vide) et sans mise en forme
interpretee cote Telegram : un titre de jeu ne peut ni appeler tout un salon
ni casser un balisage.

Depuis la 2.116.0, la **maison** (Reglages -> Notifications, `watch/homeassistant.js`,
`docs/home-assistant.md`) peut prevenir un **Home Assistant** a vous, EN PLUS du
telephone -- les deux ne s'excluent pas. Un seul sens : un POST en JSON vers
l'adresse d'un webhook, sans jeton, sans serveur a nous ; l'extension ne recoit
rien de la maison. Il part, a chaque nouvelle offre, a chaque jeu pris et quand
l'etat « jeux a prendre » change (au plus toutes les six heures s'il ne change
pas) : les titres, le magasin, le lien de la fiche, la jaquette, la fin et la
valeur -- ce que montre n'importe quelle page de magasin. **Jamais un code de
rachat, jamais un identifiant de compte, jamais un cookie** (`credentials:
'omit'`, aucune redirection suivie). L'adresse du webhook EST le secret : elle
vit sous `veille:maison`, n'est jamais synchronisee, n'entre dans aucune
sauvegarde ni aucun export, et n'est jamais ecrite au journal ni dans l'etat que
lit le popup. **Le clair n'est accepte que sur le reseau local** : une adresse
`http://` est refusee si son hote n'est pas une adresse privee, `localhost`, un
nom en `.local`/`.lan`/`.home.arpa` ou un nom sans point ; hors du reseau local,
https est exige. Coupee par defaut. Un test (`test/homeassistant.test.mjs`)
verifie l'adresse, ce qui part, et que rien de tout cela ne sort dans une
sauvegarde.

Le **rappel des codes** (2.73.0) previent sept jours avant la date limite
d'un code en attente, puis le dernier jour -- a l'ecran, et au telephone si
l'alerte est active. Il nomme le jeu, le magasin et la date ; **jamais le
code**, qui reste dans l'onglet Codes. Un test le verifie sur ce qui part
vraiment.

**La hotte** (2.119.0) range a part les codes qu'on ne compte pas echanger, pour les
offrir. Un code est un porteur : celui qui le lit s'en sert. La hotte vit dans la
cle locale `veille:hotte`, qui n'est dans **aucune** liste de sauvegarde (complete,
automatique, `chrome.storage.sync`), ni dans le relais, ni dans une alerte, ni dans
le webhook Home Assistant. Le QR code ne se dessine qu'a l'ecran, sur demande, et
n'est jamais enregistre. Un test (`test/hotte.test.mjs`) verifie que la cle n'est
dans aucune liste de sauvegarde et qu'aucun module d'alerte ne la nomme. Un code
range sort de la liste a echanger : le moteur ne l'echange donc plus lui-meme.

Le **bouclier anti-arnaque** (2.122.0) previent quand une page se fait passer pour Epic, Steam ou GOG.
Deux formes. Le bouton « Cette page » du popup lit l'onglet actif sur un clic (`activeTab`) : AUCUNE
permission de plus. La case « Bouclier anti-arnaque » (coupee par defaut) demande l'acces facultatif a
tous les sites -- `https://*/*` et `http://*/*`, DEJA declares au manifeste comme facultatifs, retires en
decochant -- et y enregistre `content/shield.js`, absent du manifeste. Ce script ne LIT que le titre, la
presence d'un champ de mot de passe et les trois premiers milliers de signes du texte ; il ne pose la
question au service worker que si la page a de quoi l'inquieter, et le worker lit l'adresse dans l'onglet
expediteur, jamais dans le message. Le jugement (`watch/shield.js`) se fait sur la machine : **aucune
requete, aucun cookie, rien n'est garde ni envoye**. Le script n'a ni reseau, ni stockage, ni clic (un test
le verifie). Conservateur par construction : les sites officiels ne declenchent jamais rien, et un nom qui
contient « steam » (steamdb.info, steamgifts.com...) n'est pas une imitation.

Les **prix des souhaits** (2.124.0, `watch/prices.js`) sont coupes par defaut. Cochee, la case envoie le titre (ou l'identifiant
Steam) de vos souhaits a IsThereAnyDeal -- si vous avez colle une cle -- ou a CheapShark ; elle n'ajoute AUCUNE permission (les
deux services repondent avec les en-tetes CORS et sont appeles par le service worker, sans cookie). La cle se garde dans
`chrome.storage.local`, jamais dans `sync`, et nulle part ailleurs : les listes de sauvegarde ne la connaissent pas, aucun
module d'alerte, de relais ou de rapport ne la nomme, et la popup ne la reaffiche pas (le champ est masque et vide apres
l'enregistrement). Les prix d'IsThereAnyDeal sont montres tels que le service les rend, avec son nom ; ils ne sont pas retouches.

**Dans l'appli (1.48.0)**, la meme cle IsThereAnyDeal se saisit dans Reglages -> Veille. Elle est chiffree par le Keystore d'Android
(`data/ItadKey.kt`, comme le jeton de mise a jour), n'est ni dans l'etat de l'appli, ni dans l'export, ni dans une sauvegarde
(`allowBackup=false`), ni dans un rapport, et n'est jamais reaffichee ; elle ne part que vers `api.isthereanydeal.com`. Sans cle,
l'appli lit CheapShark, comme avant. Un test garde la cle hors des fiches serialisees (`ItadWishTest.kt`).

Le **relais avec le telephone** (2.87.0, `watch/relay.js`) fait se parler
l'extension et l'appli Android, par ntfy -- `ntfy.sh` par defaut. Il part :
un verrou avant chaque reclamation, « obtenu » apres chaque succes, un signe
de vie par heure avec les quinze derniers jeux obtenus -- magasin,
identifiant, titre, date, valeur, lien de la fiche. **Tout est chiffre de bout
en bout** (AES-256-GCM, cle et sujet tires d'un secret de 32 octets partage
par QR code, sujet en donnee associee) : ntfy voit un nom de sujet tire au
hasard, l'heure et la taille des messages, les adresses IP, jamais leur
contenu. **Jamais un cookie, un code de rachat ni un identifiant de compte.**
Le secret vit sous `veille:relais`, jamais synchronise, **jamais dans une
sauvegarde** (un test le verifie) ; sur le telephone, il est chiffre par une
cle du Keystore Android. Les messages recus sont relus champ par champ ; un
message de plus de sept jours, ou venant de soi-meme, est ignore ; un verrou ne
dure pas plus de dix minutes. Le protocole est ecrit dans
`docs/specs/2026-09-26-relais-design.md`.

La **synchro entre ordinateurs** (2.153.0, `watch/pc-sync.js`), coupee par defaut, passe par ce meme relais et cette meme cle.
Quand vous l'activez, il part en plus : les jeux du registre, l'issue des offres, les souhaits, les etats du backlog, et les
reglages d'une **liste blanche** (`FIELDS`). Un instantane reste **84 heures** chez ntfy, chiffre, contre 12 pour un message
ordinaire. **Jamais un code de rachat** : une entree qui en porte un part sous son titre, et toute ligne qui contient un code connu
est retiree avant l'envoi (un test le verifie). Jamais non plus les notes, l'alerte du telephone, ni les interrupteurs qui font
agir l'extension (recuperation autonome, ajout Steam, jeux mobiles) : un autre appareil ne peut pas les allumer. A la reception,
chaque champ est valide un par un, les dates futures sont refusees et la decompression est bornee. **Qui a le code lit et ecrit
ces donnees** : il se garde comme un mot de passe. « Arreter la synchronisation » coupe ce PC ; pour ecarter un appareil perdu,
arretez partout, puis reliez avec un nouveau code.

Le **dossier partage** (`watch/sync-folder.js`) n'ajoute aucune permission au manifeste : le navigateur vous fait choisir UN
dossier, et l'extension ne voit que lui. Elle y ecrit un fichier chiffre, et ne lit que les `fgc-synchro-*.txt`.

Rien d'autre ne part tout seul.

**L'agenda (2.46.0) est un fichier que vous telechargez**, pas un envoi : le
bouton « Agenda (.ics) » ecrit sur votre disque les fins d'offres, les offres
annoncees et le dernier jour des codes a echanger. Importe dans un agenda
synchronise, ce qu'il contient part avec -- titres, magasins, dates, liens.
**Jamais un code de rachat** : ni dans le texte, ni dans l'identifiant de
l'evenement, qui n'en porte qu'une empreinte de 32 bits (`watch/calendar.js`).

## Ce qui part sur le reseau, et vers qui

### Sans vos cookies (`credentials: 'omit'`)

| Destination | Ce qu'elle apprend de vous |
|---|---|
| API publique Epic (`store-site-backend-static.ak.epicgames.com`) | Votre pays et votre langue, choisis dans le popup |
| API de decouverte mobile d'Epic (`egs-platform-service.store.epicgames.com`) | **Seulement si vous suivez « Epic Games (mobile) »** (2.57.0). Votre pays et votre langue, et la plateforme demandee (Android, iOS) -- pas la votre : l'extension demande les deux. Au plus une fois toutes les trois heures |
| `www.fab.com` (page « Limited-Time Free ») | **Seulement si vous suivez « Fab (Epic) »** (2.108.0). Rien : une lecture anonyme, sans cookie (`credentials: 'omit'`). L'acces au site est une permission optionnelle, demandee quand vous cochez la case et retiree quand vous la decochez -- il n'est pas dans les hotes du manifeste |
| `www.gog.com` (catalogue filtre) | Rien. Anonyme **deliberement** : connecte, GOG masque ce que le compte possede deja, et la veille croirait l'offre terminee |
| `www.gamerpower.com` | Rien |
| `store.steampowered.com` (recherche, et depuis la 2.75.0 la page d'accueil, au plus toutes les six heures, pour les week-ends gratuits ; depuis la 2.78.0 la note des jeux offerts : le TITRE du jeu pour le trouver, puis son identifiant pour lire ses evaluations -- huit jeux au plus par passage, chacun une fois par semaine, coupable dans Reglages -> Magasins -- et, depuis la 2.82.0, le titre de la fiche Epic ou GOG que vous ouvrez, pour en montrer la note dans le panneau ; depuis la 2.81.0 la jaquette des jeux de « Deja recupere » que ni le catalogue ni le registre ne connaissent : le TITRE de chaque jeu affiche, une fois pour toutes ; depuis la 2.92.0 les DLC gratuits de vos jeux : `api/dlcforapp` pour huit de vos jeux Steam par passage, chacun une fois par mois, puis `api/appdetails` pour huit DLC au plus -- coupable dans Reglages -> Magasins ; depuis la 2.94.0 les chances de vos souhaits : le TITRE de huit souhaits au plus par heure pour trouver leur fiche, puis leur `api/appdetails`, chacun une fois par mois ; depuis la 2.95.0, pour « Ce soir je joue a... », le TITRE de huit jeux hors Steam de votre pile par heure au plus, pour trouver leur fiche ; depuis la 2.103.0, pour « Piege ou bonne affaire ? », `api/appdetails?cc=US` des offres en cours : un identifiant de jeu, huit au plus par passage, chacun une fois par mois -- coupable avec les notes Steam), `api.steampowered.com` (confirmation ; depuis la 2.95.0 aussi les etiquettes, la note et la categorie Steam Deck des jeux de votre pile, cent identifiants par heure au plus, chacun tous les deux mois -- coupable dans Reglages -> Magasins ; depuis la 2.99.0, pour « Vos gouts », les etiquettes des jeux que vous aimez ou ecartez et des offres en cours : des NUMEROS de jeux seulement, cent au plus par passage, au plus toutes les six heures, puis le nom des etiquettes (`IStoreService/GetTagList`), au plus tous les deux mois -- coupable dans Reglages -> Magasins) | Les identifiants des jeux candidats, votre pays, votre langue. Sans cookie. La liste de ce que vous possedez (`dynamicstore/userdata`), elle, part avec votre session Steam, comme pour l'import de Ma collection, au plus toutes les six heures. **Depuis la 2.27.0, pour tout le monde** : la detection Steam ne depend plus de l'option de reclamation. Voir la note ci-dessous |
| `api.frankfurter.dev` | Votre devise, une fois par 24 h. Le seul hote, avec le suivant, qui ne soit pas une boutique de jeux |
| `raw.githubusercontent.com` | **Seulement pour une extension chargee depuis un dossier** (2.142.0), jamais une version du Web Store : le `manifest.json` publie de ce depot (et, quand une version plus recente existe et que le popup s'ouvre, `lib/news.json` : ce qu'elle change, depuis la 2.162.0 ; une fois en place, `fgcNouveautes` garde son numero jusqu'a ce que vous fermiez le bandeau), deux fois par jour au plus (quatre si vous ouvrez le popup), pour vous dire qu'une version plus recente existe. Rien de vous, sinon votre adresse IP ; ni cookie, ni version installee. C'est l'hote ou votre dossier fait deja son `git pull` |
| `api.isthereanydeal.com` | **Seulement si vous activez « Prix des souhaits » ET collez votre cle** (2.124.0). Votre cle (dans l'adresse, comme l'exige le service), le TITRE ou l'identifiant Steam de chaque souhait (six au plus par passage, chacun relu au plus toutes les six heures), et votre pays. Rien d'autre : pas de cookie, jamais un code ni un compte. La cle n'est dans aucune sauvegarde, aucun message au telephone, aucune alerte, aucun rapport (un test le verifie). Une cle refusee ou un service injoignable fait passer a la ligne suivante |
| `api.cheapshark.com` | **Seulement si vous activez « Prix des souhaits »** (2.124.0), et sans cle : le TITRE ou l'identifiant Steam de chaque souhait, six au plus par passage. Pas de cookie, pas de compte |
| Votre Home Assistant (`http://hote-local:8123/api/webhook/...`, ou https) | **Seulement si vous activez la maison** (2.116.0), vers l'adresse que vous avez saisie, et elle seule. Les titres, magasins, liens, jaquettes, fins et valeurs des jeux a prendre, votre adresse IP locale. Rien d'autre : jamais un code, un compte ou un cookie. L'adresse est le secret, et elle ne va jamais au journal. Le clair (http) n'est accepte que sur le reseau local |
| Votre serveur ntfy (`ntfy.sh` par defaut), ou `discord.com`, ou `api.telegram.org` | **Seulement si vous activez l'alerte, vers le service choisi.** Le texte de l'alerte, votre adresse IP, et le jeton ou l'adresse secrete du service. Rien d'autre. **Depuis la 2.104.0, si vous activez AUSSI « Le bot repond a mes messages » (Telegram seulement, coupe par defaut) :** une lecture `getUpdates` par minute, et les reponses `sendMessage`, vers le meme hote, avec le meme jeton, sans cookie |

**Regarder Steam et y cliquer sont deux choses, depuis la 2.27.0.** La source
Steam etait jusque-la liee a l'option de reclamation : qui refusait le clic --
le cas par defaut, volontairement -- ne voyait de Steam que ce que l'agregateur
en dit. Elle est desormais interrogee pour tout le monde, mais uniquement par
sa **recherche publique, sans cookie**. Lire ce que le compte possede en
demande, et cela reste conditionne a l'option de reclamation, qui en a besoin
pour ne pas reclamer deux fois. Le reglage qui commande cette lecture est
transmis a chaque cycle (`withOwned`, `watch/cycle.js`) et se compare a `true`,
jamais a la veracite.

Une exception a connaitre : pendant un **import de collection Steam**, les
identifiants de **tous** vos jeux -- et, depuis la 2.46.0, ceux de votre liste
de souhaits -- partent par lots de 50 vers `api.steampowered.com` pour en
recuperer les noms. Sans cookie, et seulement sur un clic de votre part. La
liste de souhaits elle-meme n'ajoute aucune requete avec cookie : elle voyage
dans la reponse de `dynamicstore/userdata` que l'import lisait deja. Celle de
GOG (2.66.0) en ajoute une, au meme moment et au meme hote que la
bibliotheque GOG : `www.gog.com/account/wishlist/search`, avec vos cookies,
page apres page. Elle ne part qu'avec l'import GOG.

### Avec vos cookies (`credentials: 'include'`)

Uniquement vers **le magasin concerne lui-meme**, jamais vers un tiers :
`store.steampowered.com` (ce que vous possedez), `www.gog.com` et
`accounts.epicgames.com` (import de collection, sur clic). Toutes sont des
`GET`, sans corps, avec `Accept: application/json` pour seul en-tete.

La **sonde de session** (2.25.0) emprunte les memes adresses, en demandant le
moins possible : une seule page, jamais la pagination. Elle part sur un geste
(bouton « Verifier les sessions ») **et**, depuis la 2.99.6, **toute seule**
(reglage « Verifier les connexions automatiquement », actif par defaut et
coupable) : au plus toutes les quatre heures, pour les magasins suivis. Seul le
verdict « connecte / deconnecte » est garde -- jamais la liste des jeux lue
pour le poser. L'importation de collection, elle, reste sur un geste :
l'extension ne lit jamais votre bibliotheque de sa propre initiative.

Pour Steam et Epic, quand la lecture rapide ne dit pas « connecte », la page du
compte (`store.steampowered.com/account/`, `epicgames.com/account/personal`)
se charge un instant dans une fenetre reduite, avec votre session, comme si
vous la visitiez. C'est ce chargement qui renouvelle les jetons de ces
magasins ; sans lui la sonde concluait « deconnecte » a un compte connecte.
Rien n'y est clique, aucun script n'y est injecte : seuls l'adresse d'arrivee
et le titre de l'onglet sont lus. Une page qui ne dit rien (defi anti-robot,
page inattendue) laisse « inconnu », jamais « deconnecte ». L'arret d'urgence
et le mode vacances coupent la verification automatique.

**Le navigateur adaptatif** (2.100.0, GOG) ne fait que ce que la
reclamation faisait deja -- cliquer, avec votre session, sur la page du magasin
concerne -- mais choisit le controle par son sens. Il ne choisit jamais un
controle qui parle d'argent, de panier, de paiement, de connexion ou de cookies,
ni un prix non nul ; il ne suit un lien que s'il reste sur le meme site, dans le
meme onglet ; son ordre en cours (magasin, etape, titre) vit dans le
`sessionStorage` de l'onglet, jamais ailleurs. Sa memoire (`FGC_nav_GOG`) ne
contient que des libelles de boutons et des compteurs.

Depuis la 2.101.0, Epic et Luna s'en servent aussi, avec les memes interdits
(argent, panier, abonnement, essai gratuit, `Luna+`, caisse, connexion). Chez
Epic, le module de l'iframe de paiement ne lit PAS ce vocabulaire : ses listes de
confirmation restent figees. **Apprendre de votre geste** n'ecoute que vos clics
de confiance sur les pages de GOG, Epic et Luna, garde les clics 90 secondes dans
le `sessionStorage` de l'onglet, et ne range un libelle dans la memoire que si la
page dit ensuite que le jeu est a vous alors qu'il ne l'etait pas avant votre
clic ; rien ne quitte l'appareil. **Montrez-moi le bouton** (2.102.0) : quand le
moteur ne reconnait aucun bouton, l'onglet remonte avec un bandeau et attend UN
clic de votre part ; la demande n'a lieu qu'une fois toutes les six heures par
magasin, l'apprentissage ne retient jamais un libelle d'argent, de panier,
d'installation ou de connexion, ni un clic fait sur une page de paiement, et la
forme retenue (marque de test, classes lisibles, forme de l'adresse) n'ajoute que
du sens : elle ne passe devant aucun interdit. Le bandeau est pose dans une racine
fantome fermee et ne porte qu'un texte du worker. **Depuis la 2.106.0**, la demande
n'a lieu qu'une fois par offre, et seulement s'il y a un controle a montrer ; le
bandeau offre deux reponses, « C'est deja a moi » et « Plus offert », envoyees au
worker (`fgc-reponse`) par un clic de CONFIANCE seulement -- un evenement fabrique par
la page est ignore --, et le worker n'agit que sur un onglet qu'il a lui-meme laisse
ouvert pour un humain, en lisant l'onglet dans `sender.tab` et jamais dans le message.
**Avant d'ouvrir un onglet GOG**, le worker lit une page de la bibliotheque du compte
(`account/getFilteredProducts?...&search=<titre>`, avec votre session, comme « Tout
importer ») : une lecture, rien de modifie, le titre envoye est celui de l'offre,
nettoye et borne a quatre-vingts caracteres, et une reponse illisible ne bloque rien. **Depuis la 2.107.0**, avant d'ouvrir un onglet Epic, le worker lit au plus trois pages de l'historique des commandes du compte (`accounts.epicgames.com/account/v2/payment/ajaxGetOrderHistory`, avec votre session, comme « Tout importer »), une fois par cycle : une lecture, rien de modifie, rien d'envoye ailleurs que chez Epic, et une reponse illisible ne bloque rien. **Les adresses localisees**
(`watch/localize.js`) ne changent que la langue ou le domaine d'une adresse deja
choisie -- jamais l'endroit ou l'on va : Steam, le http et les autres hotes sont
rendus tels quels, et un domaine Luna n'est suivi que s'il est dans la liste
connue.

**Tester la recuperation** (2.64.0) ouvre, sur un geste lui aussi, la page
d'un jeu offert dans chaque magasin reclame, avec votre session -- comme vous
le feriez en la visitant. Le moteur recoit l'ordre `fgc-inspecte`, jamais
`fgc-reclame`, et ce bloc du moteur ne contient aucun clic, ce qu'un test
verifie ; Steam rejoue son etape en `dryRun`. L'arret d'urgence l'empeche de
partir. La fenetre reduite est refermee apres chaque magasin.

### Fuite passive a connaitre

Le popup affiche les vignettes des offres depuis les CDN d'Epic, GOG, Steam et
GamerPower. A chaque ouverture, ces CDN recoivent votre adresse IP et savent
quels jeux vous sont presentes. Ce n'est pas une requete de l'extension, c'est
un `<img>` -- mais l'effet est le meme, et il vaut d'etre dit.

Depuis la 2.63.0, une notification d'offre montre la jaquette du jeu : le
service worker la telecharge au moment d'annoncer l'offre (Chrome n'accepte
pas d'image distante dans une notification). C'est la meme image, sur le meme
CDN, que le popup affiche : sans cookies, sans referent, en https seulement,
4 Mo au plus, abandonnee apres 5 secondes. Le CDN apprend donc aussi quand
une offre vous a ete annoncee.

### Ce que la page d'un magasin peut voir

Sur une page de magasin, le bouton de l'extension (`content/launcher.js`)
affiche ce qu'elle sait du jeu -- dont ce que vous possedez sur les AUTRES
magasins -- et ou en est le moteur. Jusqu'a la 2.47.0 le bandeau des fiches
vivait dans le DOM ordinaire de la page : les scripts du magasin, et les
outils d'enregistrement de session qu'il embarque, pouvaient le lire. Depuis
la 2.48.0 il vit dans une racine d'ombre **fermee** : la page voit qu'un
element existe, pas ce qu'il dit. Depuis la 2.51.0 l'etat du moteur et ses
boutons y vivent aussi ; avant, ils s'ecrivaient dans la page avec une
feuille de style injectee. Le moteur ne laisse plus rien dans le DOM de la
page.

Depuis la 2.62.0, le panneau montre aussi ce qui est gratuit en ce moment,
avec les vignettes des offres. Ces images sont chargees PAR LA PAGE du
magasin : son texte reste illisible pour elle, mais elle peut voir, dans ses
propres mesures de chargement, quelles images ont ete demandees -- donc quels
jeux gratuits la liste affiche. Ce sont les offres publiques du moment, les
memes pour tout le monde, pas votre bibliotheque. Les images partent sans
referent (`no-referrer`) : le CDN d'un magasin n'apprend pas quelle page vous
lisiez. Et une adresse qui n'est pas https n'est ni affichee, ni suivie.

Depuis la 2.67.0, le bouton est la sur TOUTES les pages des magasins couverts
-- Steam, Epic, GOG, Luna --, meme quand il n'a rien a dire de la page ;
jusque-la, il n'apparaissait que la ou le moteur tournait ou sur une fiche
connue de l'extension. Consequence a connaitre : chacun de ces magasins peut
constater, sur n'importe laquelle de ses pages, qu'un element etranger est
pose dans son document, donc qu'une extension de ce genre est installee. Il
n'en lit toujours pas le contenu, et aucune permission n'a ete ajoutee :
`store.steampowered.com` etait deja un hote autorise.

## Ce que l'extension ne fait pas

- **Aucune telemetrie.** Pas d'identifiant d'installation, pas de rapport
  d'erreur distant, pas de ping de demarrage. Les erreurs vont dans le journal
  local (`pages/journal.html`) et nulle part ailleurs.
- **Aucun serveur.** C'est un non-objectif ecrit du design : « mettre en commun
  des donnees entre utilisateurs, ou dependre d'un serveur propre ».
- **Aucun mot de passe, aucun jeton d'authentification, aucun cookie stocke.**
  L'extension n'a meme pas la permission `cookies` : elle ne peut pas en lire
  un. Les sessions sont utilisees de facon ambiante par le navigateur.
- **Aucune ressource distante dans ses pages.** Pas de police, pas de script,
  pas de feuille de style tierce.
- **Aucune mise a jour venue d'ailleurs que de votre dossier.** Installee depuis
  un dossier, l'extension se recharge quand une version plus recente y arrive
  (2.53.0) : elle relit son propre `manifest.json` sur le disque, rien d'autre,
  et ne telecharge rien. C'est `tools/maj-auto.ps1`, s'il est installe, qui
  fait le `git pull` -- avec votre git, depuis le depot que vous avez clone, et
  jamais en ecrasant un fichier modifie a la main.
- **Les declencheurs de mise a jour ne transportent aucune commande** (2.54.0).
  Le bouton du popup envoie `{ cmd: 'maj' }` au relais local, qui refuse tout
  autre message et n'accepte que l'identifiant de cette extension ; la
  sonnette ntfy ne transporte que le numero du commit, que l'ecouteur ne lit
  meme pas. Qui connaitrait le sujet ntfy pourrait tout au plus provoquer un
  `git pull` de plus -- une fois par minute au maximum -- depuis VOTRE depot.
  Le sujet est un nom au hasard de 20 caracteres, garde dans
  `%LOCALAPPDATA%\FreeGamesAutoClaimer\sujet.txt` et dans le secret GitHub
  `MAJ_NTFY`. Tout est pose sous `HKCU` : aucun droit d'administrateur.

## Votre donnee la plus sensible : les codes de rachat

Un code de rachat est un **porteur** : qui l'a, l'utilise. Ils vivent dans
`FGC_pending_codes`, en clair, et ils sont aussi :

- copies dans le **presse-papiers systeme** a la capture, donc lisibles par
  toute application du poste ;
- inclus **en clair dans l'export JSON**, qui atterrit dans votre dossier de
  telechargements.

Depuis la 2.74.0, ce meme fichier est une **sauvegarde complete** : registre
des jeux recuperes, historiques du moteur, issues, listes de souhaits,
collection importee, libelles appris, preferences, et depuis la 2.95.0 l'etat
de chaque jeu de Ma collection (a essayer, en cours, fini, abandonne, pas pour
moi) et sa note. Il se garde donc comme un
carnet de codes. Il n'emporte PAS l'alerte du telephone -- adresse ntfy,
webhook Discord, jeton Telegram -- ni l'adresse de la maison (webhook Home
Assistant), qui suffisent a ecrire a votre place. A la
restauration, le fichier est traite comme une entree non fiable : le service
worker relit chaque cle avec sa forme, fusionne sans rien ecraser, refait
passer chaque libelle appris par la garde des montants, et ne rallume jamais
la recuperation Steam.

La **sauvegarde automatique** (2.77.0, coupee par defaut) depose ce meme bloc
chaque semaine dans `Telechargements/free-games-claimer/` et garde les quatre
derniers fichiers : quatre carnets de codes au lieu d'un, sur le disque, en
clair. C'est le prix d'une sauvegarde qu'on n'oublie pas de faire ; le
telephone n'y est pas non plus.

Depuis la 2.24.0 ils ne sont plus recopies dans `FGC_history_*`, un historique
que rien ne purge et que l'export emporte : l'historique garde le fait, plus
le secret.

**Ils ne sont volontairement pas chiffres.** Le raisonnement : qui a acces a
votre profil navigateur a deja vos cookies de session Steam, GOG et Epic --
donc deja vos comptes. Chiffrer les codes seuls deplacerait la serrure sans
changer la porte, au prix d'une phrase secrete a saisir. **Le vrai levier est
le chiffrement de disque de votre systeme** (BitLocker, FileVault, LUKS).

**Ils ne sont pas non plus purges automatiquement.** Un code supprime a tort
est un jeu perdu, et l'onglet Codes affiche deja les jours restants : c'est
vous qui decidez.

## Les permissions, et pourquoi

| Permission | Pourquoi |
|---|---|
| `storage` | Tout ce qui precede |
| `notifications` | Annoncer une offre, un defi de securite |
| `clipboardWrite` | Copier un code. **C'est aussi par la qu'un code arrive dans le presse-papiers systeme** |
| `scripting` | Le clic Steam, l'etape de recuperation dans la page du magasin. Bornee aux hotes ci-dessous |
| `activeTab` | Le scanner de page (2.91.0) : « Cette page » dans le popup lit l'onglet ouvert -- ses liens, ses titres, son texte -- UNE fois, sur ce clic, pour dire quels jeux il cite et ce que vous en avez. Aucun acces permanent a aucun site, aucune installation de script ; Chrome ne l'annonce pas. Rien de ce qui est lu ne quitte la machine ni n'est garde |
| `alarms` | Se reveiller pour verifier |
| `contextMenus` | Le clic droit « Me prevenir quand ce jeu sera gratuit » (2.79.0), sur les seules fiches Steam, Epic et GOG et les liens qui y menent. N'ouvre l'acces a rien -- Chrome ne l'annonce meme pas. Sur une fiche, le titre est lu par `scripting` sur un hote deja autorise ; sur un lien, rien n'est lu dans la page qui le porte : le nom vient de l'adresse |
| `steamcommunity.com` (hote) | **Optionnel** (`optional_host_permissions`). Lire VOTRE temps de jeu Steam, sur un clic, par l adresse /my/ qui se resout cote serveur -- aucun identifiant de profil n est demande ni stocke. Demande au moment du geste, retirable ensuite. De la 2.39.0 a la 2.46.0 il n etait declare nulle part, et Chrome refusait la demande : le temps de jeu ne s est jamais lu |
| `https://*/*` (hote) | **Optionnel, jamais accorde a l installation.** Seulement pour l alerte telephone : l extension demande l hote du service choisi, et lui seul -- VOTRE serveur ntfy (`https://ntfy.sh/*` par defaut), `https://discord.com/*` ou `https://api.telegram.org/*` --, au moment ou vous activez l alerte. Le joker existe parce que le serveur est le votre ; il ne donne rien que vous n ayez accorde hote par hote Depuis la 2.122.0, elle sert AUSSI, et seulement si la case « Bouclier anti-arnaque » est cochee, a lire le titre et la presence d'un champ de mot de passe des pages ouvertes (voir plus bas). |
| `http://*/*` (hote) | **Optionnel, jamais accorde a l installation** (2.116.0). Seulement pour la maison : un Home Assistant tourne le plus souvent en http sur le reseau local, souvent par une adresse IP, et un motif de manifeste ne sait pas dire « les adresses privees ». L extension demande l hote saisi, et lui seul (`http://192.168.1.20/*`), et le retire quand vous coupez la maison. **Le code refuse toute adresse http dont l hote n est pas local**, et le telephone (ntfy, Discord, Telegram) reste en https seulement : un test le verifie. Avant la 2.116.0 le manifeste ne couvrait aucun hote en clair ; la garantie est passee du manifeste au code Meme usage pour le bouclier (2.122.0), qui doit aussi voir les pages en http. |
| `nativeMessaging` | **Optionnelle, coupee par defaut, Chrome seulement.** Ouvrir un canal vers un programme LOCAL que vous avez installe vous-meme, pour lui deposer un instantane de votre ludotheque ; et, depuis la 2.54.0, pour demander au relais de mise a jour (`tools/maj-auto.ps1`) de faire le `git pull` du dossier. Rien n ecoute sur un port, rien ne quitte la machine, et **les codes de rachat n y sont pas**. Voir host/README.md |
| `downloads` | **Optionnelle, coupee par defaut, Chrome seulement** (2.77.0). Deposer la sauvegarde de la semaine dans Telechargements et effacer la plus ancienne des cinq. Chrome l annonce comme « Gerer vos telechargements » : elle permettrait aussi de LIRE la liste de vos telechargements. L extension n y cherche que ses propres fichiers, par le numero que Chrome lui a rendu en les creant (`watch/auto-backup.js`), et n efface que ceux-la. Demandee sur un geste, retiree du meme geste -- et c est elle, pas un reglage, qui allume la sauvegarde automatique |
| `background` | **Optionnelle, coupee par defaut, Chrome seulement.** Garder la veille active apres la fermeture de la derniere fenetre. Demandee sur un geste, retirable du meme geste. Absente du manifeste Firefox, qui ne l implemente pas |

La cle `omnibox` du manifeste (2.85.0) n'est pas une permission : elle
reserve le mot-cle « fg » dans la barre d'adresse. L'extension ne voit ce qui
y est tape qu'APRES « fg » et un espace, et n'en fait rien d'autre que
chercher dans son propre stockage.

**Ce qui est absent, et c'est le point** : pas de `tabs`, pas de `cookies`,
pas de `webRequest`, pas de `identity`, pas de `history`, pas de
`<all_urls>`. L'extension ne peut pas lire l'URL de vos onglets. `downloads`
n'est plus dans cette liste depuis la 2.77.0, mais seulement en optionnelle :
tant que vous n'activez pas la sauvegarde automatique, l'extension ne voit
pas vos telechargements.

Les 26 `host_permissions` couvrent Epic, GOG, les 15 domaines Luna, GamerPower,
Steam et l'API de taux de change. Deux sont plus larges que le strict besoin,
et c'est assume : `https://*.epicgames.com/*` (le joker couvre `store.`, `www.`
et `accounts.`, requis par l'import de commandes) et
`https://gaming.amazon.com/*` (sans restriction de chemin, contrairement aux
entrees Luna bornees a `/claims/*`).

## Ce qui protege le code lui-meme

Deux audits complets, le 2026-09-19. Ils n'ont trouve **aucun chemin
exploitable**, et les raisons valent d'etre ecrites pour qu'on ne les casse
pas :

- **Zero `innerHTML`** dans les ~200 Ko de script de contenu genere, les 34
  modules de `src/core`, les modules `watch/` et les cinq pages. Une seule
  ecriture dans tout le depot, et c'est `= ''`. Tout le DOM se construit par
  noeuds et `textContent`.
- **CSP MV3 par defaut intacte** (`script-src 'self'`) : aucun `eval`, aucun
  `new Function`, aucun script en ligne, aucun script distant.
- **Pas d'`externally_connectable`, pas de `web_accessible_resources`** :
  aucune page web ne peut parler a l'extension, ni detecter sa presence.
- **Script de contenu en monde isole** : les passerelles `GM_*` sont hors de
  portee du JavaScript des pages.
- **`DOMParser` inerte** pour tout le HTML distant, sans cookies : les scripts
  d'une page lue ne s'executent jamais.
- **Liste blanche de schemas** (`webUrl`, `watch/offer.js`) plutot que liste
  noire : une URL d'origine distante n'atteint un onglet ou un `href` que si
  elle est en `http(s)`.
- **Aucune police chargee depuis le web** : Space Mono et Archivo Black
  (licence OFL) sont dans le paquet, sous `pages/fonts/`. Ouvrir le popup ne
  previent aucun serveur de polices.

La 2.24.0 a ferme quatre faiblesses de defense en profondeur -- aucune
joignable depuis le web, toutes reelles : le relais reseau du service worker
etait un proxy ouvert, l'ouverture d'onglet ne verifiait aucun schema, les
seize commandes du worker ne regardaient pas qui les demandait, et les URL de
collection echappaient au filtre. Voir `watch/messaging.js` et
`test/messaging.test.mjs`.

## L'appli Android (`android/`)

L'appli suit les memes regles, avec une difference de taille : sur le
telephone, c'est **l'appli** qui garde les sessions des magasins.

- **Les sessions** (cookies d'Epic, GOG, Amazon, Steam) vivent dans le
  stockage de la WebView de l'appli, sur le telephone, apres une connexion
  faite A LA MAIN dans une page de l'appli. Elles ne servent qu'a recuperer, et
  a deux lectures de compte : `dynamicstore/userdata` chez Steam (ce qui est
  possede) et `userData.json` chez GOG (connecte ou non). Aucune source de
  decouverte ne les envoie. « Se deconnecter de tous les magasins » les efface.
- **Aucune sauvegarde du telephone ne les emporte** : `allowBackup` est a
  false et les regles d'extraction excluent tout (`AndroidManifest.xml`,
  `res/xml/data_extraction_rules.xml`).
- **Le moteur n'est injecte que sur les magasins** qu'il connait -- les memes
  origines que les scripts de contenu du manifeste --, et seulement dans la
  page de recuperation, jamais dans les pages de connexion. Il ne peut
  demander au reseau que des API publiques de magasins (`fetchFor`,
  `claim/ClaimSession.kt`).
- **L'export pour l'extension** contient le registre des jeux recuperes, les
  souhaits, le pays et l'historique du moteur. Jamais un cookie, jamais un
  code de rachat : les codes restent dans l'extension.
- **L'agenda** (1.23.0, `data/CalendarReader.kt`) n'est lu que si tu touches la puce « Agenda » de
  « Ce soir je joue a... » et acceptes la permission `READ_CALENDAR`, qui est donc optionnelle. La
  requete ne demande que le debut, la fin, « toute la journee », la disponibilite et ta reponse :
  jamais un titre, un lieu, une description ni un participant. Seul le creneau libre calcule (deux
  heures et un nombre de minutes) est enregistre ; rien n'est envoye. Le temps que les joueurs passent
  sur un jeu vient de cent avis Steam recents (`appreviews`, sans cookie, `language=all`), quatre jeux
  au plus par passage.
- **La mise a jour depuis l'appli** (1.20.0, `data/AppUpdate.kt`) ne parle qu'a
  GitHub : `api.github.com` pour lister les publications `app-v*`, puis le
  telechargement de l'APK, dont la redirection n'est suivie que vers
  `github.com` ou `githubusercontent.com`, en https, **sans le jeton**. Le
  fichier est verifie (taille, SHA-256 publie avec la version, nom de paquet,
  version, certificat de signature identique a celui de l'appli installee) avant
  d'etre passe a Android, qui reverifie la signature a l'installation. Rien ne
  s'installe sans que le systeme l'ait autorise : la veille previent (une notification par
  version, rappelee tous les trois jours), l'installation part d'un geste (bandeau en haut de l'appli, reglages) ou -- depuis la
  1.25.0, reglage *Mise a jour automatique*, coupable -- de la veille de fond elle-meme, une
  fois par jour, apres les recuperations, et seulement si Android a deja autorise l'appli a
  installer des applis (un geste, une fois). Les verifications sont les memes. Le **jeton
  GitHub** (facultatif, depot prive) est un jeton a grain fin en lecture
  seule, chiffre par une cle du Keystore Android, jamais dans l'etat de l'appli,
  l'export, une sauvegarde ou le journal.
- **La cle qui signe l'APK** n'est pas dans le depot : une mise a jour doit porter
  la meme signature que la version installee, et qui detient la cle peut signer
  une « mise a jour » de l'appli. Elle et ses mots de passe sont des secrets du
  workflow `android.yml`, ecrits sur le disque du runner le temps du build ;
  `android/keystore/` est ignore par git (`test/android-keystore.test.mjs` echoue
  si un fichier de cle revient) et le workflow refuse de deposer un APK qui n'est
  pas signe par nos empreintes. **L'historique git en garde l'ancienne copie**
  (commit `2129c04`) : depuis la 1.26.1 l'appli est signee par une nouvelle cle,
  reliee a l'ancienne par une chaine de rotation (`android/signing/lineage.bin`,
  APK Signature Scheme v3). Sur Android 13 et plus, l'ancienne cle n'a pas la
  capacite de retour en arriere : elle ne peut plus signer de mise a jour pour un
  telephone passe a la nouvelle. Sur Android 9 a 12 l'ancienne reste la cle de l'appli
  (la rotation n'y est pas appliquee) : sa divulgation y reste un risque.

- **Google et Facebook** interdisent leur connexion dans une page integree a
  une appli : la page de connexion s'arrete avant de les charger
  (`Accounts.refusedProvider`). Aucun identifiant d'une autre application
  (les clients OAuth internes d'Epic, par exemple) n'est emprunte.
- **La recuperation ecran eteint** (1.2.0, coupee par defaut) est une tache
  de fond ordinaire, sans fenetre par-dessus les autres applis ni service de
  premier plan ; un captcha n'y est jamais resolu, il part en notification.
- Le detail des regles d'Android et de Google Play suivies :
  `android/CONFORMITE.md`.

## L'anti-doublon sur les fiches (2.87.0)

`content/owned-guard.js` lit le titre de la fiche d'un jeu (Epic, GOG, Steam,
et -- seulement si vous les cochez, chacune avec sa permission facultative --
Humble Bundle, Fanatical, Green Man Gaming, Gamesplanet, IndieGala) et
demande au worker si vous le possedez ailleurs. Il n'ecrit rien, ne clique
rien, n'envoie rien au reseau ; son bandeau vit dans une racine fantome
fermee, que la page ne peut ni lire ni restyler. Le message `fgc-owned-guard`
n'est accepte que d'un script de contenu (`watch/messaging.js`), et le worker
lit l'adresse de la page dans `sender.tab`, pas dans le message.

## Signaler un probleme

Ouvrez une issue sur le depot. Si le sujet est sensible, dites-le sans detail
public : on conviendra d'un canal.
