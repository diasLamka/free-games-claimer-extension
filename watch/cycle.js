/* Un cycle de veille : planifier, interroger, integrer, persister, annoncer.
 *
 * C'est le seul module de la veille qui touche a chrome.*, et encore : tout y
 * est injecte. Il n'appelle jamais Date.now() ni fetch directement, ce qui le
 * rend jouable de bout en bout dans les tests avec le faux chrome.
 *
 * L'ordre des operations n'est pas negociable, et chaque etape est la parce
 * qu'un mode d'echec la reclame :
 *
 *   1. rearmer le reveil AVANT le travail. Une alarme ponctuelle est detruite
 *      par le navigateur quand elle se declenche ; si le service worker meurt
 *      pendant le cycle, plus rien ne le relancerait jamais.
 *   2. persister le catalogue AVANT de notifier. Entre les deux, le worker peut
 *      mourir. On prefere perdre une notification qu'en envoyer deux.
 *   3. notifier ce qui n'a PAS de notifieLe, pas ce que le cycle appelle
 *      "nouveau". Le second se recalcule et double ; le premier est persiste.
 */
import { integrate, purgeExpired, openOffers } from './catalog.js';
import { KEY_OUTCOMES, noteOutcomesFromCatalog } from './outcomes.js';
import { NOTICE } from './notify-actions.js';
import { markWished } from './wishlist.js';
import { recurrenceIndex, markSecondChance } from './recurrence.js';
import { STATES, STORES, STORE_LABELS, isExpired, byUrgency, normaliseTitle, displayTitle } from './offer.js';
import { journalLines } from './checkout-reading.js';
import { claimableStoresFor, activeSourcesFor } from './sources/index.js';
import { steamGate } from './steam-claim.js';
import { indiegalaGate } from './indiegala.js';
import {
  schedule,
  afterSuccess,
  afterFailure,
  DEFAULTS as SCHEDULER_DEFAULTS,
} from './schedule/scheduler.js';
import { observe, learnedHotInstants, emptyStat } from './schedule/prediction.js';
import { projectDailyRun, startsOf } from './schedule/seasons.js';
import { readBreath, recordAttempt, heldKeys, localZone, decide as decideBreath } from './breath.js';
import { NAME as EPIC_SOURCE } from './sources/epic.js';
import { KEY_CANARY, observe as observeCanary, newAlerts, alertLine } from './canary.js';
import { KEY_CODES } from './backup.js';
import { isNetworkFailure } from './net.js';
import { KEY_LIBRARY, PLATFORM_STORES, ownedKeys, ownedKeyFor, readHistory } from './library.js';
import { KEY_DEJA, VIA as DEJA_VIA, readDeja, remember as rememberDeja, dejaKeys } from './deja.js';
import { accountOwns } from './owned-check.js';
import { TYPES as RELAY_TYPES, MAX_HELP_MS, ROLES as RELAY_ROLES, announce, maybeAlive, shareSync, appLink } from './relay.js';
import { KEY_SYNC, holdsLock, readSync, shareAll, syncAll } from './pc-sync.js';
import { ownedStoreKeys } from './collection.js';
import { refreshRates } from './rates.js';
import { currencyFor } from './locale.js';
import { split, baseGameMissing, rulesActive } from './filters.js';
import {
  MODES, decideAnnouncement, endingSoon, badgeCount, onlyWatched, inQuietHours, effectiveQuiet, lastChanceOffers,
} from './notify-policy.js';
import { PRIORITY, mobileMessage, phoneTarget, pushToPhone, wishedMessage } from './phone.js';
import { EVENTS as HOME_EVENTS, KEY_HOME_STATE, homeEvent, homeTarget, pushHome, shouldSendState } from './homeassistant.js';
import { t, intlLocale } from '../lib/i18n.js';
import { ratingLine } from './steam-ratings.js';
import { deferredDue } from './taste.js';
import { delayText } from './lookup.js';
import { failureOf } from './failure-report.js';
import { isSuccessVerdict } from './failure-diff.js';
import {
  claimOffer,
  hasRoom,
  recordClaim,
  VERDICTS,
  FINAL_VERDICTS,
  HUMAN_VERDICTS,
  MANUAL_VERDICTS,
  WAITING_VERDICTS,
  WAITING_RECHECK_MS,
  MAX_ATTEMPTS,
  nextAttemptAt,
  BUDGET_MS,
  sweepTabs,
  ASK_WAIT_MS,
  GONE_CONFIRM_MS,
  GONE_RECHECK_MS,
  alreadyAsked,
  KEY_STOP, killSwitch, LINK_WAIT_MS, reserveOffer, isReserved, inTurn, isDriving, releaseTab, tabUrl, KEY_TABS,
} from './claim.js';
import {
  readContext,
  writeCycle,
  writeReference,
  withLease,
  checkSchema,
  SCHEMA,
  KEYS,
  mergeCadence,
  readKeys,
} from './storage.js';

/**
 * Ce qu'il y a a PRENDRE maintenant (2.116.0) : les offres ouvertes des magasins
 * suivis, ni deja prises ni deja a nous. C'est la liste que la maison lit -- le
 * capteur « jeux a prendre » --, et le popup l'utilise pour son essai : ce que
 * l'automatisation recoit demain est ce qu'elle recoit au test. Pure.
 */
export function offersToTake({ catalog, now, settings, library, wishlist, steamWishlist, gogWishlist }) {
  const possede = ownedKeys(library || {}, normaliseTitle);
  const suivies = onlyWatched(openOffers(catalog || {}, now), settings && settings.watchedStores);
  return markWished(suivies, wishlist || [], normaliseTitle, steamWishlist || null, gogWishlist || null)
    .filter((o) => !FINAL_VERDICTS.includes(o.verdict)
      && o.alreadyOwned !== true
      && !possede.has(ownedKeyFor(o.store, normaliseTitle(o.title || ''))));
}

/**
 * Reclamations par cycle. Le service worker meurt au-dela de cinq minutes par
 * evenement ; une reclamation mesuree prend 23 secondes. Trois laisse une
 * marge confortable, et le plafond horaire fait le reste.
 */
export const MAX_CLAIMS_PER_CYCLE = 3;

/**
 * Arret d'urgence.
 *
 * Dans l'espace FGC_* et non veille:*, seule cle de la veille dans ce cas : le
 * MOTEUR doit la lire de facon synchrone avant chaque clic, et il ne connait que
 * cet espace. Le prix est une ligne dans ENGINE_KEYS de gm-shim.js ; le prix de
 * l'alternative serait un interrupteur auquel le moteur n'obeit pas.
 */
export { KEY_STOP };

/**
 * Une reponse est traitee comme liste complete seulement si elle est
 * credible. Sous ce ratio de la derniere taille connue, on la considere
 * partielle : une panne de deux cycles effacerait sinon la moitie du
 * catalogue, et le mecanisme concu pour rattraper les offres retirees
 * deviendrait celui qui les detruit.
 */
export const CREDIBLE_LIST_RATIO = 0.5;

/** Nombre maximum de lacunes d'observation conservees par source. */
const MAX_GAPS = 50;

/* --------------------------------------------------------------- notification */

/**
 * « 45 min », « 3 h 20 », « 7 j 2 h » : les unites du popup, par la table
 * (2.63.0). L'ancien « 3 h » ecrit en dur ne connaissait ni la langue ni les
 * jours -- une offre d'une semaine aurait dit « encore 168 h ».
 */
function readableHours(ms) {
  return delayText(ms, t);
}

/**
 * Les offres du catalogue qui n'ont jamais ete annoncees.
 *
 * `now` n'est pas optionnel par confort : l'etat EXPIRED n'est pose qu'au
 * passage d'un cycle, donc une offre finie depuis la rotation du jeudi 17 h
 * peut encore porter l'etat calcule au dernier passage. Sans consulter
 * l'horloge, on annoncait un jeu qui n'etait plus a prendre -- signale le
 * 2026-09-18, le lendemain d'une rotation.
 *
 * Une fin INCONNUE ne vaut pas une fin passee : `isExpired` rend false, et
 * l'offre reste annoncable. C'est voulu -- l'agregateur laisse huit offres sur
 * vingt sans date, et les taire serait pire que de les annoncer.
 */
const RETRY_DUE_MS = 15 * 60 * 1000;

export function toNotify(catalog, now, { filters = null, ownedIds = null } = {}) {
  if (typeof now !== 'number') throw new TypeError('aAnnoncer : "maintenant" est obligatoire');
  const sansBase = Boolean(filters && filters.skipNeedsBase);
  return Object.values(catalog || {}).filter(
    // Un DLC dont on n'a pas le jeu de base, l'option active (2.113.0) : retenu, pas perdu -- il s'annonce si l'option se coupe ou si le jeu est achete.
    (o) => !o.notifiedAt && o.state !== STATES.EXPIRED && !isExpired(o, now) && !(sansBase && baseGameMissing(o, ownedIds))
      // Deja a toi (pris au meme cycle, ou constate par le magasin) : rien a annoncer (2.144.0).
      && o.alreadyOwned !== true && !TAKEN_VERDICTS.includes(o.verdict),
  );
}

/**
 * Compose le message. Une notification par offre au-dela de trois, c'est un
 * harcelement : au-dela on resume.
 */
export function composeAnnouncement(offers, storeLabel, now = null, rating = null, taste = null, verdict = null) {
  if (offers.length === 1) {
    const o = offers[0];
    // Le libelle du magasin, pas son identifiant : « Epic Games Store » plutot
    // que « epic ». L'injection reste possible pour les tests.
    const store = storeLabel ? storeLabel(o.store) : (STORE_LABELS[o.store] || o.store);
    /* Le temps qui reste (2.63.0) : « Gratuit sur Epic Games Store · encore
       7 h ». C'est ce qui decide s'il faut s'en occuper maintenant. */
    const reste = typeof now === 'number' && typeof o.end === 'number' && o.end > now ? o.end - now : null;
    let texte = reste === null ? t('notifyOneStore', store) : t('notifyOneStoreLeft', store, readableHours(reste));
    /* Deuxieme chance (2.98.0) : la fois d'avant, en mots. */
    const chance = o.secondChance || null;
    if (chance) {
      const quand = Number.isFinite(chance.ts) ? new Date(chance.ts).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' }) : '';
      const ou = storeLabel ? storeLabel(chance.store) : (STORE_LABELS[chance.store] || chance.store);
      texte += `\n${t('notifySecondChanceLine', quand, ou)}`;
    }
    /* Vos gouts (2.99.0) : de quoi le jeu se rapproche, en mots. */
    if (Array.isArray(taste)) texte += `\n${taste.length ? t('tasteLine', taste.join(', ')) : t('tasteLineBare')}`;
    /* La note Steam (2.78.0), sur sa propre ligne : « Steam : Tres positives
       (84 %) ». C'est ce qui dit s'il vaut ses 20 Go. */
    /* Piege ou bonne affaire ? (2.103.0) : la note A-D et sa premiere raison. */
    const avecNote = rating ? `${texte}\n${ratingLine(rating)}` : texte;
    return {
      title: chance ? t('notifySecondChanceTitle', o.title) : t('notifyOneTitle', o.title),
      text: verdict ? `${avecNote}\n${verdict}` : avecNote,
    };
  }
  const titles = offers.slice(0, 3).map((o) => o.title).join(', ');
  const left = offers.length - 3;
  return {
    title: t('notifyManyTitle', String(offers.length)),
    text: left > 0 ? t('notifyManyBody', titles, String(left)) : titles,
  };
}

/* -------------------------------------------------------------- observation */

/**
 * Note l'intervalle pendant lequel une source n'a PAS ete observee.
 *
 * Sans ce journal, la couche B de la prediction apprendra le rythme de nos
 * propres sondages au lieu de celui du magasin -- le principal risque du
 * sous-systeme, identifie des le design.
 */
export function noteGap(sourceState, now, nominalStepMs) {
  const latest = sourceState.lastSuccess;
  if (!latest) return sourceState;
  if (now - latest < 2 * nominalStepMs) return sourceState;

  const gaps = [...(sourceState.gaps || []), { start: latest, end: now }];
  return { ...sourceState, gaps: gaps.slice(-MAX_GAPS) };
}

/* -------------------------------------------------------------------- cycle */

