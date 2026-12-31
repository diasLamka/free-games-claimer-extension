# Le relais PC <-> telephone

L'extension et l'appli Android recuperaient chacune de leur cote. Deux
consequences : un jeu pris sur le telephone etait retente par le PC (au mieux
un onglet pour rien, au pire deux pages pilotees en meme temps sur le meme
compte), et aucun des deux ne savait ce que l'autre avait fait.

Le relais les fait se parler. **Celui qui est allume recupere** ; l'autre le
sait, et ne recommence pas.

## Ce qui ne change pas

- Aucun serveur a nous. Le transport est ntfy, que l'extension utilise deja
  pour les alertes : le serveur public `https://ntfy.sh` ou celui de
  l'utilisateur.
- Chaque appareil garde ses propres sessions de magasin. Aucun cookie, aucun
  code de rachat, aucun identifiant de compte ne passe par le relais.
- Coupe par defaut. Il s'allume en associant les deux appareils.

## L'association

Le PC tire un secret de 32 octets au hasard et l'affiche en QR code, avec sa
forme texte (a copier si le telephone n'a pas de camera utilisable) :

    FGC1-<secret en base64url, 43 caracteres>
    FGC1-<secret>@https://ntfy.example.org     (serveur prive)

Tout le reste se deduit du secret, a l'identique des deux cotes :

    sujet = "fgcr-" + hex(SHA-256("fgc-relais/sujet/" + secret))[0:32]
    cle   = SHA-256("fgc-relais/cle/" + secret)            (AES-256-GCM)

`secret` est ici la forme base64url du texte. Le sujet ne revele pas la cle :
ntfy voit un nom tire au hasard, jamais le secret.

## Les messages

Chaque message est un objet JSON, chiffre de bout en bout :

    corps = "fgc1." + base64url(nonce(12) || chiffre || etiquette(16))
    AES-256-GCM, donnee associee = le sujet (UTF-8)

Un message chiffre pour un autre sujet ne s'ouvre pas ici. Le clair :

    { "v": 1, "dev": "a1b2c3d4", "role": "pc" | "phone",
      "type": "claimed" | "lock" | "alive" | "help", "ts": 1790000000000,
      "games": [ { "s": "epic", "i": "hades", "t": "Hades",
                   "at": 1790000000000, "st": "claimed",
                   "w": "24,99 EUR", "u": "https://...", "until": 1790000600000 } ],
      "stores": { "epic": "ok", "gog": "logged_out" } }

- `claimed` : un ou des jeux viennent d'etre obtenus (`st` = claimed ou
  redeemed). Le recepteur les inscrit dans son registre, marques comme venus
  de l'autre appareil : ils ne seront plus retentes.
- `lock` : l'appareil commence ce jeu. L'autre ne le tente pas avant `until`
  (dix minutes au plus apres `ts` ; au-dela, le verrou est ignore).
- `alive` : un signe de vie, avec les derniers jeux obtenus (quinze au plus)
  et l'etat des sessions. C'est lui qui rattrape un appareil reste eteint :
  ntfy.sh ne garde les messages que douze heures.
- `help` (2.89.0 / appli 1.4.0) : une verification humaine (captcha) arrete
  l'appareil sur ces jeux. Le recepteur garde la demande jusqu'a `until` (un
  jour au plus apres `ts`), ou jusqu'a ce que le jeu soit obtenu, ici ou
  la-bas. Le telephone qui la recoit appelle l'humain (notification, bandeau
  « Le PC a besoin de toi ») ; le jeu se finit SUR LE TELEPHONE, avec sa
  propre session -- rien n'est resolu a distance. Le PC qui la recoit efface
  le recul de ces offres : il les tente a son cycle suivant.

- `lib` (2.138.0 / appli 1.55.0) : les souhaits et les marques de jeu, quand
  le partage est coche (voir plus bas). Le clair porte un champ `lib` :

      "lib": { "w": [ ["Hades II", 1790000000000], ["Vieux jeu", 1790000000100, 1] ],
               "m": [ ["steam:1145360", "playing", 1790000000200] ] }

  `w` : un souhait, `[titre tel que saisi, instant, 1 si retire]` ; `m` : une
  marque, `[cle, etat, instant]` (la cle `magasin:identifiant` des annotations ;
  l'etat : `toTry`, `playing`, `done`, `dropped`, `notForMe`, ou `none`).
  `games` reste vide.

Un type inconnu est ignore : un appareil plus ancien ne casse pas.

## Le partage des souhaits et des marques (2.138.0)

Les souhaits saisis a la main et les marques de jeu suivent l'utilisateur entre
le PC et le telephone. **Coupe au depart, a cocher a part** des deux cotes (le
reglage `share` du relais, « Partager souhaits et marques avec l'autre
appareil ») : l'association existait avant ce partage, et la lier a une donnee
que personne n'avait accepte de partager changerait la promesse. Un appareil
dont la case est decochee n'envoie rien et ignore les messages `lib`.

- **Ce qui voyage** : le titre d'un souhait (tel que saisi), la cle et l'etat
  d'une marque. **Jamais** une note (texte libre : elle reste sur l'appareil),
  ni une liste importee de Steam ou de GOG (ce sont les comptes de CET appareil).
