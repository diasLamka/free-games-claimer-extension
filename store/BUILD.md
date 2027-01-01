# Building ClaimMyGames from source

This archive is the source of the Firefox add-on **ClaimMyGames**. Public repository:
<https://github.com/diasLamka/free-games-claimer-extension>

## Requirements

- Any operating system (built on Windows 11, checked on Ubuntu by GitHub Actions).
- Node.js 22.2 or later: <https://nodejs.org/>. Node.js 24 is fine.
- Nothing to install: no dependency, no lockfile, no network access.

## Build

From the folder that contains this file:

```
node build/build.mjs
node build/package.mjs
```

The add-on is written to `dist/free-games-claimer-firefox-vX.Y.Z.zip`. Its files are identical to the
submitted ones. The script also writes the Chrome package, which differs only by its `manifest.json`.

## What is generated

Only two files. Nothing is minified or obfuscated.

| File in the add-on | Made from |
|---|---|
| `content/free-games-claimer.js` | the modules of `src/core/`, concatenated |
| `lib/i18n-tables.js` | `_locales/*/messages.json` |

Every other file is copied as is. `manifest.firefox.json` is renamed `manifest.json`.

There is no third-party library and no remote code. The fonts in `pages/fonts/` are under the OFL licence,
whose text is next to them.
