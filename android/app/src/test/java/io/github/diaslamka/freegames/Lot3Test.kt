package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.claim.ClaimSession
import io.github.diaslamka.freegames.claim.SessionProbe
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Recovery
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Lot 3 : sessions relues, jeu de base requis, Steam muet, ordre renvoye, attentes bornees. */
class Lot3Test {
    private val h = 3_600_000L
    private val now = 1_790_000_000_000L
    private val present = AccountState(Accounts.PRESENT, now)

    /** Le controle d'une session : rend le verdict et le nombre de pages chargees. */
    private fun confirm(store: String, prev: AccountState, landed: String?, busy: Boolean = false): Pair<AccountState, Int> = runBlocking {
        var pages = 0
        val r = SessionProbe.confirm(store, present to null, prev, now, busy, { _, _ -> pages++; landed to "t" }, { present to null })
        r.first to pages
    }

    private val login = "https://www.epicgames.com/id/login"
    private val account = "https://www.epicgames.com/account/personal"

    @Test
    fun aLostSessionWithCookiesIsReadAgainAfterSixHours() {
        val old = AccountState(Accounts.LOGGED_OUT, now - 7 * h, via = Accounts.PAGE)
        val (state, pages) = confirm(Stores.EPIC, old, account)
        assertEquals(1, pages)
        assertEquals(Accounts.OK, state.status)
        val recent = old.copy(checkedAt = now - h)
        assertEquals(recent to 0, confirm(Stores.EPIC, recent, account))
    }

    @Test
    fun aVerdictFromAClaimIsReadAtTheNextPassOnceOnly() {
        val fromClaim = AccountState(Accounts.LOGGED_OUT, now - 60_000, via = "claim")
        val (state, pages) = confirm(Stores.EPIC, fromClaim, login)
        assertEquals(1, pages)
        assertEquals(Accounts.LOGGED_OUT, state.status)
        assertEquals(now, state.probedAt)
        assertEquals("pas deux pages en six heures", 0, confirm(Stores.EPIC, fromClaim.copy(probedAt = now - h), login).second)
        assertEquals("une recuperation en cours : on ne change rien", 0, confirm(Stores.EPIC, fromClaim, login, busy = true).second)
        assertEquals(Accounts.LOGGED_OUT, confirm(Stores.EPIC, fromClaim, login, busy = true).first.status)
    }

    @Test
    fun aStoreWithoutAccountPageTrustsItsCookiesAgain() {
        val old = AccountState(Accounts.LOGGED_OUT, now - 7 * h, via = Accounts.PAGE)
        val (state, pages) = confirm(Stores.AMAZON, old, null)
        assertEquals(0, pages)
        assertEquals(Accounts.PRESENT, state.status)
        assertEquals(now, state.probedAt)
    }

    private fun steam(id: String) = Offer(key = Offer.keyFor(Stores.STEAM, id, id), source = "steam", store = Stores.STEAM, storeId = id, title = id,
        url = "https://store.steampowered.com/app/$id", packageId = "1", keepable = true, end = now + 100 * h)

    @Test
    fun aMissingBaseGameIsNeitherCountedNorAbandoned() {
        val o = steam("10")
        val a = Rules.afterVerdict(Attempt(count = 2), Verdicts.NEEDS_BASE, "x", now)
        assertEquals(2, a.count)
        assertEquals(now + 24 * h, a.nextAt)
        val s = AppState(offers = mapOf(o.key to o), settings = Settings(claimSteam = true), attempts = mapOf(o.key to Attempt(count = 5, verdict = Verdicts.NEEDS_BASE, nextAt = now - 1)))
        assertEquals(1, Rules.pending(s, now).size)
        assertNull(Recovery.why(o, s))
    }

    @Test
    fun anUntouchedSteamAttemptDoesNotTakeTheTurn() {
        val o = steam("10")
        val s = AppState(offers = mapOf(o.key to o), attempts = mapOf(o.key to Attempt(lastAt = now - 60_000, verdict = Verdicts.NEEDS_BASE, untouched = true)))
        assertNull(Rules.steamGate(s, now, 0))
        assertNotNull(Rules.steamGate(s.copy(attempts = mapOf(o.key to Attempt(lastAt = now - 60_000))), now, 0))
    }

