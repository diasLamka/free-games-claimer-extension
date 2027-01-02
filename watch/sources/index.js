/* Le registre des sources de decouverte.
 *
 * Chaque source expose la meme forme : un nom, une fonction decouvrir(), et
 * les contraintes qu'elle impose a l'ordonnanceur. Ajouter une source, c'est
 * ajouter une entree ici -- rien d'autre dans la veille ne les connait
 * nommement.
 */
import * as epic from './epic.js';
import * as epicMobile from './epic-mobile.js';
import * as fab from './fab.js';
import * as gamerpower from './gamerpower.js';
import * as gog from './gog.js';
import * as indiegala from './indiegala.js';
import * as luna from './luna.js';
import * as steam from './steam.js';
import { STORES } from '../offer.js';

/**
 * Magasins pour lesquels un module de RECLAMATION existe, et dans lesquels
 * l'extension a donc le droit de cliquer toute seule -- sans rien demander.
 *
 * Steam n'y figure pas : son contrat d'abonnement interdit les scripts pour
 * interagir avec ses services (section 4.C), avec fermeture du compte sans
 * preavis (4.D). Par defaut il est detecte, affiche, mis a un clic -- jamais
 * clique. Seule l'option `steamAutoClaim`, coupee par defaut et confirmee dans
 * le popup, l'ajoute a la liste : voir `claimableStoresFor`.
 *
 * itch.io n'y figure pas non plus, et n'est meme pas une source : le formulaire
 * qui porte le lien de reclamation gratuite porte AUSSI le champ de prix et les
 * boutons Stripe et PayPal. C'est le seul magasin ou un selecteur un peu large
 * demarre un paiement dans un onglet invisible. Ecarte du perimetre.
 */
export const CLAIMABLE_STORES = Object.freeze([
  STORES.EPIC,
  STORES.GOG,
  STORES.AMAZON,
]);

/** Magasins detectes et affiches, mais jamais reclames sans option explicite.
    Les jeux mobiles d'Epic, eux, ne se reclament jamais : ils se recuperent
    dans l'application du telephone (2.57.0). Les assets de Fab non plus
    (2.108.0) : la reclamation exige la session Epic et n'a jamais ete observee
    connectee -- un clic ouvre la fiche, l'utilisateur ajoute l'asset lui-meme. */
export const DETECT_ONLY_STORES = Object.freeze([STORES.STEAM, STORES.EPIC_MOBILE, STORES.FAB, STORES.INDIEGALA]);

/**
 * Les magasins reclamables pour CES reglages.
 *
 * Calcule a la lecture, jamais ecrit : un reglage recopie dans un autre finit
 * par diverger. Steam n'entre que sur `steamAutoClaim === true` -- une valeur
 * absente, abimee ou « truthy » ne suffit pas.
 */
export function claimableStoresFor(settings, base = CLAIMABLE_STORES) {
  const extra = [];
  if (settings && settings.steamAutoClaim === true) extra.push(STORES.STEAM);
  // Les jeux Android d'Epic, sur option (2.149.0) : leur fiche se prend comme un jeu PC.
  if (settings && settings.mobileAutoClaim === true) extra.push(STORES.EPIC_MOBILE);
  // IndieGala, sur option (2.165.0) : voir watch/indiegala.js.
  if (settings && settings.indiegalaAutoClaim === true) extra.push(STORES.INDIEGALA);
  // GOG, sur option aussi (2.158.0) : ses conditions interdisent l'automatisation.
  const gog = Boolean(settings) && settings.gogAutoClaim === true;
  return [...new Set([...base.filter((s) => s !== STORES.GOG || gog), ...extra])];
}

/**
 * Les sources a interroger pour CES reglages.
 *
 * La source Steam n'est pas active par defaut. Or c'est elle, et elle seule,
 * qui donne le numero de PAQUET sans lequel aucune recuperation Steam n'est
 * possible : l'option l'active donc avec elle, a la lecture.
 */
