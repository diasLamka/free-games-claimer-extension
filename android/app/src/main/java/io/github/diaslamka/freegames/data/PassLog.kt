package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.PassDays
import io.github.diaslamka.freegames.model.PassRecord
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.coroutines.cancellation.CancellationException

/**
 * Le journal des passes de la veille (1.27.0) : les trente dernieres, la plus recente d'abord, dans l'etat de l'appli.
 * Une passe de fond ne laissait aucune trace -- impossible de dire apres coup si elle avait tourne, combien de temps, ni
 * pourquoi elle avait echoue. Ce que la page Sante et le diagnostic partageable lisent.
 */
object PassLog {
    const val MAX = 30
    const val OK = "ok"
    const val ERRORS = "errors"
    const val FAILED = "failed"
    const val CANCELLED = "cancelled"

    private const val MAX_ERRORS = 3
    private const val MAX_ERROR_CHARS = 160

    const val STEP_SOURCES = "sources"
    const val STEP_SESSIONS = "sessions"
    const val STEP_ENRICH = "enrich"
    const val STEP_CLAIM = "claim"

    /** Le chronometre d'un passage : entrer dans une etape ferme la precedente. Une etape coupee garde le temps passe. */
    class Steps(private val clock: () -> Long = System::currentTimeMillis) {
        private val done = LinkedHashMap<String, Long>()
        private var current: String? = null
        private var since = 0L

        fun enter(name: String) {
            val now = clock()
            current?.let { done[it] = (done[it] ?: 0L) + (now - since) }
            current = name
            since = now
        }

        /** Les durees a ce jour, l'etape en cours comprise jusqu'a `now`. */
        fun durations(now: Long): Map<String, Long> {
            val name = current ?: return done.toMap()
            return done + (name to (done[name] ?: 0L) + (now - since))
        }
    }

    /** Le plus recent d'abord, trente au plus. */
    fun add(log: List<PassRecord>, r: PassRecord): List<PassRecord> = (listOf(r) + log).take(MAX)

    private suspend fun note(store: StateStore, r: PassRecord) {
        // Le compte du jour part avec le journal, dans la meme ecriture : le suivre ne coute rien en plus.
        store.update { it.copy(watchLog = add(it.watchLog, r), passDays = countDay(it.passDays, r)) }
    }

    /** Les jours gardes : aujourd'hui et les treize precedents. */
    const val DAYS = 14

    /** Le jour local d'un instant, « 2026-12-17 ». */
    fun dayKey(at: Long, zone: ZoneId = ZoneId.systemDefault()): String =
        Instant.ofEpochMilli(at).atZone(zone).toLocalDate().toString()

    /**
     * Compte un passage : le jour du compte est fixe au premier passage vu, et seul un passage de FOND (le travail planifie, pas
     * l'ouverture de l'appli ni un test) s'ajoute au jour. Les jours de plus de quatorze jours sortent. Pure.
     */
    fun countDay(days: PassDays, r: PassRecord, zone: ZoneId = ZoneId.systemDefault()): PassDays {
        val today = dayKey(r.at, zone)
        val first = days.since ?: today
        val oldest = LocalDate.parse(today).minusDays(DAYS - 1L).toString()
        val kept = days.fond.filterKeys { it >= oldest }
        val next = if (r.reason == "fond") kept + (today to (kept[today] ?: 0) + 1) else kept
        return PassDays(since = first, fond = next)
    }

    /**
     * Les passages de fond de chaque jour, aujourd'hui d'abord, sur quatorze jours au plus : un jour sans passage vaut zero une fois
     * le compte commence, et les jours d'avant n'y figurent pas (on ne les a pas comptes). Vide tant que rien n'a ete vu.
     */
    fun perDay(days: PassDays, now: Long, zone: ZoneId = ZoneId.systemDefault()): List<Pair<String, Int>> {
        val since = days.since ?: return emptyList()
        val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        return (0 until DAYS).map { today.minusDays(it.toLong()).toString() }.filter { it >= since }.map { it to (days.fond[it] ?: 0) }
    }

