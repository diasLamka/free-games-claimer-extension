package io.github.diaslamka.freegames.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/** Les magasins, avec les memes identifiants que l'extension (watch/offer.js). */
object Stores {
    const val EPIC = "epic"
    const val EPIC_MOBILE = "epic-mobile"
    /** Les assets offerts par Epic sur Fab (1.29.0) : detectes et annonces, jamais recuperes. */
    const val FAB = "fab"
    const val GOG = "gog"
    const val STEAM = "steam"
    const val AMAZON = "amazon"
    const val MICROSOFT = "microsoft"
    const val UBISOFT = "ubisoft"
    const val EA = "ea"
    const val BLIZZARD = "blizzard"
    const val ITCHIO = "itchio"
    const val INDIEGALA = "indiegala"
    const val FANATICAL = "fanatical"
    const val HUMBLE = "humble"
    const val LEGACY = "legacy"
    const val UNKNOWN = "unknown"

    val LABELS = mapOf(
        EPIC to "Epic Games Store",
        EPIC_MOBILE to "Epic Games (mobile)",
        FAB to "Fab (Epic)",
        GOG to "GOG.com",
        STEAM to "Steam",
        AMAZON to "Amazon Games",
        MICROSOFT to "Microsoft Store",
        UBISOFT to "Ubisoft Connect",
        EA to "EA app",
        BLIZZARD to "Battle.net",
        ITCHIO to "itch.io",
        INDIEGALA to "IndieGala",
        FANATICAL to "Fanatical",
        HUMBLE to "Humble Bundle",
        LEGACY to "Legacy Games",
    )

    /** Les magasins dont le moteur de l'extension sait recuperer les jeux. */
    val ENGINE = setOf(EPIC, GOG, AMAZON)

    fun label(store: String?): String = LABELS[store] ?: "?"
}

/** Une offre gratuite, telle que la veille la connait. */
@Serializable
data class Offer(
    val key: String,
    val source: String,
    val store: String,
    val storeId: String? = null,
    val sourceId: String? = null,
    val title: String,
    val url: String? = null,
    val resolveUrl: String? = null,
    val image: String? = null,
    val start: Long? = null,
    val end: Long? = null,
    val worth: String? = null,
    val category: String? = null,
    val keepable: Boolean? = null,
    val packageId: String? = null,
    val parentAppid: String? = null,
    val platforms: String? = null,
    /** L'editeur, quand la source le nomme (Epic, 1.7.0) : voir data/Odds.kt. */
    val publisher: String? = null,
    val firstSeen: Long = 0,
    val lastSeen: Long = 0,
) {
    // Calcules une fois par objet (l'etat est immuable : un changement cree un nouvel objet), pas a chaque acces --
    // la normalisation (NFD et quatre regex) tournait pour chaque offre, a chaque recomposition. Hors de la sauvegarde.
    val normalisedTitle: String by lazy(LazyThreadSafetyMode.PUBLICATION) { Titles.normalise(title) }
    val shownTitle: String by lazy(LazyThreadSafetyMode.PUBLICATION) { Titles.display(title) }

    /** Du contenu additionnel plutot qu'un jeu (watch/filters.js, isExtraContent). */
    val isExtra: Boolean
        get() {
            val c = category.orEmpty()
            if (c.equals("game", ignoreCase = true)) return false
            if (c.isNotEmpty()) return true
            return EXTRA_WORDS.containsMatchIn(title)
        }

    fun isExpired(now: Long): Boolean = end != null && end <= now
    fun isOpen(now: Long): Boolean = !isExpired(now) && (start == null || start <= now)

    companion object {
        private val EXTRA_WORDS = Regex("\\b(dlc|loot|butin|skin|pack|bundle|cosmetic|currency|booster|in-?game)\\b", RegexOption.IGNORE_CASE)

        fun keyFor(store: String, storeId: String?, title: String): String =
            if (!storeId.isNullOrBlank()) "$store:$storeId" else "$store:titre:${Titles.normalise(title)}"
    }
}

/** Une ouverture annoncee par Epic (« Bientot gratuit »). */
@Serializable
data class Upcoming(
    val title: String,
    val image: String? = null,
    val url: String? = null,
    val start: Long,
    val end: Long? = null,
)

