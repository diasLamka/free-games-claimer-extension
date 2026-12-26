package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.claim.ClaimSession
import io.github.diaslamka.freegames.data.RollCall
import io.github.diaslamka.freegames.data.RollCall.Answer
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.sources.SourceResult
import io.github.diaslamka.freegames.ui.Punch
import io.github.diaslamka.freegames.ui.PunchMemo
import io.github.diaslamka.freegames.ui.TileEvents
import io.github.diaslamka.freegames.ui.steps
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Le mouvement de la 1.59.0 : chaque geste suit un evenement reel, se joue une fois, et rien n'est invente. */
class MotionTest {
    /* L'appel des magasins */

    @Test
    fun aStoreTurnsOnlyWhenItReallyAnswers() = runBlocking {
        RollCall.open(listOf("epic-api", "gog"))
        assertEquals(mapOf("epic-api" to Answer.WAITING, "gog" to Answer.WAITING), RollCall.state.value.answers)
        RollCall.ask("gog") { SourceResult("gog", errors = listOf("HTTP 500"), ok = false) }
        assertEquals("l'ordre des cases ne bouge pas", listOf("epic-api" to Answer.WAITING, "gog" to Answer.KO), RollCall.state.value.answers.toList())
        RollCall.ask("epic-api") { SourceResult("epic-api") }
        assertEquals(Answer.OK, RollCall.state.value.answers["epic-api"])
        RollCall.close()
        assertFalse(RollCall.state.value.active)
        assertEquals("les reponses restent, le temps que l'ecran se referme", 2, RollCall.state.value.answers.size)
    }

    @Test
    fun aStoreSwitchedOffHasNoCell() {
        assertEquals(4, RollCall.names(Settings(showMobile = false, showFab = false)).size)
        assertEquals(6, RollCall.names(Settings(showMobile = true, showFab = true)).size)
    }

    /* L'arrivee et l'echec */

    @Test
    fun onlyWhatComesWhileYouWatchIsPlayedAndOnlyOnce() {
        var t = 0L
        val e = TileEvents { t }
        e.offers(setOf("a"))
        assertFalse("deja la a l'ouverture", e.arriving("a"))
        e.offers(setOf("a", "b"))
        assertTrue(e.arriving("b"))
        assertTrue(e.takeArrival("b"))
        assertFalse("une seule fois", e.takeArrival("b"))
        e.offers(setOf("a"))
        e.offers(setOf("a", "b"))
        assertFalse("une source qui flanche ne refait pas arriver ses jeux", e.arriving("b"))
        e.offers(setOf("a", "b", "c"))
        t += TileEvents.WINDOW_MS + 1
        assertFalse("jamais vu a temps : il ne surprend personne plus tard, au defilement", e.takeArrival("c"))
    }

    @Test
    fun aFailureShakesOnceAndOnlyWhenItIsNew() {
        val e = TileEvents { 0L }
        e.failures(mapOf("a" to 10L))
        assertFalse("l'echec d'hier ne secoue rien", e.failing("a"))
        e.failures(mapOf("a" to 20L))
        assertTrue(e.takeFailure("a"))
        assertFalse(e.takeFailure("a"))
        e.failures(mapOf("a" to 20L))
        assertFalse(e.failing("a"))
    }

    @Test
    fun aMoveIsMadeOfHeldPoses() {
        val s = steps(5)
        assertEquals(0f, s.transform(0.19f), 0f)
        assertEquals(0.2f, s.transform(0.2001f), 0.001f)
        assertEquals(1f, s.transform(1f), 0f)
    }

    /* Les quatre cases */

    private val run = ClaimSession.Ui(running = true, title = "A", store = "epic", index = 1, total = 2, visible = true)
    private fun outcome(title: String, verdict: String) = ClaimSession.Outcome("epic:$title", title, "epic", verdict, null)

    @Test
    fun aCellIsPunchedOnlyWhenItsStepIsPassed() {
        val m = PunchMemo()
        assertEquals(Punch(0), m.read(run))
        assertEquals(Punch(0), m.read(run.copy(step = ClaimSession.STEP_OPEN)))
        assertEquals(Punch(1), m.read(run.copy(step = ClaimSession.STEP_WAIT)))
        assertEquals(Punch(2), m.read(run.copy(step = ClaimSession.STEP_CLAIM)))
        assertEquals("le tampon attend le oui du magasin", Punch(3, done = true), m.read(run.copy(step = ClaimSession.STEP_CLAIM, outcomes = listOf(outcome("A", Verdicts.CLAIMED)))))
    }

    @Test
    fun aFailureStaysOnTheStepWhereItStopped() {
        val m = PunchMemo()
        m.read(run.copy(step = ClaimSession.STEP_WAIT))
        val ko = listOf(outcome("A", Verdicts.FAILURE))
        assertEquals(Punch(1, failed = true), m.read(run.copy(step = ClaimSession.STEP_WAIT, outcomes = ko)))
        assertEquals("la session a tout efface : la case, elle, le dit encore", Punch(1, failed = true), m.read(run.copy(running = false, title = null, step = null, outcomes = ko)))
        assertEquals("le jeu suivant repart a la premiere case", Punch(0), m.read(run.copy(index = 2, title = "B", outcomes = ko)))
    }

    @Test
    fun aNewRunStartsAFreshCard() {
        val m = PunchMemo()
        m.read(run)
        m.read(run.copy(index = 2, outcomes = listOf(outcome("A", Verdicts.CLAIMED))))
        assertEquals(Punch(0), m.read(run.copy(index = 1, outcomes = emptyList())))
        m.read(run.copy(step = ClaimSession.STEP_CLAIM))
        m.read(run.copy(running = false, step = null, outcomes = listOf(outcome("A", Verdicts.FAILURE))))
        assertEquals("un seul jeu, relance a la main : meme rang, carte neuve", Punch(0), m.read(run.copy(outcomes = emptyList())))
    }
}
