<p align="center">
  <img src="docs/images/github-banniere-en.png" alt="ClaimMyGames: free games, claimed for you. Browser extension and Android app for Epic, GOG, Amazon Luna and Steam.">
</p>

<p align="center">
  <a href="https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v"><img alt="Android app version" src="https://img.shields.io/github/v/release/diasLamka/free-games-claimer-extension?filter=app-v*&label=Android%20app&style=for-the-badge&labelColor=000000&color=E6FF00"></a>
  <a href="https://github.com/diasLamka/free-games-claimer-extension/actions/workflows/check.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/diasLamka/free-games-claimer-extension/check.yml?branch=main&label=tests&style=for-the-badge&labelColor=000000"></a>
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-E6FF00?style=for-the-badge&labelColor=000000"></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.fr.md">Français</a> · <a href="#install">Install</a> · <a href="#good-to-know">Good to know</a> · <a href="store/privacy.md">Privacy</a>
</p>

ClaimMyGames watches the game stores, keeps what is free **to keep**, and claims what it can before the offer ends.
No account, no server, no ads, no tracking.

## What happens in each store

| Store | Spots free games | Claims them |
|---|:---:|---|
| **Epic Games** | ✓ | On its own |
| **Amazon Luna** | ✓ | On its own |
| **GOG** | ✓ | One click away |
| **Steam** | ✓ | One click away |

GOG and Steam forbid automation in their terms. Claiming there stays off until you turn it on yourself, after a warning.

## In your browser

| | |
|:---:|:---:|
| ![Before and after: free games missed, then claimed](docs/images/capture-2-en.png) | ![The offer that ends first, its time left and its price](docs/images/capture-3-en.png) |
| ![Settings: choose which stores are claimed](docs/images/capture-4-en.png) | ![Free, no ads, no tracking](docs/images/capture-5-en.png) |

## On your phone

![The Android app: free games, dark grid view and claimed games](docs/images/github-appli-en.png)

## Also in there

- **Same games everywhere.** Your computers and your phone tell each other what is already claimed, end-to-end encrypted. Optional.
- **Redemption codes kept safe**, with a reminder before they expire.
- **Filters** for DLC, adult games and AI-made games.
- **Duplicate warning** when you are about to buy a game you already own elsewhere.
- **17 languages.**

## Install

### Firefox

Sent to Mozilla and waiting for its review. The [add-on page](https://addons.mozilla.org/firefox/addon/claimmygames/) opens once it is accepted.

### Chrome, Edge, Brave

Not on the Chrome Web Store yet. Until then:

1. Open the [`dist`](dist) folder, click the `claimmygames-chrome-…zip` file, download it and unzip it in a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder.

### Android

1. Download the `.apk` from the [latest app release](https://github.com/diasLamka/free-games-claimer-extension/releases?q=app-v).
2. Open it and allow your browser to install apps when Android asks.

The app then tells you about new versions and installs them when you accept.
You can also use [Obtainium](https://github.com/ImranR98/Obtainium): add this page's address and set the APK filter to `free-games-claimer-android`.

## Good to know

- It works around no captcha: when a store asks for one, it hands the page back to you.
- It never asks for a password and does not have the permission to read your cookies.
- Store terms may restrict automated tools. You decide which stores it claims from, at your own risk.
- The games in the images above are invented.

<details>
<summary><b>Build it yourself</b></summary>

Node.js 22 or later, no dependency to install.

```
npm run build     # rebuilds the engine from src/core
npm run check     # rebuilds, compares, runs the tests
npm run package   # writes the Chrome and Firefox archives to dist/
```

The Android app lives in [`android/`](android/README.md).

</details>

## Help and license

Found a problem? [Open an issue](https://github.com/diasLamka/free-games-claimer-extension/issues). More detail, in French: [how it works](docs/fonctionnement.md), [changelog](CHANGELOG.md), [roadmap](ROADMAP.md).

[GPL-3.0-or-later](LICENSE). Fonts: SIL Open Font License, texts in [`pages/fonts/`](pages/fonts).

ClaimMyGames is not affiliated with Epic Games, GOG, Amazon or Valve. Store names and logos belong to their owners.