    @Test
    fun anEmptySteamAnswerIsNotALogout() {
        assertEquals("error", ClaimSession.ownershipStatus(emptySet<String>() to emptySet()))
        assertEquals("error", ClaimSession.ownershipStatus(null))
        assertEquals("ok", ClaimSession.ownershipStatus(setOf("1") to emptySet()))
    }

    private fun resend(pret: String = "https://store.epicgames.com/fr/p/x?lang=fr", resume: Boolean = false, since: Long = 5_000, resends: Int = 0) =
        ClaimSession.resendOrder("https://store.epicgames.com/p/x", pret, resume, since, resends)

    /** La regle de watch/claim.js (orderLost, samePage) : meme hote, meme fin d'adresse, quinze secondes, deux fois. */
    @Test
    fun theOrderIsSentAgainOnlyToTheSamePage() {
        assertTrue(resend())
        assertTrue(resend(resends = 1))
        assertTrue(resend(since = 15_000))
        assertTrue("seule la fin d'adresse compte", resend(pret = "https://store.epicgames.com/en-US/browse/p/x/"))
        assertFalse("le moteur reprend lui-meme son ordre", resend(resume = true))
        assertFalse("deux fois au plus", resend(resends = 2))
        assertFalse("apres quinze secondes", resend(since = 15_001))
        assertFalse("la fiche d'un autre jeu", resend(pret = "https://store.epicgames.com/fr/p/y"))
        assertFalse("un autre hote", resend(pret = "https://example.test/p/x"))
        assertFalse(resend(pret = ""))
    }

    @Test
    fun aHumanWhoNeverComesDoesNotHoldTheLock() = runBlocking {
        withTimeout(2_000) { assertNull(ClaimSession.awaitHuman(CompletableDeferred(), 20)) }
        assertEquals(true, ClaimSession.awaitHuman(CompletableDeferred(true), 20))
    }

    /** « Recuperer » sans compte tournait cinq minutes sur la page de connexion d'Epic (1.74.0). */
    @Test
    fun aStoreThatStaysOnItsSignInPageSaysSo() = runBlocking {
        suspend fun said(settleMs: Long, onLogin: () -> Boolean) = ClaimSession.awaitVerdict(CompletableDeferred(), 2_500, settleMs, onLogin)
        assertEquals("needs_login", (said(1_000) { true } as JsonObject)["verdict"]?.jsonPrimitive?.content)
        // Un compte connecte ne fait que passer par cette page : ca ne dit rien.
        var reads = 0
        assertNull(said(2_000) { reads++ % 2 == 0 })
        // Le verdict du moteur, quand il vient, gagne.
        assertEquals(JsonPrimitive("fait"), ClaimSession.awaitVerdict(CompletableDeferred<JsonElement>(JsonPrimitive("fait")), 1_000) { true })
    }

    @Test
    fun aScriptThatNeverAnswersIsGivenUp() = runBlocking {
        withTimeout(2_000) { assertNull(ClaimSession.awaitEval(CompletableDeferred(), 20)) }
        assertEquals("1", ClaimSession.awaitEval(CompletableDeferred<String?>("1"), 20))
    }

    @Test
    fun theStampStrikesOnlyWhatIsClaimedUnderOnesEyesAndOnce() {
        val e = io.github.diaslamka.freegames.ui.StampEvents()
        e.update(setOf("a", "b"), setOf("a"))
        assertFalse("deja pris a l'arrivee", e.pending("a"))
        e.update(setOf("a", "b"), setOf("a", "b"))
        assertTrue(e.take("b"))
        assertFalse("une fois", e.take("b"))
        e.update(setOf("a", "b", "c"), setOf("a", "b", "c"))
        assertFalse("arrive deja pris", e.pending("c"))
    }

    @Test
    fun aLostSessionIsAnnouncedOnceADayPerStoreAndPerson() {
        val key = Rules.loginKey(Stores.AMAZON, null)
        val t = 1_800_000_000_000L
        assertTrue(Rules.loginDue(emptyMap(), key, t))
        assertFalse("relue six heures apres : deja dit", Rules.loginDue(mapOf(key to t), key, t + 6 * 3_600_000L))
        assertTrue(Rules.loginDue(mapOf(key to t), key, t + 24 * 3_600_000L))
        assertTrue("un autre magasin", Rules.loginDue(mapOf(key to t), Rules.loginKey(Stores.EPIC, null), t))
        assertTrue("un proche", Rules.loginDue(mapOf(key to t), Rules.loginKey(Stores.AMAZON, "m1"), t))
    }
}
