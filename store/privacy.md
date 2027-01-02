# Privacy policy

**ClaimMyGames -- last updated 2027-01-02 (extension 2.166.0)**

[Version française](#politique-de-confidentialité)

## In one sentence

The author receives nothing: there is no account, no server of ours, no telemetry.

## What is stored, and where

Everything lives in your browser's local storage, on your machine: the offers found, your settings, your history, your library, the wish lists you imported and your pending redemption codes. If you use an optional service, the key or address you typed for it is stored there too, and sent only to that service. The extension does not encrypt it: whoever can read your browser profile can read it.

The display name each store shows for your account is read on its page, to tell you which account a game went to. It stays on your machine: it is in no message, no backup and no report.

## Requests made by default

| To | What is sent |
|---|---|
| Epic Games, GOG, GamerPower | Requests for the list of free games, without cookies. Epic also receives your country and language |
| Steam | The free games list, ratings, covers and free DLC, without cookies: titles and numbers of some games, your country, your language |
| `api.frankfurter.dev` | Your currency, once a day |
| The stores you are signed in to | Your own session, to claim a game, to check that you are signed in and which games you already own. This can happen by itself; the answer stays on your machine |
| The stores' and GamerPower's image servers | Your IP address and which pictures are shown |

If you load the extension from a folder instead of a store, it also asks GitHub whether a newer version exists.

Like any website, these services see your IP address.

GOG and Steam claiming is off on a new install.

## Only if you turn it on

- **Alerts on your phone** through ntfy, Discord or Telegram: the text of the alert, to the service you choose.
- **Relay with the Android app and sync between your computers**: end-to-end encrypted messages through an ntfy server. It never carries a cookie or a redemption code. A shared folder can be used too.
- **Browser sync**: pending codes, or the list of claimed games, in the synced storage of your Google or Mozilla account.
- **Wish-list prices**: the title or Steam number of your wishes, to IsThereAnyDeal (with your own key) and CheapShark.
- **Home Assistant**: the free games, to the address you typed.
- **Fab**: an anonymous read of its free page.
- **IndieGala**: an anonymous read of its free games page, and, one game at a time, its page opened with your own session to claim the game.
- **Scam shield**: looks at the title and password fields of the pages you open, on your machine only. Nothing is sent or kept.

Turning an option off stops its requests.

## What it never does

- No sale, no advertising, no profiling, no sharing of data with the author.
- No password kept. The extension does not have the permission to read cookies.
- No use of data for anything but finding and claiming free games.

The use of information received from Google APIs and browser APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Deleting your data

Uninstalling the extension erases its local storage. *Settings -> Backup* lets you export your data first.

## Contact

<https://github.com/diasLamka/free-games-claimer-extension/issues> -- issues are public: do not post personal data there.

The technical detail, request by request, is in `SECURITY.md` (French).

---

# Politique de confidentialité

**ClaimMyGames -- mise à jour le 2027-01-02 (extension 2.166.0)**

## En une phrase

L'auteur ne reçoit rien : pas de compte, pas de serveur à nous, pas de télémétrie.

## Ce qui est gardé, et où

Tout reste dans le stockage local de votre navigateur, sur votre machine : les offres trouvées, vos réglages, votre historique, votre bibliothèque, les listes de souhaits importées et vos codes en attente. Si vous utilisez un service optionnel, la clé ou l'adresse que vous avez saisie y est gardée aussi, et n'est envoyée qu'à ce service. L'extension ne chiffre pas ce stockage : qui peut lire votre profil de navigateur peut le lire.

Le pseudo que chaque magasin affiche pour votre compte est lu sur sa page, pour vous dire sur quel compte un jeu est allé. Il reste sur votre machine : ni message, ni sauvegarde, ni rapport.

## Les requêtes faites par défaut

| Vers | Ce qui part |
|---|---|
| Epic Games, GOG, GamerPower | La demande de la liste des jeux offerts, sans cookie. Epic reçoit aussi votre pays et votre langue |
| Steam | Jeux offerts, notes, jaquettes et DLC gratuits, sans cookie : titres et numéros de certains jeux, votre pays, votre langue |
| `api.frankfurter.dev` | Votre devise, une fois par jour |
| Les magasins où vous êtes connecté | Votre propre session, pour récupérer un jeu, vérifier la connexion et savoir quels jeux vous avez déjà. Cela peut se faire tout seul ; la réponse reste sur votre machine |
| Les serveurs d'images des magasins et de GamerPower | Votre adresse IP et les images affichées |

Si vous chargez l'extension depuis un dossier et non depuis un magasin, elle demande aussi à GitHub si une version plus récente existe.

Comme tout site web, ces services voient votre adresse IP.

La récupération sur GOG et Steam est coupée sur une installation neuve.

## Seulement si vous l'activez

- **Alertes sur le téléphone** par ntfy, Discord ou Telegram : le texte de l'alerte, au service choisi.
- **Relais avec l'appli Android et synchronisation entre ordinateurs** : messages chiffrés de bout en bout, par un serveur ntfy. Jamais un cookie ni un code de rachat. Un dossier partagé est aussi possible.
- **Synchronisation du navigateur** : codes en attente, ou liste des jeux récupérés, dans le stockage synchronisé de votre compte Google ou Mozilla.
- **Prix des souhaits** : le titre ou le numéro Steam de vos souhaits, à IsThereAnyDeal (avec votre clé) et CheapShark.
- **Home Assistant** : les jeux gratuits, à l'adresse que vous avez saisie.
- **Fab** : une lecture anonyme de sa page gratuite.
- **IndieGala** : une lecture anonyme de sa page de jeux offerts et, un jeu à la fois, sa fiche ouverte avec votre propre session pour récupérer le jeu.
- **Bouclier anti-arnaque** : regarde le titre et les champs de mot de passe des pages ouvertes, sur votre machine seulement. Rien n'est envoyé ni gardé.

Couper une option arrête ses requêtes.

## Ce qu'elle ne fait jamais

- Aucune vente, aucune publicité, aucun profilage, aucun partage avec l'auteur.
- Aucun mot de passe gardé. L'extension n'a pas la permission de lire les cookies.
- Aucun usage des données autre que trouver et récupérer des jeux gratuits.

L'usage des données respecte les [règles du Chrome Web Store sur les données des utilisateurs](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), y compris l'usage limité (« Limited Use »).

## Effacer vos données

Désinstaller l'extension efface son stockage local. *Réglages -> Sauvegarde* permet d'exporter vos données avant.

## Contact

<https://github.com/diasLamka/free-games-claimer-extension/issues> -- les tickets sont publics : n'y mettez pas de donnée personnelle.
