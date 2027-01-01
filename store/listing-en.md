# Store listing -- English

The default locale of the extension is `en`, so this is the listing a store
shows unless the visitor's browser asks for French.

## Name

ClaimMyGames

## Short description

Limit: 132 characters. Current length: 106.

```
Spots free game giveaways on Epic, GOG, Amazon Luna and Steam, and claims them for you where you allow it.
```

## Category

Productivity

## Detailed description

```
Free games on Epic Games Store, GOG and Amazon Luna appear on a schedule, stay
up for a few days, and are gone. Missing one costs nothing but happens every
time you are away for a week.

This extension watches for them, and claims them for you where you allow it.

WHAT IT DOES

- Checks Epic Games Store, GOG, Amazon Luna and Steam for games that are free
  to keep, not merely free to play for a weekend.
- Claims Epic Games Store and Amazon Luna games on its own, in a small window
  that closes by itself. You can turn this off and keep notifications only.
- Shows GOG and Steam games, one click away.
- Collects Amazon Luna redemption codes and tells you how many days each one
  has left before it expires.
- Gathers what Steam, GOG and Epic say you already own into a single page, so
  you stop opening a store page for a game you have had for years.
- Learns when each store tends to rotate its offers, and looks more often
  around those hours instead of polling all day.

WHAT IT DOES NOT DO

- No account, no sign-up, no server of ours. Your data stays in your
  browser unless you turn on an option that sends it.
- No telemetry. No install identifier, no crash reports, no usage statistics.
- It asks a store which games you already own only to avoid claiming twice and
  to fill your collection. The answer stays in your browser.
- It never works around a captcha or a rate limit. A security challenge hands
  control back to you and raises the tab.
- GOG and Steam claiming is off by default and stays off until you turn it on,
  because their agreements forbid automation. The extension shows you the offer
  and puts it one click away. The click is yours.

PRIVACY

Everything lives in your browser's local storage: the offer catalogue, your
settings, your history, your pending codes. Nothing is encrypted by the
extension and nothing is sent to us, because there is no us to send it to.

The extension asks the stores and a few public services for the list of free
games, ratings and covers. These requests carry your country, your language
and game titles. Phone alerts, sync between your computers and price
watching are off by default. The privacy policy lists every service contacted.

OPEN SOURCE

Free software under the GPL-3.0 licence. The engine is generated from readable
modules, and the build is verified
byte for byte on every commit. The published archives are reproducible: build
the same tag and you get the same SHA256.

Not affiliated with Epic Games, GOG, Amazon or Valve.
```

## Support and homepage

- Homepage: https://github.com/diasLamka/free-games-claimer-extension
- Support: https://github.com/diasLamka/free-games-claimer-extension/issues
- Privacy policy: https://github.com/diasLamka/free-games-claimer-extension/blob/main/store/privacy.md

## Screenshots

1280x800, invented games only, in `docs/images/`:

`capture-1-en.png` to `capture-5-en.png`, in that order (`-fr` for the French listing). Chrome also takes
`icone-fiche-128.png` (icon), `tuile-440x280.png` and `tuile-1400x560.png` (promo tiles).
Rebuild them with `node store/visuels/faire.mjs`, or save them from `store/visuels/visuels.html`.
