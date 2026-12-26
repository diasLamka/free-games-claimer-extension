package io.github.diaslamka.freegames.claim

import android.content.Context
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Family
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.LunaList
import io.github.diaslamka.freegames.data.Relay
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Stores
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.withContext

/**
 * La recuperation ecran eteint.
 *
 * Elle tourne dans le passage de la veille de fond (WorkManager), sans
 * activite, sans fenetre par-dessus les autres applis, sans service de
 * premier plan : une page de magasin qui n'est attachee a rien, pilotee par
 * le meme moteur que l'ecran. Tout ce qu'Android autorise a une tache de
 * fond ordinaire, et rien de plus.
 *
 * Les garde-fous sont ceux de l'ecran, plus trois :
 *   - coupee par defaut, et jamais pour un magasin dont une page a montre la
 *     session perdue (un « inconnu » ne bloque plus : la recuperation elle-meme le tranchera) ;
 *   - un defi (captcha) n'est jamais resolu : une notification appelle
 *     l'humain, et le jeu attend quatre heures avant que le fond y revienne ;
 *   - dix minutes en tout : on n'entame plus de jeu apres trois minutes, le
 *     reste passe au tour suivant, planifie un quart d'heure plus tard.
 *
 * Luna n'a pas d'API : avant de choisir ce qu'il y a a prendre, le fond lit la liste de ses offres dans la meme page
 * sans ecran (1.39.0, LunaList), au plus une fois par heure. Sans cela Luna n'avait jamais rien a prendre.
 */
object BackgroundClaim {
    /** Ce que le fond tenterait maintenant : ce qui reste, sur une session qu'on croit ouverte. */
    fun todo(s: AppState, now: Long): List<Offer> {
        if (!s.settings.claimInBackground) return emptyList()
        return Rules.pending(s, now).filter { o ->
            val a = s.accounts[o.store]?.status
            a != Accounts.LOGGED_OUT && !Relay.held(s, o, now)
        }
    }

    /** La liste Luna est-elle a lire ? Le fond doit etre actif ; le reste est dit par `LunaList.due`. */
    fun wantsLunaList(s: AppState, now: Long): Boolean = s.settings.claimInBackground && LunaList.due(s, now)

    /** Toute la famille (1.9.0) : ce que le fond tenterait pour chaque membre. */
    fun familyTodo(s: AppState, now: Long): List<Pair<String, List<Offer>>> {
        if (!s.settings.claimInBackground || !Family.supported()) return emptyList()
        return s.family.map { it.id to Family.todo(s, it, now) }.filter { it.second.isNotEmpty() }
    }

    /**
     * Rend le nombre de jeux obtenus. Ne fait rien si l'ecran recupere deja.
     * Le compte principal d'abord, puis chaque membre de la famille, dans sa
     * propre page et son propre profil -- dans le meme budget de temps.
     *
     * `startedAt` : le debut du passage de la veille, pas de cette fonction. Les dix minutes du systeme courent
     * depuis lui, et la lecture des magasins qui precede peut durer plusieurs minutes.
     */
    suspend fun run(context: Context, startedAt: Long = System.currentTimeMillis()): Int {
        Graph.init(context)
        val start = System.currentTimeMillis()
        var list = todo(Graph.store.value, start)
        val readLuna = wantsLunaList(Graph.store.value, start)
        if (list.isEmpty() && !readLuna && familyTodo(Graph.store.value, start).isEmpty()) return 0
        if (!Graph.claimLock.tryLock()) return 0
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        var session: ClaimSession? = null
        var won = 0
        val deadline = startedAt + ClaimSession.HEADLESS_START_WINDOW_MS
        try {
            if (list.isNotEmpty() || readLuna) {
                session = withContext(Dispatchers.Main) { ClaimSession(context.applicationContext, scope, headless = true) }
                if (readLuna) {
                    session.discoverLuna()
                    list = todo(Graph.store.value, System.currentTimeMillis())
                }
                if (list.isNotEmpty()) won += session.runAll(list, deadline = deadline).size
            }
            for ((id, todo) in familyTodo(Graph.store.value, System.currentTimeMillis())) {
                if (System.currentTimeMillis() > deadline) break
                withContext(NonCancellable + Dispatchers.Main) { runCatching { session?.release() } }
                session = withContext(Dispatchers.Main) { ClaimSession(context.applicationContext, scope, headless = true, member = id) }
                won += session.runAll(todo, deadline = deadline).size
            }
            return won
        } finally {
            withContext(NonCancellable + Dispatchers.Main) { runCatching { session?.release() } }
            scope.cancel()
            Graph.claimLock.unlock()
        }
    }

