package io.github.diaslamka.freegames.work

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import io.github.diaslamka.freegames.claim.BackgroundClaim
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.PassLog
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.data.runCatchingSuspend
import java.util.concurrent.TimeUnit
import io.github.diaslamka.freegames.model.Settings

/** La veille de fond : un passage, ecran eteint ou non. */
class WatchWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    companion object {
        const val KEY_TEST = "test"
        /** Un passage leger : relais, sources, sessions, annonce, recuperation -- jamais le confort. */
        const val KEY_LIGHT = "leger"
        /** Le rattrapage de « de preference en charge ». */
        const val KEY_CATCH_UP = "rattrapage"
        private const val RECENT_MS = 15 * 60_000L
        /** Une reprise ne vient que pour recuperer : elle ne relit les magasins qu'au bout d'une heure. */
        private const val RETRY_RECENT_MS = 3_600_000L
        /** Ce travail est une reprise de recuperation : la suivante se pose a sa suite, sans l'annuler. */
        const val KEY_RETRY = "reprise"
    }

    override suspend fun doWork(): Result {
        // Un test (1.27.0) : le meme chemin que la veille, note « test » dans le journal, et son resultat dit en notification.
        val test = inputData.getBoolean(KEY_TEST, false)
        // Les dix minutes du systeme courent depuis ici : la recuperation de fond en tient compte.
        val startedAt = System.currentTimeMillis()
        return try {
            val retry = inputData.getBoolean(KEY_RETRY, false)
            val light = retry || inputData.getBoolean(KEY_LIGHT, false)
            // Le passage periodique et le rattrapage ne doublent pas un passage qui vient d'avoir lieu (une relance, souvent).
            Graph.init(applicationContext)
            val justDone = (light || Scheduler.PERIODIC_TAG in tags) && Graph.store.value.lastCheck?.let { startedAt - it in 0 until (if (retry) RETRY_RECENT_MS else RECENT_MS) } == true
            if (!justDone) Watcher.check(applicationContext, if (test) "test" else "fond")
            // Ecran eteint (reglage coupe par defaut) : ce qui reste a prendre, sur place. Le journal ne garde que les recuperations faites.
            val claimStart = System.currentTimeMillis()
            var won = 0
            try {
                won = BackgroundClaim.run(applicationContext, startedAt)
            } finally {
                // Meme coupee par le systeme, la recuperation dit le temps qu'elle a pris. Sous la seconde, elle n'a rien fait.
                val ms = System.currentTimeMillis() - claimStart
                if (won > 0 || ms >= 1_000) kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) {
                    PassLog.noteClaim(Graph.store, startedAt, won, ms)
                }
            }
            if (test) announceTest(startedAt)
            val stuck = retry && won == 0 && !BackgroundClaim.triedSince(Graph.store.value, claimStart)
            BackgroundClaim.nextRetry(Graph.store.value, System.currentTimeMillis(), stuck)?.let { Scheduler.retry(applicationContext, it, own = retry) }
            if (inputData.getBoolean(KEY_CATCH_UP, false)) Scheduler.catchUp(applicationContext, Graph.store.value, own = true)
            // Le confort apres la recuperation ; sa panne ne rejoue pas le passage.
            if (!light) runCatchingSuspend { Watcher.comfort(applicationContext) }
            // Une mise a jour de l'appli existe-t-elle ? APRES les recuperations : installer relance l'appli, et ne doit couper aucune page en route.
            if (!light) checkForUpdate()
            Result.success()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            if (test) {
                // Un test ne se rejoue pas : son echec est dit, une fois.
                runCatching { announceTest(startedAt) }
                Result.failure()
            } else if (runAttemptCount < 3) Result.retry() else Result.failure()
        } finally {
            // Ce que le passage a differe (notes, prix, jaquettes : voir StateStore.updateLater) est ecrit avant que le systeme
            // ne reprenne la main : le processus peut s'arreter des que le travail rend la sienne.
            runCatching { Graph.store.flush() }
        }
    }

    private fun announceTest(startedAt: Long) {
        val s = Graph.store.value
        s.watchLog.firstOrNull { it.reason == "test" && it.at >= startedAt }
            ?.let { io.github.diaslamka.freegames.notify.Notifier.testDone(applicationContext, it, s.settings.claimInBackground) }
    }
}

