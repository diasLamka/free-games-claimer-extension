package io.github.diaslamka.freegames.data

import android.content.Context
import android.os.Build
import android.os.PowerManager
import io.github.diaslamka.freegames.BuildConfig
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.notify.Notifier
import io.github.diaslamka.freegames.notify.Watchdog

/**
 * Le diagnostic partageable (1.27.0) : ce qu'il faut pour comprendre une veille qui ne tourne pas, SANS rien de personnel.
 * Il part par le menu « Partager » d'Android : jamais de cookies ni de memoire du moteur, d'identifiant ou de nom de compte, de
 * nom de proche, de souhaits, de titres de la bibliotheque, de secret ou d'adresse du relais -- des comptes, rien d'autre.
 */
object Diagnostic {
    data class Env(
        val appVersion: String,
        val versionCode: Int,
        val engineVersion: String,
        val androidRelease: String,
        val sdk: Int,
        val device: String,
        val notificationsAllowed: Boolean,
        val ignoringBatteryOptimizations: Boolean?,
        val updateSilence: String?,
        val stateOrigin: StateStore.Origin = StateStore.Origin.FILE,
        val restrictions: Restrictions.Snapshot? = null,
        val perf: Perf? = null,
        /** Ce que le planificateur d'Android dit de la veille de fond (1.49.3). */
        val work: WorkStatus? = null,
        /** L'economiseur de batterie est-il allume au moment du partage ? */
        val powerSave: Boolean? = null,
    )

    /**
     * La veille de fond vue du planificateur (1.49.3) : l'etat (ENQUEUED = en attente de son heure ou de ses contraintes), la prochaine
     * heure prevue, les contraintes posees, et la raison du dernier arret (un entier d'Android 12+, voir `stopReasonName`).
     */
    data class WorkStatus(
        val state: String,
        val nextAt: Long? = null,
        val attempts: Int = 0,
        val stopReason: Int = STOP_NOT_STOPPED,
        val network: String = "CONNECTED",
        val charging: Boolean = false,
        val batteryNotLow: Boolean = false,
        /** Android 14 : pourquoi le systeme n'a pas encore lance le travail (JobScheduler.getPendingJobReason). */
        val pendingReason: Int? = null,
    )

    const val STOP_NOT_STOPPED = -256

    /** Les raisons d'arret de WorkManager (`WorkInfo.STOP_REASON_*`, Android 12+) : un nom lisible, pas un numero. */
    fun stopReasonName(code: Int): String = when (code) {
        STOP_NOT_STOPPED -> "not stopped"
        -512 -> "unknown"
        1 -> "cancelled by the app"
        2 -> "preempted"
        3 -> "timeout"
        4 -> "device state"
        5 -> "constraint: battery not low"
        6 -> "constraint: charging"
        7 -> "constraint: connectivity"
        8 -> "constraint: device idle"
        9 -> "constraint: storage not low"
        10 -> "quota"
        11 -> "background restriction"
        12 -> "app standby"
        13 -> "user"
        14 -> "system processing"
        15 -> "launch time estimate changed"
        else -> "code $code"
    }

    /** Les raisons d'attente de JobScheduler (Android 14+), en noms. */
    fun pendingReasonName(code: Int): String = when (code) {
        -1 -> "executing"
        -2 -> "unknown job"
        0 -> "undefined"
        1 -> "app"
        2 -> "app standby"
        3 -> "background restriction"
        4 -> "constraint: battery not low"
        5 -> "constraint: charging"
        6 -> "constraint: connectivity"
        7 -> "constraint: content trigger"
        8 -> "constraint: device idle"
        9 -> "constraint: minimum latency"
        10 -> "constraint: prefetch"
        11 -> "constraint: storage not low"
        12 -> "device state"
        13 -> "scheduler optimisation"
        14 -> "quota"
        15 -> "user"
        16 -> "constraint: deadline"
        else -> "code $code"
    }

    private const val MAX_EXIT_DESCRIPTION = 60
    private val PACKAGE = Regex("\\b[a-zA-Z][\\w]*(\\.[\\w]+){2,}\\b")

