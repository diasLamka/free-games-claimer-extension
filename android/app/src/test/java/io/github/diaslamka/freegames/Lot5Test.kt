package io.github.diaslamka.freegames

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.testing.WorkManagerTestInitHelper
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.notify.Watchdog
import io.github.diaslamka.freegames.work.Scheduler
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Lot 5 : la veille se relance -- « de preference en charge », l'alarme qui lance un passage leger, le coupable nomme. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class)
class Lot5Test {
    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private val h = 3_600_000L
    private val now = 1_790_000_000_000L
    private val preferred = Settings(chargingPreferred = true)

    private fun state(age: Long, settings: Settings = preferred, relaunches: List<Long> = emptyList()) =
        AppState(lastCheck = now - age, settings = settings, relaunches = relaunches)

    @Before
    fun ready() = runBlocking<Unit> {
        Graph.init(context)
        Graph.store.update { AppState() }
        WorkManagerTestInitHelper.initializeTestWorkManager(context)
    }

    private fun works(name: String) = WorkManager.getInstance(context).getWorkInfosForUniqueWork(name).get().filter { it.state != WorkInfo.State.CANCELLED }

    @Test
    fun preferredWaitsForTheChargerButCatchesUpWithoutIt() {
        assertTrue(Scheduler.periodicConstraintsFor(preferred).requiresCharging())
        assertFalse(Scheduler.periodicConstraintsFor(Settings()).requiresCharging())
        Scheduler.catchUp(context, state(25 * h), now)
        val c = works(Scheduler.CATCH_UP).single().constraints
        assertFalse(c.requiresCharging())
        assertTrue(c.requiresBatteryNotLow())
        assertEquals(NetworkType.CONNECTED, c.requiredNetworkType)
    }

    @Test
    fun aLateWatchIsRelaunchedWithTheNetworkAlone() = runBlocking<Unit> {
        Graph.store.update { state(25 * h) }
        Watchdog.fire(context, now)
        val c = works(Scheduler.RELAUNCH).single().constraints
        assertFalse(c.requiresCharging())
        assertEquals(listOf(now), Graph.store.value.relaunches)
    }

    @Test
    fun theThirdRelaunchOfTheDayIsRefused() {
        assertEquals(Watchdog.Action.RELAUNCH, Watchdog.decide(state(25 * h, relaunches = listOf(now - 5 * h)), now))
        assertEquals(Watchdog.Action.WARN, Watchdog.decide(state(48 * h, relaunches = listOf(now - 9 * h, now - 5 * h)), now))
        assertEquals(Watchdog.Action.RELAUNCH, Watchdog.decide(state(48 * h, relaunches = listOf(now - 30 * h, now - 25 * h)), now))
    }

    @Test
    fun chargingOnlyIsWarnedAndNothingIsStarted() = runBlocking<Unit> {
        Graph.store.update { state(25 * h, Settings(chargingOnly = true)) }
        Watchdog.fire(context, now)
        assertTrue(works(Scheduler.RELAUNCH).isEmpty())
        assertTrue(Graph.store.value.relaunches.isEmpty())
        assertEquals(now, Graph.store.value.watchdogAt)
    }

    @Test
    fun oneWarningADayEvenAfterANewPass() {
        // Prevenu il y a dix heures, un passage depuis, nouveau silence, relances epuisees.
        val s = state(8 * h, Settings(), listOf(now - 3 * h, now - 2 * h)).copy(watchdogAt = now - 10 * h)
        assertEquals(Watchdog.Action.NONE, Watchdog.decide(s, now))
    }

    @Test
    fun theSentinelNamesTheSettingAtFault() {
        val phone = Watchdog.Phone(charging = false, unmetered = false, powerSave = true, exempt = false, restricted = false, alarmSet = true)
        assertEquals(Watchdog.Cause.CHARGING, Watchdog.cause(Settings(chargingOnly = true), phone))
        assertEquals(Watchdog.Cause.WIFI, Watchdog.cause(Settings(wifiOnly = true), phone))
        assertEquals(Watchdog.Cause.SAVER, Watchdog.cause(Settings(), phone))
        assertEquals(Watchdog.Cause.RESTRICTED, Watchdog.cause(Settings(chargingOnly = true), phone.copy(restricted = true)))
        assertEquals(Watchdog.Cause.NO_ALARM, Watchdog.cause(Settings(), phone.copy(powerSave = false, alarmSet = false)))
        assertEquals("une cause inconnue se dit inconnue", Watchdog.Cause.UNKNOWN, Watchdog.cause(Settings(), phone.copy(exempt = true)))
    }
}