/**
 * Execute un cycle complet.
 *
 * `sources`     registre { nom: { decouvrir, listeComplete, intervalleMinimalMs } }
 * `notifier`    async ({ titre, texte, id }) -> void
 * `majBadge`    async (nombre) -> void
 * `journaliser` (niveau, message, details) -> void
 * `horsLigne`   () -> bool, pour ne pas compter une coupure reseau comme un
 *               echec de la source
 */
export async function runCycle({
  chrome,
  now,
  sources,
  fetch: fetchImpl,
  notify = async () => {},
  updateBadge = async () => {},
  record = () => {},
  offline = () => false,
  force = false,
  webLocks,
  /* Le fuseau de l'utilisateur, pour lire l'heure a laquelle un magasin pose des defis (voir watch/breath.js). */
  zone = localZone(),
  /**
   * Magasins ou l'extension a le droit de cliquer, SANS option. Steam n'y est
   * jamais : il n'y entre qu'a la lecture des reglages, si `steamAutoClaim`
   * est active (claimableStoresFor).
   */
  claimableStores = [],
  /**
   * La note Steam d'une offre, ou null (2.78.0). Demandee pour une annonce a
   * un seul jeu, juste avant de la faire ; le worker borne l'attente.
   */
  rateOffer = null,
  /**
   * Les noms des etiquettes qui rapprochent une offre de vos gouts (2.99.0), ou
   * null quand elle n'y est pas. Demandee apres la note, pour la meme annonce.
   */
  tasteOffer = null,
  /**
   * La ligne « Verdict B : ... » d'une annonce a un seul jeu (2.103.0), ou
   * null : voir watch/bargain.js. Demandee apres la note Steam, dont elle
   * depend (l'appid du jeu).
   */
  verdictOffer = null,
  /**
   * Silence intelligent (2.99.5) : rend les cles de catalogue des offres qui
   * ne ressemblent PAS aux gouts de l'utilisateur -- celles-la attendent le
   * resume au lieu de sonner. Absente ou en panne : tout sonne comme avant.
   */
  tasteDefer = null,
  /** Faux en test, ou quand l'utilisateur coupe la reclamation autonome. */
  autonomousClaim = true,
  maxReclamations = MAX_CLAIMS_PER_CYCLE,
  /** Le geste de reclamation, remplacable en test (voir claimWhatCanBe). */
  claim = undefined,
  /** Les regles de gout (2.128.0) : voir `ruleFacts` dans claimWhatCanBe. */
  ruleFacts = null,
  /** L'appel des magasins (2.142.0), pour le popup ouvert : voir watch/roll-call.js. Un temoin, jamais attendu. */
  roll = null,
}) {
  if (typeof now !== 'number') throw new TypeError('executerCycle : "maintenant" est obligatoire');

  /* Arret d'urgence : avant tout, y compris avant la verification de schema.
     Un interrupteur qui demande a l'extension de ne rien faire ne doit pas
     commencer par ecrire un numero de version. */
  const stop = await chrome.storage.local.get(KEY_STOP);
  if (stop[KEY_STOP] === true) {
    record('warn', 'arret d\'urgence actif : cycle annule');
    return { stopped: true, reason: 'arret d\'urgence' };
  }

  const schema = await checkSchema(chrome);
  if (schema.state === SCHEMA.TOO_RECENT) {
    record('error', 'veille arretee : ' + schema.message);
    return { stopped: true, reason: schema.message };
  }

  const result = await withLease(chrome, 'veille-cycle', async () => {
    /* Le relais (2.87.0), AVANT toute lecture (2.153.0) : ce que le telephone et les autres PC ont pris entre au registre, et
       leurs filtres et reglages au stockage, avant que ce cycle ne les lise. Il se lit meme quand la recuperation autonome est
       coupee -- un PC qui ne fait que regarder doit savoir ce qui est deja pris. Sans association, rien ne change. */
    let relais = null;
    if (fetchImpl && !offline()) {
      try {
        const { [KEYS.OFFERS]: connu } = await chrome.storage.local.get(KEYS.OFFERS);
        relais = await syncAll({ chrome, fetch: fetchImpl, now, record, catalog: connu || {} });
      } catch (e) {
        record('warn', `relais : ${(e && e.message) || e}`);
      }
    }
    const ctx = await readContext(chrome);

    /* `force` vaut true -- tout interroger, comme « Verifier maintenant » --
       ou une LISTE de sources a forcer, ce que demande la sentinelle.
       La distinction n'est pas cosmetique : forcer toutes les sources pour en
       reparer une seule ferait payer les saines pour la cassee, et sur des API
       tierces c'est exactement le trafic qu'on ne veut pas produire. */
    const forceAll = force === true;
    const forcedList = Array.isArray(force) ? force.filter((n) => sources[n]) : null;

    // La source Steam s'active avec l'option Steam : elle seule donne le paquet.
    const actives = activeSourcesFor(ctx.settings);
    /* `onlyWhenActive` : une source couteuse, qu'on n'interroge pour un
       magasin non suivi ni par un cycle, ni par « Verifier maintenant ». */
    const names = Object.keys(sources).filter(
      (n) => (forceAll && (!sources[n].onlyWhenActive || actives.includes(n)))
        || (forcedList ? forcedList.includes(n) : actives.includes(n)),
    );

    /* Le souffle (2.121.0) : les recuperations qui attendent une heure plus calme. Elles ne comptent pas comme « en attente »
       (sinon la source serait interrogee toutes les dix minutes pour rien), et leur fin d'attente reveille le cycle. */
    const planFor = (states, cat, chase = true) => {
    const souffle = breathHolds(cat, ctx.settings.breathe !== false ? readBreath(ctx.breath) : null, now, zone);

    return schedule({
      sources: names,
      states,
      settings: ctx.settings,
      rulesBySource: ctx.schedules,
      windowsBySource: Object.fromEntries(names.map((n) => [n, [
        // Ce que la source annonce elle-meme (Epic publie ses ouvertures)...
        ...windowInstants(states[n] && states[n].announcedWindows),
        // ...et ce que la couche apprenante a deduit de l'historique.
        ...learnedHotInstants((ctx.stats && ctx.stats[n]) || emptyStat(), now),
        /* ...et, pour Epic, le lendemain d'un regime quotidien (les quinze
           jours de cadeaux de decembre) : trois ouvertures d'un jour d'ecart,
           annoncees ou deja faites, font attendre la suivante. */
        ...(n === EPIC_SOURCE
          ? projectDailyRun([
            ...windowInstants(states[n] && states[n].announcedWindows),
            ...startsOf(cat, n, now),
          ], now)
          : []),
        // ...et la fin de l'attente des recuperations que le souffle retient : le cycle se reveille pour elles.
        ...(souffle.untils[n] || []),
      ]])),
      chasesBySource: Object.fromEntries(
        names.map((n) => [n, chase && hasPendingOffers(cat, n, now, souffle.keys)]),
      ),
      minIntervals: Object.fromEntries(
        names.map((n) => [n, sources[n].minIntervalMs || 0]),
      ),
      now,
    });
    };
    const plan = planFor(ctx.sources, ctx.catalog);

    // Forcer, c'est passer outre le recul et le plan -- le seul interet d'une
    // reprise en main, qu'elle vienne d'un bouton ou de la sentinelle.
    const toQuery = (forceAll || forcedList) ? names : plan.dueList;
    record('info', `cycle : ${toQuery.length} source(s) a interroger`, {
      dueList: toQuery,
      nextWake: plan.nextWake,
    });

    /* Avant tout : rattraper ce qu'un worker mort a laisse en plan. Une
       reclamation interrompue reste marquee CLAIMING pour toujours sinon, et
       l'offre n'est plus jamais candidate. */
    const rattrapage = reclaimAbandoned(ctx.catalog, now, BUDGET_MS, isReserved);
    if (rattrapage.recovered) {
      record('warn', `${rattrapage.recovered} reclamation(s) interrompue(s) rattrapee(s)`);
    }
    let catalog = rattrapage.catalog;
    /* Ce que le stockage contenait quand nous l'avons lu : chaque ecriture ne
       repose que ce que le cycle a change depuis (voir mergeCatalog). */
    let base = ctx.catalog;
    const persist = async (rest = {}) => {
      await writeCycle(chrome, { ...rest, catalog, base });
      base = { ...catalog };
    };
    const sourceStates = { ...ctx.sources };
    // Les cycles du jour (UTC), pour le plafond.
    const day = new Date(now).toISOString().slice(0, 10);
    const cycles = { day, n: 1 + ((ctx.state.cycles && ctx.state.cycles.day === day && ctx.state.cycles.n) || 0) };

    /* Le prochain reveil, recalcule APRES la lecture : le plan d'avant ignorait la
       fenetre qu'Epic venait d'annoncer (le jeudi arrivait avec des heures de retard)
       et les essais promis. Sans la poursuite de dix minutes, qui multiplierait les cycles. */
    const wakeAfter = async (cat) => {
      const after = planFor(sourceStates, cat, false);
      const openings = names.includes(EPIC_SOURCE)
        ? windowInstants(sourceStates[EPIC_SOURCE] && sourceStates[EPIC_SOURCE].announcedWindows).filter((t) => t > now)
        : [];
      let deja = null;
      try { deja = (await chrome.storage.local.get(KEY_DEJA))[KEY_DEJA] || null; } catch { deja = null; }
      return wakeInstant({
        /* Une source encore « due » apres le cycle (coupure reseau, echec non compte) ne donne aucun instant : sans ce rappel, la
           veille pouvait dormir jusqu'a la prochaine ouverture annoncee, des jours plus tard (2.144.0). */
        instants: [plan.nextWake, after.nextWake, after.dueList && after.dueList.length ? now + RETRY_DUE_MS : null],
        openings,
        now,
        catalog: cat,
        filters: ctx.filters,
        claimableStores: claimableStoresFor(ctx.settings, claimableStores),
        watchedStores: ctx.settings.watchedStores,
        owned: new Set([...ownedKeys(ctx.library || {}, normaliseTitle), ...dejaKeys(readDeja(deja, now))]),
        ownedIds: ctx.collection ? ownedStoreKeys(ctx.collection) : null,
        autonomous: autonomousClaim && ctx.settings.autonomousClaim !== false && !(await killSwitch(chrome)),
        spent: cycles.n,
      });
    };
    const stats = { ...ctx.stats };
    const anomalies = [];
    // Les echecs de ce cycle, pour juger ensemble s'il s'agit d'une coupure reseau (2.99.4).
    const echecs = [];

    if (roll) roll.open(toQuery);
    /* Une source qui ouvre une page du magasin (Luna) peut attendre deux minutes : elle passe
       en dernier, et ce que les autres ont trouve s'affiche sans l'attendre (2.161.2). */
    const lente = (name) => Boolean(sources[name] && sources[name].opensPage);
    const ordre = [...toQuery.filter((n) => !lente(n)), ...toQuery.filter(lente)];
    for (const name of ordre) {
      const source = sources[name];
      if (lente(name)) await persist();
      let state = sourceStates[name] || {};

      let r;
      try {
        /* Le pays et la langue ne concernent qu'Epic -- seul magasin a exposer
           ces parametres. Les autres sources les ignorent, et c'est plus sain
           que de leur inventer une option qu'elles n'honoreraient pas. */
        r = await source.discover({
          chrome,
          fetch: fetchImpl,
          now,
          country: ctx.locale && ctx.locale.country,
          lang: ctx.locale && ctx.locale.lang,
          /* Lire ce que le compte possede demande les cookies de la session,
             et SECURITY.md promet que l'extension ne lit jamais un compte de
             sa propre initiative. Seule l'option de reclamation le justifie :
             elle en a besoin pour ne pas reclamer deux fois. La detection,
             elle, se contente d'une recherche publique.

             Compare a `true`, jamais a la veracite : ce qui declenche une
             requete porteuse de cookies merite la meme severite que
             claimableStoresFor. Les sources qui ne connaissent pas cette
             option l'ignorent. */
          withOwned: ctx.settings && ctx.settings.steamAutoClaim === true,
        });
      } catch (e) {
        r = { offers: [], errors: [(e && e.message) || String(e)] };
      }

      const failure = r.errors && r.errors.length > 0 && r.offers.length === 0;
      if (roll) roll.answer(name, !failure);

      if (failure) {
        // Une coupure reseau n'est pas une panne de la source : la compter
        // gelerait la veille six heures juste au moment ou l'utilisateur
        // rouvre son portable.
        if (offline()) {
          record('warn', `${name} : hors ligne, echec non compte`, { errors: r.errors });
        } else {
          const avant = state;
          state = afterFailure(state, now, r.errors.join(' ; '));
          echecs.push({ name, avant, reseau: r.errors.every(isNetworkFailure) });
          record('warn', `${name} : echec`, { errors: r.errors, failures: state.consecutiveFailures });
        }
        sourceStates[name] = { ...state, lastCycle: now, lastError: r.errors.join(' ; ') };
        continue;
      }

      // Credibilite de la liste avant d'en tirer des disparitions.
      const currentSize = r.offers.length;
      const knownSize = state.lastSize;

      /*
       * « Liste complete » est un FAIT PAR REPONSE quand la source en publie
       * un, et seulement une promesse statique sinon.
       *
       * GOG porte `page` et `totalPages` dans sa reponse : il dit lui-meme si
       * elle tient sur une page. Croire la reponse vaut mieux que deviner le
       * nom d'un parametre de pagination -- et le jour ou elle annonce
       * plusieurs pages, la veille cesse d'elle-meme d'en conclure des
       * disparitions, ce cycle-la seulement.
       */
      const announced = typeof r.complete === 'boolean' ? r.complete : null;
      const claimsComplete = announced === null ? Boolean(source.completeList) : announced;

      const credible = claimsComplete
        && Array.isArray(r.offers)
        && (knownSize === undefined
          || currentSize >= Math.floor(knownSize * CREDIBLE_LIST_RATIO));

      if (announced === false) {
        // La mesure que ROADMAP.md attendait, prise en marche.
        record('info', `${name} : reponse partielle annoncee (plusieurs pages), aucune disparition conclue ce cycle`);
      }

      if (claimsComplete && !credible) {
        anomalies.push(`${name} : liste tombee de ${knownSize} a ${currentSize}, traitee comme partielle`);
        record('warn', anomalies[anomalies.length - 1]);
      }

      state = noteGap(state, now, SCHEDULER_DEFAULTS.horizonMs / 7);

      const integration = integrate(catalog, r.offers, {
        now,
        source: name,
        completeList: credible,
        /*
         * Le magasin sur lequel cette source fait autorite, quand elle en
         * designe un. C'est ce qui permet au balayage de reconnaitre une
         * offre Epic decouverte par l'agregateur : son champ `source` dit
         * « gamerpower » pour toujours, mais son `store` dit « epic ».
         */
        store: source.authoritativeFor || null,
      });
      catalog = integration.catalog;

      // La couche apprenante n'apprend que sur les NOUVELLES offres : une offre
      // deja connue, revue a chaque cycle, gonflerait la case de nos propres
      // heures de sondage -- exactement le biais que la conception combat.
      for (const fresh of integration.freshOffers) {
        stats[name] = observe(stats[name] || emptyStat(), fresh, {
          now,
          lastEmptyPoll: state.lastSuccess ?? null,
          /* Le fuseau ou l'heure de publication de cette source veut dire
             quelque chose. Sans lui, les cases restent en UTC et glissent
             d'une heure a chaque changement d'heure -- soit, pour une source
             hebdomadaire, trois semaines a reapprendre deux fois par an. */
          zone: source.zone || null,
        });
      }

      state = afterSuccess(state, now);
      sourceStates[name] = {
        ...state,
        lastSuccess: now,
        lastCycle: now,
        lastError: null,
        lastSize: currentSize,
        // Epic annonce ses prochaines ouvertures : gardees entieres, avec
        // titre et vignette. L'ordonnanceur n'en lit que l'instant ; le popup
        // s'en sert pour montrer ce qui arrive.
        announcedWindows: (r.nextWindows || []).slice(0, 12),
      };

      record('info', `${name} : ${r.offers.length} offre(s), ${integration.freshOffers.length} nouvelle(s)`, {
        dropped: (r.dropped || []).length,
        vanished: integration.vanished.length,
        expired: integration.expired.length,
      });
    }

    // Tout le monde a repondu : ce qui suit (les recuperations) a son propre temoin.
    if (roll) roll.close();

    /* Plusieurs sources ont echoue ENSEMBLE, toutes de la meme facon reseau
       (« Failed to fetch », un delai depasse) : c'est le reseau, pas elles.
       Au reveil d'un portable, `navigator.onLine` est deja vrai alors que le wifi
       ne l'est pas encore -- la garde `offline()` n'y voit rien, et trois
       cycles de ce genre ouvraient « la source X echoue depuis un moment ».
       Un seul echec, lui, reste compte : on ne sait pas s'il est la source. */
    if (echecs.length >= 2 && echecs.length === toQuery.length && echecs.every((e) => e.reseau)) {
      for (const e of echecs) sourceStates[e.name] = { ...e.avant, lastCycle: now, lastError: sourceStates[e.name].lastError };
      record('warn', `${echecs.length} sources ont echoue ensemble, sur le reseau : coupure, echecs non comptes`);
    }

    const { catalog: purge } = purgeExpired(catalog, { now });
    catalog = purge;

    // Un code echange depuis le dernier cycle : son offre n'a plus rien a donner.
    const lus = await readKeys(chrome, [KEY_CODES, 'FGC_history_GOG']);
    const codes = settleSpentCodes(catalog, lus[KEY_CODES], now, lus['FGC_history_GOG']);
    catalog = codes.catalog;
    for (const title of codes.settled) record('info', `${title} : le code n'est plus en attente, offre close`);

    /* ---- amorcage : le premier cycle ne notifie pas ---- */

    const pending = toNotify(catalog, now, { filters: ctx.filters, ownedIds: ctx.collection ? ownedStoreKeys(ctx.collection) : null });
    let announcements = [];
    let nextState = { ...ctx.state };

    if (!ctx.state.booted) {
      // On marque tout comme deja annonce, sans rien envoyer. L'agregateur rend
      // une vingtaine d'offres en cours, dont certaines publiees il y a des
      // annees : les annoncer toutes a l'installation ferait couper les
      // notifications, et cette erreur-la ne se rattrape pas.
      for (const o of pending) catalog[o.catalogKey] = { ...o, notifiedAt: now };
      nextState.booted = true;
      record('info', `amorcage : ${pending.length} offre(s) enregistrees sans notification`);
    } else {
      /* Ce que l'utilisateur ATTENDAIT passe devant, et echappe au resume :
         un jeu guette depuis des mois ne se noie pas dans « 5 jeux gratuits ».
         Le drapeau est derive a la lecture, jamais persiste. */
      /* Deuxieme chance (2.98.0) : ce que l'histoire de l'utilisateur dit qu'il
         avait rate. Derive ici, a chaque cycle, de ses issues et de son registre. */
      const histoire = recurrenceIndex({ outcomes: ctx.outcomes || {}, library: ctx.library || {}, normalise: normaliseTitle });
      announcements = byUrgency(markSecondChance(markWished(pending, ctx.wishlist, normaliseTitle, ctx.steamWishlist, ctx.gogWishlist), histoire, normaliseTitle, now), now);
    }

    const unseen = openOffers(catalog, now).filter((o) => !o.seen).length;
    nextState = {
      ...nextState,
      lastCycle: now,
      nextCycle: await wakeAfter(catalog),
      cycles,
      lastError: anomalies.length ? anomalies.join(' | ') : null,
      unseen,
    };

    /* Le taux du jour, pour afficher en euros ce que l'agregateur publie en
       dollars. Une panne de taux ne fait jamais echouer un cycle : le pire
       qu'elle produise est un montant affiche dans sa devise d'origine. */
    const rateRun = await refreshRates({
      now,
      stored: ctx.rates,
      fetch: fetchImpl,
      record,
      // La devise visee suit le pays choisi, au lieu d'etre l'euro en dur.
      base: currencyFor(ctx.locale && ctx.locale.country),
    });

    /* Figer l'issue de ce qui vient de se terminer, AVANT que la purge de
       quatre-vingt-dix jours n'emporte l'entree. Passe ce delai, ni le titre
       ni la valeur n'existent plus nulle part : c'est la seule fenetre.
       
       On balaie le catalogue entier plutot que les listes rendues par
       l'integration. Une offre devient terminale par trois chemins -- sa date
       passe, elle disparait de sa source, une reclamation la resout -- et
       suivre les trois separement offrirait trois occasions d'en oublier un,
       sans que rien ne le signale. Le balayage est sur parce que la premiere
       issue gagne : repasser sur une offre deja figee ne coute qu'une
       comparaison. */
    const acquis = ownedKeys(ctx.library || {}, normaliseTitle);
    // Relues ici : une synchro lancee par le popup a pu en apporter pendant que les sources repondaient.
    const { [KEY_OUTCOMES]: figees } = await chrome.storage.local.get(KEY_OUTCOMES);
    const issues = noteOutcomesFromCatalog(figees || {}, catalog, { now, obtained: (o) => obtainedHere(o, ctx.library, acquis) });
    if (issues.added) record('info', `${issues.added} issue(s) figee(s)`);

    // Persister AVANT de notifier. Une mort du worker entre les deux coute une
    // notification, pas une offre.
    await persist({
      outcomes: issues.added ? issues.outcomes : undefined,
      sources: sourceStates,
      state: nextState,
      stats,
      rates: rateRun.changed ? rateRun.rates : undefined,
    });

    /* ---- annonce ---- */

    /* Les magasins que l'utilisateur ne suit pas restent au CATALOGUE mais ne
       declenchent rien. Les retirer du catalogue ferait qu'activer un magasin
       n'y montrerait rien avant le cycle suivant ; les annoncer quand meme
       reviendrait a ignorer le reglage. */
    const suivies = onlyWatched(announcements, ctx.settings.watchedStores);

    /* Silence intelligent (2.99.5) : ce qui ne ressemble pas aux gouts attend le
       resume. Un jeu attendu ou une deuxieme chance ne l'est JAMAIS, et sans
       notifications il n'y a rien a differer. */
    let differes = [];
    if (typeof tasteDefer === 'function' && suivies.length && ctx.settings.notifyMode !== MODES.OFF) {
      try {
        const cles = new Set(await tasteDefer(suivies));
        differes = suivies.filter((o) => cles.has(o.catalogKey) && !o.wished && !o.secondChance);
      } catch (e) {
        record('warn', 'silence intelligent : tri impossible, tout sonne', e);
      }
    }
    const watched = differes.length ? suivies.filter((o) => !differes.includes(o)) : suivies;

    const decision = decideAnnouncement({
      mode: ctx.settings.notifyMode,
      quiet: effectiveQuiet(ctx.settings),
      now,
      count: watched.length,
      lastDigestAt: ctx.state.lastDigestAt ?? null,
    });

    /* Un jeu ATTENDU ne se noie pas dans « 5 jeux gratuits ».
     *
     * C'est la difference entre savoir qu'il y a des offres et savoir que
     * CELLE-LA est arrivee. Le resume quotidien reste le bon comportement pour
     * le tout-venant ; il devient le mauvais des l'instant ou la liste porte
     * quelque chose que l'utilisateur guettait. `byUrgency` l'a deja mis en
     * tete, donc la notification individuelle parle bien de lui. */
    const attendu = watched.some((o) => o.wished || o.secondChance);
    if (attendu && decision.digest) {
      decision.digest = false;
      record('info', 'un jeu attendu est annonce a part');
    }

    if (decision.notify) {
      const first = watched[0];
      let note = null;
      if (!decision.digest && watched.length === 1 && typeof rateOffer === 'function') {
        try { note = await rateOffer(first); } catch { note = null; }
      }
      let gout = null;
      if (!decision.digest && watched.length === 1 && typeof tasteOffer === 'function') {
        try { gout = await tasteOffer(first); } catch { gout = null; }
      }
      let verdict = null;
      if (!decision.digest && watched.length === 1 && typeof verdictOffer === 'function') {
        try { verdict = await verdictOffer(first); } catch { verdict = null; }
      }
      const { title, text } = decision.digest
        ? { title: t('notifyDigestTitle', String(watched.length)), text: watched.map((o) => o.title).join(', ') }
        : composeAnnouncement(watched, null, now, note, gout, verdict);
      // Le lien de la premiere offre annoncee : cliquer la notification doit
      // mener a l'offre, pas a une page d'accueil.
      await notify({
        title,
        text,
        id: `veille-${now}`,
        url: first.url || first.resolveUrl || null,
        /* Le genre commande les boutons, la cle designe SUR QUOI ils agissent.
           Sans la seconde, un bouton « Recuperer » cliqué trois heures plus
           tard ne saurait pas de quelle offre on parle : le service worker a
           tout oublie entre-temps. */
        kind: NOTICE.OFFER,
        catalogKey: first.catalogKey,
        /* La jaquette de la premiere offre (2.63.0) -- pas pour un resume,
           qui parle de plusieurs jeux a la fois. */
        image: decision.digest ? null : (first.image || null),
      });
    }

    /* Le telephone (2.47.0) : les jeux ATTENDUS seulement.
     *
     * Ils partent quand l'annonce est tranchee -- dite, ou tue parce que
     * l'utilisateur a coupe les notifications de l'ordinateur -- et jamais
     * en heures calmes, ou `hold` les garde pour le cycle suivant. C'est ce
     * qui fait partir chaque jeu attendu UNE fois : `notifiedAt`, pose plus
     * bas dans les memes conditions, le retire des annonces suivantes. */
    const tel = phoneTarget(ctx.phone);
    if (tel && tel.wished && !decision.hold) {
      const msg = wishedMessage(watched.filter((o) => o.wished), {
        title: (titre) => t('phoneWishedTitle', titre),
        line: (o) => `${o.title} -- ${STORE_LABELS[o.store] || o.store}`,
      });
      if (msg && fetchImpl) await pushToPhone({ chrome, fetch: fetchImpl, target: tel, msg, now, record, why: 'jeu attendu' });
    }

    /* Les jeux mobiles d'Epic (2.57.0) : ils se recuperent SUR le telephone,
       c'est donc la qu'ils arrivent -- une fois, comme les jeux attendus, et
       jamais en double avec eux. */
    if (tel && tel.mobile && !decision.hold) {
      const msg = mobileMessage(
        watched.filter((o) => o.store === STORES.EPIC_MOBILE && !(tel.wished && o.wished)),
        {
          title: (titre) => t('phoneMobileTitle', titre),
          line: (o) => `${o.title}${o.platforms ? ` -- ${o.platforms}` : ''}`,
        },
      );
      if (msg && fetchImpl) await pushToPhone({ chrome, fetch: fetchImpl, target: tel, msg, now, record, why: 'jeu mobile Epic' });
    }

    /* La maison (2.116.0) : Home Assistant. Tout ce qui vient d'etre annonce
       sur un magasin suivi, MEME en heures calmes ou notifications coupees --
       c'est l'automatisation qui decide de ce qu'elle en fait, et le message dit
       `quiet` pour qu'elle puisse s'en servir. Jamais a l'amorcage : `suivies`
       est vide tant que le premier cycle n'a pas eu lieu. */
    const maison = homeTarget(ctx.home);
    const aPrendre = () => offersToTake({
      catalog, now, settings: ctx.settings, library: ctx.library,
      wishlist: ctx.wishlist, steamWishlist: ctx.steamWishlist, gogWishlist: ctx.gogWishlist,
    });
    const quietNow = inQuietHours(effectiveQuiet(ctx.settings), now);
    if (maison && fetchImpl && suivies.length) {
      await pushHome({
        chrome, fetch: fetchImpl, target: maison, now, record, why: 'nouvelles offres',
        corps: homeEvent(HOME_EVENTS.NEW, { offers: aPrendre(), fresh: suivies, now, quiet: quietNow, labels: STORE_LABELS, rates: ctx.rates }),
      });
    }

    /* ---- rappel avant expiration ---- */

    // Une offre qui se termine bientot et qui n'a pas ete traitee merite un
    // second signal : la premiere notification a pu tomber pendant la nuit. Le
    // seuil est un reglage ; a zero, pas de rappel.
    const closing = endingSoon(onlyWatched(openOffers(catalog, now), ctx.settings.watchedStores), {
      now,
      hours: ctx.settings.reminderHours,
      isFinal: (v) => FINAL_VERDICTS.includes(v),
    }).filter((o) => o.alreadyOwned !== true && o.notifiedAt !== now
      && !ownedKeys(ctx.library || {}, normaliseTitle).has(ownedKeyFor(o.store, normaliseTitle(o.title || ''))));

    const remind = decideAnnouncement({
      mode: ctx.settings.notifyMode,
      quiet: effectiveQuiet(ctx.settings),
      now,
      // Un rappel n'attend pas le resume quotidien : l'offre se termine avant.
      count: ctx.state.booted ? closing.length : 0,
      lastDigestAt: null,
    });

    if (remind.notify) {
      const reminded = { ...catalog };
      for (const o of closing) reminded[o.catalogKey] = { ...reminded[o.catalogKey], remindedAt: now };
      catalog = reminded;
      await persist();

      const name = closing[0].title;
      const left = readableHours(closing[0].end - now);
      await notify({
        title: t('notifyEndingTitle', closing.length === 1 ? name : `${name} +${closing.length - 1}`),
        text: t('notifyEndingBody', left),
        id: `expire-${now}`,
        url: closing[0].url || closing[0].resolveUrl || null,
        /* Un rappel ne propose PAS de reporter : l'offre se termine dans
           quelques heures, et reporter reviendrait a la refuser en croyant
           gagner du temps. Voir watch/notify-actions.js. */
        kind: NOTICE.REMINDER,
        catalogKey: closing[0].catalogKey,
        image: closing[0].image || null,
      });
    }

    /* ---- la derniere chance, au telephone (2.90.0) ----

       Un jeu ATTENDU finit dans les trois heures et n'est toujours pas a nous :
       une alerte urgente, une fois par offre. Avec l'option « jeux attendus »,
       jamais en heures calmes -- c'est le choix de l'utilisateur, meme la. */
    if (tel && tel.wished && fetchImpl && ctx.state.booted && !inQuietHours(effectiveQuiet(ctx.settings), now)) {
      const possede = ownedKeys(ctx.library || {}, normaliseTitle);
      const derniers = lastChanceOffers(
        markWished(onlyWatched(openOffers(catalog, now), ctx.settings.watchedStores), ctx.wishlist, normaliseTitle, ctx.steamWishlist, ctx.gogWishlist),
        {
          now,
          isFinal: (v) => FINAL_VERDICTS.includes(v),
          owned: (o) => possede.has(ownedKeyFor(o.store, normaliseTitle(o.title || ''))),
        },
      );
      if (derniers.length) {
        const r = await pushToPhone({
          chrome,
          fetch: fetchImpl,
          target: tel,
          msg: {
            title: t('phoneLastChanceTitle', derniers[0].title),
            message: derniers.map((o) => `${o.title} -- ${STORE_LABELS[o.store] || o.store} -- ${t('notifyEndingBody', readableHours(o.end - now))}`).join('\n'),
            priority: PRIORITY.URGENT,
            tags: ['alarm_clock'],
            click: derniers[0].url || derniers[0].resolveUrl || null,
            image: derniers[0].image || null,
          },
          now,
          record,
          why: 'derniere chance',
        });
        // Une alerte ratee repart au cycle suivant : on ne marque que ce qui est parti.
        if (r.ok) {
          const marque = { ...catalog };
          for (const o of derniers) marque[o.catalogKey] = { ...marque[o.catalogKey], lastChanceAt: now };
          catalog = marque;
          await persist();
        }
      }
    }

    await updateBadge(badgeCount({
      mode: ctx.settings.badgeMode,
      unseen,
      offers: openOffers(catalog, now),
      now,
    }));

    /* `notifiedAt` marque ce qui a ete annonce. En heures calmes, ou avant
       l'heure du resume, on ne le pose PAS : c'est exactement ce qui fait la
       difference entre differer une annonce et la perdre. */
    if (watched.length && !decision.hold) {
      const timestamped = { ...catalog };
      for (const o of watched) timestamped[o.catalogKey] = { ...timestamped[o.catalogKey], notifiedAt: now };
      catalog = timestamped;
      await persist();
    }

    if (decision.digest && decision.notify) {
      nextState.lastDigestAt = now;
      await writeCycle(chrome, { state: nextState });
    }

    /* Le resume de ce qu'on a mis de cote (2.99.5) : quand la plus ancienne attend
       depuis douze heures, ou qu'une va finir dans six -- et jamais en heures
       calmes. Rien n'est marque tant qu'il n'est pas parti : differer n'est pas
       perdre. */
    if (differes.length) {
      const d = decideAnnouncement({
        mode: MODES.DIGEST,
        quiet: effectiveQuiet(ctx.settings),
        now,
        count: deferredDue(differes, now) ? differes.length : 0,
        lastDigestAt: null,
      });
      if (d.notify) {
        await notify({
          title: t('notifyDigestTitle', String(differes.length)),
          text: differes.map((o) => o.title).join(', '),
          id: `veille-tri-${now}`,
          url: differes[0].url || differes[0].resolveUrl || null,
          kind: NOTICE.OFFER,
          catalogKey: differes[0].catalogKey,
          image: null,
        });
        const marque = { ...catalog };
        for (const o of differes) marque[o.catalogKey] = { ...marque[o.catalogKey], notifiedAt: now };
        catalog = marque;
        await persist();
        record('info', `silence intelligent : ${differes.length} jeu(x) hors de vos gouts, annonces en resume`);
      } else {
        record('info', `silence intelligent : ${differes.length} jeu(x) hors de vos gouts attendent le resume`);
      }
    }

    /* ---- reclamation autonome ---- */

    let claims = [];
    let cadence = ctx.cadence;

    if (autonomousClaim && ctx.settings.autonomousClaim !== false) {
      // Lu en tete de cycle : ce que les autres appareils ont pris y est deja, et ce qu'ils prennent est dans `held`.
      const library = ctx.library;
      // Les magasins ou ce PC utilise un autre compte : ses prises n'y regardent que lui.
      const aPart = relais ? readSync((await chrome.storage.local.get(KEY_SYNC))[KEY_SYNC]).skip : [];
      /* Le telephone demande de l'aide (2.89.0) : une verification humaine
         l'arrete sur ces jeux. Le PC, lui, passe peut-etre : leur recul est
         efface, ils sont tentes des ce cycle. */
      if (relais && relais.help && relais.help.length) {
        const r = retryHelped(catalog, relais.help, { now });
        if (r.keys.length) {
          catalog = r.catalog;
          record('info', `relais : le telephone demande de l'aide pour ${r.keys.length} jeu(x), le PC s'en charge`);
        }
      }
      const result = await claimWhatCanBe({
        chrome,
        now,
        catalog,
        base,
        filters: ctx.filters,
        claimableStores: claimableStoresFor(ctx.settings, claimableStores),
        fetch: fetchImpl,
        // Un magasin decoche n'est pas seulement masque : on n'y touche pas.
        watchedStores: ctx.settings.watchedStores,
        cadence,
        canary: ctx.canary,
        library,
        collection: ctx.collection,
        maxReclamations,
        record,
        breath: readBreath(ctx.breath),
        breathe: ctx.settings.breathe !== false,
        zone,
        ...(claim ? { claim } : {}),
        ruleFacts,
        held: relais ? relais.held : null,
        onClaimStart: relais ? async (offer) => {
          if (aPart.includes(offer.store)) return true;
          const pose = await announce({
            chrome, fetch: fetchImpl, ctx: relais.ctx, now: Date.now(), type: RELAY_TYPES.LOCK, record,
            games: [{ store: offer.store, id: offer.storeId || offer.sourceId || offer.normalisedTitle, title: offer.title, until: Date.now() + 10 * 60 * 1000 }],
          });
          return pose ? holdsLock({ chrome, fetch: fetchImpl, ctx: relais.ctx, offer }) : true;
        } : null,
        onClaimed: relais ? (offer, r) => !aPart.includes(offer.store) && announce({
          chrome, fetch: fetchImpl, ctx: relais.ctx, now: Date.now(), type: RELAY_TYPES.CLAIMED, record,
          games: [{ store: r.store || offer.store, id: offer.storeId || offer.sourceId || offer.normalisedTitle, title: offer.title, ts: Date.now(),
            status: r.verdict, worth: offer.worth, url: offer.url }],
        }) : null,
      });
      catalog = result.catalog;
      base = result.written;
      cadence = result.cadence;
      claims = result.claims;

      if (claims.length) {
        // Le canari part dans la meme transition : un worker mort entre les
        // deux laisserait un magasin marque casse pour une reclamation dont
        // personne n'a garde la trace.
        await persist({ cadence, canary: result.canary, breath: result.breath });
        // Achete juste avant d'etre offert : le dire, le remboursement a une echeance.
        for (const c of ctx.settings.notifyMode === 'off' ? [] : claims.filter((x) => x.boughtAt)) {
          await notify({
            title: t('refundTitle', c.title), text: t('refundBody', String(Math.max(1, Math.round((now - c.boughtAt) / 86400000)))),
            id: `rembourse-${c.catalogKey}`, url: 'https://www.epicgames.com/account/transactions',
          });
        }
        const succeeded = claims.filter(justTaken).length;
        const manual = claims.filter((x) => x.verdict === VERDICTS.CHALLENGE).length;
        if (succeeded && ctx.settings.notifyMode !== 'off') await notify({
          title: t(succeeded === 1 ? 'notifyClaimedOne' : 'notifyClaimedMany', String(succeeded)),
          text: claims.filter(justTaken).map((x) => x.title).join(', '),
          id: `reclame-${now}`,
        });
        if (succeeded && maison && fetchImpl) {
          await pushHome({
            chrome, fetch: fetchImpl, target: maison, now, record, why: 'jeux recuperes',
            corps: homeEvent(HOME_EVENTS.CLAIMED, {
              offers: aPrendre(), now, quiet: quietNow, labels: STORE_LABELS, rates: ctx.rates,
              claimed: claims.filter(justTaken).map((x) => x.title),
            }),
          });
        }
        if (manual) await notify({
          title: t('notifyChallengeTitle'),
          text: t('notifyChallengeBody'),
          id: `defi-${now}`,
        });
        /* Le moteur n'a pas reconnu le bouton (2.102.0) : la page est ouverte
           dans la fenetre de l'utilisateur, un clic suffit a la lui apprendre. */
        if (claims.some((x) => x.verdict === VERDICTS.TEACH)) await notify({
          title: t('notifyTeachTitle'),
          text: t('notifyTeachBody'),
          id: `apprendre-${now}`,
        });
        /* Le relais (2.89.0) : un defi, c'est une demande d'aide. L'appli la
           lit a son prochain passage, sonne, et le jeu se finit sur le
           telephone -- avec SA session : rien n'est resolu a distance. */
        const bloques = claims.filter((x) => x.verdict === VERDICTS.CHALLENGE)
          .map((x) => catalog[x.catalogKey]).filter(Boolean)
          .map((o) => ({
            store: o.store, id: o.storeId || o.sourceId || o.normalisedTitle, title: o.title, url: o.url,
            until: Math.min(typeof o.end === 'number' ? o.end : Infinity, Date.now() + MAX_HELP_MS),
          }));
        if (relais && bloques.length) {
          await announce({ chrome, fetch: fetchImpl, ctx: relais.ctx, now: Date.now(), type: RELAY_TYPES.HELP, games: bloques, record });
        }
        /* Un defi attend l'humain : c'est exactement ce que le telephone sait
           aller chercher. Pas en heures calmes -- l'offre reste dans « ce qui
           vous attend », rien n'est perdu a attendre le matin. Avec le relais,
           toucher l'alerte ouvre l'appli sur le jeu. */
        if (manual && tel && fetchImpl && !inQuietHours(effectiveQuiet(ctx.settings), now)) {
          const defis = claims.filter((x) => x.verdict === VERDICTS.CHALLENGE).map((x) => x.title);
          const titres = defis.join('\n');
          const ici = relais && bloques.length;
          await pushToPhone({
            chrome,
            fetch: fetchImpl,
            target: tel,
            msg: {
              title: t('notifyChallengeTitle'),
              message: ici ? `${titres}\n${t('phoneChallengeHere')}` : titres,
              // Une icone par ligne pour Telegram : un jeu par titre, puis le geste a faire.
              icons: [...defis.map(() => '🎮'), ...(ici ? ['📲'] : [])],
              priority: PRIORITY.HIGH,
              tags: ['lock'],
              click: ici ? appLink(bloques[0]) : null,
            },
            now,
            record,
            why: 'defi de securite',
          });
        }
      }
    }

    /* Ce que ce PC a a dire aux autres, qu'il recupere lui-meme ou non (2.153.0). Un jeu pris a l'instant est deja parti par
       `onClaimed` ; l'instantane le portera au passage suivant, quand le registre l'aura fige. */
    if (relais) {
      try {
        const { [KEY_LIBRARY]: registre, [KEY_SYNC]: etat } = await chrome.storage.local.get([KEY_LIBRARY, KEY_SYNC]);
        const { skip } = readSync(etat);
        const aDire = skip.length ? Object.fromEntries(Object.entries(registre || {}).filter(([, e]) => e && !skip.includes(e.store))) : registre || {};
        await maybeAlive({ chrome, fetch: fetchImpl, ctx: relais.ctx, now, library: aDire, record });
        await shareSync({ chrome, fetch: fetchImpl, ctx: relais.ctx, now, record, skip });
        await shareAll({ chrome, fetch: fetchImpl, ctx: relais.ctx, now, record });
      } catch (e) {
        record('warn', `relais : ${(e && e.message) || e}`);
      }
    }

    /* L'etat (2.116.0) : le capteur « jeux a prendre ». Envoye quand il a
       change -- ou toutes les six heures, pour qu'un capteur qui ne bouge pas ne
       se croie pas mort. Les deux evenements ci-dessus portent deja l'etat : un
       envoi reussi l'a note, et celui-ci n'en part pas en double. */
    if (maison && fetchImpl) {
      const corps = homeEvent(HOME_EVENTS.STATE, { offers: aPrendre(), now, quiet: quietNow, labels: STORE_LABELS, rates: ctx.rates });
      const prev = (await chrome.storage.local.get(KEY_HOME_STATE))[KEY_HOME_STATE];
      if (shouldSendState(prev, corps, now)) {
        await pushHome({ chrome, fetch: fetchImpl, target: maison, now, record, why: 'etat', corps });
      }
    }

    // Les reclamations viennent d'ecrire leurs reculs : le reveil en tient compte.
    const nextWake = await wakeAfter(catalog);
    if (nextWake !== nextState.nextCycle) {
      nextState = { ...nextState, nextCycle: nextWake };
      await writeCycle(chrome, { state: nextState });
    }

    return {
      queried: toQuery,
      freshOffers: announcements.length,
      claims,
      nextWake,
      anomalies,
      boot: !ctx.state.booted,
      plan,
    };
  }, { now, webLocks });

  if (!result.acquired) {
    record('info', 'cycle deja en cours ailleurs, celui-ci se retire');
    return { ignore: true };
  }
  return result.worth;
}