export function activeSourcesFor(settings) {
  const active = (settings && Array.isArray(settings.activeSources)) ? settings.activeSources : [];
  const out = new Set(active);
  if (settings && settings.steamAutoClaim === true) out.add(steam.NAME);
  /* Les jeux mobiles d'Epic (2.57.0) : la source tourne si, et seulement si,
     le magasin est suivi. Sa reponse pese pres de 500 Ko : la payer pour un
     magasin que personne ne regarde serait du trafic pour rien. */
  const suivis = settings && Array.isArray(settings.watchedStores) ? settings.watchedStores : [];
  if (suivis.includes(STORES.EPIC_MOBILE)) out.add(epicMobile.NAME);
  else out.delete(epicMobile.NAME);
  /* Fab (2.108.0), de meme : une page de 500 Ko qu'on ne lit que pour qui
     suit ce magasin. */
  if (suivis.includes(STORES.FAB)) out.add(fab.NAME);
  else out.delete(fab.NAME);
  /* IndieGala (2.165.0) : son acces n'est accorde qu'avec l'option. Sans elle, l'agregateur continue seul. */
  if (settings && settings.indiegalaAutoClaim === true && (suivis.length === 0 || suivis.includes(STORES.INDIEGALA))) out.add(indiegala.NAME);
  else out.delete(indiegala.NAME);
  /* Luna (2.114.0) : pas d'API, donc la veille ouvre la liste dans une fenetre reduite. C'est une
     visite du compte Amazon, du meme ordre qu'une reclamation : seulement si le magasin est suivi ET
     que l'extension recupere seule. Compare a `false`, comme partout : un reglage absent ne coupe rien. */
  const seule = !settings || settings.autonomousClaim !== false;
  /* Aucun magasin coche veut dire tous, comme dans claimCandidates. */
  if ((suivis.length === 0 || suivis.includes(STORES.AMAZON)) && seule) out.add(luna.NAME);
  else out.delete(luna.NAME);
  return [...out];
}

