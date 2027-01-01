# Fiche de magasin -- francais

Traduction de `listing-en.md`. Les deux magasins acceptent une fiche par
langue ; celle-ci s'affiche pour un navigateur qui demande le francais.

Ce fichier porte les accents, contrairement au code : la contrainte ASCII ne
vaut que pour `src/core`, ou un libelle accentue doit passer par `\uXXXX`.
Une fiche de magasin est lue par des humains.

## Nom

ClaimMyGames

## Description courte

Limite : 132 caractères. Longueur actuelle : 111.

```
Repère les jeux offerts sur Epic, GOG, Amazon Luna et Steam, et les récupère pour vous là où vous le permettez.
```

## Catégorie

Productivité

## Description détaillée

```
Les jeux offerts sur Epic Games Store, GOG et Amazon Luna paraissent à heure
à peu près fixe, restent quelques jours, puis disparaissent. En rater un ne
coûte rien, mais cela arrive à chaque semaine d'absence.

Cette extension les guette, et les récupère à votre place là où vous le
permettez.

CE QU'ELLE FAIT

- Elle surveille Epic Games Store, GOG, Amazon Luna et Steam, et ne retient
  que ce qui est offert POUR DE BON, pas ce qui est jouable gratuitement un
  week-end.
- Elle récupère toute seule les jeux d'Epic Games Store et d'Amazon Luna, dans
  une petite fenêtre qui se referme d'elle-même. Vous pouvez couper cela et ne
  garder que les notifications.
- Elle montre les jeux de GOG et de Steam, à un clic.
- Elle recueille les codes de rachat Amazon Luna et vous dit combien de jours
  il reste à chacun avant expiration.
- Elle rassemble sur une seule page ce que Steam, GOG et Epic disent que vous
  possédez, pour cesser d'ouvrir la fiche d'un jeu que vous avez depuis des
  années.
- Elle apprend à quelles heures chaque magasin renouvelle ses offres, et
  regarde plus souvent autour de ces heures-là plutôt que toute la journée.

CE QU'ELLE NE FAIT PAS

- Aucun compte, aucune inscription, aucun serveur qui nous appartienne. Vos
  données restent dans votre navigateur, sauf si vous activez une option qui
  les envoie.
- Aucune télémétrie. Pas d'identifiant d'installation, pas de rapport
  d'erreur, pas de statistique d'usage.
- Elle ne demande à un magasin quels jeux vous avez déjà que pour ne pas les
  prendre deux fois et remplir votre collection. La réponse reste dans votre
  navigateur.
- Elle ne contourne jamais un captcha ni une limite de débit. Un défi de
  sécurité vous rend la main et remonte l'onglet.
- La récupération sur GOG et Steam est coupée par défaut et le reste tant que
  vous ne l'activez pas, parce que leurs contrats interdisent l'automatisation.
  L'extension vous montre l'offre et la met à un clic. Le clic est le vôtre.

VOS DONNÉES

Tout vit dans le stockage local de votre navigateur : le catalogue des
offres, vos réglages, votre historique, vos codes en attente. Rien n'est
chiffré par l'extension, et rien ne nous est envoyé, puisqu'il n'y a personne
à qui l'envoyer.

L'extension demande aux magasins et à quelques services publics la liste des
jeux offerts, les notes et les jaquettes. Ces demandes portent votre pays, votre
langue et des titres de jeux. Les alertes sur téléphone, la synchro
entre ordinateurs et le suivi des prix sont coupés par défaut. La politique de
confidentialité cite chaque service contacté.

CODE OUVERT

Logiciel libre sous licence GPL-3.0. Le moteur est engendré à partir de
modules lisibles, et la reconstruction
est vérifiée au bit près à chaque commit. Les archives publiées sont
reproductibles : reconstruisez le même tag, vous obtenez la même empreinte.

Sans lien avec Epic Games, GOG, Amazon ou Valve.
```

## Assistance et page d'accueil

- Page d'accueil : https://github.com/diasLamka/free-games-claimer-extension
- Assistance : https://github.com/diasLamka/free-games-claimer-extension/issues
- Politique de confidentialité : https://github.com/diasLamka/free-games-claimer-extension/blob/main/store/privacy.md#politique-de-confidentialité
