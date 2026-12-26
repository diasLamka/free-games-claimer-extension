package io.github.diaslamka.freegames.notify

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.PowerManager
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.Restrictions
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.work.Scheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * La sentinelle de la veille (1.27.0). Si Android bride l'appli en arriere-plan, plus aucun passage n'a lieu -- et plus rien
 * ne le dit, puisque c'est la veille qui devait prevenir. Une alarme que chaque passage repousse (Watcher, a la fin de chaque
 * passage) et qui ne sonne donc que si la veille ne tourne plus : un interrupteur d'homme mort.
 *
 * Elle sonne deux fois et demie l'intervalle apres le dernier passage (trois heures au moins ; 24 h avec la charge), relance un
 * passage leger deux fois par jour au plus, et ne previent -- une fois par jour au plus -- que si cela n'a rien donne, ou si
 * « en charge seulement » interdit de lancer. Une alarme inexacte qui traverse le Doze
 * (comme « derniere chance ») : pas d'autorisation de plus.
 */
object Watchdog {
    const val FACTOR = 2.5
    const val MIN_MS = 3 * 3_600_000L
    const val REMIND_MS = 24 * 3_600_000L
    const val MIN_DELAY_MS = 60_000L
    const val MAX_RELAUNCHES = 2
    const val RELAUNCH_GAP_MS = 3_600_000L
    const val MIN_SINCE_PASS_MS = 15 * 60_000L
    private const val CODE = 7301

    /** Le retard a partir duquel la veille est dite arretee. */
    fun thresholdMs(checkHours: Int): Long = maxOf(MIN_MS, (checkHours * 3_600_000L * FACTOR).toLong())

    /**
     * A partir de quand le dernier passage est en retard. « En charge seulement » attend le chargeur, souvent la nuit : pas
     * avant une journee. « De preference » promet un passage toutes les 24 h au plus.
     */
    fun lateMs(st: Settings): Long = when {
        st.chargingOnly -> maxOf(thresholdMs(st.checkHours), REMIND_MS)
        st.chargingPreferred -> REMIND_MS
        else -> thresholdMs(st.checkHours)
    }

    /**
     * Depuis combien de temps (ms) la veille ne tourne plus, ou null : elle tourne, elle n'a jamais tourne (premiere
     * ouverture : rien a surveiller), ou la sentinelle est coupee. Pure.
     */
    fun silentFor(s: AppState, now: Long): Long? {
        if (!s.settings.watchdog) return null
        val last = s.lastCheck ?: return null
        return (now - last).takeIf { it > lateMs(s.settings) }
    }

    /** Les relances des dernieres 24 h. */
    private fun recent(s: AppState, now: Long): List<Long> = s.relaunches.filter { now - it < REMIND_MS }

    /** « En charge seulement » est un choix : on previent, sans rien lancer. */
    private fun canRelaunch(s: AppState, now: Long): Boolean = !s.settings.chargingOnly && recent(s, now).size < MAX_RELAUNCHES

    /** Quand l'alarme doit sonner, jamais dans le passe ; null : coupee, ou rien a surveiller. Pure. */
    fun nextAt(s: AppState, now: Long): Long? {
        if (!s.settings.watchdog) return null
        val last = s.lastCheck ?: return null
        var due = last + lateMs(s.settings)
        // Un passage relance, ou rate, a sa chance avant qu'on revienne.
        s.relaunches.maxOrNull()?.takeIf { it > last }?.let { due = maxOf(due, it + RELAUNCH_GAP_MS) }
        s.watchLog.firstOrNull()?.at?.takeIf { it > last }?.let { due = maxOf(due, it + MIN_SINCE_PASS_MS) }
        val base = maxOf(due, now + MIN_DELAY_MS)
        val warned = s.watchdogAt ?: return base
        // Deja prevenu pour CE silence (apres le dernier passage) : pas avant le lendemain.
        if (warned > last) return maxOf(base, warned + REMIND_MS)
        if (canRelaunch(s, base)) return base
        // Plus de relance et deja une notification aujourd'hui : a la premiere des deux qui redevient possible.
        val free = if (s.settings.chargingOnly) null else recent(s, base).sorted().let { it.getOrNull(it.size - MAX_RELAUNCHES)?.plus(REMIND_MS) }
        return maxOf(base, minOf(warned + REMIND_MS, free ?: Long.MAX_VALUE))
    }

    enum class Action { NONE, RELAUNCH, WARN }