    /**
     * Joue un passage et le note, quelle que soit sa fin : termine (avec ou sans erreurs de sources), en echec, ou
     * interrompu. L'exception et l'annulation remontent telles quelles ; seule une trace en reste.
     */
    suspend fun track(
        store: StateStore,
        reason: String,
        screenOff: Boolean = false,
        clock: () -> Long = System::currentTimeMillis,
        /** Appele avec chaque passage note : Watcher y met une ligne dans le journal Android (tag FGC). */
        onRecord: (PassRecord) -> Unit = {},
        block: suspend (Steps) -> Watcher.Summary,
    ): Watcher.Summary {
        val start = clock()
        // La meme horloge n'est lue que si une etape est marquee : un passage sans etape n'en paie rien.
        val steps = Steps(clock)
        fun record(outcome: String, summary: Watcher.Summary? = null, errors: List<String> = emptyList()): PassRecord {
            val end = clock()
            return PassRecord(
                at = start, ms = end - start, reason = reason, outcome = outcome,
                offers = summary?.offers ?: 0, fresh = summary?.fresh ?: 0, screenOff = screenOff,
                errors = errors.take(MAX_ERRORS).map { it.take(MAX_ERROR_CHARS) },
                steps = steps.durations(end),
            )
        }
        suspend fun write(r: PassRecord) {
            note(store, r)
            onRecord(r)
        }
        try {
            val summary = block(steps)
            write(record(if (summary.errors.isEmpty()) OK else ERRORS, summary, summary.errors))
            return summary
        } catch (e: CancellationException) {
            withContext(NonCancellable) { write(record(CANCELLED)) }
            throw e
        } catch (e: Exception) {
            withContext(NonCancellable) { write(record(FAILED, errors = listOf(e.message ?: e.javaClass.simpleName))) }
            throw e
        }
    }

    /** Les jeux obtenus par la recuperation de fond d'un passage : rattaches au passage le plus recent depuis `startedAt`. */
    suspend fun noteClaimed(store: StateStore, startedAt: Long, claimed: Int) = noteClaim(store, startedAt, claimed, null)

    /** La recuperation de fond d'un passage : ses jeux obtenus (s'il y en a) et le temps qu'elle a pris (s'il est connu). */
    suspend fun noteClaim(store: StateStore, startedAt: Long, claimed: Int, ms: Long?) {
        store.update { s ->
            val i = s.watchLog.indexOfFirst { (it.reason == "fond" || it.reason == "test") && it.at >= startedAt }
            if (i < 0) s else s.copy(
                watchLog = s.watchLog.toMutableList().also {
                    var r = it[i]
                    if (claimed > 0) r = r.copy(claimed = claimed)
                    if (ms != null) r = r.copy(steps = r.steps + (STEP_CLAIM to ms))
                    it[i] = r
                },
            )
        }
    }

    /** Ce que la veille a coute sur le dernier jour, d'apres le journal (1.28.0). `atLeast` : le journal est plein et son plus ancien passage est encore dans le jour. */
    data class Cost(val passes: Int, val ms: Long, val atLeast: Boolean)

    fun cost(log: List<PassRecord>, now: Long): Cost {
        val from = now - 24 * 3_600_000L
        val inside = log.filter { it.at >= from }
        // Le journal garde MAX passages, le plus recent d'abord : plein, avec son plus ancien encore dans le jour, il a peut-etre jete des passages de ce jour.
        val atLeast = log.size >= MAX && (log.lastOrNull()?.at ?: 0L) >= from
        return Cost(inside.size, inside.sumOf { it.ms }, atLeast)
    }

    /** La duree d'un passage, lisible : « <1 s », « 4 s », « 1 min 12 s ». */
    fun duration(ms: Long): String = when {
        ms < 1_000 -> "<1 s"
        ms < 60_000 -> "${ms / 1_000} s"
        else -> {
            val seconds = ms / 1_000
            val rest = seconds % 60
            if (rest == 0L) "${seconds / 60} min" else "${seconds / 60} min $rest s"
        }
    }

    /** Une ligne du journal Android : « passe fond ok : 14 offres, 1 nouveau(x), 0 erreur(s), 4200 ms ». */
    fun line(r: PassRecord): String =
        "passe ${r.reason} ${r.outcome} : ${r.offers} offres, ${r.fresh} nouveau(x), ${r.errors.size} erreur(s), ${r.ms} ms" +
            (if (r.screenOff) ", ecran eteint" else "")
}