/** Un jeu recupere : le registre, comme `veille:bibliotheque` dans l'extension. */
@Serializable
data class LibraryEntry(
    val store: String,
    val id: String,
    val title: String? = null,
    val url: String? = null,
    val worth: String? = null,
    val image: String? = null,
    val ts: Long? = null,
    val status: String = "claimed",
    val via: String = "app",
    /** D'ou vient la valeur (1.22.0) : « store » (le magasin) ou « aggregator » (un site tiers). Figee a la reclamation. */
    val wsrc: String? = null,
    /** La preuve (1.34.0) : le fichier de la capture de la page de confirmation (data/Proofs.kt), et l'adresse ou elle a ete prise. */
    val proof: String? = null,
    val proofUrl: String? = null,
    /** Pris sans toi, par la recuperation de fond (true), ou avec toi, ecran allume (false) ; null avant la 1.38.0 (1.38.0). */
    val alone: Boolean? = null,
    /** Deja a toi quand la page a ete lue (1.70.0) : `ts` est alors la date du constat, pas celle d'une prise. */
    val seen: Boolean? = null,
    /** Le pseudo du compte sur lequel il a ete pris (1.77.0). Il reste sur ce telephone : ni relais, ni sauvegarde. */
    val account: String? = null,
) {
    /** Le titre normalise, une fois : Rules le compare a celui de chaque offre. */
    val normalisedTitle: String by lazy(LazyThreadSafetyMode.PUBLICATION) { Titles.normalise(title) }
}

/** Un souhait importe d'une liste Steam ou GOG. */
@Serializable
data class ImportedWish(val title: String, val store: String, val id: String? = null)

/**
 * Un passage de la veille (1.27.0) : quand, combien de temps, pour quelle raison (« fond », « ecran », « test »), comment
 * il a fini, ce qu'il a trouve. Une passe de fond ne laissait aucune trace : impossible de dire apres coup si elle avait tourne.
 */
@Serializable
data class PassRecord(
    val at: Long,
    val ms: Long,
    val reason: String,
    val outcome: String,
    val offers: Int = 0,
    val fresh: Int = 0,
    /** Les jeux obtenus par la recuperation de fond de ce passage, quand elle a eu lieu. */
    val claimed: Int? = null,
    /** L'ecran etait eteint pendant ce passage : c'est le cas qu'on n'avait jamais vu sur un telephone. */
    val screenOff: Boolean = false,
    /** Trois au plus, de 160 caracteres au plus. */
    val errors: List<String> = emptyList(),
    /** La duree de chaque etape, en millisecondes (sources, sessions, enrichissement, recuperation) : quelques entiers. */
    val steps: Map<String, Long> = emptyMap(),
)

/**
 * Les passages de la veille de fond, par jour (1.49.3) : combien de fois le travail planifie a vraiment tourne chaque jour,
 * quinze jours au plus. Le journal garde trente passages, et ceux de l'ouverture de l'appli l'ont vite vide de ceux du fond :
 * il ne dit pas si la veille tourne. `since` : le jour ou le compte a commence -- avant, on ne sait pas, ce n'est pas zero.
 * Mis a jour dans l'ecriture que fait deja chaque passage : pas une ecriture de plus.
 */
@Serializable
data class PassDays(val since: String? = null, val fond: Map<String, Int> = emptyMap())

/** Ce que la derniere lecture du compte d'un magasin a donne (1.26.0) : a quelle heure, et si la reponse etait lisible. */
@Serializable
data class OracleNote(val at: Long, val readable: Boolean)

/** Les essais de recuperation d'une offre. */
@Serializable
data class Attempt(
    val count: Int = 0,
    val lastAt: Long = 0,
    val verdict: String? = null,
    val details: String? = null,
    val nextAt: Long? = null,
    /** Combien de fois on a demande « montre-moi le bouton » pour cette offre (1.24.0) : une seule. */
    val asks: Int = 0,
    /** Quand on a lu « rien a prendre » pour la premiere fois (1.24.0) : deux constats espaces closent l'offre. */
    val goneAt: Long? = null,
    /** Ce que la page montrait au dernier echec (1.37.0) : un succes l'efface. Reste sur ce telephone, jamais sauvegarde. */
    val failure: Failure? = null,
    /** Rien n'a ete envoye au magasin (jeu de base manquant, lu dans la bibliotheque) : le rythme de Steam n'en paie pas le prix. */
    val untouched: Boolean = false,
)

