package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.PassLog
import io.github.diaslamka.freegames.data.StateStore
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.model.PassRecord
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

/**
 * Le journal des passes de la veille (1.27.0). Une passe de fond ne laissait aucune trace : impossible de dire apres coup
 * si elle avait tourne, combien de temps, ni pourquoi elle avait echoue.
 */
class PassLogTest {
    @get:Rule val tmp = TemporaryFolder()

    private fun store() = StateStore(File(tmp.root, "etat.json"))
    private fun rec(at: Long) = PassRecord(at = at, ms = 1, reason = "fond", outcome = PassLog.OK)

    @Test
    fun eachStepKeepsItsDurationEvenWhenThePassIsCut() = runBlocking {
        val s = store()
        var t = 0L
        PassLog.track(s, "fond", clock = { t.also { t += 100 } }) {
            it.enter(PassLog.STEP_SOURCES)
            it.enter(PassLog.STEP_SESSIONS)
            Watcher.Summary(offers = 0, fresh = 0, errors = emptyList())
        }
        assertEquals(mapOf("sources" to 100L, "sessions" to 100L), s.value.watchLog.single().steps)
        PassLog.noteClaim(s, 0, 0, 7_000)
        assertEquals(7_000L, s.value.watchLog.single().steps["claim"])
        assertEquals(null, s.value.watchLog.single().claimed)
    }

    @Test
    fun theNewestPassComesFirstAndOnlyThirtyAreKept() {
        var log = emptyList<PassRecord>()
        for (i in 1..45) log = PassLog.add(log, rec(i.toLong()))
        assertEquals(PassLog.MAX, log.size)
        assertEquals(45L, log.first().at)
        assertEquals(16L, log.last().at)
    }

    @Test
    fun aPassThatEndsIsRecordedWithWhatItFoundAndHowLongItTook() = runBlocking {
        val s = store()
        var t = 1_000L
        val summary = PassLog.track(s, "fond", screenOff = true, clock = { t.also { t += 4_200 } }) { Watcher.Summary(offers = 14, fresh = 1, errors = emptyList()) }
        assertEquals(14, summary.offers)
        val r = s.value.watchLog.single()
        assertEquals(PassRecord(at = 1_000, ms = 4_200, reason = "fond", outcome = PassLog.OK, offers = 14, fresh = 1, screenOff = true), r)
    }

    @Test
    fun aPassWithSourceErrorsIsRecordedAsSuch() = runBlocking {
        val s = store()
        PassLog.track(s, "ecran") { Watcher.Summary(offers = 3, fresh = 0, errors = listOf("gog : HTTP 502", "x".repeat(400), "c", "d")) }
        val r = s.value.watchLog.single()
        assertEquals(PassLog.ERRORS, r.outcome)
        // Trois erreurs au plus, de 160 caracteres au plus : le journal ne grossit pas.
        assertEquals(3, r.errors.size)
        assertTrue(r.errors.all { it.length <= 160 })
    }

    @Test
    fun aPassThatThrowsIsRecordedAsFailedAndStillThrows() = runBlocking {
        val s = store()
        try {
            PassLog.track(s, "fond") { throw IOException("reseau coupe") }
            fail("l'exception doit remonter")
        } catch (e: IOException) {
            assertEquals("reseau coupe", e.message)
        }
        val r = s.value.watchLog.single()
        assertEquals(PassLog.FAILED, r.outcome)
        assertEquals(listOf("reseau coupe"), r.errors)
    }

    @Test
    fun aPassCutShortIsRecordedAsCancelledAndTheCancellationIsNotSwallowed() = runBlocking {
        val s = store()
        var carriedOn = false
        val job = launch(start = CoroutineStart.UNDISPATCHED) {
            PassLog.track(s, "fond") { awaitCancellation() }
            carriedOn = true
        }
        job.cancelAndJoin()
        assertFalse(carriedOn)
        assertEquals(PassLog.CANCELLED, s.value.watchLog.single().outcome)
    }