/**
 * Cette offre terminee a-t-elle ete prise par un AUTRE appareil (2.153.0) ? Le registre le dit, a condition que la prise tombe
 * dans l'offre (un jour de marge). Seules les entrees venues d'ailleurs comptent : pour les siennes, ce PC a un verdict.
 */
export function obtainedHere(offer, library, owned) {
  if (!offer || !offer.title || !owned.has(ownedKeyFor(offer.store, normaliseTitle(offer.title)))) return false;
  const n = normaliseTitle(offer.title);
  const debut = Math.min(...[offer.start, offer.seenAt].filter((x) => typeof x === 'number'));
  return Object.values(library || {}).some((e) => e && e.via && e.store === offer.store && e.title
    && e.ts >= (Number.isFinite(debut) ? debut : 0) - 86400000 && normaliseTitle(e.title) === n);
}

/* ------------------------------------------------------- reclamation */

/**
 * Les offres pour lesquelles le telephone demande de l'aide (2.89.0), sans
 * leur recul : le PC les tente tout de suite. Seulement les demandes du
 * telephone, seulement les offres encore ouvertes. Pure.
 */
export function retryHelped(catalog, help, { now }) {
  const next = { ...catalog };
  const keys = [];
  for (const h of help || []) {
    if (!h || h.role !== RELAY_ROLES.PHONE || !(h.until > now)) continue;
    const norm = normaliseTitle(h.t || '');
    for (const [k, o] of Object.entries(next)) {
      if (!o || o.store !== h.s) continue;
      if (FINAL_VERDICTS.includes(o.verdict)) continue;
      const meme = (h.i && (o.storeId === h.i || o.sourceId === h.i)) || (norm && normaliseTitle(o.title || '') === norm);
      if (!meme) continue;
      // Mise de cote par l'utilisateur : c'est sa decision, pas celle du telephone.
      if (typeof o.snoozedUntil === 'number' && o.snoozedUntil > now) continue;
      if (o.nextAttemptAt == null) continue;
      next[k] = { ...o, nextAttemptAt: null };
      keys.push(k);
    }
  }
  return { catalog: next, keys };
}