    /** La description d'un arret vient du systeme : courte, sur une ligne, et sans nom de paquet (il peut nommer une autre appli). */
    private fun exitDescription(value: String?): String? =
        value?.replace(Regex("\\s+"), " ")?.replace(PACKAGE, "[app]")?.trim()?.take(MAX_EXIT_DESCRIPTION)?.takeIf { it.isNotEmpty() }

    /**
     * Ce que l'appli coute, mesure sur ce telephone (1.49.0) : des durees et des tailles, jamais un contenu. C'est ce qui dit si le
     * fichier d'etat ou le demarrage meritent d'etre travailles, au lieu de le supposer.
     */
    data class Perf(
        val store: StateStore.Stats,
        val appInitMs: Long? = null,
        val firstFrameMs: Long? = null,
        val processAgeMs: Long? = null,
    )

    /** `work` : lu hors du fil principal par l'appelant (`Scheduler.status`), pas ici -- c'est une lecture de base de donnees. */
    fun env(context: Context, work: WorkStatus? = null): Env = Env(
        appVersion = BuildConfig.VERSION_NAME, versionCode = BuildConfig.VERSION_CODE, engineVersion = BuildConfig.ENGINE_VERSION,
        androidRelease = Build.VERSION.RELEASE, sdk = Build.VERSION.SDK_INT, device = Build.MANUFACTURER + " " + Build.MODEL,
        notificationsAllowed = Notifier.allowed(context),
        ignoringBatteryOptimizations = runCatching { context.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(context.packageName) }.getOrNull(),
        updateSilence = runCatching { Install.silence(context).name }.getOrNull(),
        stateOrigin = Graph.store.origin,
        restrictions = Restrictions.read(context),
        perf = Perf(Graph.store.stats, Startup.appInitMs, Startup.firstFrameMs, Startup.processAgeMs),
        work = work,
        powerSave = runCatching { context.getSystemService(PowerManager::class.java)?.isPowerSaveMode }.getOrNull(),
    )

    private fun iso(t: Long): String = java.time.Instant.ofEpochMilli(t).truncatedTo(java.time.temporal.ChronoUnit.SECONDS).toString()

    /** « 12 min », « 3 h », « 2 j » : depuis combien de temps, sans dependre de la langue. */
    private fun age(then: Long, now: Long): String {
        val min = ((now - then) / 60_000).coerceAtLeast(0)
        return when {
            min < 60 -> "$min min"
            min < 48 * 60 -> "${min / 60} h"
            else -> "${min / (24 * 60)} j"
        }
    }

    private fun yes(b: Boolean) = if (b) "yes" else "no"

    private fun kb(bytes: Long): String = String.format(java.util.Locale.ROOT, "%.1f KB", bytes / 1024.0)