/**
 * Le rapport d'un echec (1.37.0) : l'adresse de la page (sans parametres), son titre, le debut de son texte -- nettoyes, voir
 * data/FailureReport.kt -- et le nom de la capture d'ecran quand la page etait a l'ecran (dossier prive, voir data/Proofs.kt).
 */
@Serializable
data class Failure(
    val at: Long,
    val verdict: String,
    val details: String? = null,
    val url: String? = null,
    val title: String? = null,
    val text: String? = null,
    val shot: String? = null,
)

/**
 * Ce que la fiche Steam dit d'un titre, en dollars (1.22.0) : de quoi juger
 * « piege ou bonne affaire ? » -- voir data/Bargain.kt. `none` : Steam repond
 * mais ne vend pas ce titre.
 */
@Serializable
data class PriceCheck(
    val at: Long,
    val none: Boolean = false,
    val type: String? = null,
    val isFree: Boolean = false,
    val price: Double? = null,
    val currency: String? = null,
    val fullgame: String? = null,
    val fullgameName: String? = null,
)

/** La note Steam d'un titre. */
@Serializable
data class Rating(
    val at: Long,
    val percent: Int? = null,
    val total: Int? = null,
    val score: Int? = null,
    val appid: String? = null,
)

/**
 * Ce que Steam dit d'un jeu pour les regles d'ecart (1.50.0) : la note, le contenu mature, les etiquettes des joueurs.
 * `none` : Steam ne connait pas ce numero -- aucune regle ne s'applique alors.
 */
@Serializable
data class Fact(
    val at: Long,
    val percent: Int? = null,
    val count: Int = 0,
    val desc: List<Int> = emptyList(),
    val tags: List<Int> = emptyList(),
    val none: Boolean = false,
    /** La declaration d'IA generative de la PAGE du jeu (1.54.0) : true, false, ou null (page non lue / pas encore lue). */
    val ai: Boolean? = null,
    val aiAt: Long? = null,
)

/** Ce que la derniere lecture d'une source a donne. */
@Serializable
data class SourceStatus(val at: Long, val ok: Boolean, val count: Int = 0, val error: String? = null)

/** Ce qu'on sait de la session d'un magasin. */
@Serializable
data class AccountState(
    val status: String = "unknown",
    val checkedAt: Long = 0,
    val name: String? = null,
    /** D'ou vient le verdict : `page` quand une vraie page de magasin l'a montre (1.17.0), rien quand ce sont les cookies. */
    val via: String? = null,
    /** La derniere relecture d'une session perdue dont les cookies disent encore « present » : une toutes les six heures au plus. */
    val probedAt: Long? = null,
)