/**
 * Les offres du catalogue qu'on peut tenter maintenant, dans l'ordre d'urgence.
 *
 * Une offre deja resolue en verdict definitif n'y revient jamais : reessayer un
 * jeu deja reclame ne sert a rien, et chez certains magasins cela consomme un
 * quota.
 */
export function claimCandidates(catalog, filters, { claimableStores, watchedStores, now, owned = null, ownedIds = null, facts = null, ignoreRules = false }) {
  const openList = Object.values(catalog || {}).filter((o) => {
    if (!o) return false;
    if (FINAL_VERDICTS.includes(o.verdict)) return false;
    if (o.state === STATES.EXPIRED || o.state === STATES.RESOLVED) return false;
    if (isExpired(o, now)) return false;
    if (o.alreadyOwned === true) return false;

    /* Mise de cote par l'utilisateur, jusqu'a une echeance qui se perime toute
       seule. Different de la croix, qui exclut le TITRE pour toujours : ici
       l'offre revient d'elle-meme. Un clic explicite passe outre -- voir
       claimOneNow. */
    if (typeof o.snoozedUntil === 'number' && o.snoozedUntil > now) return false;

    /* Pas encore ouverte : il n'y a rien a prendre, et ouvrir un onglet sur une
       page qui n'offre rien coute un jeton du plafond horaire pour rien.
       `start` etait rempli par makeOffer et personne ne le lisait. */
    if (typeof o.start === 'number' && o.start > now) return false;

    /* Recul apres echec. `attempts` etait incremente et jamais relu : un
       changement de DOM chez un magasin devenait un onglet ouvert toutes les
       heures sur un vrai compte, indefiniment. Les verdicts qui attendent un
       humain echappent a l'abandon -- se reconnecter est une chose que
       l'utilisateur peut faire, et on doit etre pret quand il l'a faite.
       Ils echappent aussi au recul, SAUF le defi de securite : chaque essai
       laisse un onglet ouvert dans la fenetre de l'utilisateur, et un par
       cycle les empilait. */
    const humain = HUMAN_VERDICTS.includes(o.verdict);
    /* « Jeu de base requis » (2.80.1) n'est pas abandonne non plus : acheter
       le jeu de base se fait hors de l'extension, et elle doit le voir. Mais
       il recule, lui : douze heures entre deux lectures de la bibliotheque. */
    const attend = WAITING_VERDICTS.includes(o.verdict);
    if (!humain && !attend && (o.attempts || 0) >= MAX_ATTEMPTS) return false;
    const recule = !humain || MANUAL_VERDICTS.includes(o.verdict);
    // Un compte a lier : pas de nouvel essai avant une journee (un clic sur l'offre passe outre).
    if (typeof o.linkRetryAt === 'number' && o.linkRetryAt > now) return false;
    if (recule && typeof o.nextAttemptAt === 'number' && o.nextAttemptAt > now) return false;
    return true;
  });

  /**
   * Les magasins decoches ne sont pas seulement masques : on n'y touche pas.
   *
   * C'etait le trou le plus couteux du systeme. `watchedStores` etait applique
   * aux annonces et a l'affichage, jamais a la reclamation : decocher Amazon
   * faisait disparaitre les offres Luna de la liste et des notifications, et
   * l'extension continuait d'ouvrir des onglets sur le compte Amazon la nuit.
   * Une action non consentie sur un vrai compte, invisible par construction
   * puisque l'offre n'apparaissait plus nulle part.
   *
   * Les deux reglages restent distincts et sont combines A LA LECTURE :
   * `allowedStores` est un choix explicite de reclamation, `watchedStores` un
   * choix de suivi. Ecrire l'un dans l'autre ecraserait une decision par une
   * autre.
   */
  const autorises = Array.isArray(watchedStores) && watchedStores.length
    ? claimableStores.filter((s) => watchedStores.includes(s))
    : claimableStores;

  const { claimableCount, dropped } = split(openList, filters, {
    supportedStores: autorises,
    owned,
    ownedIds,
    facts,
    ignoreRules,
  });
  return { candidates: byUrgency(claimableCount, now), dropped };
}

