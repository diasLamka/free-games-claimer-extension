/* Ce qui a ete recupere, et comment le sortir de l'extension.
 *
 * Deux besoins qui n'ont rien a voir, mais qui lisent les memes donnees :
 *
 *   - un bilan lisible : combien de jeux, pour quelle valeur, ou. C'est la
 *     seule chose qui rende visible ce que l'extension a fait pendant qu'on ne
 *     regardait pas.
 *   - un export : l'historique et surtout LES CODES EN ATTENTE. Un code GOG
 *     perdu est un jeu perdu, et rien ne les sauvegarde aujourd'hui -- ni git,
 *     ni synchronisation. Une desinstallation les emporte.
 *
 * Le bilan est honnete sur ce qu'il ignore : beaucoup de recuperations sont
 * anterieures a la veille, ou viennent de magasins dont on n'a jamais connu la
 * valeur. Il compte donc separement ce qu'il a pu valoriser.
 *
 * Module pur.
 */
import { readWorth, readCurrency, UNKNOWN_CURRENCY } from './filters.js';
import { STORE_LABELS, STORES, normaliseTitle, worthSource } from './offer.js';

/** Statuts qui signifient « le jeu est a moi ». */
export const ACQUIRED_STATUSES = Object.freeze(['claimed', 'redeemed']);

/**
 * Une entree d'historique qui CONSTATE un jeu deja a vous, sans l'avoir pris.
 *
 * Le moteur l'ecrit sous le statut `claimed` -- le jeu est bien au compte --
 * mais avec un motif qui dit que l'extension n'y est pour rien : deja dans la
 * bibliotheque Epic, deja pris sur la liste Luna. Avant la 2.41.0, ce motif
 * etait ecrit en toutes lettres ; il est lu de la meme facon.
 *
 * Le bilan les compte a part. Les additionner aux reclamations faisait dire
 * « 340 jeux recuperes » a une extension qui en avait pris une douzaine.
 */
export const ALREADY_REASONS = Object.freeze(['ALREADY_OWNED', 'ALREADY_CLAIMED']);
const LEGACY_ALREADY = /deja marque comme recupere|\(deja reclame\)$/i;

export function alreadyYours(entry) {
  const reason = String((entry && entry.reason) || '');
  return ALREADY_REASONS.includes(reason) || LEGACY_ALREADY.test(reason);
}

/** Le meme titre, chez le meme magasin, a moins d'une semaine : une seule prise, vue par deux appareils. */
const SAME_CLAIM_MS = 7 * 24 * 3600 * 1000;

/** Cles d'historique du moteur, par nom de plateforme. */
export const PLATFORMS = Object.freeze({
  'Epic Games': STORES.EPIC,
  GOG: STORES.GOG,
  'Amazon Luna': STORES.AMAZON,
  Steam: STORES.STEAM,
  IndieGala: STORES.INDIEGALA,
});

/**
 * Rapproche une entree d'historique du catalogue de la veille, pour lui rendre
 * son titre et sa valeur.
 *
 * L'historique est indexe par slug (`slug:cardpocalypse`), le catalogue par
 * magasin et identifiant (`epic:cardpocalypse`) : le rapprochement est direct
 * quand la veille connaissait l'offre, et impossible sinon. Impossible n'est
 * pas grave -- on garde l'entree, sans valeur.
 */
export function matchHistory(key, store, catalog) {
  const nu = String(key).replace(/^(slug|offer|code):/, '');
  return (catalog && (catalog[`${store}:${nu}`] || catalog[`epic:${nu}`])) || null;
}

/**
 * Toutes les recuperations, la plus recente d'abord.
 *
 * `historiques` : { 'Epic Games': {...}, GOG: {...}, 'Amazon Luna': {...} }
 */