@Serializable
data class Settings(
    val country: String = "FR",
    val checkHours: Int = 3,
    /** La veille de fond attend un reseau sans limite de donnees (1.28.0). */
    val wifiOnly: Boolean = false,
    /** La veille de fond attend que le telephone soit en charge (1.28.0). */
    val chargingOnly: Boolean = false,
    /** « De preference en charge » : le passage periodique attend le chargeur, 24 h au plus. Sans effet avec `chargingOnly`. */
    val chargingPreferred: Boolean = false,
    /** La sauvegarde automatique (1.28.0) : le dossier choisi (une adresse SAF), propre a CE telephone, et quand elle a eu lieu. */
    val backupFolder: String? = null,
    val backupAt: Long? = null,
    /** Pourquoi la derniere sauvegarde automatique a echoue (un code : AutoBackup.ERR_*), ou null. */
    val backupError: String? = null,
    val notifyNew: Boolean = true,
    val notifyEnding: Boolean = true,
    val claimOnOpen: Boolean = true,
    val claimEpic: Boolean = true,
    /** Prendre aussi la version Android offerte par Epic (1.66.0). */
    val claimMobile: Boolean = false,
    /** Coupe sur une installation neuve depuis la 1.71.0 : les conditions de GOG interdisent l'automatisation. L'etat ecrit tous ses champs, donc un telephone deja installe garde son choix. */
    val claimGog: Boolean = false,
    val claimAmazon: Boolean = true,
    val claimSteam: Boolean = false,
    /** Recuperer aussi ecran eteint, sans ouvrir l'appli (1.2.0). Coupe par defaut. */
    val claimInBackground: Boolean = false,
    /**
     * L'alarme de derniere chance (1.5.0) : un jeu souhaite finit dans moins de
     * trois heures sans etre a nous, le telephone sonne comme un reveil.
     * Coupee par defaut.
     */
    val lastChance: Boolean = false,
    val showMobile: Boolean = true,
    /** Suivre les assets gratuits de Fab (1.29.0) : coupe par defaut, c'est un autre public que les jeux. */
    val showFab: Boolean = false,
    val showOthers: Boolean = true,
    /** Montrer les DLC et le contenu additionnel offerts par les magasins (1.33.0). */
    val showDlc: Boolean = true,
    /** Montrer ce qui demande le jeu de base, que tu n'as pas (1.33.0). */
    val showNeedsBase: Boolean = true,
    /** Garder une capture de la page de confirmation de chaque jeu recupere (1.34.0). */
    val keepProofs: Boolean = true,
    val steamRatings: Boolean = true,
    /**
     * Les regles d'ecart Steam (1.50.0), comme celles de l'extension (2.128.0) : une offre qui les enfreint n'est
     * pas recuperee toute seule, et reste a un geste (« Recuperer quand meme »). Une note minimale (0 : aucune),
     * le contenu adulte, des etiquettes de joueurs a eviter (leurs numeros Steam).
     */
    val minScore: Int = 0,
    val skipAdult: Boolean = false,
    /** Ecarter les jeux dont la page Steam declare de l'IA generative (1.54.0, comme l'extension 2.137.0). */
    val skipAi: Boolean = false,
    val skipTags: List<Int> = emptyList(),
    /** « Ce soir je joue a... » (1.8.0) : les fiches Steam des jeux de la pile, lues sans cookie. */
    val tonight: Boolean = true,
    /**
     * « Resume du jour » (1.13.0) : l'heure (0 a 23) a laquelle arrive UNE
     * notification qui rassemble les nouveaux jeux du jour, ou -1 pour les
     * recevoir au fil de l'eau. Les souhaits et les deuxiemes chances, eux,
     * passent tout de suite.
     */
    val digestHour: Int = -1,
    /** « Tes gouts » (1.14.0) : les etiquettes Steam des jeux que tu aimes et des offres en cours, lues sans cookie. */
    val taste: Boolean = true,
    /**
     * « Silence intelligent » (1.15.0) : ce qui ne ressemble pas a tes gouts
     * attend le resume au lieu de sonner ; tes souhaits, les deuxiemes chances et
     * ce qui te ressemble sonnent tout de suite. Coupe par defaut.
     */
    val tasteQuiet: Boolean = false,
    /** Prevenir (une fois par version) quand une mise a jour de l'appli existe (1.20.0). */
    val notifyUpdate: Boolean = true,
    /** Prevenir quand un souhait atteint son plus bas prix (1.63.0). */
    val notifyPrice: Boolean = true,
    /**
     * Mise a jour automatique (1.25.0) : la veille de fond telecharge la version plus recente, la verifie
     * (taille, SHA-256, signature) et la passe au systeme. Android demande, UNE fois, d'autoriser l'appli a
     * installer des applis ; tant que c'est fait, rien d'autre. Sans cette autorisation : la notification
     * et le bandeau de l'accueil, comme avant.
     */
    val autoUpdate: Boolean = true,
    /** Prevenir quand la veille ne tourne plus (1.27.0) : une alarme que chaque passage repousse. */
    val watchdog: Boolean = true,
    /** Comment les jeux sont poses sur l'accueil (1.25.0) : « cards » (grandes), « list » (liste), « grid » (grille). */
    val tiles: String = Tiles.CARDS,
    val onboarded: Boolean = false,
    /**
     * Le parcours d'accueil (1.51.0) : `welcomeSeen` -- une installation vide l'a affiche une fois --, `welcomeClosed` -- il est
     * ferme pour de bon. Un utilisateur qui a deja des jeux est range dans « ferme » sans rien voir (data/Welcome.kt).
     */
    val welcomeSeen: Boolean = false,
    val welcomeClosed: Boolean = false,
    /** « Pas pour moi » (1.61.0) : des offres retirees de l'accueil et jamais prises toutes seules. */
    val hidden: List<String> = emptyList(),
)

/** Les trois facons de poser les jeux sur l'accueil (1.25.0). */
object Tiles {
    const val CARDS = "cards"
    const val LIST = "list"
    const val GRID = "grid"
    val ALL = listOf(CARDS, LIST, GRID)

    /** Une valeur lue d'une sauvegarde ou d'un reglage ancien : toujours l'une des trois. */
    fun of(raw: String?): String = if (raw in ALL) raw!! else CARDS
}