    @Test
    fun everyPassIsAlsoHandedToTheLogcatHook() = runBlocking {
        val s = store()
        val seen = mutableListOf<PassRecord>()
        PassLog.track(s, "fond", onRecord = { seen += it }) { Watcher.Summary(2, 1, emptyList()) }
        runCatching { PassLog.track(s, "test", onRecord = { seen += it }) { throw IOException("x") } }
        assertEquals(listOf(PassLog.OK, PassLog.FAILED), seen.map { it.outcome })
        // Une ligne lisible dans `adb logcat -s FGC` : le journal Android est ce qu'on a sous la main sans l'appli.
        assertEquals("passe fond ok : 2 offres, 1 nouveau(x), 0 erreur(s), 1 ms", PassLog.line(seen[0].copy(ms = 1)))
        assertTrue(PassLog.line(PassRecord(0, 12, "test", PassLog.OK, screenOff = true)).endsWith("ecran eteint"))
    }

    @Test
    fun aDurationReadsInSecondsThenMinutes() {
        assertEquals("<1 s", PassLog.duration(400))
        assertEquals("4 s", PassLog.duration(4_200))
        assertEquals("59 s", PassLog.duration(59_400))
        assertEquals("1 min 12 s", PassLog.duration(72_000))
        assertEquals("10 min", PassLog.duration(600_000))
    }

    @Test
    fun theBackgroundClaimCountIsAttachedToThePassThatMadeIt() = runBlocking {
        val s = store()
        PassLog.track(s, "fond", clock = { 1_000L }) { Watcher.Summary(1, 0, emptyList()) }
        PassLog.track(s, "ecran", clock = { 9_000L }) { Watcher.Summary(1, 0, emptyList()) }
        PassLog.noteClaimed(s, startedAt = 500L, claimed = 2)
        val log = s.value.watchLog
        // Le plus recent d'abord : le passage « ecran » n'a pas fait de recuperation de fond, il n'est pas touche.
        assertEquals(null, log[0].claimed)
        assertEquals(2, log[1].claimed)
        // Un passage anterieur au debut du travail n'est jamais choisi.
        PassLog.noteClaimed(s, startedAt = 20_000L, claimed = 7)
        assertEquals(listOf(null, 2), s.value.watchLog.map { it.claimed })
    }

    private val hour = 3_600_000L
    private fun passAt(at: Long, ms: Long) = PassRecord(at = at, ms = ms, reason = "fond", outcome = PassLog.OK)

    @Test
    fun theLastDayOfWorkIsCountedFromTheLog() {
        val now = 1_790_000_000_000L
        // Deux passages dans le jour (4 s et 2 s), un d'hier soir : hors fenetre.
        val log = listOf(passAt(now - hour, 4_000), passAt(now - 5 * hour, 2_000), passAt(now - 30 * hour, 9_000))
        assertEquals(PassLog.Cost(passes = 2, ms = 6_000, atLeast = false), PassLog.cost(log, now))
    }

    @Test
    fun anEmptyLogCostsNothing() {
        assertEquals(PassLog.Cost(0, 0, false), PassLog.cost(emptyList(), 1_790_000_000_000L))
    }

    @Test
    fun aFullLogWhoseOldestPassIsStillInsideTheDayOnlyGivesALowerBound() {
        val now = 1_790_000_000_000L
        val log = (0 until PassLog.MAX).map { passAt(now - it * 30 * 60_000L, 1_000) }
        val cost = PassLog.cost(log, now)
        assertEquals(PassLog.MAX, cost.passes)
        assertTrue(cost.atLeast)
        // Un journal plein dont le plus ancien passage est deja hors du jour n'a rien perdu.
        assertEquals(false, PassLog.cost((0 until PassLog.MAX).map { passAt(now - it * hour, 1_000) }, now).atLeast)
    }

    @Test
    fun theLogIsSavedWithTheState() = runBlocking {
        val file = File(tmp.root, "etat.json")
        PassLog.track(StateStore(file), "test") { Watcher.Summary(1, 0, emptyList()) }
        assertEquals("test", StateStore(file).value.watchLog.single().reason)
    }

    // ---- Les passages de fond par jour (1.49.3)

    private val paris = java.time.ZoneId.of("Europe/Paris")
    private fun at(day: String, hhmm: String = "10:00", zone: java.time.ZoneId = paris): Long =
        java.time.LocalDateTime.parse("${day}T$hhmm").atZone(zone).toInstant().toEpochMilli()
    private fun recAt(t: Long, reason: String = "fond") = PassRecord(at = t, ms = 1, reason = reason, outcome = PassLog.OK)