export function claimsMade(histories = {}, catalog = {}, { since = 0, library = {} } = {}) {
  const out = [];

  for (const [plateforme, store] of Object.entries(PLATFORMS)) {
    const histo = histories[plateforme] || {};
    for (const [key, e] of Object.entries(histo)) {
      if (!e || !e.ts || e.ts < since) continue;
      if (!ACQUIRED_STATUSES.includes(e.status)) continue;

      /* Deux sources, et l'ordre compte.
       *
       * Le catalogue est frais mais purge -- trente jours, puis quatre-vingt-dix.
       * Le registre (watch/library.js) fige titre et valeur A L'INSTANT de la
       * reclamation et ne disparait jamais. Il a ete ecrit exactement pour ce
       * cas, et le bilan ne l'avait jamais lu : passe la purge, les vieilles
       * reclamations perdaient leur titre et leur prix, c'est-a-dire au moment
       * ou l'une et l'autre servent le plus.
       *
       * Champ par champ, et non objet par objet : un catalogue qui connait le
       * titre mais pas le prix ne doit pas masquer le prix que le registre a
       * garde. */
      const known = matchHistory(key, store, catalog);
      const frozen = matchHistory(key, store, library);
      const worth = (known && known.worth) || (frozen && frozen.worth) || null;

      out.push({
        key,
        store,
        // Puis le titre que le moteur a lu sur la page (2.41.0).
        // L'echange d'un code n'a que son motif pour titre : la cle, elle, est le code.
        title: (known && known.title) || (frozen && frozen.title) || e.title || (/^code:/.test(key) ? e.reason : null) || null,
        worth: readWorth(worth),
        currency: readCurrency(worth),
        /* D'ou vient la valeur (2.103.0) : le catalogue si elle y est encore,
           sinon ce que le registre en a fige. Voir watch/bargain.js. */
        source: (known && known.worth) ? worthSource(known) : ((frozen && frozen.wsrc) || null),
        ts: e.ts,
        status: e.status,
        /* Trouve « deja a vous » ici parce qu'un autre PC venait de le prendre : c'est une prise (2.153.0). */
        already: alreadyYours(e) && !(frozen && frozen.taken === true),
        /* Pour « Deja recupere » (2.154.0) : l'image, le prix tel quel, l'appareil, et la premiere fois qu'on l'a su a vous. */
        image: (known && known.image) || (frozen && frozen.image) || null,
        price: worth,
        via: null,
        firstSeen: Math.min(e.ts, (frozen && frozen.ts) || e.ts),
      });
    }
  }

  /* Ce que les autres appareils ont pris (2.153.0). L'historique est celui de CE PC : sans cela, deux ordinateurs relies
     affichaient deux bilans. `via` ne se pose qu'a la reception ; une prise d'ici n'est donc jamais comptee deux fois, et le
     meme titre a moins d'une semaine est la meme prise sous un autre identifiant. */
  const ici = new Set(out.map((r) => `${r.store}:${String(r.key).replace(/^(slug|offer|code):/, '')}`));
  const titres = new Map();
  for (const r of out) {
    const n = r.title ? normaliseTitle(r.title) : '';
    if (n) titres.set(`${r.store}|${n}`, [...(titres.get(`${r.store}|${n}`) || []), r.ts]);
  }
  for (const [k, e] of Object.entries(library || {})) {
    if (!e || !e.via || !e.ts || e.ts < since || ici.has(k) || !ACQUIRED_STATUSES.includes(e.status || 'claimed')) continue;
    const n = e.title ? normaliseTitle(e.title) : '';
    if (n && (titres.get(`${e.store}|${n}`) || []).some((ts) => Math.abs(ts - e.ts) < SAME_CLAIM_MS)) continue;
    out.push({
      key: `slug:${e.id}`, store: e.store, title: e.title || null, worth: readWorth(e.worth), currency: readCurrency(e.worth),
      source: e.wsrc || null, ts: e.ts, status: e.status || 'claimed', already: e.already === true,
      image: e.image || null, price: e.worth || null, via: e.via, firstSeen: e.ts,
    });
  }

  return out.sort((a, b) => b.ts - a.ts);
}

/** Arrondi comptable, applique une fois a la fin plutot qu'a chaque addition. */
function roundTotals(totals) {
  const out = {};
  for (const [devise, montant] of Object.entries(totals)) {
    out[devise] = Math.round(montant * 100) / 100;
  }
  return out;
}