private suspend fun WatchWorker.checkForUpdate() {
    try {
        Graph.init(applicationContext)
        val settings = Graph.store.value.settings
        if (!settings.notifyUpdate && !settings.autoUpdate) return
        val net = io.github.diaslamka.freegames.data.AppUpdate.OkNet(Graph.http.client)
        val release = io.github.diaslamka.freegames.data.AppUpdate.latest(
            applicationContext, net, io.github.diaslamka.freegames.data.UpdateToken.load(applicationContext),
            io.github.diaslamka.freegames.BuildConfig.VERSION_NAME, System.currentTimeMillis(),
        ) ?: return
        // Mise a jour automatique (1.25.0) : seulement si Android a deja autorise l'appli, et apres les memes verifications.
        if (settings.autoUpdate && io.github.diaslamka.freegames.data.Install.allowed(applicationContext)) {
            io.github.diaslamka.freegames.data.UpdateRunner.install(applicationContext, release)
            return
        }
        if (settings.notifyUpdate && io.github.diaslamka.freegames.data.AppUpdate.firstTimeFor(applicationContext, release.version)) {
            io.github.diaslamka.freegames.notify.Notifier.updateAvailable(applicationContext, release.version)
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (_: Exception) {
        // Une recherche ratee ne doit jamais faire echouer la veille.
    }
}

object Scheduler {
    internal const val TEST = "test-veille"

    /** Le passage de test (1.27.0) : le meme travail que la veille, marque comme test, qui dit son resultat en notification. */
    internal fun testRequest(): androidx.work.OneTimeWorkRequest =
        OneTimeWorkRequestBuilder<WatchWorker>().setInputData(androidx.work.workDataOf(WatchWorker.KEY_TEST to true)).setConstraints(network).build()

    /** Lance un passage de test maintenant, dans le travail de fond (WorkManager) : c'est cet environnement qu'on veut voir tourner. Un second appui remplace le premier. */
    fun testNow(context: Context) {
        manager(context)?.enqueueUniqueWork(TEST, ExistingWorkPolicy.REPLACE, testRequest())
    }

    private const val BACKUP = "sauvegarde"
    private const val BACKUP_NOW = "sauvegarde-maintenant"

    /** La sauvegarde automatique (1.28.0) : une fois par jour, sans reseau, pas sur batterie faible ; coupee, plus rien a reveiller. */
    fun backup(context: Context, enabled: Boolean) {
        val m = manager(context) ?: return
        if (!enabled) {
            m.cancelUniqueWork(BACKUP)
            return
        }
        val req = PeriodicWorkRequestBuilder<BackupWorker>(24, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiresBatteryNotLow(true).build())
            .build()
        m.enqueueUniquePeriodicWork(BACKUP, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** Une sauvegarde maintenant (« Sauvegarder maintenant », et a l'activation) : un second appui remplace le premier. */
    fun backupNow(context: Context) {
        manager(context)?.enqueueUniqueWork(BACKUP_NOW, ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<BackupWorker>().build())
    }

    private const val PERIODIC = "veille"
    internal const val PERIODIC_TAG = "periodique"
    internal const val OPENING = "ouverture-epic"
    internal const val FOLLOW_UP = "suite-recuperation"
    private const val DIGEST = "resume-du-jour"

    /** Sans planificateur (environnement de test), l'appli s'ouvre quand meme : la veille manque, pas l'ecran. */
    private fun manager(context: Context): WorkManager? = try {
        WorkManager.getInstance(context)
    } catch (e: IllegalStateException) {
        android.util.Log.w("FGC", "planificateur indisponible : ${e.message}")
        null
    }

    private val network = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Les contraintes des passages de la veille (1.28.0) : un reseau sans limite de donnees et/ou le telephone en charge, selon les reglages. */
    fun constraintsFor(s: Settings): Constraints = Constraints.Builder()
        .setRequiredNetworkType(if (s.wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
        .setRequiresCharging(s.chargingOnly)
        .build()

    /**
     * Celles du passage periodique de fond (1.49.5) : les memes, et pas sur batterie faible. Android appelle « faible » le niveau
     * critique (environ 15 %) : au-dessus, rien ne change ; en dessous, hors charge, la veille attend la prochaine charge plutot que
     * d'user ce qui reste. Seul le passage periodique est concerne : les passages datés (l'ouverture d'Epic, le devoilement d'un jeu
     * mystere, le resume du jour) restent ceux d'un rendez-vous, et ne glissent pas : voir `datedConstraintsFor`.
     */
    fun periodicConstraintsFor(s: Settings): Constraints = Constraints.Builder()
        .setRequiredNetworkType(if (s.wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
        .setRequiresCharging(s.chargingOnly || s.chargingPreferred)
        .setRequiresBatteryNotLow(true)
        .build()

    /**
     * Celles des passages dates (1.49.8) : l'ouverture d'Epic, le devoilement d'un jeu mystere, le resume du jour. Un rendez-vous ne vaut
     * rien s'il attend la prochaine charge (celle de l'utilisateur est venue avec vingt-neuf heures de retard) : « Wi-Fi seulement » reste
     * respecte -- le reseau a donnees ne paie pas une fiche -- mais « en charge seulement » ne s'applique qu'au passage periodique, qui n'a pas d'heure.
     */
    fun datedConstraintsFor(s: Settings): Constraints = Constraints.Builder()
        .setRequiredNetworkType(if (s.wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
        .build()

    private fun dated(): Constraints = runCatching { datedConstraintsFor(Graph.store.value.settings) }.getOrDefault(network)

    private fun currentPeriodic(): Constraints =
        runCatching { periodicConstraintsFor(Graph.store.value.settings) }.getOrDefault(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build())

    /**
     * Le travail periodique deja pose garde ses contraintes d'origine (`KEEP`) : une mise a jour qui en ajoute une doit le remplacer UNE
     * fois, sinon elle ne vaut que pour une installation neuve. `UPDATE` garde l'heure du prochain passage. Un numero, lu dans les
     * preferences : rien a lire dans la base de WorkManager, et rien de plus a faire aux lancements suivants.
     */
    private const val CONSTRAINTS_VERSION = 2

    fun periodicNeedsUpdate(context: Context): Boolean {
        val prefs = context.getSharedPreferences("veille", Context.MODE_PRIVATE)
        return prefs.getInt("contraintes", 0) < CONSTRAINTS_VERSION
    }

    private fun periodicUpdated(context: Context) {
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).edit().putInt("contraintes", CONSTRAINTS_VERSION).apply()
    }

    /** Toutes les `hours` heures, quand les contraintes des reglages sont reunies (et la batterie pas faible). */
    fun periodic(context: Context, hours: Int, replace: Boolean = false, constraints: Constraints = currentPeriodic()) {
        val req = PeriodicWorkRequestBuilder<WatchWorker>(hours.coerceIn(1, 24).toLong(), TimeUnit.HOURS)
            .setConstraints(constraints)
            .addTag(PERIODIC_TAG)
            .build()
        val m = manager(context) ?: return
        m.enqueueUniquePeriodicWork(
            PERIODIC,
            if (replace || periodicNeedsUpdate(context)) ExistingPeriodicWorkPolicy.UPDATE else ExistingPeriodicWorkPolicy.KEEP,
            req,
        )
        periodicUpdated(context)
    }

    /**
     * Ce que le planificateur d'Android dit de la veille de fond (1.49.3) : son etat, quand il la relancera, les contraintes posees
     * dessus, et pourquoi il l'a arretee la derniere fois (contrainte non remplie, restriction de batterie, seau de veille...).
     * Une lecture de la base de WorkManager, a faire hors du fil principal, et seulement quand on partage le diagnostic : rien
     * ne tourne en fond pour la produire. Null sans planificateur (environnement de test) ou sans travail pose.
     */
    fun status(context: Context): io.github.diaslamka.freegames.data.Diagnostic.WorkStatus? {
        val info = runCatching { manager(context)?.getWorkInfosForUniqueWork(PERIODIC)?.get()?.firstOrNull() }.getOrNull() ?: return null
        val c = info.constraints
        return io.github.diaslamka.freegames.data.Diagnostic.WorkStatus(
            state = info.state.name,
            nextAt = info.nextScheduleTimeMillis.takeIf { it != Long.MAX_VALUE && it > 0 },
            attempts = info.runAttemptCount,
            stopReason = info.stopReason,
            pendingReason = pendingReason(context, info.id.toString()),
            network = c.requiredNetworkType.name,
            charging = c.requiresCharging(),
            batteryNotLow = c.requiresBatteryNotLow(),
        )
    }

    /** Pourquoi le systeme n'a pas encore lance ce travail (Android 14) : le travail de WorkManager qui porte son identifiant. */
    private fun pendingReason(context: Context, workId: String): Int? {
        if (android.os.Build.VERSION.SDK_INT < 34) return null
        return runCatching {
            val all = context.getSystemService(android.app.job.JobScheduler::class.java) ?: return null
            // WorkManager range ses travaux dans un espace a lui ; les versions d'avant, dans celui de l'appli.
            listOf(all.forNamespace("androidx.work.systemjobscheduler"), all).firstNotNullOfOrNull { js ->
                js.allPendingJobs.firstOrNull { it.extras.getString("EXTRA_WORK_SPEC_ID") == workId }?.let { js.getPendingJobReason(it.id) }
            }
        }.getOrNull()
    }

    /**
     * Celles d'un essai promis : comme un rendez-vous, sans attendre la charge ; « Wi-Fi seulement » reste, et pas sur batterie
     * au niveau critique.
     */
    fun retryConstraintsFor(s: Settings): Constraints = Constraints.Builder()
        .setRequiredNetworkType(if (s.wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
        .setRequiresBatteryNotLow(true)
        .build()

    /**
     * La reprise de la recuperation, a l'heure du prochain essai du. `own` : posee par la reprise elle-meme -- a sa suite, car
     * `REPLACE` l'annulerait en cours et `KEEP` ignorerait la demande. Un autre passage remplace l'heure posee, mais jamais
     * une reprise en train de tourner : elle reposera la sienne en finissant.
     */
    fun retry(context: Context, at: Long, own: Boolean, now: Long = System.currentTimeMillis()) {
        val m = manager(context) ?: return
        if (!own && runCatching { m.getWorkInfosForUniqueWork(FOLLOW_UP).get().any { it.state == androidx.work.WorkInfo.State.RUNNING } }.getOrDefault(false)) return
        val req = OneTimeWorkRequestBuilder<WatchWorker>()
            .setInitialDelay((at - now).coerceAtLeast(0), TimeUnit.MILLISECONDS)
            .setInputData(androidx.work.workDataOf(WatchWorker.KEY_RETRY to true))
            .setConstraints(runCatching { retryConstraintsFor(Graph.store.value.settings) }.getOrDefault(network))
            .build()
        m.enqueueUniqueWork(FOLLOW_UP, if (own) ExistingWorkPolicy.APPEND_OR_REPLACE else ExistingWorkPolicy.REPLACE, req)
    }

    internal const val CATCH_UP = "rattrapage"
    internal const val RELAUNCH = "relance"

    private fun running(m: WorkManager, name: String): Boolean =
        runCatching { m.getWorkInfosForUniqueWork(name).get().any { it.state == androidx.work.WorkInfo.State.RUNNING } }.getOrDefault(false)

    /**
     * « De preference en charge » : le passage periodique attend le chargeur ; celui-ci part 24 h apres le dernier passage avec
     * le reseau seul (« Wi-Fi seulement » reste, batterie non faible toujours). Repose apres chaque passage, retire avec le
     * reglage. `own` : pose par le rattrapage lui-meme ; `keep` : au demarrage, sans deplacer celui qui attend.
     */
    fun catchUp(context: Context, s: io.github.diaslamka.freegames.model.AppState, now: Long = System.currentTimeMillis(), own: Boolean = false, keep: Boolean = false) {
        val last = s.lastCheck
        val wanted = s.settings.chargingPreferred && !s.settings.chargingOnly && last != null
        // Au demarrage, rien ne se lit dans la base de WorkManager (l'ecran attend) : `KEEP` suffit, et sans ce reglage rien n'est pose.
        if (keep && !wanted) return
        val m = manager(context) ?: return
        if (!own && !keep && running(m, CATCH_UP)) return
        if (!wanted) {
            if (!own) m.cancelUniqueWork(CATCH_UP)
            return
        }
        val req = OneTimeWorkRequestBuilder<WatchWorker>()
            .setInitialDelay((last!! + 24L * 3_600_000 - now).coerceAtLeast(0), TimeUnit.MILLISECONDS)
            .setInputData(androidx.work.workDataOf(WatchWorker.KEY_LIGHT to true, WatchWorker.KEY_CATCH_UP to true))
            .setConstraints(retryConstraintsFor(s.settings))
            .build()
        val policy = when {
            own -> ExistingWorkPolicy.APPEND_OR_REPLACE
            keep -> ExistingWorkPolicy.KEEP
            else -> ExistingWorkPolicy.REPLACE
        }
        m.enqueueUniqueWork(CATCH_UP, policy, req)
    }

    /**
     * La sentinelle relance un passage leger ; il remplace le rattrapage en attente. Android 12 et plus : un travail accelere,
     * que ni le Doze ni l'economiseur ne retiennent -- il n'accepte que la contrainte de reseau, la batterie faible est donc
     * lue avant. Avant Android 12, il demanderait un service de premier plan : travail ordinaire.
     */
    fun relaunch(context: Context) {
        val m = manager(context) ?: return
        if (!running(m, CATCH_UP)) m.cancelUniqueWork(CATCH_UP)
        val st = runCatching { Graph.store.value.settings }.getOrDefault(Settings())
        val req = OneTimeWorkRequestBuilder<WatchWorker>().setInputData(androidx.work.workDataOf(WatchWorker.KEY_LIGHT to true))
        val low = context.registerReceiver(null, android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED))
            ?.getBooleanExtra("battery_low", false) == true
        if (android.os.Build.VERSION.SDK_INT >= 31 && !low) {
            req.setExpedited(androidx.work.OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST).setConstraints(datedConstraintsFor(st))
        } else {
            req.setConstraints(retryConstraintsFor(st))
        }
        m.enqueueUniqueWork(RELAUNCH, ExistingWorkPolicy.REPLACE, req.build())
    }

    /**
     * Le resume du jour (1.13.0) : un passage de veille a l'heure choisie.
     * `KEEP` depuis la veille elle-meme -- `REPLACE` annulerait le travail en
     * cours, donc le passage qui vient justement d'envoyer le resume --, et
     * `REPLACE` quand c'est l'utilisateur qui change l'heure.
     */
    fun digestAt(context: Context, whenMs: Long, replace: Boolean = false, constraints: Constraints = dated()) {
        val delay = whenMs - System.currentTimeMillis()
        if (delay <= 0 || delay > 36L * 3_600_000) return
        val req = OneTimeWorkRequestBuilder<WatchWorker>()
            .setInitialDelay(delay, TimeUnit.MILLISECONDS)
            .setConstraints(constraints)
            .build()
        manager(context)?.enqueueUniqueWork(DIGEST, if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, req)
    }

    /** Combien de temps apres le devoilement d'un jeu mystere on repasse : l'agregateur le publie cinq a sept minutes plus tard (deux releves). */
    internal val AFTER_REVEAL_MS = listOf(8 * 60_000L, 20 * 60_000L)

    /** Le nom du passage qui suit le devoilement qui commence a `start` : un par devoilement et par delai, jamais deux fois le meme. */
    internal fun followUpName(start: Long, afterMs: Long): String = "apres-ouverture-$start-${afterMs / 60_000}"

    private val MYSTERY = Regex("myst[e\\u00e8]r|misterio", RegexOption.IGNORE_CASE)

    /** Le titre d'un jeu mystere d'Epic, avant son devoilement : « Mystery Game 3 - Holiday Sale 2026 », « Jeu mystere »... */
    fun isMystery(title: String): Boolean = MYSTERY.containsMatchIn(title)

    /**
     * Les passages qui suivent le devoilement d'un jeu mystere (1.49.1). Epic ne donne le jeu que dans un flux qui ne dit ni sa valeur ni
     * qu'il est a garder ; l'agregateur le publie quelques minutes apres, avec sa valeur. Le passage de 90 secondes (`checkAt`) arrive
     * trop tot : sans ces deux-la, le jeu n'est vu qu'au passage suivant, des heures plus tard.
     *
     * Un nom par devoilement et par delai : un passage qui tourne sous un de ces noms ne bloque pas la pose des suivants (`KEEP` ignore une
     * demande tant qu'un travail du meme nom court), et poser deux fois le meme devoilement ne double rien.
     */
    fun afterOpening(context: Context, start: Long, now: Long = System.currentTimeMillis(), replace: Boolean = false, constraints: Constraints = dated()) {
        val m = manager(context) ?: return
        for (after in AFTER_REVEAL_MS) {
            val delay = start + after - now
            if (delay <= 0 || delay > 8L * 24 * 3_600_000) continue
            val req = OneTimeWorkRequestBuilder<WatchWorker>()
                .setInitialDelay(delay, TimeUnit.MILLISECONDS)
                .setConstraints(constraints)
                .build()
            m.enqueueUniqueWork(followUpName(start, after), if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, req)
        }
    }

    /**
     * Les passages dates deja poses gardent leurs contraintes d'origine (`KEEP`) : une mise a jour qui en retire une ne vaut, sans cela, que
     * pour ceux d'apres. Remplace UNE fois ceux qui attendent encore leur heure (1.49.8) : l'ouverture d'Epic et les devoilements a venir.
     * Un passage deja en cours n'est jamais touche -- son heure est passee, et `checkAt` comme `afterOpening` ne posent rien dans le passe --,
     * et le resume du jour, lui, se repose avec les bonnes contraintes des qu'il a tourne. Un numero dans les preferences : rien de plus ensuite.
     */
    private const val DATED_VERSION = 1

    fun datedNeedsRefresh(context: Context): Boolean =
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).getInt("datees", 0) < DATED_VERSION

    fun refreshDated(context: Context, upcoming: List<io.github.diaslamka.freegames.model.Upcoming>, now: Long = System.currentTimeMillis()) {
        if (!datedNeedsRefresh(context)) return
        upcoming.firstOrNull()?.let { checkAt(context, it.start + 90_000, replace = true) }
        Watcher.mysteryReveals(upcoming, now).forEach { afterOpening(context, it, now, replace = true) }
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).edit().putInt("datees", DATED_VERSION).apply()
    }

    /** Resume coupe : plus rien a reveiller. */
    fun cancelDigest(context: Context) {
        manager(context)?.cancelUniqueWork(DIGEST)
    }

    /**
     * Epic annonce l'heure de sa prochaine ouverture : on la lit, au lieu de
     * sonder a l'aveugle -- comme l'ordonnanceur de l'extension.
     * `KEEP` depuis la veille elle-meme -- quand c'est l'ouverture qui l'a reveillee, le passage en cours
     * tourne sous CE nom, et `REPLACE` l'annulerait, donc la recuperation de fond qui doit le suivre --,
     * `REPLACE` quand la demande vient de l'ecran, ou une date qui a change est reprise tout de suite.
     * Si l'ouverture suivante n'a pas pu etre posee, le prochain passage de la veille la posera.
     */
    fun checkAt(context: Context, whenMs: Long, replace: Boolean = false, constraints: Constraints = dated()) {
        val delay = whenMs - System.currentTimeMillis()
        if (delay <= 0 || delay > 8L * 24 * 3_600_000) return
        val req = OneTimeWorkRequestBuilder<WatchWorker>()
            .setInitialDelay(delay, TimeUnit.MILLISECONDS)
            .setConstraints(constraints)
            .build()
        manager(context)?.enqueueUniqueWork(OPENING, if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, req)
    }
}
