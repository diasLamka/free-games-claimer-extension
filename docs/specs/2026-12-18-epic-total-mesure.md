# La mesure du total de commande Epic (2.132.0)

## La question

Le moteur confirme une commande Epic qu'il croit gratuite. Il le croit parce que le flux `freeGamesPromotions` donne le
prix remise a zero, ou parce que la fiche du jeu a un bouton « gratuit » et aucun bouton payant. Puis, dans la frame du
prestataire de paiement (`payment-website-pci`), il clique « Place order » / « Valider la commande » -- le seul bouton de
nos listes qui peut depenser de l'argent -- **sans avoir lu le total de la commande**.

Ce qui protege deja (relu le 2026-12-18) :

- le libelle d'un bouton qui annonce une depense (`looksPaid` : Acheter, Buy, un montant en devise, S'abonner...) est refuse
  par `robustClick`, sur tous les hotes, Epic compris ;
- dans une sous-iframe d'Epic qui n'est pas celle du prestataire, seul « Ajouter a la bibliotheque » est cliquable ;
- plafond de six actions par frame, arret d'urgence, anti-rafale.

Ce qui manque : rien ne lit le total. Deux cas que personne n'a mesures :

1. le parcours « panier » : le bouton principal peut etre « Ajouter au panier » (`EPIC_MAIN_CTA_PATTERNS`), puis le moteur
   clique « Passer commande » -- la commande de TOUT le panier, y compris un jeu payant que l'utilisateur y aurait laisse ;
2. la frame du prestataire : « Place order » est clique sans regarder si un montant est du.

On ne sait pas si Epic affiche « Ajouter au panier » sur un jeu gratuit, ni a quoi ressemble le recapitulatif dans chaque
frame. Regle du depot : une hypothese se mesure avant de s'ecrire.

## Ce que la 2.132.0 mesure

A chaque ecran d'une frame d'achat (une lecture au plus toutes les deux secondes, six par frame) :

| champ | ce qu'il dit |
|---|---|
| `role` + `host` + `path` + `depth` | quelle frame (prestataire ou sous-iframe), a quelle profondeur |
| `buttons` | les boutons visibles, `(inactif)` quand ils sont grises |
| `heads` | les trois premiers titres |
| `totals` | chaque ligne « Total » : libelle, valeur, nature -- `zero`, `nonzero`, `illisible` |
| `amounts` | les montants vus hors ligne « Total » (c'est ainsi qu'un libelle de total inconnu se voit) |
| `inputs`, `frames` | champs de saisie et iframes de l'ecran (une frame « carte bancaire » se reconnait) |

Le cadre du dessus garde les lectures, les joint au verdict, et le cycle ecrit une ligne de journal par lecture :

```
mesure commande Epic (Nom du jeu) 2/3  --  pci payment-website-pci.ol.epicgames.com/purchase prof 2 | boutons : Place order ; Cancel | titres : Order summary | totaux : Total=0,00 EUR [zero] | montants : 19,99 EUR ; 0,00 EUR | champs 0, iframes 0
```

Rien ne decide : aucune lecture ne change un clic, un refus ou un verdict (`test/epic-checkout-measure.test.mjs`).

## Comment la lire

Page **Journal** de l'extension, champ de recherche : `mesure commande`. « Copier » prend tout le journal ; on peut aussi
ne recopier que ces lignes. Elles ne portent ni adresse electronique ni long numero (masques deux fois), mais elles disent
le nom du jeu et les prix : a relire avant de les partager.

La mesure ne tourne que pendant une recuperation pilotee par la veille (l'onglet pilote). Prochaine occasion : la rotation
hebdomadaire d'Epic (jeudi 24 decembre 2026 si elle reste hebdomadaire), ou « Tout recuperer » sur un jeu gratuit non pris.

## Ce qui decidera du garde-fou

A la lecture des lignes :

- **Si chaque commande gratuite montre `Total=... [zero]`** dans une frame que le moteur voit : le garde-fou peut refuser
  « Place order » quand une ligne Total est `nonzero`, et ne rien changer quand elle est `zero` ou absente
  (regle du depot : on ne bloque que sur une preuve de paiement, jamais sur un vocabulaire).
- **Si le total n'est dans AUCUNE frame ou le moteur clique « Place order »** (le recapitulatif vit dans une autre frame, d'une
  autre origine) : le garde-fou doit passer par un message entre frames, comme `fgcPaymentChallenge`, ou la lecture
  doit se faire ailleurs. C'est le cas le plus probable, et la raison d'avoir mesure d'abord.
- **Si `illisible` domine** : le libelle ou la structure ne sont pas ceux qu'on suppose ; on corrige la lecture avant tout.
- **Si « Place order » n'apparait jamais sur une commande gratuite** (seul « Add to library » le fait, comme l'ecrit le
  concurrent a propos des commandes chiffrees a zero par le serveur) : le plus sur est de retirer « Place order » de la
  liste de la frame du prestataire -- une decision a prendre sur les lignes, pas avant.

## Ce qu'on ne sait pas encore

- Si Epic affiche « Ajouter au panier » sur un jeu gratuit.
- Si la ligne « Total » est dans la frame du prestataire, dans la sous-iframe, ou seulement dans la page du dessus.
- Les libelles « Total » dans les autres langues : la liste du moteur est une hypothese, et `amounts` montre ce qu'elle rate.

Lu dans le depot du concurrent (`spin311/epic-free-games-claim`, GPL-3.0, lu comme source d'idees, aucun code repris) : « Add to
library » n'est dessine que pour une commande chiffree a zero par le serveur ; « Place order », « Pay now », « Purchase » sont
des commandes payantes qu'il ne clique jamais ; il ne lit que les lignes « Total » pour retenir une prise douteuse. Ce sont
leurs observations, non verifiees ici.
