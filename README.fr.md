<p align="center">
  <img src="docs/images/github-banniere-fr.png" alt="ClaimMyGames : les jeux offerts, pris pour vous. Extension et appli Android pour Epic, GOG, Amazon Luna et Steam.">
</p>

<p align="center">
  <a href="https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v"><img alt="Version de l’appli Android" src="https://img.shields.io/github/v/release/diasLamka/free-games-claimer-extension?filter=app-v*&label=appli%20Android&style=for-the-badge&labelColor=000000&color=E6FF00"></a>
  <a href="https://github.com/diasLamka/free-games-claimer-extension/actions/workflows/check.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/diasLamka/free-games-claimer-extension/check.yml?branch=main&label=tests&style=for-the-badge&labelColor=000000"></a>
  <a href="LICENSE"><img alt="Licence : GPL-3.0" src="https://img.shields.io/badge/licence-GPL--3.0-E6FF00?style=for-the-badge&labelColor=000000"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Français</b> · <a href="#installer">Installer</a> · <a href="#bon-à-savoir">Bon à savoir</a> · <a href="store/privacy.md">Confidentialité</a>
</p>

ClaimMyGames surveille les magasins de jeux, retient ce qui est offert **pour de bon**, et récupère ce qu’il peut avant la fin de l’offre.
Aucun compte, aucun serveur, aucune pub, aucun pistage.

## Ce qui se passe dans chaque magasin

| Magasin | Repère les jeux offerts | Les récupère |
|---|:---:|---|
| **Epic Games** | ✓ | Tout seul |
| **Amazon Luna** | ✓ | Tout seul |
| **GOG** | ✓ | À un clic |
| **Steam** | ✓ | À un clic |

Les conditions de GOG et de Steam interdisent l’automatisation. La récupération y reste coupée tant que vous ne l’allumez pas vous-même, après un avertissement.

## Dans le navigateur

| | |
|:---:|:---:|
| ![Avant, après : des jeux ratés, puis récupérés](docs/images/capture-2-fr.png) | ![L’offre qui finit en premier, son temps restant et son prix](docs/images/capture-3-fr.png) |
| ![Réglages : choisir les magasins](docs/images/capture-4-fr.png) | ![Gratuit, sans pub, sans pistage](docs/images/capture-5-fr.png) |

## Sur le téléphone

![L’appli Android : les jeux offerts, la grille sombre et les jeux récupérés](docs/images/github-appli-fr.png)

## Et aussi

- **Les mêmes jeux partout.** Vos ordinateurs et votre téléphone se disent ce qui est déjà pris, chiffré de bout en bout. Facultatif.
- **Vos codes gardés au chaud**, avec un rappel avant leur date limite.
- **Des filtres** pour les DLC, les jeux adultes et les jeux faits par IA.
- **Un avertissement** quand vous allez acheter un jeu que vous avez déjà ailleurs.
- **17 langues.**

## Installer

### Firefox

Envoyée à Mozilla, en attente de sa relecture. La [page de l’extension](https://addons.mozilla.org/firefox/addon/claimmygames/) s’ouvrira une fois acceptée.

### Chrome, Edge, Brave

Pas encore sur le Chrome Web Store. En attendant :

1. Ouvrez le dossier [`dist`](dist), cliquez sur le fichier `claimmygames-chrome-…zip`, téléchargez-le et décompressez-le dans un dossier que vous garderez.
2. Ouvrez `chrome://extensions` et allumez le **Mode développeur**.
3. Cliquez sur **Charger l’extension non empaquetée** et choisissez ce dossier.

### Android

1. Téléchargez le fichier `.apk` de la [dernière version de l’appli](https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v).
2. Ouvrez-le et autorisez l’installation quand Android le demande.

L’appli prévient ensuite des nouvelles versions et les installe si vous acceptez.
[Obtainium](https://github.com/ImranR98/Obtainium) marche aussi : ajoutez l’adresse de cette page, avec le filtre d’APK `free-games-claimer-android`.

## Bon à savoir

- Aucun captcha n’est contourné : quand un magasin en demande un, la page vous est rendue.
- Aucun mot de passe n’est demandé, et l’extension n’a pas le droit de lire vos cookies.
- Les conditions des magasins peuvent limiter les outils automatiques. Vous choisissez les magasins, à vos risques.
- Les jeux des images ci-dessus sont inventés.

<details>
<summary><b>La fabriquer soi-même</b></summary>

Node.js 22 ou plus récent, rien d’autre à installer.

```
npm run build     # reconstruit le moteur depuis src/core
npm run check     # reconstruit, compare, lance les tests
npm run package   # écrit les archives Chrome et Firefox dans dist/
```

L’appli Android est dans [`android/`](android/README.md).

</details>

## Aide et licence

Un problème ? [Ouvrez un ticket](https://github.com/diasLamka/free-games-claimer-extension/issues). Pour aller plus loin : [fonctionnement](docs/fonctionnement.md), [nouveautés](CHANGELOG.md), [feuille de route](ROADMAP.md).

[GPL-3.0-or-later](LICENSE). Polices : SIL Open Font License, textes dans [`pages/fonts/`](pages/fonts).

ClaimMyGames n’est lié ni à Epic Games, ni à GOG, ni à Amazon, ni à Valve. Les noms et logos des magasins appartiennent à leurs propriétaires.