export const SOURCES = Object.freeze({
  [epic.NAME]: Object.freeze({
    name: epic.NAME,
    libelle: 'API Epic Games',
    discover: epic.discover,
    /**
     * L'API rend la totalite des promotions en cours : une offre absente de la
     * reponse a reellement disparu.
     */
    completeList: true,
    /**
     * Cette source fait AUTORITE sur son magasin.
     *
     * Ce que ce champ change : une entree qui dit `store: 'epic'` et que cette
     * liste ne contient plus est une promotion terminee, meme si c'est
     * l'agregateur qui l'avait decouverte. Sans lui, le balayage ne regardait
     * que le champ `source` de l'entree -- or `merge` le fige a la premiere
     * source, donc un jeu Epic decouvert par l'agregateur gardait
     * `source: 'gamerpower'` pour toujours et echappait au balayage d'Epic.
     * C'est ce qui laissait a l'ecran, le vendredi, les jeux de la veille.
     */
    authoritativeFor: STORES.EPIC,
    /**
     * Le fuseau ou l'heure de publication d'Epic veut dire quelque chose :
     * 11:00 a New York, tous les jeudis. C'est la meme mesure que la regle de
     * rotation (`watch/schedule/rules.js`), et la couche apprenante y range
     * desormais ses cases -- sans quoi elles glissent d'une heure deux fois
     * par an, et la fenetre chaude de 30 minutes les rate entierement.
     */
    zone: 'America/New_York',
    /** Rien ne met cette API en cache : on peut la lire a l'instant du drop. */
    minIntervalMs: 60 * 1000,
  }),

  [gamerpower.NAME]: Object.freeze({
    name: gamerpower.NAME,
    libelle: 'GamerPower',
    discover: gamerpower.discover,
    completeList: true,
    /**
     * Mesure : l'agregateur date ses offres en heure de New York, sans fuseau
     * dans la chaine (`DATE_ZONE` dans watch/sources/gamerpower.js). C'est donc
     * la aussi que ses heures de publication veulent dire quelque chose.
     */
    zone: gamerpower.DATE_ZONE,
    /**
     * Le CDN sert la reponse avec Cache-Control: max-age=600. Interroger plus
     * souvent relit le meme cache : cout reel, gain nul, et impossible a
     * distinguer d'un vrai fonctionnement en observant le trafic.
     */
    minIntervalMs: 10 * 60 * 1000,
  }),

  [gog.NAME]: Object.freeze({
    name: gog.NAME,
    libelle: 'GOG',
    discover: gog.discover,
    /**
     * FAUX en tant que promesse STATIQUE, et ce n'est plus la question.
     *
     * Cette valeur ne sert plus que de repli : `discover` publie desormais un
     * `complete` PAR REPONSE, vrai seulement quand GOG annonce lui-meme une
     * page unique (`page === 1 && totalPages <= 1`). Une promesse statique ne
     * pouvait etre que fausse -- le catalogue est pagine et cette source ne
     * lit que la premiere page -- mais le fait, lui, se mesure a chaque
     * reponse. Le laisser a `false` garde la prudence si un jour la reponse
     * cesse de porter ces champs.
     */
    completeList: false,
    /**
     * Le magasin sur lequel cette source fait autorite -- et ce pouvoir
     * n'agit QUE lorsque la reponse s'est declaree complete. Sans lui, une
     * offre GOG sans date de fin n'avait aucun moyen de mourir : ni par
     * expiration (pas de date), ni par disparition (aucune autorite).
     */
    authoritativeFor: STORES.GOG,
    /** Une requete JSON de quelques kilo-octets sur un site marchand : on reste poli. */
    minIntervalMs: 15 * 60 * 1000,
  }),

  [epicMobile.NAME]: Object.freeze({
    name: epicMobile.NAME,
    libelle: 'Epic Games (mobile)',
    discover: epicMobile.discover,
    /**
     * La rubrique des jeux offerts rend la liste entiere : une offre qui en
     * disparait est terminee. La reponse le dit elle-meme (`complete`) : faux
     * si l'une des deux plateformes n'a pas pu etre lue.
     */
    completeList: true,
    authoritativeFor: STORES.EPIC_MOBILE,
    /** Epic publie ses jeux mobiles au meme rythme que les autres. */
    zone: 'America/New_York',
    /** Pres de 800 Ko pour les deux plateformes : pas plus d'une fois toutes les trois heures. */
    minIntervalMs: 3 * 60 * 60 * 1000,
    /** Jamais interrogee pour un magasin qu'on ne suit pas, meme par « Verifier maintenant ». */
    onlyWhenActive: true,
    autoClaim: false,
  }),

  [fab.NAME]: Object.freeze({
    name: fab.NAME,
    libelle: 'Fab (Epic)',
    discover: fab.discover,
    /**
     * Le bloc des offres a duree limitee est la liste entiere : une fiche qui
     * n'y est plus est terminee. La reponse le dit elle-meme (`complete`) :
     * faux si la page n'a pas la forme mesuree (defi, page changee).
     */
    completeList: true,
    authoritativeFor: STORES.FAB,
    /** Une page d'un demi-megaoctet : pas plus d'une fois par heure. */
    minIntervalMs: 60 * 60 * 1000,
    /** Jamais interrogee pour un magasin qu'on ne suit pas, meme par « Verifier maintenant ». */
    onlyWhenActive: true,
    autoClaim: false,
  }),

  [indiegala.NAME]: Object.freeze({
    name: indiegala.NAME,
    libelle: 'IndieGala',
    discover: indiegala.discover,
    /** La page est la liste entiere. Elle ne fait pas autorite sur le magasin : l'agregateur annonce aussi d'autres offres IndieGala. */
    completeList: true,
    /** Une petite page, qui change une fois par semaine. */
    minIntervalMs: 3 * 60 * 60 * 1000,
    onlyWhenActive: true,
    autoClaim: false,
  }),

  [luna.NAME]: Object.freeze({
    name: luna.NAME,
    libelle: 'Amazon Luna',
    discover: luna.discover,
    /**
     * La liste des offres du compte EST la liste entiere : une fiche qui n'y est plus est terminee.
     * La reponse le dit elle-meme (`complete`) : faux si la page n'a pas ete lue.
     */
    completeList: true,
    authoritativeFor: STORES.AMAZON,
    // Lue dans une page du magasin, pas par une requete : voir l'ordre du cycle.
    opensPage: true,
    /** Une page de compte, lue dans une vraie fenetre : pas plus d'une fois par heure. */
    minIntervalMs: 60 * 60 * 1000,
    /** Jamais interrogee pour un magasin qu'on ne suit pas, meme par « Verifier maintenant ». */
    onlyWhenActive: true,
  }),

  [steam.NAME]: Object.freeze({
    name: steam.NAME,
    libelle: 'Steam',
    discover: steam.discover,
    /**
     * La recherche rend la totalite des promotions a -100 % : une offre absente
     * a reellement disparu. Mais elles sont rares -- une seule au 2026-08-27 --
     * donc une liste vide est un resultat normal, pas un effondrement.
     */
    completeList: true,
    /** Liste complete et propre a un seul magasin : elle fait autorite dessus. */
    authoritativeFor: STORES.STEAM,
    /** Deux requetes par cycle, sur des endpoints publics : on reste poli. */
    minIntervalMs: 30 * 60 * 1000,
    /** Detection seule par defaut : voir CLAIMABLE_STORES et claimableStoresFor. */
    autoClaim: false,
  }),
});

export const NAMES = Object.freeze(Object.keys(SOURCES));

export { epic, epicMobile, fab, gamerpower, indiegala, luna, steam };
