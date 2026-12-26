package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.BackupIO
import io.github.diaslamka.freegames.data.BackupVault
import io.github.diaslamka.freegames.data.Codes
import io.github.diaslamka.freegames.data.Diagnostic
import io.github.diaslamka.freegames.data.FailureReport
import io.github.diaslamka.freegames.data.Family
import io.github.diaslamka.freegames.data.Relay
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.Member
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.JSON
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId

/** Les codes d'echange que le moteur garde : montres a l'ecran, jamais ailleurs. */
class CodesTest {
    private val now = 1_790_000_000_000L
    private val secret = "ABCD1-EFGH2-IJKL3"
    private val stored = JsonPrimitive(
        """[{"store":"gog","code":"$secret","title":"Construction Simulator 3","offerId":"o1","ts":1,"attempts":0,"deadline":"31 décembre 2026"},
            {"store":"gog","code":"VIEUX-CODE1-XXXX2","title":"Deja fait","status":"redeemed"},
            {"store":"ea","title":"Sans code"}, 7]""",
    )
    private val luna = Offer(key = Offer.keyFor(Stores.AMAZON, "cs3", "Construction Simulator 3"), source = "luna", store = Stores.AMAZON, storeId = "cs3",
        title = "Construction Simulator 3", url = "https://luna.amazon.fr/claims/x", end = now + 86_400_000, keepable = true)
    private val state = AppState(offers = mapOf(luna.key to luna), engine = mapOf(Codes.KEY to stored),
        attempts = mapOf(luna.key to Attempt(lastAt = now, verdict = Verdicts.CODE_PENDING)))

    @Test
    fun theStoredListIsReadTolerantly() {
        val p = Codes.all(state).single()
        assertEquals(secret, p.code)
        assertEquals("gog", p.store)
        assertEquals("31 décembre 2026", p.deadline)
        assertFalse(p.toString().contains(secret))
        assertTrue(Codes.parse(null).isEmpty())
        assertTrue(Codes.parse(JsonPrimitive("pas du json")).isEmpty())
        assertTrue(Codes.parse(JsonPrimitive("{}")).isEmpty())
        assertEquals("https://www.gog.com/redeem", Codes.redeemUrl("gog"))
        assertEquals("https://account.microsoft.com/billing/redeem", Codes.redeemUrl("microsoft"))
        assertNull(Codes.redeemUrl("ea"))
    }

    @Test
    fun onlyANewCodeIsAnnounced() {
        assertEquals(listOf(secret), Codes.arrived(null, stored).map { it.code })
        assertTrue(Codes.arrived(stored, stored).isEmpty())
    }

    @Test
    fun theDeadlineIsADayOrNothing() {
        assertEquals(LocalDate.of(2026, 12, 31), Codes.deadlineDay("31 décembre 2026"))
        assertEquals(LocalDate.of(2026, 8, 1), Codes.deadlineDay("1er août 2026"))
        assertEquals(LocalDate.of(2026, 6, 3), Codes.deadlineDay("3rd June 2026"))
        assertNull("« jui » est ambigu", Codes.deadlineDay("15 jui 2026"))
        assertNull(Codes.deadlineDay(null))
        val zone = ZoneId.of("UTC")
        fun at(day: Int) = LocalDate.of(2026, 12, day).atStartOfDay(zone).toInstant().toEpochMilli()
        assertEquals(1, Codes.ending(state, at(29), zone).size)
        assertTrue(Codes.ending(state, at(28), zone).isEmpty())
        assertFalse(Codes.reminderKey(Codes.all(state).single()).contains(secret))
    }

    @Test
    fun doneRemovesTheCodeAndFilesTheGame() {
        val next = Codes.done(state, Codes.all(state).single(), now)
        assertTrue(Codes.all(next).isEmpty())
        assertEquals("Construction Simulator 3", next.library.getValue(Rules.libraryKeyOf(luna)).title)
        assertTrue(next.attempts.isEmpty())
        assertTrue(Rules.pending(next, now).isEmpty())
        assertTrue("les autres entrees restent", next.engine.getValue(Codes.KEY).toString().contains("Deja fait"))
    }

    @Test
    fun aMembersCodeStaysWithThatMember() {
        val member = Member(id = "m1", name = "Mamie", engine = mapOf(Codes.KEY to stored))
        val s = AppState(family = listOf(member))
        assertEquals("m1", Codes.all(s).single().member)
        assertFalse("le compte principal ne prete pas ses codes", Codes.KEY in Family.engineFor(state.copy(family = listOf(member)), Member(id = "m2", name = "x")))
        val next = Codes.done(s, Codes.all(s).single(), now)
        assertTrue(Codes.all(next).isEmpty())
        assertEquals(1, next.family.single().library.size)
        assertTrue(next.library.isEmpty())
    }

    @Test
    fun theCodeNeverLeavesTheState() {
        val s = state.copy(family = listOf(Member(id = "m1", name = "x", engine = mapOf(Codes.KEY to stored))),
            attempts = mapOf(luna.key to Attempt(count = 1, lastAt = now, verdict = Verdicts.FAILURE, details = "Code GOG : $secret")))
        val env = Diagnostic.Env("1", 1, "1", "14", 34, "x", true, true, null)
        val diagnostic = Diagnostic.build(s, env, now)
        assertFalse(diagnostic.contains(secret))
        assertTrue(diagnostic.contains("codes waiting: 2"))
        assertFalse("sauvegarde en clair", BackupIO.export(s, now).contains(secret))
        assertFalse("sauvegarde chiffree", JSON.encodeToString(AppState.serializer(), BackupVault.snapshot(s)).contains(secret))
        // Le relais ne part que des jeux : ni avant ni apres « C'est fait » le code n'y est.
        val done = Codes.done(state, Codes.all(state).single(), now)
        assertFalse(Relay.fitAlive("dev", now, Relay.recentGames(done.library)) { it.toString().length }.toString().contains(secret))
        assertFalse(Relay.message("claimed", "dev", now, listOf(Relay.gameOf(luna, now, Verdicts.CODE_PENDING))).toString().contains(secret))
    }

    @Test
    fun theLogAndTheReportAreScrubbed() {
        assertEquals("Code GOG pour \"X\" : [code]", Codes.redact("Code GOG pour \"X\" : $secret"))
        assertEquals("[code] et [code]", Codes.redact("AB12-CD34 et A1B2C3D4E5F6G7"))
        assertEquals("un MOT ordinaire", Codes.redact("un MOT ordinaire"))
        assertEquals("cle [code]", FailureReport.of(Verdicts.FAILURE, "cle AB12-CD34", null, now)!!.details)
    }
}