- **La fusion** : le dernier qui a parle gagne, element par element. Les
  donnees n'ont pas d'heure de modification, donc chaque appareil tient un
  registre (`veille:partage`, local, jamais dans une sauvegarde) de l'heure a
  laquelle il a vu chaque element changer ; au passage de la veille il le met au
  niveau de ce qu'il a MAINTENANT (un souhait absent qui y figurait vivant est un
  retrait, un etat different est un changement). Un retrait est une pierre
  tombale (`1` en troisieme champ), gardee trente jours, sans quoi l'appareil
  qui n'a pas vu le retrait renverrait le souhait. Un instant plus avance que
  maintenant + 5 minutes est ramene a cette valeur.
- **L'envoi** : ce qui est plus recent que le dernier repere envoye, du plus
  ancien au plus recent, par paquets dont le clair tient sous 2 800 octets (huit
  paquets au plus par passage ; le reste part au suivant). Un paquet refuse
  n'avance pas le repere. Toutes les six heures, apres un envoi complet, tout
  repart : c'est ce qui rattrape un appareil reste eteint plus de douze heures.
- **Le vecteur commun** : `test/fixtures/partage.json`, rejoue par
  `test/shared-library.test.mjs` et par `SharedLibraryTest.kt`.

## Le lien de l'appli

L'alerte ntfy d'un defi (quand le relais est associe) porte, comme lien a
toucher, celui de l'appli :

    fgclaimer://finir?s=<magasin>&i=<identifiant>&t=<titre>

encode comme `URLSearchParams` (`appLink`, `Relay.appLink` ; vecteur commun
dans `test/fixtures/relais.json`, champ `appLink`). Il DESIGNE un jeu, rien de
plus : l'appli le cherche dans ses propres offres, ne suit jamais une adresse
venue du lien, et demande avant d'agir. N'importe quelle page peut ouvrir ce
lien ; au pire, elle fait poser une question sur un jeu gratuit connu.

Un message de son propre `dev` est ignore. Un message de plus de sept jours
aussi. Le corps chiffre tient sous 4 000 caracteres : `alive` retire ses liens,
puis ses jeux les plus anciens, jusqu'a y tenir.

## Le transport

    publier : POST {serveur}/{sujet}, corps = le message chiffre,
              en-tete X-Firebase: no (rien ne part vers Firebase)
    lire    : GET  {serveur}/{sujet}/json?poll=1&since={dernier id | 12h}

Sans cookies, sans jeton. L'extension demande l'acces a l'origine du serveur
au moment de l'association (permission facultative), comme pour les alertes.

## Qui lit quand

- Extension : au debut de chaque cycle, avant de choisir quoi reclamer ; un
  `lock` avant chaque reclamation ; un `claimed` apres chaque succes ; un
  `alive` au plus une fois par heure.
- Appli : a chaque passage de la veille (fond ou ecran), avant de recuperer ;
  memes messages, memes moments.

## Entre deux PC (2.153.0)

Les quinze derniers jeux d'un `alive` ne suffisent pas a remettre d'accord deux
ordinateurs. Un PC synchronise publie donc un INSTANTANE complet, decoupe en
paquets, sous une autre enveloppe que les autres appareils ignorent :

    fgc2. + base64url(iv || AES-256-GCM(deflate-raw(JSON)))

- `X-Delay: 3d` et un `X-Sequence-ID` par paquet : ntfy garde le message 84 h
  et remplace le precedent. Il se lit avec `&sched=1`, a chaque lecture, quel que
  soit `since` ; il n'avance jamais le repere `since`.
- Un paquet inchange repart au bout de 12 h ; 100 envois par jour au plus.
- Fusion : la premiere date d'une prise gagne, le dernier changement d'un reglage
  gagne, champ par champ ; un element retire laisse une trace pour ne pas revenir.
  Le resultat ne depend pas de l'ordre.
- Course : apres son `lock`, un PC attend 3,5 s et relit ; le premier verrou dans
  l'ordre de ntfy garde le jeu. Au moindre doute, il recupere.
- Dossier partage : le meme instantane, en un fichier `fgc-synchro-{dev}.txt`.

Mesure sur ntfy.sh le 31/12/2026. Un autre serveur doit accepter un delai de trois
jours (`message-delay-max`), sinon l'instantane est refuse et le PC le dit.

## Ce qui reste local

Le secret vit dans le stockage local de l'extension (jamais synchronise,
jamais dans une sauvegarde) et, sur le telephone, dans un fichier chiffre par
une cle du Keystore Android (jamais dans l'export). Dissocier efface le
secret des deux cotes ; l'autre appareil cesse d'etre lu.

## Ce que voit ntfy

Le nom du sujet, l'heure et la taille des messages, l'adresse IP de chaque
appareil. Pas les titres, pas les magasins, pas les dates : tout est chiffre.
Le partage des souhaits ne change rien a cette liste : les titres de souhaits
voyagent dans le corps chiffre, jamais autrement.
