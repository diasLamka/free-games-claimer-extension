# ClaimMyGames

**Free games on Epic, GOG, Amazon Luna and Steam: spotted on time, claimed for you.**
A browser extension and an Android app. No account, no server, no tracking.

[Français](#en-français) · [Download the Android app](https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v) · [How it works (French)](docs/fonctionnement.md) · [Privacy](store/privacy.md)

![The extension: the free games of the moment and the time left for each](docs/images/capture-1-en.png)

## What it does

- **Watches the stores** and keeps only what is free *to keep*, not free weekends.
- **Claims Epic and Amazon Luna games on its own**, with the sessions already open in your browser.
- **Shows GOG and Steam games, one click away.** Their terms forbid automation, so claiming there is off until you turn it on yourself, after a warning.
- **Same games everywhere:** your computers and your phone tell each other what is already claimed, end-to-end encrypted. Optional.
- **Keeps your redemption codes** and tells you before they expire.
- 17 languages.

![The offer that ends first, its time left and its price](docs/images/capture-3-en.png)

## Install

### Chrome, Edge, Brave

The extension is not on the Chrome Web Store yet.

1. [Download the code](https://github.com/diasLamka/free-games-claimer-extension/archive/refs/heads/main.zip) and unzip it in a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder.

### Android

1. Download the `.apk` from the latest [`app-v…` release](https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v).
2. Open it and allow your browser to install apps when Android asks.

The app then tells you about new versions and installs them when you accept.
You can also follow this repository with [Obtainium](https://github.com/ImranR98/Obtainium): add this page's address and set the APK filter to `free-games-claimer-android`.

## Good to know

- It works around no captcha: when a store asks for one, it hands the page back to you.
- It never asks for a password and does not have the permission to read your cookies.
- Store terms may restrict automated tools. You decide which stores it claims from, at your own risk.
- This project is not affiliated with Epic Games, GOG, Amazon or Valve. Store names and logos belong to their owners.

## Build

Node.js 22 or later, no dependency to install.

```
npm run build     # rebuilds the engine from src/core
npm run check     # rebuilds, compares, runs the tests
npm run package   # writes the Chrome and Firefox archives to dist/
```

The Android app lives in [`android/`](android/README.md). Found a problem? [Open an issue](https://github.com/diasLamka/free-games-claimer-extension/issues).

## En français

L'extension et l'appli Android repèrent les jeux offerts sur Epic, GOG, Amazon Luna et Steam. Epic et Luna sont récupérés tout seuls ; GOG et Steam restent à un clic, parce que leurs conditions interdisent l'automatisation, sauf si vous activez l'option. Aucun compte, aucun serveur, aucun pistage.

- **Chrome / Edge / Brave** : téléchargez le code (lien plus haut), décompressez-le, puis `chrome://extensions` → *Mode développeur* → *Charger l'extension non empaquetée*.
- **Android** : prenez le fichier `.apk` de la dernière version `app-v…`, ouvrez-le et autorisez l'installation.
- **Tout le détail** : [docs/fonctionnement.md](docs/fonctionnement.md).

![L’extension : les jeux offerts du moment](docs/images/capture-1-fr.png)

## License

[GPL-3.0-or-later](LICENSE). Fonts: SIL Open Font License, texts in [`pages/fonts/`](pages/fonts).
