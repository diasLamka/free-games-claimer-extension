package io.github.diaslamka.freegames

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.Configuration
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.Worker
import androidx.work.testing.WorkManagerTestInitHelper
import io.github.diaslamka.freegames.work.Scheduler
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Un passage de veille qui tourne sous le nom unique de l'ouverture d'Epic ne doit pas etre annule par le
 * planificateur : en fin de passage, la veille programme l'ouverture suivante, et `REPLACE` annule le travail
 * en cours du meme nom, donc le passage lui-meme -- avant la recuperation de fond qui devait le suivre.
 */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class)
class SchedulerTest {
    /** Un passage qui dure : il attend qu'on le libere. */
    class LongPass(context: Context, params: WorkerParameters) : Worker(context, params) {
        override fun doWork(): Result {
            started.countDown()
            return if (release.await(15, TimeUnit.SECONDS)) Result.success() else Result.failure()
        }

        companion object {
            @Volatile var started = CountDownLatch(1)
            @Volatile var release = CountDownLatch(1)
        }
    }

    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private lateinit var manager: WorkManager

    @Before
    fun init() {
        LongPass.started = CountDownLatch(1)
        LongPass.release = CountDownLatch(1)
        // De vrais fils pour les travaux : un passage qui attend ne doit pas bloquer le test.
        val config = Configuration.Builder().setExecutor(Executors.newCachedThreadPool()).build()
        WorkManagerTestInitHelper.initializeTestWorkManager(context, config)
        manager = WorkManager.getInstance(context)
    }

    @After
    fun end() {
        LongPass.release.countDown()
    }

    // null : le travail n'existe plus (REPLACE annule le travail du meme nom, et le supprime).
    private fun state(id: java.util.UUID): WorkInfo.State? = manager.getWorkInfoById(id).get()?.state

    private fun awaitState(id: java.util.UUID, wanted: WorkInfo.State) {
        val end = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        while (state(id) != wanted && System.nanoTime() < end) Thread.sleep(20)
        assertEquals(wanted, state(id))
    }

    @Test
    fun schedulingTheNextOpeningDoesNotCancelThePassThatTheOpeningStarted() {
        val pass = OneTimeWorkRequestBuilder<LongPass>().build()
        manager.enqueueUniqueWork(Scheduler.OPENING, ExistingWorkPolicy.REPLACE, pass).result.get()
        assertTrue(LongPass.started.await(10, TimeUnit.SECONDS))
        assertEquals(WorkInfo.State.RUNNING, state(pass.id))

        // C'est ce que fait Watcher a la fin du passage : l'ouverture suivante, dans trois jours.
        Scheduler.checkAt(context, System.currentTimeMillis() + 3 * 24 * 3_600_000L)

        assertEquals(WorkInfo.State.RUNNING, state(pass.id))
        LongPass.release.countDown()
        awaitState(pass.id, WorkInfo.State.SUCCEEDED)
    }

    @Test
    fun theTestRunsAsOneUniqueNetworkPassMarkedAsATest() {
        Scheduler.testNow(context)
        Scheduler.testNow(context)
        // Le second appui remplace le premier : un seul test en attente.
        val waiting = manager.getWorkInfosForUniqueWork(Scheduler.TEST).get()
        assertEquals(1, waiting.size)
        assertEquals(WorkInfo.State.ENQUEUED, waiting[0].state)
        // Marque comme test : le travail le saura, et le dira en notification.
        assertTrue(Scheduler.testRequest().workSpec.input.getBoolean(io.github.diaslamka.freegames.work.WatchWorker.KEY_TEST, false))
    }

    @Test
    fun theWatchWaitsForAnUnmeteredNetworkAndForChargingWhenAsked() {
        val plain = Scheduler.constraintsFor(io.github.diaslamka.freegames.model.Settings())
        assertEquals(androidx.work.NetworkType.CONNECTED, plain.requiredNetworkType)
        assertTrue(!plain.requiresCharging())
        assertEquals(androidx.work.NetworkType.UNMETERED, Scheduler.constraintsFor(io.github.diaslamka.freegames.model.Settings(wifiOnly = true)).requiredNetworkType)
        assertTrue(Scheduler.constraintsFor(io.github.diaslamka.freegames.model.Settings(chargingOnly = true)).requiresCharging())
    }