    /**
     * Ce que l'alarme fait d'un retard : relancer un passage (deux fois par jour au plus, jamais a moins de quinze minutes
     * d'un passage), sinon prevenir (une notification par jour au plus). Pure.
     */
    fun decide(s: AppState, now: Long): Action {
        if (silentFor(s, now) == null) return Action.NONE
        val tried = s.relaunches.maxOrNull()?.takeIf { it > (s.lastCheck ?: 0) }
        if (tried != null && now - tried < RELAUNCH_GAP_MS) return Action.NONE
        if (canRelaunch(s, now)) {
            val pass = s.watchLog.firstOrNull()?.at
            return if (pass != null && now - pass < MIN_SINCE_PASS_MS) Action.NONE else Action.RELAUNCH
        }
        return if (s.watchdogAt != null && now - s.watchdogAt < REMIND_MS) Action.NONE else Action.WARN
    }

    data class Phone(val charging: Boolean, val unmetered: Boolean, val powerSave: Boolean, val exempt: Boolean, val restricted: Boolean, val alarmSet: Boolean)

    enum class Cause { RESTRICTED, CHARGING, WIFI, SAVER, NO_ALARM, UNKNOWN }

    /** Le reglage en cause, d'apres ce que le systeme declare ; rien de devine : sinon « inconnue ». Pure. */
    fun cause(st: Settings, p: Phone): Cause = when {
        p.restricted -> Cause.RESTRICTED
        st.chargingOnly && !p.charging -> Cause.CHARGING
        st.wifiOnly && !p.unmetered -> Cause.WIFI
        p.powerSave && !p.exempt -> Cause.SAVER
        !p.alarmSet -> Cause.NO_ALARM
        else -> Cause.UNKNOWN
    }

    /** L'etat du telephone, lu sans permission de plus. Ne leve jamais : ce qui ne se lit pas n'accuse personne. */
    fun read(context: Context): Phone {
        val power = context.getSystemService(PowerManager::class.java)
        val net = context.getSystemService(ConnectivityManager::class.java)
        // Apres un redemarrage, l'alarme et son PendingIntent ont disparu tant que rien ne les a reposes.
        val set = runCatching {
            PendingIntent.getBroadcast(context, CODE, Intent(context, WatchdogReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE) != null
        }.getOrDefault(true)
        return Phone(
            charging = runCatching { context.getSystemService(BatteryManager::class.java)?.isCharging }.getOrNull() ?: true,
            unmetered = runCatching { net?.getNetworkCapabilities(net.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) }.getOrNull() ?: false,
            powerSave = runCatching { power?.isPowerSaveMode }.getOrNull() ?: false,
            exempt = runCatching { power?.isIgnoringBatteryOptimizations(context.packageName) }.getOrNull() ?: false,
            restricted = Restrictions.read(context).backgroundRestricted == true,
            alarmSet = set,
        )
    }

    /** « 8 h », « 45 min » : de quoi dire depuis quand. */
    fun hoursText(ms: Long): String = if (ms >= 3_600_000L) "${ms / 3_600_000L} h" else "${ms / 60_000L} min"

    private fun pending(context: Context): PendingIntent =
        PendingIntent.getBroadcast(
            context, CODE, Intent(context, WatchdogReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    /** Repousse l'alarme (chaque passage), ou la retire (sentinelle coupee, rien a surveiller). */
    fun arm(context: Context, s: AppState, now: Long) {
        val am = context.getSystemService(AlarmManager::class.java) ?: return
        val at = nextAt(s, now)
        if (at == null) {
            am.cancel(pending(context))
            return
        }
        runCatching { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(context)) }
    }

    /** L'alarme a sonne : la veille est en retard ? On la relance, ou on previent ; puis on repose l'alarme. */
    suspend fun fire(context: Context, now: Long) {
        val s = Graph.store.value
        when (decide(s, now)) {
            Action.RELAUNCH -> {
                Graph.store.update { it.copy(relaunches = recent(it, now) + now) }
                Scheduler.relaunch(context)
            }
            Action.WARN -> {
                Notifier.watchdog(context, silentFor(s, now) ?: 0, cause(s.settings, read(context)))
                Graph.store.update { it.copy(watchdogAt = now) }
            }
            Action.NONE -> Unit
        }
        arm(context, Graph.store.value, now)
    }
}

/** L'alarme de la sentinelle, posee par l'appli elle-meme : jamais appelee du dehors. */
class WatchdogReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val done = goAsync()
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            try {
                val app = context.applicationContext
                Graph.init(app)
                Watchdog.fire(app, System.currentTimeMillis())
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                // Une sentinelle qui plante ne doit pas faire planter l'appli : la prochaine passe la reposera.
            } finally {
                done.finish()
            }
        }
    }
}