/**
 * Ce que le relais sait, SANS le secret (1.2.0). Le secret vit a part, chiffre
 * par le Keystore (data/RelaySecret.kt) : cet etat-ci peut etre lu, ecrit,
 * affiche sans rien exposer.
 */
@Serializable
data class RelayState(
    val dev: String,
    val pairedAt: Long,
    val since: String? = null,
    val lastSync: Long? = null,
    val lastAlive: Long? = null,
    val lastError: String? = null,
    /** L'autre appareil : son role (« pc »), quand on l'a entendu, ses sessions. */
    val peerRole: String? = null,
    val peerAt: Long? = null,
    /** « magasin|titre normalise » -> fin du verrou pose par l'autre. */
    val locks: Map<String, Long> = emptyMap(),
    /** Les demandes d'aide de l'autre appareil (1.4.0), par « magasin|titre normalise ». */
    val help: Map<String, HelpRequest> = emptyMap(),
    /**
     * Le partage des souhaits et des marques (1.55.0) : COUPE au depart, a cocher a part de l'association. Decoche, ce
     * telephone n'envoie rien et ignore les messages `lib` (voir data/SharedLibrary.kt).
     */
    val share: Boolean = false,
)

/** Un souhait vu par le registre des heures du partage : son titre, quand il a change, et s'il est retire (pierre tombale). */
@Serializable
data class SharedWish(val t: String, val at: Long, val del: Boolean = false)

/** Une marque vue par le registre des heures du partage : son etat (`none` : retiree) et quand il a change. */
@Serializable
data class SharedMark(val s: String, val at: Long)

/**
 * Le registre des heures du partage (1.55.0) : pour chaque souhait et chaque marque, l'heure a laquelle CET appareil
 * l'a vu changer. Local : jamais dans une sauvegarde ni dans l'export. `sentAt` : jusqu'ou c'est parti vers l'autre appareil.
 */
@Serializable
data class SharedLib(
    val wishes: Map<String, SharedWish> = emptyMap(),
    val marks: Map<String, SharedMark> = emptyMap(),
    val sentAt: Long = 0,
    val fullAt: Long = 0,
)

/**
 * Une demande d'aide de l'autre appareil (1.4.0) : une verification humaine
 * l'arrete sur ce jeu. L'humain le finit ici, avec la session du telephone.
 */
@Serializable
data class HelpRequest(
    val store: String,
    val id: String,
    val title: String,
    val url: String? = null,
    val until: Long,
    val at: Long,
    val notified: Boolean = false,
)