    fun build(s: AppState, env: Env, now: Long): String = buildString {
        fun line(text: String = "") = append(text).append('\n')
        line("Free Games Claimer - diagnostic")
        line("generated: ${iso(now)}")
        line()
        line("== app")
        line("version: ${env.appVersion} (${env.versionCode}), engine ${env.engineVersion}")
        line("android: Android ${env.androidRelease} (API ${env.sdk}), ${env.device}")
        line("notifications: ${if (env.notificationsAllowed) "on" else "off"}")
        line("battery optimisation: " + when (env.ignoringBatteryOptimizations) { true -> "exempt"; false -> "restricted"; null -> "unknown" })
        env.powerSave?.let { line("battery saver: ${if (it) "on" else "off"}") }
        env.updateSilence?.let { line("update install: $it") }
        env.restrictions?.let { r ->
            line("standby bucket: ${Restrictions.bucketName(r.bucket)}" + (r.bucket?.let { " ($it)" } ?: ""))
            line("background restricted: " + when (r.backgroundRestricted) { true -> "yes"; false -> "no"; null -> "unknown" })
            r.exits.maxByOrNull { it.at }?.let { e ->
                line("last process stop: ${iso(e.at)} ${Restrictions.reasonName(e.reason)}" + (exitDescription(e.description)?.let { " - $it" } ?: ""))
            }
            val week = r.exits.filter { now - it.at <= Restrictions.WEEK_MS }
            line("process exits (last 7 d, ${week.size}):")
            if (week.isEmpty()) line("- none")
            for (e in week.take(10)) line("- ${iso(e.at)} ${Restrictions.reasonName(e.reason)} importance ${e.importance}")
        }
        when (env.stateOrigin) {
            StateStore.Origin.COPY -> line("state file: unreadable, restored from the previous copy")
            StateStore.Origin.RESET -> line("state file: unreadable, started empty (the old file is kept as etat.json.illisible)")
            else -> {}
        }
        line()
        val c = s.settings
        line("== settings")
        line("country ${c.country}, check every ${c.checkHours} h")
        // Ce qui fait attendre la veille de fond (1.49.3) : « Wi-Fi seulement » et « en charge seulement » la retiennent jusqu'a la prochaine charge sur Wi-Fi.
        line("background constraints: wifi only ${yes(c.wifiOnly)}, charging only ${yes(c.chargingOnly)}, charging preferred ${yes(c.chargingPreferred)}")
        line("watch relaunches (24h): ${s.relaunches.count { now - it < 24 * 3_600_000L }}")
        line("claim on open: ${yes(c.claimOnOpen)}")
        line("claim in background: ${yes(c.claimInBackground)}")
        line("claim epic ${yes(c.claimEpic)}, gog ${yes(c.claimGog)}, amazon ${yes(c.claimAmazon)}, steam ${yes(c.claimSteam)}")
        line("notify new ${yes(c.notifyNew)}, ending ${yes(c.notifyEnding)}, last chance ${yes(c.lastChance)}, digest hour ${c.digestHour}")
        line("watchdog: ${yes(c.watchdog)}, auto update: ${yes(c.autoUpdate)}")
        line()
        line("== watch")
        val silent = Watchdog.silentFor(s, now)
        line("last check: " + (s.lastCheck?.let { "${iso(it)} (${age(it, now)} ago)" } ?: "never"))
        line("silent: " + (silent?.let { "yes, ${Watchdog.hoursText(it)} (threshold ${Watchdog.hoursText(Watchdog.thresholdMs(c.checkHours))})" } ?: "no"))
        PassLog.cost(s.watchLog, now).takeIf { it.passes > 0 }?.let { c ->
            line("work last 24 h: " + (if (c.atLeast) "at least " else "") + "${c.passes} passes, ${PassLog.duration(c.ms)}")
        }
        // Les passages de fond par jour (1.49.3) : le journal ci-dessous est plein des ouvertures de l'appli, ceci ne compte que le travail planifie.
        val expected = (24 / c.checkHours.coerceIn(1, 24)).coerceAtLeast(1)
        val days = PassLog.perDay(s.passDays, now)
        if (days.isEmpty()) line("background passes per day: not counted yet")
        else {
            line("background passes per day (about $expected expected, counted since ${s.passDays.since}, today first):")
            line(days.joinToString(", ") { (d, n) -> "${d.substring(5)} $n" })
        }
        env.work?.let { w ->
            // « in 0 min » pour une heure deja passee cachait l'essentiel : un passage en retard attend ses contraintes (reseau, charge...).
            line("scheduler: ${w.state}" + (w.nextAt?.let { ", next run ${iso(it)} (" + (if (it > now) "in ${age(now, it)}" else "overdue by ${age(it, now)}, waiting for its constraints") + ")" } ?: "") + ", attempts ${w.attempts}")
            line("scheduler constraints: network ${w.network}, charging ${yes(w.charging)}, battery not low ${yes(w.batteryNotLow)}")
            line("scheduler last stop: ${stopReasonName(w.stopReason)}")
            w.pendingReason?.let { line("scheduler waiting for: ${pendingReasonName(it)}") }
        } ?: line("scheduler: no work found")
        line("passes (newest first, ${s.watchLog.size}):")
        if (s.watchLog.isEmpty()) line("- none recorded")
        for (r in s.watchLog) {
            val extras = buildList {
                if (r.screenOff) add("screen off")
                r.claimed?.let { add("claimed $it") }
                if (r.steps.isNotEmpty()) add("steps " + r.steps.entries.joinToString(" ") { (k, v) -> "$k=$v" })
                if (r.errors.isNotEmpty()) add("errors: " + r.errors.joinToString(" | "))
            }
            line("- ${iso(r.at)} ${r.reason} ${r.outcome} ${r.offers} offers ${r.fresh} new ${r.ms} ms" + extras.joinToString("") { ", $it" })
        }
        line()
        line("== stores")
        for (store in Accounts.STORES) {
            val a = s.accounts[store]
            line("$store: " + if (a == null) "no reading" else "${a.status}, checked ${age(a.checkedAt, now)} ago" + (a.via?.let { ", via $it" } ?: ""))
        }
        line()
        line("== sources")
        if (s.sources.isEmpty()) line("- none read yet")
        for ((name, st) in s.sources.toSortedMap()) {
            line("$name: " + (if (st.ok) "ok (${st.count})" else "failed" + (st.error?.let { " ($it)" } ?: "")) + ", ${age(st.at, now)} ago")
        }
        line()
        line("== claim attempts")
        val failures = s.attempts.entries.filter { it.value.verdict != null && it.value.verdict !in Verdicts.ACQUIRED }
            .sortedByDescending { it.value.lastAt }.take(10)
        line("tracked: ${s.attempts.size}, failures shown: ${failures.size}")
        for ((key, a) in failures) {
            val o = s.offers[key]
            line("- ${o?.store ?: key.substringBefore(':')} ${o?.shownTitle ?: "?"}: ${a.verdict} x${a.count}, ${age(a.lastAt, now)} ago" + (a.details?.let { " - ${Codes.redact(it).take(160)}" } ?: ""))
        }
        line()
        line("== counts")
        // Un nombre, jamais le code ni le jeu.
        line("codes waiting: ${Codes.all(s).size}")
        line("offers ${s.offers.size}, library ${s.library.size}, wishlist ${s.wishlist.size}, imported wishes ${s.importedWishes.size}, family ${s.family.size}, steam owned ${s.steamOwned.size}")
        // Les jaquettes (1.49.8), en comptes seulement : combien de jeux n'ont aucune image, combien la recherche attend, combien elle a deja essaye.
        Covers.stats(s, now).let { c -> line("covers: ${c.without} games without image, ${c.queued} to search, ${s.covers.size} searched (search v${Covers.LOGIC_V})") }
        // Les regles d'ecart Steam (1.50.0), en comptes seulement : lesquelles sont posees, combien de fiches lues, combien d'offres ecartees.
        if (Facts.active(s.settings)) line("rules: min ${s.settings.minScore}%, adult ${if (s.settings.skipAdult) "skipped" else "kept"}, AI ${if (s.settings.skipAi) "skipped" else "kept"}, ${s.settings.skipTags.size} tag(s) avoided, ${s.facts.size} facts read, ${Facts.skipped(s, now).size} offer(s) skipped now")
        val r = s.relay
        line("relay: " + if (r == null) "not paired" else "paired ${age(r.pairedAt, now)} ago, sync ${r.lastSync?.let { age(it, now) + " ago" } ?: "never"}, alive ${r.lastAlive?.let { age(it, now) + " ago" } ?: "never"}, sharing ${if (r.share) "on" else "off"}")
        env.perf?.let { p ->
            line()
            line("== performance")
            val st = p.store
            line("state read: ${kb(st.loadBytes)} in ${st.loadMs} ms at start")
            line(
                "state writes since start: " + if (st.saves == 0) "none" else
                    "${st.saves} (last ${kb(st.lastBytes)} in ${st.lastMs} ms, slowest ${st.slowestMs} ms)",
            )
            line("updates held for a later write: ${st.deferred}")
            p.appInitMs?.let { line("app init: $it ms") }
            p.firstFrameMs?.let { f ->
                line("first screen: $f ms after the activity started" + (p.processAgeMs?.let { ", process ${it} ms old then" } ?: ""))
            }
        }
    }
}