    @Test
    fun theEnqueuedPeriodicWatchCarriesTheConstraintsOfTheSettings() {
        Scheduler.periodic(context, 3, replace = true, constraints = Scheduler.constraintsFor(io.github.diaslamka.freegames.model.Settings(wifiOnly = true, chargingOnly = true)))
        val info = manager.getWorkInfosForUniqueWork("veille").get().single()
        assertEquals(androidx.work.NetworkType.UNMETERED, info.constraints.requiredNetworkType)
        assertTrue(info.constraints.requiresCharging())
    }

    @Test
    fun thePeriodicWatchPausesOnALowBatteryButTheDatedPassesDoNot() {
        val settings = io.github.diaslamka.freegames.model.Settings()
        assertTrue(Scheduler.periodicConstraintsFor(settings).requiresBatteryNotLow())
        // Les passages dates (ouverture d'Epic, devoilement d'un jeu mystere, resume) sont des rendez-vous : ils ne glissent pas.
        assertFalse(Scheduler.constraintsFor(settings).requiresBatteryNotLow())
        // Le reste des contraintes suit toujours les reglages.
        val strict = Scheduler.periodicConstraintsFor(io.github.diaslamka.freegames.model.Settings(wifiOnly = true, chargingOnly = true))
        assertEquals(androidx.work.NetworkType.UNMETERED, strict.requiredNetworkType)
        assertTrue(strict.requiresCharging())
        assertTrue(strict.requiresBatteryNotLow())
    }

    @Test
    fun theEnqueuedPeriodicWatchWaitsForABatteryThatIsNotLow() {
        Scheduler.periodic(context, 3, replace = true)
        val periodic = manager.getWorkInfosForUniqueWork("veille").get().single()
        assertTrue(periodic.constraints.requiresBatteryNotLow())
        Scheduler.checkAt(context, System.currentTimeMillis() + 3_600_000)
        val dated = manager.getWorkInfosForUniqueWork(Scheduler.OPENING).get().single()
        assertFalse("l'ouverture d'Epic est un rendez-vous", dated.constraints.requiresBatteryNotLow())
    }

    @Test
    fun anInstallationThatAlreadyHasTheWatchReplacesItOnceToGetTheNewConstraint() {
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).edit().clear().commit()
        // Ce que la 1.49.4 avait pose : une veille sans la contrainte de batterie.
        val old = androidx.work.PeriodicWorkRequestBuilder<io.github.diaslamka.freegames.work.WatchWorker>(3, TimeUnit.HOURS)
            .setConstraints(androidx.work.Constraints.Builder().setRequiredNetworkType(androidx.work.NetworkType.CONNECTED).build())
            .build()
        manager.enqueueUniquePeriodicWork("veille", androidx.work.ExistingPeriodicWorkPolicy.KEEP, old).result.get()
        assertFalse(manager.getWorkInfosForUniqueWork("veille").get().single().constraints.requiresBatteryNotLow())
        assertTrue(Scheduler.periodicNeedsUpdate(context))