/** Tout l'etat de l'appli, dans un seul fichier. */
@Serializable
data class AppState(
    val offers: Map<String, Offer> = emptyMap(),
    val upcoming: List<Upcoming> = emptyList(),
    val library: Map<String, LibraryEntry> = emptyMap(),
    val wishlist: List<String> = emptyList(),
    val importedWishes: List<ImportedWish> = emptyList(),
    val announced: Map<String, Long> = emptyMap(),
    val reminded: Map<String, Long> = emptyMap(),
    val attempts: Map<String, Attempt> = emptyMap(),
    /** Les prix deja annonces, par souhait (voir PriceAlert). */
    val priceTold: Map<String, Double> = emptyMap(),
    /**
     * « Deja a toi » (1.24.0) : les jeux dont le compte du magasin, ou toi sur le panneau, a dit qu'ils
     * sont a toi -- « magasin|titre normalise » -> quand. Comme veille:deja de l'extension : pas dans
     * le registre, donc ni dans le bilan ni dans l'annee.
     */
    val deja: Map<String, Long> = emptyMap(),
    /** Le controle du compte, par magasin (1.26.0) : la derniere lecture s'est-elle faite ? La page « Sante » le dit. */
    val oracle: Map<String, OracleNote> = emptyMap(),
    val ratings: Map<String, Rating> = emptyMap(),
    /** Les fiches Steam des regles d'ecart (1.50.0), par appid. */
    val facts: Map<String, Fact> = emptyMap(),
    /** « Piege ou bonne affaire ? » (1.22.0) : la fiche de prix Steam, par « app:<id> ». */
    val checks: Map<String, PriceCheck> = emptyMap(),
    val sources: Map<String, SourceStatus> = emptyMap(),
    val steamOwned: List<String> = emptyList(),
    val lastCheck: Long? = null,
    val settings: Settings = Settings(),
    val engine: Map<String, JsonElement> = emptyMap(),
    val accounts: Map<String, AccountState> = emptyMap(),
    val importedAt: Long? = null,
    val relay: RelayState? = null,
    /** Le registre des heures du partage des souhaits et des marques (1.55.0). */
    val shared: SharedLib = SharedLib(),
    /** Les offres pour lesquelles l'alarme de derniere chance a sonne (1.5.0). */
    val alarmed: Map<String, Long> = emptyMap(),
    /** « Plus tard » (1.12.0) : offre -> heure du rappel. L'etat, pas l'alarme : Android efface les alarmes au redemarrage. */
    val snoozed: Map<String, Long> = emptyMap(),
    /** « Resume du jour » (1.13.0) : offre -> quand on l'a mise de cote pour le resume. */
    val digestHeld: Map<String, Long> = emptyMap(),
    /** « Tes gouts » (1.14.0). */
    val taste: TasteState = TasteState(),
    /** « Attends, il sera offert » (1.7.0) : les passages vus, par titre normalise. */
    val passes: Map<String, List<Seen>> = emptyMap(),
    /** Les editeurs qui offrent, par nom normalise. */
    val givers: Map<String, Giver> = emptyMap(),
    /** La fiche Steam de chaque souhait, par « app:<id> » ou « t:<titre> ». */
    val odds: Map<String, OddsInfo> = emptyMap(),
    /** « Ta soiree choisit le jeu » (1.23.0) : le temps de jeu typique, par appid. */
    val medians: Map<String, PlayMedian> = emptyMap(),
    val evening: EveningState? = null,
    val oddsAt: Long? = null,
    /** Les souhaits en detail (1.42.0) : prix, plus bas historique, releves, image ; par titre normalise. */
    val wishInfo: Map<String, WishInfo> = emptyMap(),
    val wishAt: Long? = null,
    /**
     * Quand IsThereAnyDeal a refuse la cle de l'utilisateur pour la derniere fois (1.48.0) ; absent : jamais, ou la cle a ete
     * changee depuis. Une date, pas la cle : celle-ci n'est jamais dans l'etat (voir data/ItadKey.kt).
     */
    val itadRefusedAt: Long? = null,
    /** Le taux du jour (1.43.0) : pour lire des euros ce qui est publie en dollars. */
    val rates: RateTable? = null,
    /** Les jaquettes retrouvees par une recherche (1.42.0), par titre normalise : un jeu sans image n'en cherche qu'une fois par semaine. */
    val covers: Map<String, CoverNote> = emptyMap(),
    /**
     * « Ce soir je joue a... » (1.8.0). Ce que l'on possede, d'apres Ma
     * collection de l'extension (sa sauvegarde l'apporte), par « magasin:id ».
     */
    val owned: Map<String, OwnedGame> = emptyMap(),
    /** L'etat de chaque jeu (a essayer, en cours, fini...), le meme que dans Ma collection. */
    val marks: Map<String, Mark> = emptyMap(),
    /** La fiche Steam des jeux de la pile, par appid ; l'appid trouve pour les titres hors Steam. */
    val tonightApps: Map<String, TonightInfo> = emptyMap(),
    val tonightTitles: Map<String, TitleMatch> = emptyMap(),
    val tonightAt: Long? = null,
    /** Le choix du soir, et ses reglages. */
    val tonight: TonightPick = TonightPick(),
    /**
     * Toute la famille (1.9.0) : d'autres comptes, recuperes par ce meme
     * telephone. Le compte principal reste dans les champs ci-dessus.
     */
    val family: List<Member> = emptyList(),
    /** Le journal de la veille (1.27.0) : les trente derniers passages, le plus recent d'abord. */
    val watchLog: List<PassRecord> = emptyList(),
    /** Les passages de fond de chaque jour (1.49.3). */
    val passDays: PassDays = PassDays(),
    /** Quand la sentinelle a prevenu pour la derniere fois (1.27.0) : une fois par jour au plus. */
    val watchdogAt: Long? = null,
    /** Les passages que la sentinelle a relances depuis moins de 24 h : deux au plus. */
    val relaunches: List<Long> = emptyList(),
) {
    /** Les titres souhaites (a la main ou importes), normalises une fois : Rules.wished s'y reporte pour chaque offre. */
    val wishedTitles: Set<String> by lazy(LazyThreadSafetyMode.PUBLICATION) {
        (wishlist + importedWishes.map { it.title }).map { Titles.normalise(it) }.toSet()
    }
}

