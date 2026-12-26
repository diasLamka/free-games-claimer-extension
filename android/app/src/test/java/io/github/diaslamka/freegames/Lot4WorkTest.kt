package io.github.diaslamka.freegames

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.NetworkType
import androidx.work.WorkManager
import androidx.work.testing.WorkManagerTestInitHelper
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.PassLog
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.sources.SourceResult
import io.github.diaslamka.freegames.work.Scheduler
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Lot 4, chez Android : des sources toutes en panne ne font pas un passage, et la reprise est posee sans la charge. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class)
class Lot4WorkTest {
    private val context: Context get() = ApplicationProvider.getApplicationContext()

    @Before
    fun ready() = runBlocking<Unit> {
        Graph.init(context)
        Graph.store.update { AppState() }
        WorkManagerTestInitHelper.initializeTestWorkManager(context)
    }

    @Test
    fun allSourcesDownLeavesTheLastCheckAlone() = runBlocking<Unit> {
        val down = listOf("EpicGames", "GOG", "Steam", "GamerPower").map { SourceResult(it, errors = listOf("HTTP 500"), ok = false) }
        Graph.store.update { it.copy(lastCheck = 42L) }
        val e = runCatching { Watcher.check(context, "fond", sources = { _, _ -> down }) }.exceptionOrNull()
        assertTrue("$e", e is Watcher.SourcesDown)
        assertEquals(42L, Graph.store.value.lastCheck)
        assertEquals(PassLog.FAILED, Graph.store.value.watchLog.first().outcome)
    }

    @Test
    fun aPromisedRetryWaitsForNeitherTheChargerNorACriticalBattery() {
        val now = System.currentTimeMillis()
        runBlocking { Graph.store.update { it.copy(settings = Settings(chargingOnly = true, wifiOnly = true)) } }
        Scheduler.retry(context, now + 3_600_000, own = false, now = now)
        val c = WorkManager.getInstance(context).getWorkInfosForUniqueWork(Scheduler.FOLLOW_UP).get().single().constraints
        assertFalse(c.requiresCharging())
        assertTrue(c.requiresBatteryNotLow())
        assertEquals(NetworkType.UNMETERED, c.requiredNetworkType)
    }
}