/**
 * Reclame, une offre a la fois, dans la limite du plafond horaire et du budget
 * du cycle.
 *
 * Jamais deux onglets en parallele : c'est la regle qui rend le trafic
 * plausible, et celle qui garantit qu'un seul onglet peut etre orphelin.
 */
export async function claimWhatCanBe({
  chrome,
  now,
  catalog,
  filters,
  claimableStores,
  watchedStores,
  cadence,
  canary = {},
  library = null,
  /* Ma collection : ce que les magasins disent que vous possedez. Compare par
     identifiant exact seulement (voir collection.js). */
  collection = null,
  maxReclamations,
  record = () => {},
  fetch: fetchImpl,
  /* Une reclamation DEMANDEE par l'utilisateur (« Tout recuperer », « Recuperer »
     sur une offre) et non decidee par le cycle (2.99.7). Elle ne se fie ni au
     registre de l'extension ni a l'historique du moteur : tous deux ont ecrit
     « deja recupere » sur un jeu qui ne l'etait pas (une etiquette « Dans la
     bibliotheque » lue sur la carte d'un autre jeu), et un clic explicite est
     plus recent que cette memoire. Ce que les MAGASINS disent posseder
     (`collection`, lu sur le compte) reste cru. */
  forced = false,
  /* « Tout recuperer » (2.114.1) : une demande en bloc ne rouvre pas ce que le
     registre et la memoire « deja a toi » disent pris. Elle reste `forced` pour
     le reste -- le moteur relit la page de ce qui n'est PAS connu pris, et la
     question « montrez-moi le bouton » peut se poser --, mais l'utilisateur
     qui touche « Tout recuperer » veut ce qu'on peut encore prendre, pas la
     semaine rejouee : le jeu pris jeudi n'a pas a rouvrir son onglet le jour ou
     un nouveau jeu arrive. Le clic sur UNE offre (« Recuperer ») garde
     l'ancienne regle : un geste explicite sur ce jeu-la est plus recent que la memoire. */
  trustKnownOwned = false,
  /* Le relais (2.87.0) : les cles « magasin|titre » que l'autre appareil est
     en train de prendre, et deux avis -- avant une reclamation (un verrou),
     apres un succes (le jeu obtenu). Une panne du relais ne bloque rien. */
  held = null,
  onClaimStart = null,
  onClaimed = null,
  /* Le geste de reclamation lui-meme, injectable.
   *
   * Par defaut c'est claimOffer, qui ouvre un onglet et joue l'etape dans la
   * page. Le rendre remplacable permet de tester les chemins QUI DECIDENT --
   * qui est candidat, dans quel ordre, sous quel plafond -- sans monter un
   * faux navigateur complet a chaque fois. Meme raison d'etre que le fetch
   * injecte juste au-dessus. */
  claim = claimOffer,
  /* « Est-ce deja a vous ? », demande au magasin AVANT d'ouvrir un onglet (2.106.0).
     Rend { owns: true, via, note } ou null. Par defaut : le compte GOG, et l'historique
     des commandes Epic (voir watch/owned-check.js). Remplacable en test, comme `claim`. */
  ownerCheck = undefined,
  /* Le souffle (2.121.0) : les statistiques de defis (`breath`, jamais null pour qu'elles s'accumulent), et si le cycle a le
     droit de decaler une recuperation qui peut attendre (`breathe`). Une demande de l'utilisateur (`forced`) n'est JAMAIS
     decalee, mais ses essais sont notes comme les autres. */
  breath = null,
  breathe = false,
  zone = 'UTC',
  /* Les regles de gout (2.128.0) : la fiche Steam d'une offre (watch/steam-facts.js), rendue par une fonction que `judge` lit.
     `ruleFacts` la prepare -- les fiches manquantes sont lues AVANT de choisir, sinon une offre arrivee a l'instant passerait
     sans qu'aucune regle l'ait vue. Absente ou en panne : aucune regle ne joue (ne pas savoir n'ecarte personne). Un clic sur
     UNE offre (`ignoreRules`) passe outre : c'est son choix, et le motif reste affiche. */
  ruleFacts = null,
  ignoreRules = false,
  /* Ce que le stockage contient pour ce catalogue (voir mergeCatalog) ; absent, le catalogue recu. */
  base = null,
  /* L'appelant tient deja la reservation de ses offres (claimOneNow). */
  reserved = false,
  onlyStore = null,
}) {
  const next = { ...catalog };
  let known = base || { ...catalog };
  // Une tentative faite apres cet instant l'a ete par un autre chemin : on ne la double pas.
  const startedAt = Date.now();
  const persist = async (rest = {}) => {
    await writeCycle(chrome, { ...rest, catalog: next, base: known });
    known = { ...next };
  };
  let breathNext = breath;
  let timestamps = cadence;
  let canaryNext = canary;
  const claims = [];
  let steamThisRun = 0;
  let indiegalaThisRun = 0;
  let steamHeld = null;

  /* Ce que l'extension possede deja, pour ne pas rouvrir un onglet dessus.
     Construit une fois par cycle, pas une fois par offre. */
  /* Et ce qu'on a CONSTATE sans que l'extension l'ait pris (2.106.0) : un jeu deja
     a vous d'apres le compte, ou d'apres votre reponse sur le bandeau. */
  let dejaRaw = null;
  try { dejaRaw = (await chrome.storage.local.get(KEY_DEJA))[KEY_DEJA] || null; } catch { dejaRaw = null; }
  let deja = readDeja(dejaRaw, now);
  let dejaChanged = false;
  const trustMemory = !forced || trustKnownOwned;
  const ownedLib = library && trustMemory ? ownedKeys(library, normaliseTitle) : null;
  const ownedDeja = trustMemory ? dejaKeys(deja) : null;
  const owned = ownedLib || (ownedDeja && ownedDeja.size) ? new Set([...(ownedLib || []), ...(ownedDeja || [])]) : null;
  const ownedIds = collection ? ownedStoreKeys(collection) : null;
  /* Une table par cycle : l'historique des commandes Epic se lit UNE fois, pas une fois par offre (2.107.0). */
  const ownerMemo = new Map();
  const askOwner = ownerCheck || ((o) => accountOwns(o, { fetch: fetchImpl, collection, memo: ownerMemo, note: (t) => record('info', t) }));

  let facts = null;
  if (!ignoreRules && typeof ruleFacts === 'function' && rulesActive(filters)) {
    try { facts = await ruleFacts(Object.values(next)); } catch (e) { facts = null; record('warn', 'regles de gout : fiches Steam illisibles, aucune regle ce cycle'); }
  }
  const tri = claimCandidates(next, filters, {
    claimableStores, watchedStores, now, owned, ownedIds, facts, ignoreRules,
  });
  const { dropped } = tri;
  let { candidates } = tri;
  if (onlyStore) candidates = candidates.filter((o) => o.store === onlyStore);
  if (held && held.size) {
    const avant = candidates.length;
    candidates = candidates.filter((o) => !held.has(ownedKeyFor(o.store, normaliseTitle(o.title))));
    if (candidates.length < avant) record('info', `relais : ${avant - candidates.length} jeu(x) en cours sur l'autre appareil`);
  }
  if (breath && breathe && !forced && candidates.length) {
    const retenues = heldKeys(candidates, { breath, now, zone });
    if (retenues.size) {
      candidates = candidates.filter((o) => !retenues.has(o.catalogKey));
      record('info', `souffle : ${retenues.size} recuperation(s) attendent une heure ou le magasin pose moins de defis`);
    }
  }
  if (dropped.length) {
    record('info', `${dropped.length} offre(s) ecartee(s) par les filtres`, {
      reasons: [...new Set(dropped.map((e) => e.reason))],
    });
  }
  if (!candidates.length) return { catalog: next, written: known, cadence: timestamps, claims, canary: canaryNext };

  const { left } = hasRoom(timestamps, now);
  if (!left) {
    record('warn', 'plafond horaire de reclamations atteint, on attend');
    return { catalog: next, written: known, cadence: timestamps, claims, canary: canaryNext };
  }

  const howMany = Math.min(candidates.length, left, maxReclamations);
  record('info', `${howMany} reclamation(s) ce cycle sur ${candidates.length} candidate(s)`);

  let done = 0;
  // Une session perdue : les autres offres de ce magasin attendent, sans occuper les places du cycle (2.144.0).
  const sansSession = new Set();
  for (const offer of candidates) {
    if (done >= howMany) break;
    if (sansSession.has(offer.store)) continue;
    // L'arret d'urgence, relu avant chaque offre de la serie.
    if (await killSwitch(chrome)) {
      record('warn', 'arret d\'urgence : la serie s\'arrete');
      break;
    }

    /* DEJA A VOUS ? On le demande au magasin avant tout onglet (2.106.0). Un jeu
       pris a la main, ou que la page ne dit plus « a vous » (« Jouer »), n'a pas a
       rouvrir une fenetre ni a reposer « montrez-moi le bouton » a chaque essai.
       Ni jeton du plafond horaire, ni place dans `done` : rien n'est envoye. */
    if (offer.store !== STORES.STEAM) {
      let preuve = null;
      try { preuve = await askOwner(offer); } catch { preuve = null; }
      if (preuve && preuve.owns === true && isUnproven(next[offer.catalogKey])) {
        // Notre clic d'un passage precedent, reste sans preuve : le compte vient de la donner (2.163.0).
        const r = { verdict: VERDICTS.CLAIMED, details: null, touched: false };
        next[offer.catalogKey] = settleClaim(next[offer.catalogKey], r, { commence: Date.now(), forced, store: offer.store, counted: false });
        await recordProven(chrome, offer, record);
        claims.push({ title: offer.title, catalogKey: offer.catalogKey, verdict: r.verdict, details: null });
        if (onClaimed) { try { await onClaimed(offer, r); } catch { /* idem */ } }
        record('info', `${offer.title} -> ${r.verdict} (confirme par le compte)`);
        continue;
      }
      if (preuve && preuve.owns === true) {
        next[offer.catalogKey] = {
          ...next[offer.catalogKey],
          verdict: VERDICTS.OWNED,
          state: STATES.RESOLVED,
          alreadyOwned: true,
          ownedVia: preuve.via || null,
          nextAttemptAt: null,
          attemptStartedAt: null,
          details: preuve.note || null,
          updatedAt: Date.now(),
        };
        const m = rememberDeja(deja, { store: offer.store, title: offer.title, via: preuve.via === 'collection' ? DEJA_VIA.COLLECTION : DEJA_VIA.ACCOUNT }, Date.now());
        deja = m.deja;
        if (m.added) dejaChanged = true;
        claims.push({ title: offer.title, catalogKey: offer.catalogKey, verdict: VERDICTS.OWNED, details: preuve.note || null, boughtAt: preuve.boughtAt || null });
        record('info', `${offer.title} -> deja a vous (${preuve.via || 'compte'}), rien d'ouvert`);
        continue;
      }
    }

    /* Steam, en option : plus lent que tout le reste, EN PLUS du plafond
       horaire. Une offre retenue ne consomme pas de place -- la suivante, sur
       un autre magasin, passe. Voir steamGate (watch/steam-claim.js). */
    if (offer.store === STORES.STEAM) {
      const gate = steamGate(next, Date.now(), { claimedThisRun: steamThisRun });
      if (!gate.allowed) {
        steamHeld = gate.reason;
        continue;
      }
      steamThisRun++;
    }
    if (offer.store === STORES.INDIEGALA) {
      const gate = indiegalaGate(next, Date.now(), { claimedThisRun: indiegalaThisRun });
      if (!gate.allowed) { record('info', `${offer.title} : en attente (${gate.reason})`); continue; }
      indiegalaThisRun++;
    }
    done++;

    const release = reserved ? () => {} : reserveOffer(offer.catalogKey);
    if (!release) {
      record('info', `${offer.title} : deja en cours de recuperation`);
      continue;
    }

    /* On MARQUE avant d'agir.
     *
     * Ceci ajoute deliberement une ecriture par reclamation, et rompt donc la
     * regle 2 de watch/storage.js -- « une seule ecriture par transition ».
     * C'est assume, et voici le prix de l'alternative : le service worker meurt
     * a cinq minutes par evenement, soit exactement le budget d'UNE
     * reclamation. Sans cette marque, un worker tue au milieu laisse une offre
     * dont personne ne sait qu'un onglet a ete ouvert pour elle ; le cycle
     * suivant recommence, et le compteur d'essais n'a jamais bouge.
     *
     * Que la prochaine relecture ne « corrige » donc pas ceci en le fusionnant
     * avec l'ecriture de fin de boucle. */
    let fin;
    try {
      fin = await inTurn(async () => {
        if (await killSwitch(chrome)) return { stop: true };
        /* Son tour venu, l'offre est relue : prise ou tentee entre-temps, rien ne s'ouvre. */
        const lu = await chrome.storage.local.get([KEYS.OFFERS, KEYS.CADENCE]);
        const stored = (lu[KEYS.OFFERS] || {})[offer.catalogKey];
        if (stored && (FINAL_VERDICTS.includes(stored.verdict) || stored.state === STATES.RESOLVED
          || (stored.lastAttemptAt || 0) > startedAt)) {
          next[offer.catalogKey] = stored;
          known[offer.catalogKey] = stored;
          return { skip: true };
        }
        timestamps = mergeCadence(lu[KEYS.CADENCE], timestamps);
        if (!hasRoom(timestamps, Date.now()).left) return { stop: true };

        const before = next[offer.catalogKey];
        const commence = Date.now();
        next[offer.catalogKey] = {
          ...before,
          state: STATES.CLAIMING,
          attemptStartedAt: commence,
        };
        await persist();

        if (onClaimStart) {
          let aMoi = true;
          try { aMoi = (await onClaimStart(offer)) !== false; } catch { /* le relais n'arrete jamais une reclamation */ }
          // Un autre PC a pose son verrou le premier (2.153.0) : l'offre reprend sa place, sans essai compte.
          if (!aMoi) {
            next[offer.catalogKey] = before;
            await persist();
            record('info', `${offer.title} : un autre appareil le prend deja`);
            return { skip: true };
          }
        }
        let r = await claim(offer, {
          chrome,
          now: commence,
          supportedStores: claimableStores,
          record,
          fetch: fetchImpl,
          force: forced,
          /* Une seule fois « montrez-moi le bouton » par offre (2.106.0) -- sauf si
             l'utilisateur est la et vient de le demander (`forced`). */
          teach: forced || !alreadyAsked(next[offer.catalogKey]),
        });

        /* Clic fait, et la page n'a rien prouve : on demande au compte, avec une lecture NEUVE (celle du cycle date
           d'avant le clic). Il ne sert qu'a confirmer : son silence n'accuse pas, l'offre sera revue. */
        if (isUnproven(r) && offer.store !== STORES.STEAM) {
          let dit = null;
          try { dit = await (ownerCheck || ((o) => accountOwns(o, { fetch: fetchImpl })))(offer); } catch { dit = null; }
          if (dit && dit.owns === true) {
            r = { ...r, verdict: VERDICTS.CLAIMED, details: null, page: null };
            await recordProven(chrome, offer, record);
          }
        }

        /* Rien n'a ete envoye au magasin -- un DLC dont le jeu de base manque,
           lu dans la bibliotheque (2.80.1) : ni le plafond horaire ni le rythme de
           Steam n'en paient le prix, et l'offre Steam suivante garde son tour. */
        const touche = r.touched !== false;
        if (!touche && offer.store === STORES.STEAM) steamThisRun = Math.max(0, steamThisRun - 1);
        if (touche) timestamps = recordClaim(timestamps, Date.now());

        /* Coupe par l'arret d'urgence (onglet ferme de force) : ni echec ni essai,
           l'offre reprend sa place telle qu'elle etait. */
        if (r.stopped || (!TAKEN_VERDICTS.includes(r.verdict) && await killSwitch(chrome))) {
          next[offer.catalogKey] = before;
          await persist({ cadence: timestamps });
          return { stop: true };
        }

        next[offer.catalogKey] = settleClaim(next[offer.catalogKey], r, { commence, forced, store: offer.store });
        await persist({ cadence: timestamps });
        return { r, touche };
      });
    } finally {
      release();
    }
    if (fin.stop) break;
    if (fin.skip) { done--; continue; }
    const { r, touche } = fin;
    if (touche && breathNext) breathNext = recordAttempt(breathNext, r.store || offer.store, r.verdict === VERDICTS.CHALLENGE, now, zone);
    claims.push({ title: offer.title, catalogKey: offer.catalogKey, verdict: r.verdict, details: r.details });
    // Steam et IndieGala n'apparaissaient pas dans « Deja recupere » : leur ligne n'etait ecrite par personne (2.165.0).
    if (r.verdict === VERDICTS.CLAIMED && ENGINELESS.includes(offer.store)) await recordProven(chrome, offer, record, !justTaken(r));
    if (onClaimed && (r.verdict === VERDICTS.CLAIMED || r.verdict === VERDICTS.REDEEMED)) {
      try { await onClaimed(offer, r); } catch { /* idem */ }
    }
    if (r.verdict === VERDICTS.LOGIN) sansSession.add(offer.store);
    const { attempts } = next[offer.catalogKey];

    record('info', `${offer.title} -> ${r.verdict}`, { details: r.details, attempts });

    /* Le total de la commande, tel que les frames d'achat d'Epic l'ont lu (2.132.0) : une ligne de journal par lecture.
       Une mesure -- elle ne change aucun verdict --, et une panne d'ecriture ne coute rien d'autre que ces lignes. */
    if (Array.isArray(r.checkout) && r.checkout.length) {
      try {
        for (const line of journalLines(r.checkout, displayTitle(offer.title))) record('info', line.message, line.details);
      } catch (e) { record('warn', 'mesure de la commande non journalisee', e); }
    }

    /* La page de la reussite, gardee pour lire un echec a venir contre elle (2.131.0). Une panne d'ecriture ne coute rien
       d'autre que cette comparaison : elle ne fait jamais echouer la reclamation. */
    if (isSuccessVerdict(r.verdict) && r.page) {
      try { await writeReference(chrome, r.store || offer.store, r.page, Date.now(), displayTitle(offer.title)); } catch (e) { record('warn', 'page de reference non gardee', e); }
    }

    /* Le canari lit ce verdict, il n'en provoque aucun.
     *
     * Un echec de selecteur isole ne veut rien dire ; deux d'affilee sur le
     * meme magasin veulent dire que le magasin a bouge. Sans ce comptage,
     * l'echec restait silencieux : le recul espacait poliment les tentatives
     * et personne n'apprenait rien avant de constater un jeu manquant. */
    canaryNext = observeCanary(canaryNext, {
      store: r.store || offer.store,
      verdict: r.verdict,
      details: r.details,
      ts: Date.now(),
    });
  }

  if (steamHeld) record('info', `steam : attend son tour (${steamHeld})`);

  if (dejaChanged) {
    try { await chrome.storage.local.set({ [KEY_DEJA]: deja }); } catch (e) { record('warn', 'memoire « deja a vous » non ecrite', e); }
  }

  /* Une alerte n'est ecrite qu'a sa naissance. Repetee a chaque cycle, elle
     noierait le journal et finirait ignoree -- exactement le sort qu'on veut
     eviter a un canari. */
  for (const alerte of newAlerts(canary, canaryNext)) {
    record('warn', `canari : ${alertLine(alerte)}`);
  }

  return { catalog: next, written: known, cadence: timestamps, claims, canary: canaryNext, breath: breathNext };
}