/**
 * Un membre de la famille (1.9.0). Ses sessions vivent dans un profil
 * WebView a lui (« famille-<id> ») : ses cookies ne croisent jamais ceux du
 * compte principal. Ici, seulement ce qu'il faut pour recuperer a sa place :
 * ses comptes, ses jeux, ses essais, la memoire du moteur.
 */
@Serializable
data class Member(
    val id: String,
    val name: String,
    val createdAt: Long = 0,
    val accounts: Map<String, AccountState> = emptyMap(),
    val library: Map<String, LibraryEntry> = emptyMap(),
    val attempts: Map<String, Attempt> = emptyMap(),
    val engine: Map<String, JsonElement> = emptyMap(),
)

/** Un jeu de Ma collection (1.8.0). */
@Serializable
data class OwnedGame(val store: String, val id: String, val title: String, val deck: String? = null)

/** L'etat d'un jeu, comme watch/annotations.js : toTry, playing, done, dropped, notForMe. */
@Serializable
data class Mark(val status: String, val note: String = "")

/** Ce que GetItems dit d'un jeu : son format, sa note, son Steam Deck, sa vignette. */
@Serializable
data class TonightInfo(
    val at: Long,
    val none: Boolean = false,
    /** La forme de la fiche : 2 depuis la 1.10.0 (la description). Une plus ancienne est relue. */
    val v: Int = 0,
    val name: String? = null,
    /** La description courte de la fiche Steam, dans la langue du telephone quand Steam l'a. */
    val description: String? = null,
    val format: String? = null,
    val deck: String? = null,
    val percent: Int? = null,
    val reviews: Int = 0,
    val image: String? = null,
    /** Le jeu se joue-t-il a plusieurs ? null : on ne sait pas (fiche d'avant la 1.12.0, ou sans etiquettes). */
    val coop: Boolean? = null,
    /** Les dix etiquettes les plus fortes (1.14.0) : « Tes gouts » les compare au profil. */
    val tags: List<TagW> = emptyList(),
)

/**
 * Le temps de jeu typique d'un titre (1.23.0) : la mediane du temps passe par les
 * joueurs qui ont laisse un avis Steam recent. `minutes` null : trop peu d'avis
 * avec un temps de jeu pour en tirer quoi que ce soit.
 */
@Serializable
data class PlayMedian(val at: Long, val minutes: Int? = null, val n: Int = 0)

/**
 * La soiree d'apres l'agenda (1.23.0) : le plus long creneau libre entre 18 h et 23 h 30
 * (22 h 30 si tu te leves tot demain). Lu sur le telephone, jamais envoye nulle part ;
 * seuls les debuts et fins des evenements sont lus, jamais leurs titres.
 */
@Serializable
data class EveningState(
    val at: Long,
    val minutes: Int,
    val from: Long,
    val to: Long,
    val earlyWake: Boolean = false,
    /** La soiree visee est celle de demain (il est deja tard). */
    val tomorrow: Boolean = false,
)

/** Une etiquette Steam et son poids, de 1 a 100 (celui du jeu, ramene a sa plus forte). */
@Serializable
data class TagW(val i: Int, val w: Int)

/** Les etiquettes d'un jeu lu pour « Tes gouts » (1.14.0). */
@Serializable
data class TasteGame(val at: Long, val none: Boolean = false, val tags: List<TagW> = emptyList())

/** Ce que tu aimes : des etiquettes et leur poids, de -1 a 1. Jamais un titre. */
@Serializable
data class TasteProfile(val tags: Map<String, Double> = emptyMap(), val liked: Int = 0, val disliked: Int = 0)

/**
 * « Tes gouts » (1.14.0). `imported` est le profil de l'extension (sa
 * sauvegarde le porte : elle sait combien de temps tu as joue) ; `profile`,
 * celui que le telephone tire seul de tes etats (fini, abandonne, pas pour
 * moi). L'importe l'emporte quand il est la.
 */
@Serializable
data class TasteState(
    val at: Long? = null,
    val profile: TasteProfile? = null,
    val imported: TasteProfile? = null,
    val games: Map<String, TasteGame> = emptyMap(),
    val names: Map<String, String> = emptyMap(),
    val namesAt: Long? = null,
    val namesLang: String? = null,
)