        // Le lancement de l'appli, sans changement de reglage : la veille est remplacee, une fois.
        Scheduler.periodic(context, 3)
        assertTrue(manager.getWorkInfosForUniqueWork("veille").get().single().constraints.requiresBatteryNotLow())
        assertFalse("les lancements suivants n'y touchent plus", Scheduler.periodicNeedsUpdate(context))
    }

    @Test
    fun theDatedPassesIgnoreChargingButKeepWifiOnly() {
        // Le telephone du 2026-12-18 : « en charge seulement » avait laisse le passage periodique 29 heures en retard ; un rendez-vous
        // (ouverture d'Epic, devoilement d'un jeu mystere, resume) ne doit pas attendre de la meme facon.
        val strict = io.github.diaslamka.freegames.model.Settings(wifiOnly = true, chargingOnly = true)
        val dated = Scheduler.datedConstraintsFor(strict)
        assertFalse(dated.requiresCharging())
        assertFalse(dated.requiresBatteryNotLow())
        assertEquals(androidx.work.NetworkType.UNMETERED, dated.requiredNetworkType)
        assertEquals(androidx.work.NetworkType.CONNECTED, Scheduler.datedConstraintsFor(io.github.diaslamka.freegames.model.Settings(chargingOnly = true)).requiredNetworkType)
        // Le passage periodique, lui, garde la charge.
        assertTrue(Scheduler.periodicConstraintsFor(strict).requiresCharging())
        assertTrue(Scheduler.constraintsFor(strict).requiresCharging())
    }

    @Test
    fun everyDatedPassIsPostedWithoutTheChargingConstraint() {
        // Poses avec les contraintes des reglages (ici Wi-Fi + charge), l'ouverture, les suites d'un devoilement et le resume n'attendent pas la charge.
        val strict = Scheduler.datedConstraintsFor(io.github.diaslamka.freegames.model.Settings(wifiOnly = true, chargingOnly = true))
        val soon = System.currentTimeMillis() + 3 * 3_600_000L
        Scheduler.checkAt(context, soon, constraints = strict)
        Scheduler.afterOpening(context, soon, constraints = strict)
        Scheduler.digestAt(context, soon, constraints = strict)
        val names = listOf(Scheduler.OPENING, "resume-du-jour") + Scheduler.AFTER_REVEAL_MS.map { Scheduler.followUpName(soon, it) }
        for (n in names) {
            val info = waitingNamed(n).single()
            assertFalse(n, info.constraints.requiresCharging())
            assertEquals(n, androidx.work.NetworkType.UNMETERED, info.constraints.requiredNetworkType)
        }
    }

    @Test
    fun anInstallationThatWaitsForChargingReplacesItsDatedPassesOnce() {
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).edit().clear().commit()
        val start = System.currentTimeMillis() + 3 * 3_600_000L
        val upcoming = listOf(io.github.diaslamka.freegames.model.Upcoming(title = "Mystery Game 3 - Holiday Sale 2026", start = start))
        // Ce que la 1.49.7 avait pose : l'ouverture et les deux suites, avec la charge exigee.
        val charging = Scheduler.constraintsFor(io.github.diaslamka.freegames.model.Settings(chargingOnly = true))
        Scheduler.checkAt(context, start + 90_000, constraints = charging)
        Scheduler.afterOpening(context, start, constraints = charging)
        val before = (listOf(opening().single()) + followUps(start).map { it.single() })
        assertTrue(before.all { it.constraints.requiresCharging() })
        assertTrue(Scheduler.datedNeedsRefresh(context))

        Scheduler.refreshDated(context, upcoming)
        val after = (listOf(opening().single()) + followUps(start).map { it.single() })
        assertEquals(3, after.size)
        assertTrue(after.none { it.constraints.requiresCharging() })
        assertTrue("remplaces, pas doubles", after.map { it.id }.intersect(before.map { it.id }.toSet()).isEmpty())
        assertFalse(Scheduler.datedNeedsRefresh(context))

        // Les lancements suivants n'y touchent plus.
        Scheduler.refreshDated(context, upcoming)
        assertEquals(after.map { it.id }, (listOf(opening().single()) + followUps(start).map { it.single() }).map { it.id })
    }

    @Test
    fun aDatedPassThatIsRunningIsNeverCancelledByTheReplacement() {
        context.getSharedPreferences("veille", Context.MODE_PRIVATE).edit().clear().commit()
        val pass = OneTimeWorkRequestBuilder<LongPass>().build()
        manager.enqueueUniqueWork(Scheduler.OPENING, ExistingWorkPolicy.REPLACE, pass).result.get()
        assertTrue(LongPass.started.await(10, TimeUnit.SECONDS))
        // L'heure de l'ouverture est passee : rien n'est repose sous son nom, le passage en cours continue.
        val upcoming = listOf(io.github.diaslamka.freegames.model.Upcoming(title = "Hades", start = System.currentTimeMillis() - 10 * 60_000L))
        Scheduler.refreshDated(context, upcoming)
        assertEquals(WorkInfo.State.RUNNING, state(pass.id))
        LongPass.release.countDown()
        awaitState(pass.id, WorkInfo.State.SUCCEEDED)
    }

    @Test
    fun aTestRunIgnoresTheConstraintsOfTheSettings() {
        // Un test lance a la main doit partir maintenant : seul le reseau compte.
        val c = Scheduler.testRequest().workSpec.constraints
        assertEquals(androidx.work.NetworkType.CONNECTED, c.requiredNetworkType)
        assertTrue(!c.requiresCharging())
    }

    private fun opening() = manager.getWorkInfosForUniqueWork(Scheduler.OPENING).get()

    @Test
    fun theNextOpeningIsScheduledWhenNothingIsWaiting() {
        Scheduler.checkAt(context, System.currentTimeMillis() + 3 * 24 * 3_600_000L)
        val waiting = opening()
        assertEquals(1, waiting.size)
        assertEquals(WorkInfo.State.ENQUEUED, waiting[0].state)
    }

    @Test
    fun aWaitingOpeningIsKeptByTheWatchButReplacedWhenTheScreenAsks() {
        Scheduler.checkAt(context, System.currentTimeMillis() + 3 * 24 * 3_600_000L)
        val first = opening().single().id

        // La veille repasse avec la meme date, ou une autre : ce qui attend reste.
        Scheduler.checkAt(context, System.currentTimeMillis() + 4 * 24 * 3_600_000L)
        assertEquals(first, opening().single().id)

        // L'utilisateur ouvre l'appli et Epic a deplace la date : elle est reprise tout de suite.
        Scheduler.checkAt(context, System.currentTimeMillis() + 2 * 24 * 3_600_000L, replace = true)
        val after = opening().single()
        assertTrue(after.id != first)
        assertEquals(WorkInfo.State.ENQUEUED, after.state)
    }

    // --- Le devoilement d'un jeu mystere (1.49.1) ---

    private fun waitingNamed(name: String) = manager.getWorkInfosForUniqueWork(name).get()

    private fun followUps(start: Long) = Scheduler.AFTER_REVEAL_MS.map { waitingNamed(Scheduler.followUpName(start, it)) }

    @Test
    fun aMysteryRevealArmsTwoFollowUpsAndPostingItAgainDoublesNothing() {
        val start = System.currentTimeMillis() + 3 * 3_600_000L
        Scheduler.afterOpening(context, start)
        val first = followUps(start).map { it.single() }
        assertEquals(2, first.size)
        assertTrue(first.all { it.state == WorkInfo.State.ENQUEUED })
        // Chaque passage de la veille repose le meme devoilement : ce qui attend reste.
        Scheduler.afterOpening(context, start)
        assertEquals(first.map { it.id }, followUps(start).map { it.single().id })
    }

    @Test
    fun aRevealThatIsPastOrTooFarAwayArmsNothing() {
        val past = System.currentTimeMillis() - 3_600_000L
        val far = System.currentTimeMillis() + 9 * 24 * 3_600_000L
        Scheduler.afterOpening(context, past)
        Scheduler.afterOpening(context, far)
        for (start in listOf(past, far)) assertTrue(followUps(start).all { it.isEmpty() })
    }

    @Test
    fun aFollowUpIsNotBlockedByTheOpeningPassThatArmsIt() {
        // Le passage de 90 secondes tourne sous le nom de l'ouverture ; les passages suivants ont leurs noms : KEEP ne les ignore pas.
        val pass = OneTimeWorkRequestBuilder<LongPass>().build()
        manager.enqueueUniqueWork(Scheduler.OPENING, ExistingWorkPolicy.REPLACE, pass).result.get()
        assertTrue(LongPass.started.await(10, TimeUnit.SECONDS))
        val start = System.currentTimeMillis() + 24 * 3_600_000L
        Scheduler.afterOpening(context, start)
        assertEquals(WorkInfo.State.RUNNING, state(pass.id))
        assertTrue(followUps(start).all { it.single().state == WorkInfo.State.ENQUEUED })
        LongPass.release.countDown()
        awaitState(pass.id, WorkInfo.State.SUCCEEDED)
    }

    @Test
    fun theFirstFollowUpComesAfterTheAggregatorHasPublished() {
        // Mesure sur deux devoilements (1.49.1) : l'agregateur publie le jeu 5 a 7 minutes apres. Avant, on regarde trop tot.
        assertTrue(Scheduler.AFTER_REVEAL_MS.first() > 7 * 60_000L)
        assertTrue(Scheduler.AFTER_REVEAL_MS.sorted() == Scheduler.AFTER_REVEAL_MS)
    }

    @Test
    fun onlyAMysteryTitleIsFollowed() {
        for (t in listOf("Mystery Game 3 - Holiday Sale 2026", "MYSTERY GAME", "Jeu myst\u00e8re", "Juego Misterio")) assertTrue(t, Scheduler.isMystery(t))
        for (t in listOf("Hades", "Cardpocalypse Standard Edition", "")) assertFalse(t, Scheduler.isMystery(t))
    }
}
