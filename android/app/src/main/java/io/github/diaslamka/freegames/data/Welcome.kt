package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Settings

/**
 * Le parcours d'accueil (1.51.0) : trois gestes, et l'appli tourne toute seule -- le portage de watch/welcome.js.
 *
 *   1. se connecter a ses magasins -- l'etat des comptes, tel que l'appli le mesure ;
 *   2. la laisser veiller -- les notifications permises, et Android qui ne bride pas le fond ;
 *   3. prendre un premier jeu -- le registre des jeux recuperes.
 *
 * Tout cela existait deja, disperse (Comptes, Sante, « Tout recuperer »). Le parcours le range dans l'ordre, dit ou on en est, et
 * s'efface. Module pur : l'ecran branche les boutons sur les gestes existants.
 *
 * QUI LE VOIT. Un utilisateur qui a deja recupere des jeux n'a pas besoin d'etre accueilli : [flagged] le range dans « ferme » a la
 * premiere ouverture apres la mise a jour. Seule une installation vide voit le parcours, jusqu'a ce qu'elle le ferme.
 */
object Welcome {
    enum class Step { STORES, HEALTH, FIRST }

    /** Un magasin demande, et si on y est connecte. */
    data class Row(val store: String, val status: String) {
        val ok: Boolean get() = status == Accounts.OK || status == Accounts.PRESENT
        val out: Boolean get() = status == Accounts.LOGGED_OUT
    }

    data class State(
        val visible: Boolean,
        val rows: List<Row>,
        val storesDone: Boolean,
        val notifications: Boolean,
        /** Android ne bride pas le fond : ni « batterie restreinte », ni classe de veille « rare » ou « restreinte ». */
        val background: Boolean,
        val firstTitle: String?,
        val firstDone: Boolean,
    ) {
        val healthDone: Boolean get() = notifications && background
        val done: Int get() = listOf(storesDone, healthDone, firstDone).count { it }
        val total: Int get() = 3
        val complete: Boolean get() = done == total

        /** La premiere etape pas encore faite : c'est elle qu'on met en avant. */
        val current: Step? get() = when {
            !storesDone -> Step.STORES
            !healthDone -> Step.HEALTH
            !firstDone -> Step.FIRST
            else -> null
        }
    }

    /** Les jeux du registre qui sont a toi : pris, ou echanges contre un code. Le plus recent d'abord. */
    fun acquired(library: Map<String, LibraryEntry>): List<LibraryEntry> =
        library.values.filter { it.status in Verdicts.ACQUIRED }.sortedByDescending { it.ts ?: 0L }

    /**
     * Les marqueurs a ecrire avant d'afficher quoi que ce soit : `welcomeClosed` pour qui a deja des jeux, `welcomeSeen` pour une
     * installation vide, la premiere fois. Sans ce dernier, un premier jeu pris PENDANT le parcours le ferait passer pour un ancien
     * utilisateur : il disparaitrait sur son premier succes au lieu de le feliciter.
     */
    fun flagged(settings: Settings, library: Map<String, LibraryEntry>): Settings = when {
        settings.welcomeClosed || settings.welcomeSeen -> settings
        acquired(library).isNotEmpty() -> settings.copy(welcomeClosed = true)
        else -> settings.copy(welcomeSeen = true)
    }

    /**
     * Faut-il montrer le parcours ? Pas apres sa fermeture ; et un ancien utilisateur n'est jamais montre, meme avant que le marqueur
     * soit ecrit (pas de clignotement a l'ouverture).
     */
    fun visible(s: AppState): Boolean = !s.settings.welcomeClosed && (s.settings.welcomeSeen || acquired(s.library).isEmpty())

    /** Les magasins qu'on demande : ceux que l'appli recupere pour ces reglages. */
    fun stores(settings: Settings): List<String> = Accounts.STORES.filter { Rules.storeEnabled(it, settings) }

    fun of(s: AppState, notificationsAllowed: Boolean, restrictions: Restrictions.Snapshot, now: Long): State {
        val rows = stores(s.settings).map { Row(it, s.accounts[it]?.status ?: Accounts.UNKNOWN) }
        val first = acquired(s.library).firstOrNull()
        val bridled = Restrictions.findings(restrictions, now).any { it is Restrictions.Finding.BackgroundRestricted || it is Restrictions.Finding.BucketLimited }
        return State(
            visible = visible(s),
            rows = rows,
            // Un magasin pas encore mesure n'est ni une reussite ni un echec, mais le parcours ne peut pas dire « fait ».
            storesDone = rows.isEmpty() || (rows.any { it.ok } && rows.none { it.out }),
            notifications = notificationsAllowed,
            background = !bridled,
            firstTitle = first?.title,
            firstDone = first != null,
        )
    }
}