    @Test
    fun onlyTheScheduledWorkIsCountedAndTheFirstDayIsKept() {
        var d = io.github.diaslamka.freegames.model.PassDays()
        d = PassLog.countDay(d, recAt(at("2026-12-10", "08:00"), "ecran"), paris)
        assertEquals("2026-12-10", d.since)
        // L'ouverture de l'appli et un test ne sont pas la veille de fond.
        assertEquals(emptyMap<String, Int>(), d.fond)
        d = PassLog.countDay(d, recAt(at("2026-12-10", "09:00"), "test"), paris)
        assertEquals(emptyMap<String, Int>(), d.fond)
        d = PassLog.countDay(d, recAt(at("2026-12-10", "10:00")), paris)
        d = PassLog.countDay(d, recAt(at("2026-12-10", "16:00")), paris)
        d = PassLog.countDay(d, recAt(at("2026-12-11", "04:00")), paris)
        assertEquals(mapOf("2026-12-10" to 2, "2026-12-11" to 1), d.fond)
        // Le premier jour du compte ne bouge plus.
        assertEquals("2026-12-10", d.since)
    }

    @Test
    fun theDayIsTheLocalDayNotTheUtcOne() {
        // 23 h 30 a Paris est encore le 10 ; 00 h 30 est deja le 11 (22 h 30 UTC la veille, 23 h 30 UTC).
        val late = PassLog.countDay(io.github.diaslamka.freegames.model.PassDays(), recAt(at("2026-12-10", "23:30")), paris)
        val after = PassLog.countDay(late, recAt(at("2026-12-11", "00:30")), paris)
        assertEquals(mapOf("2026-12-10" to 1, "2026-12-11" to 1), after.fond)
        // En UTC, le meme instant tombe sur le 10 pour les deux.
        val utc = PassLog.countDay(PassLog.countDay(io.github.diaslamka.freegames.model.PassDays(), recAt(at("2026-12-10", "23:30")), java.time.ZoneOffset.UTC), recAt(at("2026-12-11", "00:30")), java.time.ZoneOffset.UTC)
        assertEquals(mapOf("2026-12-10" to 2), utc.fond)
    }

    @Test
    fun onlyTheLastFourteenDaysAreKept() {
        var d = io.github.diaslamka.freegames.model.PassDays()
        for (n in 1..20) d = PassLog.countDay(d, recAt(at("2026-12-%02d".format(n))), paris)
        // Le 20 et les treize precedents : du 7 au 20.
        assertEquals((7..20).map { "2026-12-%02d".format(it) }, d.fond.keys.sorted())
        assertEquals("2026-12-01", d.since)
    }

    @Test
    fun aDayWithoutPassIsZeroOnceCountingHasStartedAndUnknownBefore() {
        val now = at("2026-12-17", "12:00")
        val d = io.github.diaslamka.freegames.model.PassDays(since = "2026-12-15", fond = mapOf("2026-12-15" to 3, "2026-12-17" to 1))
        // Aujourd'hui d'abord ; le 16 n'a aucun passage : zero ; avant le 15, rien n'etait compte.
        assertEquals(listOf("2026-12-17" to 1, "2026-12-16" to 0, "2026-12-15" to 3), PassLog.perDay(d, now, paris))
        // Rien de vu : rien a montrer.
        assertEquals(emptyList<Pair<String, Int>>(), PassLog.perDay(io.github.diaslamka.freegames.model.PassDays(), now, paris))
    }

    @Test
    fun theCountTravelsInTheSameWriteAsTheLog() = runBlocking {
        val file = File(tmp.root, "etat.json")
        val st = StateStore(file)
        val before = st.stats.saves
        PassLog.track(st, "fond") { Watcher.Summary(1, 0, emptyList()) }
        // Une seule ecriture pour le journal ET le compte : le suivre ne coute rien en plus.
        assertEquals(before + 1, st.stats.saves)
        val back = StateStore(file).value
        assertEquals(1, back.watchLog.size)
        assertEquals(1, back.passDays.fond.values.sum())
        assertEquals(PassLog.dayKey(back.watchLog.single().at), back.passDays.since)
    }

    @Test
    fun anOldStateWithoutTheCountStillLoads() = runBlocking {
        val file = File(tmp.root, "etat.json")
        file.writeText("""{"watchLog":[],"settings":{}}""")
        val s = StateStore(file).value
        assertEquals(null, s.passDays.since)
        assertEquals(emptyMap<String, Int>(), s.passDays.fond)
    }
}
