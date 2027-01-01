# Publier l'extension

> **Publication prevue** (decision du 2026-12-31, qui remplace celle du
> 2026-09-26). Tout est pret ici ; la creation des comptes et l'envoi final
> restent a l'auteur.

Ce dossier porte ce qu'un magasin d'extensions demande et que le code ne
contient pas : une fiche, une justification par permission, une politique de
confidentialite. Il ne part jamais dans l'archive -- `build/package.mjs`
l'ecarte explicitement.

## Fabriquer les archives

```
npm run check      # controle de non-regression, obligatoire avant publication
npm run package    # ecrit dist/claimmygames-{chrome,firefox}-vX.Y.Z.zip
```

Les archives sont **reproductibles** : l'horodatage interne est fige a
1980-01-01, donc deux personnes qui empaquettent le meme commit obtiennent le
meme octet et la meme empreinte SHA256. C'est ce qui permet a quelqu'un de
verifier qu'un zip publie correspond bien au code du depot.

La voie normale n'est pas manuelle : poser un tag `vX.Y.Z` declenche
`.github/workflows/release.yml`, qui refuse si le tag et `package.json` ne
disent pas la meme version, passe `npm run check`, empaquette et depose les
deux archives sur une release GitHub.

## Ce qui reste a faire a la main

Les captures (`docs/images/`, 1280x800, jeux inventes) et les adresses des
fiches sont pretes. Reste une chose.

**La soumission elle-meme.** Elle passe par un compte developpeur, des
frais uniques cote Chrome, et une relecture humaine de plusieurs jours. Le
workflow s'arrete volontairement avant : automatiser l'envoi sans relire ce
qui part fait publier une erreur plus vite, pas mieux.

## Chrome Web Store

Console : <https://chrome.google.com/webstore/devconsole>. Compte developpeur
payant, frais uniques.

Deposer `dist/claimmygames-chrome-vX.Y.Z.zip`. La console demande
ensuite, dans l'onglet « Confidentialite » :

- l'**objectif unique** de l'extension : la premiere phrase de
  `listing-en.md` ;
- une **justification par permission** : c'est `permissions.md`, a recopier
  champ par champ ;
- l'**adresse de la politique de confidentialite** : `privacy.md` sur GitHub ;
- une **declaration d'usage des donnees** : « Website content » et
  « Authentication information ». Google demande de declarer meme ce qui reste
  sur la machine (les pages des magasins lues, les cles saisies pour les
  services optionnels). Les trois certifications du bas sont a cocher.

Le pas a pas, avec chaque texte a copier : `guide-chrome.html`, a ouvrir dans
le navigateur.

## Firefox Add-ons

Console : <https://addons.mozilla.org/developers/>. Compte gratuit.

Deposer `dist/claimmygames-firefox-vX.Y.Z.zip`. Une extension chargee
depuis `about:debugging` est temporaire et disparait au redemarrage ; c'est la
signature AMO qui rend l'installation permanente, et c'est la vraie raison de
passer par ce magasin plutot que par une archive distribuee a la main.

**Le code source est obligatoire.** Le moteur livre, `content/free-games-claimer.js`, est **genere** par concatenation des
modules de `src/core`. Mozilla demande alors les sources et de quoi les reconstruire : `npm run package` ecrit
`dist/claimmygames-firefox-code-source-vX.Y.Z.zip`, avec `BUILD.md` a sa racine sous le nom `README.md`. A joindre a CHAQUE version.

**La declaration de donnees est dans `manifest.firefox.json`** (`data_collection_permissions`), et elle doit rester exacte :
une option qui enverrait un nouveau type de donnees s'y ajoute, et demande l'accord quand on l'allume (`watch/permissions.js`).

Textes propres a Firefox : `firefox.md`. Pas a pas : `guide-firefox.html`. Ou tout par l'API : `envoyer-firefox.mjs`.

L'appli Android se distribue hors Google Play : `guide-android.html`.