    /**
     * Quand revenir pour la recuperation : l'heure du prochain essai du -- un reste du passage dans un quart d'heure, un recul a son
     * terme, Steam vingt minutes apres le precedent. Null : rien de promis (un geste attendu de toi n'a pas d'heure).
     *
     * `stuck` : une reprise vient de passer sans rien pouvoir tenter. Ce qui est du le serait encore dans un quart d'heure, et le
     * telephone se reveillerait toute la journee pour rien : quatre heures.
     */
    fun nextRetry(s: AppState, now: Long, stuck: Boolean = false, families: Boolean = Family.supported()): Long? {
        if (!s.settings.claimInBackground) return null
        val main = retries(s, now) { it != Accounts.LOGGED_OUT }
        val family = if (s.family.isEmpty() || !families) emptyList()
        else s.family.flatMap { m -> retries(Family.view(s, m), now) { it == Accounts.OK || it == Accounts.PRESENT }.filter { it.first.store in Family.STORES } }
        return (main + family).minOfOrNull { (o, at) ->
            maxOf(at, now + when {
                stuck && at <= now -> STUCK_WAIT_MS
                o.store == Stores.STEAM -> STEAM_WAIT_MS
                else -> RETRY_MIN_MS
            })
        }
    }

    /** Un essai a-t-il eu lieu depuis, pour soi ou pour un proche ? */
    fun triedSince(s: AppState, since: Long): Boolean =
        s.attempts.values.any { it.lastAt >= since } || s.family.any { m -> m.attempts.values.any { it.lastAt >= since } }

    private fun retries(s: AppState, now: Long, usable: (String?) -> Boolean): List<Pair<Offer, Long>> =
        Rules.pending(s, now, anyDelay = true).mapNotNull { o ->
            if (!usable(s.accounts[o.store]?.status)) return@mapNotNull null
            val a = s.attempts[o.key]
            if (a != null && a.nextAt == null) return@mapNotNull null
            var at = maxOf(now, a?.nextAt ?: now, s.relay?.locks?.get(Relay.lockKey(o.store, o.normalisedTitle)) ?: now)
            if (o.store == Stores.STEAM) at = maxOf(at, steamFreeAt(s, at))
            if (o.end != null && o.end <= at) null else o to at
        }

    /** Le rythme de Steam ([Rules.steamGate]) : vingt minutes apres le dernier essai, six par jour au plus. */
    private fun steamFreeAt(s: AppState, at: Long): Long {
        val recent = s.attempts.filter { s.offers[it.key]?.store == Stores.STEAM && !it.value.untouched }.values.map { it.lastAt }
            .filter { at - it < DAY_MS }.sortedDescending()
        val spaced = recent.firstOrNull()?.let { it + STEAM_WAIT_MS } ?: at
        return if (recent.size >= 6) maxOf(spaced, recent[5] + DAY_MS) else spaced
    }

    private const val DAY_MS = 24 * 3_600_000L
    private const val RETRY_MIN_MS = 15 * 60_000L
    private const val STEAM_WAIT_MS = 20 * 60_000L
    private const val STUCK_WAIT_MS = 4 * 3_600_000L
}