/** Un clic parti sans que rien ne prouve l'achat : le motif du moteur (src/core/16-epic-run.js, 17-gog-giveaway.js). */
export const isUnproven = (o) => Boolean(o) && (o.verdict === VERDICTS.UNDETERMINED || o.verdict === VERDICTS.FAILURE)
  && /clic fait, achat non confirme/.test(String(o.details || ''));

/** « Deja a vous » n'est pas « on vient de le prendre » : ni annonce, ni felicitations. */
const ALREADY_THERE = /^ALREADY_|deja dans la bibliotheque/;
export const justTaken = (x) => x.verdict === VERDICTS.CLAIMED && !ALREADY_THERE.test(String(x.details || ''));

/** Les magasins sans moteur dans la page : personne d'autre que la veille n'ecrit leur historique. */
const ENGINELESS = Object.freeze([STORES.STEAM, STORES.INDIEGALA]);

/**
 * Une prise que le COMPTE a prouvee : la ligne que le moteur n'a pas ecrite, faute de preuve sur la page. Le registre,
 * le bilan et les autres appareils lisent cet historique.
 */
async function recordProven(chrome, offer, record, already = false) {
  const platform = Object.keys(PLATFORM_STORES).find((p) => PLATFORM_STORES[p] === offer.store);
  const slug = /\/(?:p|bundles)\/([^/?#]+)/i.exec(String(offer.url || ''));
  const key = offer.store === STORES.EPIC ? slug && `slug:${slug[1].toLowerCase()}`
    : ENGINELESS.includes(offer.store) ? offer.storeId || offer.title : offer.title;
  if (!platform || !key) return;
  const cle = `FGC_history_${platform}`;
  try {
    const history = { ...readHistory((await chrome.storage.local.get(cle))[cle]) };
    if (already && history[key]) return;
    history[key] = { status: VERDICTS.CLAIMED, reason: already ? 'ALREADY_OWNED' : 'CLAIMED', ts: Date.now(), title: displayTitle(offer.title) };
    await chrome.storage.local.set({ [cle]: JSON.stringify(history) });
  } catch (e) { record('warn', 'prise confirmee non inscrite', e); }
}

/** Verdicts qui disent le jeu pris : meme coupes par l'arret, ils sont gardes. */
const TAKEN_VERDICTS = Object.freeze([VERDICTS.CLAIMED, VERDICTS.REDEEMED, VERDICTS.ALREADY_REDEEMED, VERDICTS.OWNED]);

/**
 * Les offres dont le jeu passe par un code, et dont le code n'est plus en attente (2.152.0) : echange, ou retire a la
 * main. L'offre gardait son verdict « code en attente », qui n'est pas definitif : la veille rouvrait la fiche a chaque
 * recul, pour rien. Le code est rapproche par l'identifiant de l'offre, a defaut par le titre.
 *
 * Une liste absente ou illisible ne dit rien : rien n'est clos.
 *
 * « Echange » se prouve (2.163.0) : GOG l'a dit au moteur. Un code retire a la main ou offert a un ami clot l'offre
 * sans la dire prise.
 */
export function settleSpentCodes(catalog, rawCodes, now, gogHistory = null) {
  let codes = rawCodes;
  if (typeof codes === 'string') {
    try { codes = JSON.parse(codes); } catch { codes = null; }
  }
  if (!Array.isArray(codes)) return { catalog, settled: [] };

  const ids = new Set(codes.map((c) => c && c.offerId).filter(Boolean));
  const titles = new Set(codes.map((c) => c && c.title && normaliseTitle(c.title)).filter(Boolean));
  const echanges = new Set(Object.entries(readHistory(gogHistory))
    .filter(([k, e]) => k.startsWith('code:') && e && e.status === VERDICTS.REDEEMED)
    .map(([, e]) => normaliseTitle(e.title || e.reason || '')).filter(Boolean));
  const next = { ...catalog };
  const settled = [];
  for (const [key, o] of Object.entries(catalog || {})) {
    if (!o || o.state === STATES.RESOLVED || o.state === STATES.EXPIRED) continue;
    if (o.verdict !== VERDICTS.CODE_PENDING && o.verdict !== VERDICTS.CODE_COPIED) continue;
    if (ids.has(o.sourceId) || ids.has(o.storeId) || titles.has(normaliseTitle(o.title))) continue;
    const verdict = echanges.has(normaliseTitle(o.title)) ? VERDICTS.REDEEMED : VERDICTS.SKIPPED;
    next[key] = { ...o, verdict, state: STATES.RESOLVED, nextAttemptAt: null, attemptStartedAt: null, updatedAt: now };
    settled.push(o.title);
  }
  return settled.length ? { catalog: next, settled } : { catalog, settled };
}

/**
 * L'offre apres un verdict : etat, recul, motif. Le meme code pour une
 * reclamation suivie jusqu'au bout et pour un verdict arrive apres la mort du
 * worker (applyOrphanVerdict). `counted` faux : l'essai est deja compte.
 */
export function settleClaim(avant, r, { commence, forced = false, store, counted = true }) {
  // Sorti d'une attente humaine (reconnexion, captcha) : les essais passes ne comptaient pas la panne, ils repartent de zero.
  const repris = HUMAN_VERDICTS.includes(avant.verdict) && !HUMAN_VERDICTS.includes(r.verdict);
  const attempts = (repris ? 0 : (avant.attempts || 0)) + (counted ? 1 : 0);
  const touche = r.touched !== false;
  /* « Rien a prendre » (2.106.0) : un premier constat se reverifie, le second --
     espace d'au moins GONE_CONFIRM_MS -- clot l'offre. Une page mal rendue ressemble
     a une page vide ; deux fois, a des heures d'ecart, non. */
  const gone = r.verdict === VERDICTS.GONE;
  const goneConfirme = gone && typeof avant.goneAt === 'number' && commence - avant.goneAt >= GONE_CONFIRM_MS;
  const demande = r.verdict === VERDICTS.TEACH;
  const definitif = FINAL_VERDICTS.includes(r.verdict) || goneConfirme;
  const humain = HUMAN_VERDICTS.includes(r.verdict);
  const ongletLaisse = MANUAL_VERDICTS.includes(r.verdict);
  const attente = WAITING_VERDICTS.includes(r.verdict);

  return {
    ...avant,
    verdict: r.verdict,
    state: definitif ? STATES.RESOLVED : STATES.QUEUED,
    // L'URL trouvee par resolution est memorisee : une offre n'est resolue
    // qu'une fois, meme si la reclamation echoue.
    url: r.resolvedUrl || avant.url,
    store: r.store || avant.store || store,
    attempts,
    /* Un verdict definitif n'a plus de prochaine fois. Une reconnexion
       attend l'humain sans reculer (un compte a lier : voir linkRetryAt). Un defi
       de securite, lui, recule (15 min, 1 h, 4 h, puis 12 h pour toujours) : il
       a laisse un onglet ouvert, en rouvrir un a chaque cycle les empilait.
       Jamais abandonne -- « Reessayer maintenant » efface le recul. */
    ...(r.verdict === VERDICTS.LINK_ACCOUNT ? { linkRetryAt: Date.now() + LINK_WAIT_MS }
      : avant.linkRetryAt ? { linkRetryAt: null } : {}),
    nextAttemptAt: definitif || (humain && !ongletLaisse) ? null
        : attente ? Date.now() + WAITING_RECHECK_MS
          /* Apres la question, on laisse la journee a l'utilisateur ; apres un
             premier « rien a prendre », trois heures -- puis plus rien. */
          : demande ? Date.now() + ASK_WAIT_MS
            : gone ? Date.now() + GONE_RECHECK_MS
              : nextAttemptAt(ongletLaisse ? Math.min(attempts, MAX_ATTEMPTS - 1) : attempts, Date.now()),
    asks: (avant.asks || 0) + (demande ? 1 : 0),
    askedAt: demande ? commence : (avant.askedAt ?? null),
    goneAt: gone ? (avant.goneAt ?? commence) : null,
    // Le motif technique est garde : c'est lui qui dit a l'utilisateur ce
    // qu'il doit faire, quand l'extension ne peut plus rien.
    details: r.details || null,
    // Le rapport d'echec (2.111.0) : ce que la page montrait. Un verdict sans echec efface le precedent.
    failure: failureOf({ verdict: r.verdict, details: r.details, page: r.page }, Date.now()),
    // Seul ou a la demande (2.112.0) : la veille l'a pris (true) ou l'utilisateur l'a demande (false). Ce que l'autonomie compte.
    alone: r.verdict === VERDICTS.CLAIMED || r.verdict === VERDICTS.REDEEMED ? !forced : (avant.alone ?? null),
    attemptStartedAt: null,
    // Garde, lui : c'est sur cette date que se regle le rythme de Steam.
    // Une simple lecture de bibliotheque ne la deplace pas.
    lastAttemptAt: touche ? commence : (avant.lastAttemptAt ?? null),
    updatedAt: Date.now(),
  };
}

const orphans = new Set();

/**
 * Un verdict sans personne pour l'attendre : le worker est mort pendant la
 * reclamation, et le message l'a reveille. L'onglet est dans la liste des
 * pilotes avec son offre : le verdict lui est applique, l'onglet rendu.
 * Rend true quand il a ete applique. Ne compte jamais deux fois.
 */
export async function applyOrphanVerdict({ chrome, tabId, message, now = Date.now(), record = () => {} }) {
  if (isDriving(tabId) || orphans.has(tabId)) return false;
  orphans.add(tabId);
  try {
    const zone = chrome.storage.session || chrome.storage.local;
    const info = ((await zone.get(KEY_TABS))[KEY_TABS] || {})[tabId];
    if (!info || info.manual || !info.offer) return false;
    if (info.orderId && message.orderId && info.orderId !== message.orderId) return false;

    const raw = await readKeys(chrome, [KEYS.OFFERS, KEYS.CADENCE, KEY_CANARY]);
    const catalog = raw[KEYS.OFFERS] || {};
    const offer = catalog[info.offer];
    const leaveOpen = MANUAL_VERDICTS.includes(message.verdict);
    let applied = false;
    // Deja rattrapee (reclaimAbandoned) : l'essai est compte, le verdict remplace « inconnu ».
    const rattrapee = Boolean(offer) && offer.verdict === VERDICTS.UNDETERMINED;
    if (offer && (offer.state === STATES.CLAIMING || rattrapee)) {
      const commence = offer.attemptStartedAt || info.openedAt || now;
      const url = offer.url ? null : await tabUrl(chrome, tabId);
      const r = {
        verdict: message.verdict, details: message.reasonText || null, page: message.page || null,
        resolvedUrl: url && storeFromUrl(url) ? url : null,
      };
      const entry = settleClaim(offer, r, { commence, forced: info.forced === true, store: offer.store, counted: !rattrapee });
      await writeCycle(chrome, {
        catalog: { ...catalog, [info.offer]: entry },
        base: catalog,
        cadence: rattrapee ? undefined : recordClaim(raw[KEYS.CADENCE] || [], commence),
        canary: observeCanary(raw[KEY_CANARY] || {}, { store: entry.store, verdict: message.verdict, details: r.details, ts: now }),
      });
      record('info', `${offer.title} -> ${message.verdict} (verdict arrive apres un reveil)`);
      applied = true;
    }
    await releaseTab(chrome, tabId, info.windowId, { leaveOpen, offerKey: info.offer, now });
    return applied;
  } finally {
    orphans.delete(tabId);
  }
}

/**
 * Rattrape les reclamations qu'un service worker mort a laissees en plan.
 *
 * Une entree marquee CLAIMING depuis plus longtemps que le budget d'une
 * reclamation ne peut plus etre en cours : le worker qui la tenait n'existe
 * plus. On ne sait pas ce qui s'est passe -- l'onglet a peut-etre reclame avant
 * de mourir -- donc le verdict est `undetermined`, qui n'est pas definitif et
 * repasse par le recul. Ni un succes qu'on n'a pas constate, ni un echec qui
 * ferait recommencer tout de suite.
 */
export function reclaimAbandoned(catalog, now, budgetMs = BUDGET_MS, alive = () => false) {
  const next = { ...catalog };
  let recovered = 0;

  for (const [key, o] of Object.entries(next)) {
    if (!o || o.state !== STATES.CLAIMING) continue;
    // Une recuperation demandee a la main tourne encore a cote du cycle : elle n'est pas abandonnee.
    if (alive(key)) continue;
    // Sans horodatage de depart on ne peut pas juger : on le pose maintenant,
    // et le cycle suivant tranchera. Deviner ferait perdre une offre valide.
    if (typeof o.attemptStartedAt !== 'number') {
      next[key] = { ...o, attemptStartedAt: now };
      continue;
    }
    if (now - o.attemptStartedAt <= budgetMs) continue;

    const attempts = (o.attempts || 0) + 1;
    next[key] = {
      ...o,
      state: STATES.QUEUED,
      verdict: VERDICTS.UNDETERMINED,
      attempts,
      nextAttemptAt: nextAttemptAt(attempts, now),
      attemptStartedAt: null,
      updatedAt: now,
    };
    recovered++;
  }

  return { catalog: next, recovered };
}

/**
 * L'ordonnanceur ne veut que des instants. Les fenetres annoncees sont
 * stockees entieres pour l'affichage ; on accepte les deux formes, pour ne pas
 * casser un etat ecrit par une version anterieure.
 */
export function windowInstants(windows) {
  return (windows || [])
    .map((f) => (typeof f === 'number' ? f : f && f.start))
    .filter((t) => typeof t === 'number');
}

/* Les reveils proches n'en font qu'un. */
const WAKE_GROUP_MS = 5 * 60000;
/* Au-dela de PACE_FROM cycles dans la journee, ce qu'il reste se partage jusqu'a minuit : trente au plus. */
const PACE_FROM = 22;
const DAY_CYCLES = 28;
/* Ces verdicts attendent un geste de l'utilisateur : aucune heure ne les fait avancer. */
const NO_PROMISE = new Set([VERDICTS.TEACH, VERDICTS.CODE_PENDING, VERDICTS.CODE_COPIED]);

/**
 * Quand se reveiller : le premier des instants du plan et des essais promis
 * (`nextAttemptAt`, `linkRetryAt`) a une offre que le cycle prendrait alors.
 * Ceux qui le suivent de moins de cinq minutes sont servis du meme reveil, sans
 * jamais depasser une ouverture (`openings`). Null quand rien n'est prevu.
 */
export function wakeInstant({ instants = [], openings = [], now, catalog, filters, claimableStores, watchedStores, owned = null, ownedIds = null, autonomous = true, spent = 0 }) {
  const all = [...instants, ...openings];
  if (autonomous) {
    for (const [key, o] of Object.entries(catalog || {})) {
      // Une reclamation en cours dont le worker meurt : revenir a l'echeance du budget, pas a la prochaine source (2.145.1).
      if (o && o.state === STATES.CLAIMING && typeof o.attemptStartedAt === 'number') all.push(o.attemptStartedAt + BUDGET_MS);
      if (!o || NO_PROMISE.has(o.verdict)) continue;
      const at = Math.max(o.linkRetryAt || 0, o.nextAttemptAt || 0);
      if (!(at > now)) continue;
      const { candidates } = claimCandidates({ [key]: o }, filters, { claimableStores, watchedStores, now: at + 1, owned, ownedIds });
      if (candidates.length) all.push(at);
    }
  }
  const coming = all.filter((t) => typeof t === 'number' && t > now);
  if (!coming.length) return null;
  const first = Math.min(...coming);
  let wake = Math.max(...coming.filter((t) => t <= first + WAKE_GROUP_MS));
  if (spent >= PACE_FROM) {
    const midnight = (Math.floor(now / 86400000) + 1) * 86400000;
    wake = Math.max(wake, spent >= DAY_CYCLES ? midnight : now + Math.ceil((midnight - now) / (DAY_CYCLES - spent)));
  }
  return Math.min(wake, ...openings.filter((t) => t > now && t <= wake));
}

/**
 * Une source a-t-elle des offres qui attendent encore quelque chose ?
 * `retenues` : les cles que le souffle fait attendre -- elles n'attendent plus la source, mais une heure.
 */
function hasPendingOffers(catalog, source, now, retenues = null) {
  return Object.entries(catalog || {}).some(
    ([key, o]) => o.source === source
      && !isExpired(o, now)
      && (o.state === STATES.DISCOVERED || o.state === STATES.RESOLVING)
      && !(retenues && retenues.has(key)),
  );
}

/**
 * Les offres que le souffle retient pour l'instant : leurs cles, et pour chaque source la fin de l'attente (que le cycle prend
 * pour un creneau ou se reveiller). Rien sans statistiques (`breath` nul).
 */
export function breathHolds(catalog, breath, now, zone) {
  const keys = new Set();
  const untils = {};
  if (!breath) return { keys, untils };
  for (const [key, o] of Object.entries(catalog || {})) {
    if (!o || o.state !== STATES.DISCOVERED || isExpired(o, now)) continue;
    if (FINAL_VERDICTS.includes(o.verdict) || o.alreadyOwned === true) continue;
    const d = decideBreath({ breath, store: o.store, end: o.end, now, zone });
    if (!d.wait) continue;
    keys.add(key);
    (untils[o.source] = untils[o.source] || []).push(d.until);
  }
  return { keys, untils };
}

export { KEYS };
