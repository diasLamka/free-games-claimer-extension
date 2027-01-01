# Fiche Firefox (addons.mozilla.org)

Le nom, la description, les images et les adresses sont ceux de `listing-en.md` et `listing-fr.md`. Ce fichier ne porte que
ce que Mozilla demande en plus. Le pas a pas avec chaque texte a copier : `guide-firefox.html`.

## Resume

Limite : 250 caracteres.

```
Spots free game giveaways on Epic, GOG, Amazon Luna and Steam, and claims them for you where you allow it. Reminds you before an offer ends and keeps your redemption codes. No account, no telemetry.
```

## Notes pour la relecture

```
SOURCE CODE
One script, content/free-games-claimer.js, is made by concatenating the modules of src/core. lib/i18n-tables.js is made from _locales. Nothing is minified or obfuscated, and there is no third-party library. The attached source archive has a README.md: two Node.js commands, no dependency, identical files.

HOW TO TEST, NO ACCOUNT NEEDED
1. Open the toolbar popup, then Settings > Background watch > "Check now". The free games of the moment appear in the Games tab.
2. Open a game page on store.epicgames.com: the extension adds its own button.
Claiming a game needs a personal Epic Games or Amazon account, which I cannot share. Without one, the extension says that you are signed out and stops.

DATA
- Required, declared in the manifest: country and language (locationInfo) and game titles or numbers (websiteContent), sent to the game stores to read offers, ratings and covers. Nothing is sent to the developer.
- Optional, requested with permissions.request when the user turns the feature on: a key, token or private address typed by the user for Telegram, Discord, ntfy, Home Assistant or IsThereAnyDeal (authenticationInfo). Each one is sent only to its own service. Removing the consent in about:addons turns these features off.
- Linking computers or a phone is off by default. The messages go through an ntfy server, end-to-end encrypted. They carry the user's game list, filters and settings, never a cookie or a redemption code.

PERMISSIONS
- Store hosts: read the free games, add the button on game pages, run the claim step. GOG and Steam claiming is off by default and explains the risk before it can be turned on.
- Optional "all sites" access is never requested at install. It serves the scam shield, which works locally, and the single address of a service chosen by the user.
- The extension never works around a captcha: it stops and hands the page back to the user.
```