/**
 * Le bilan.
 *
 * `priced` compte les recuperations dont on connaissait la valeur : sans ce
 * chiffre, « 48 EUR pour 20 jeux » laisserait croire que les 20 ont ete
 * comptes, alors que la moitie sont anterieures a la veille.
 *
 * Les totaux sont rendus PAR DEVISE, et ne sont jamais additionnes entre eux.
 * Ce n'est pas du purisme : gamerpower publie des dollars, Epic publie la
 * devise du compte, et faire la somme des deux produirait un nombre qui ne
 * designe rien. Les convertir demanderait un taux que personne ici ne peut
 * verifier -- l'ancien code n'essayait meme pas, il collait un $ sur le tout.
 */
export function tally(rows = []) {
  let priced = 0;
  const totals = {};
  const byStore = {};
  const byMonth = {};

  /* Ce que l'extension a PRIS, d'un cote ; ce qu'elle a trouve deja a vous, de
     l'autre. Valeur, magasins et mois ne portent que sur le premier : un jeu
     que vous aviez deja ne vous a rien rapporte cette semaine. */
  const taken = rows.filter((l) => !l.already);

  for (const l of taken) {
    // Une valeur lisible dont la devise ne l'est pas reste une valeur : elle
    // compte, sous une devise qui s'affiche sans symbole.
    const devise = typeof l.worth === 'number' ? (l.currency || UNKNOWN_CURRENCY) : null;
    if (devise) {
      totals[devise] = (totals[devise] || 0) + l.worth;
      priced++;
    }

    const m = byStore[l.store] || { count: 0, totals: {} };
    m.count++;
    if (devise) m.totals[devise] = (m.totals[devise] || 0) + l.worth;
    byStore[l.store] = m;

    const month = new Date(l.ts).toISOString().slice(0, 7);
    byMonth[month] = (byMonth[month] || 0) + 1;
  }

  for (const stats of Object.values(byStore)) stats.totals = roundTotals(stats.totals);

  return {
    /** Reclamations faites par l'extension. */
    count: taken.length,
    /** Jeux trouves deja a vous, comptes a part. */
    already: rows.length - taken.length,
    priced,
    totals: roundTotals(totals),
    byStore,
    byMonth,
  };
}

/** Le magasin qui a le plus rapporte, pour une phrase d'une ligne. */
export function mainStore(summary) {
  const entryPairs = Object.entries(summary.byStore || {});
  if (!entryPairs.length) return null;
  const [store, stats] = entryPairs.sort((a, b) => b[1].count - a[1].count)[0];
  return { store, libelle: STORE_LABELS[store] || store, ...stats };
}

/* --------------------------------------------------------------- export */

/* 2 (2.74.0) : le bloc `backup`, cle de stockage par cle de stockage, que la
   restauration relit. Le reste du fichier ne change pas. */
export const EXPORT_FORMAT = 2;

/**
 * Tout ce qui merite de survivre a une desinstallation.
 *
 * Les codes en attente viennent en premier et sans filtre : ce sont les seules
 * donnees irremplacables du lot. Le reste se reconstruit en un cycle de veille.
 */
export function buildExport({
  codes = [],
  histories = {},
  catalog = {},
  library = {},
  sources = {},
  settings = {},
  filters = {},
  version = null,
  backup = null,
  now,
} = {}) {
  if (typeof now !== 'number') throw new TypeError('exporter : "maintenant" est obligatoire');

  const rows = claimsMade(histories, catalog, { library });

  return {
    exportFormat: EXPORT_FORMAT,
    exportedAt: new Date(now).toISOString(),
    extensionVersion: version,

    // Irremplacable : un code perdu est un jeu perdu.
    pendingCodes: codes,

    tally: tally(rows),
    claimsMade: rows,
    histories,
    settings,
    filters,

    // Le catalogue et l'etat des sources se reconstruisent seuls ; ils sont la
    // pour le diagnostic, pas pour la restauration.
    catalog,
    sources,

    // Ce que la restauration relit (2.74.0) : voir watch/full-backup.js.
    ...(backup ? { backup } : {}),
  };
}

/** Nom de fichier stable et trie chronologiquement. */
export function exportFileName(now) {
  const d = new Date(now).toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `free-games-claimer-${d}.json`;
}