/** L'appid Steam d'un titre hors Steam, trouve par la recherche (ou non). */
@Serializable
data class TitleMatch(val at: Long, val appid: String? = null)

/**
 * Le choix du soir : le jeu tire, quand, pour quels reglages, ceux deja
 * montres ; et, une fois « J'y joue » touche, le jeu retenu.
 */
@Serializable
data class TonightPick(
    val time: String = "evening",
    val deckOnly: Boolean = false,
    /** « A plusieurs » (1.12.0) : ne proposer que les jeux etiquetes coop ou multijoueur. */
    val coop: Boolean = false,
    val key: String? = null,
    val at: Long = 0,
    val shown: List<String> = emptyList(),
    val playing: String? = null,
    val playingTitle: String? = null,
    val playingPage: String? = null,
    val playingAt: Long = 0,
)

/** Un jeu vu offert : ou, et quand (1.7.0). */
@Serializable
data class Seen(val store: String, val ts: Long)

/** Un editeur qui a offert des jeux, et lesquels (titres normalises). */
@Serializable
data class Giver(val name: String, val games: List<String> = emptyList(), val last: Long = 0)

/** Ce que la fiche Steam d'un souhait dit de lui. */
/** Les taux de la BCE : pour une unite de `base`, combien de chaque autre devise. */
@Serializable
data class RateTable(val base: String, val date: String? = null, val rates: Map<String, Double> = emptyMap(), val at: Long = 0)

@Serializable
data class CoverNote(val at: Long, val url: String? = null, val thumb: String? = null, val v: Int = 0)

/**
 * Une offre chez un marchand. CheapShark : `store` est son identifiant, le prix est en dollars, `dealId` mene a la page.
 * IsThereAnyDeal (1.48.0) : `store` est le NOM du marchand, le prix est dans la devise du pays (`WishInfo.currency`), et `url` est
 * l'adresse que le service donne, gardee telle quelle.
 */
@Serializable
data class Deal(
    val store: String, val price: Double, val retail: Double? = null, val savings: Int = 0, val dealId: String? = null,
    val url: String? = null,
)

/** Un prix releve par l'appli, en dollars. */
@Serializable
data class PricePoint(val at: Long, val price: Double)

/**
 * Ce que l'on sait du prix d'un souhait (1.42.0). Le prix local vient de Steam (la devise du pays choisi) ; le reste
 * -- meilleur prix, plus bas historique, marchands -- vient de CheapShark, en dollars, seule devise commune.
 */
@Serializable
data class WishInfo(
    val at: Long,
    val notFound: Boolean = false,
    val appid: String? = null,
    val gameId: String? = null,
    val name: String? = null,
    val image: String? = null,
    /** La vignette (231x87) : la seule image que Steam sert pour un jeu recent, quand l'en-tete manque. */
    val thumb: String? = null,
    /** Le prix Steam dans la devise du pays, et sa reduction. */
    val localPrice: Double? = null,
    val localCurrency: String? = null,
    val localDiscount: Int = 0,
    /** Le meilleur prix chez tous les marchands, en dollars. */
    val best: Double? = null,
    val bestStore: String? = null,
    val retail: Double? = null,
    val lowest: Double? = null,
    val lowestAt: Long? = null,
    val deals: List<Deal> = emptyList(),
    val history: List<PricePoint> = emptyList(),
    /**
     * La devise de `best`, `retail`, `lowest`, des offres et de l'historique. Absente : le dollar de CheapShark (toutes les
     * fiches d'avant la 1.48.0). IsThereAnyDeal rend la devise du pays choisi.
     */
    val currency: String? = null,
    /** D'ou viennent ces prix : « itad » ou « cheapshark » (absent : CheapShark, comme avant la 1.48.0). */
    val source: String? = null,
    /** La source VISEE a la lecture (« itad » quand une cle etait la) : un changement de cle relit la fiche. */
    val want: String? = null,
    /** La page du jeu chez IsThereAnyDeal, pour le lien qui accompagne ses prix. */
    val page: String? = null,
)

@Serializable
data class OddsInfo(
    val at: Long,
    val notFound: Boolean = false,
    val appid: String? = null,
    val name: String? = null,
    val isFree: Boolean = false,
    val comingSoon: Boolean = false,
    val released: Long? = null,
    val basePrice: Double? = null,
    val currency: String? = null,
    val publishers: List<String> = emptyList(),
)
