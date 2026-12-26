package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.claim.BackgroundClaim
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Http
import io.github.diaslamka.freegames.data.Ratings
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.data.announceThenMark
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.Member
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.HttpResult
import io.github.diaslamka.freegames.sources.SourceResult
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.ServerSocket

/** Lot 4 : un passage utile -- l'annonce d'abord, une requete pour les notes, les pannes dites, la reprise a l'heure. */
class Lot4Test {
    private val h = 3_600_000L
    private val min = 60_000L
    private val now = 1_790_000_000_000L

    /** Un serveur qui accepte et ne repond jamais : le passage arrete ne doit pas l'attendre 25 secondes. */
    @Test
    fun aStoppedPassDoesNotWaitForTheNetwork() = runBlocking {
        ServerSocket(0).use { server ->
            val http = Http({ "test" }, { null })
            val t0 = System.currentTimeMillis()
            assertNull(withTimeoutOrNull(300) { http.get("http://127.0.0.1:${server.localPort}/") })
            assertTrue("attendu ${System.currentTimeMillis() - t0} ms", System.currentTimeMillis() - t0 < 5_000)
        }
    }

    @Test
    fun aPassCancelledWhileEnrichingStillAnnounces() = runBlocking {
        val done = mutableListOf<String>()
        val started = CompletableDeferred<Unit>()
        val job = launch(Dispatchers.Default) {
            announceThenMark({ started.complete(Unit); delay(60_000) }, { done += "notifie" }, { done += "note" })
            done += "suite"
        }
        started.await()
        job.cancelAndJoin()
        assertEquals(listOf("notifie", "note"), done)
    }

    @Test
    fun theAnnouncementDoesNotWaitForSlowExtras() = runBlocking {
        val done = mutableListOf<String>()
        val ok = withTimeoutOrNull(3_000) { announceThenMark({ delay(60_000) }, { done += "notifie" }, { done += "note" }, limitMs = 50); true }
        assertEquals(true, ok)
        assertEquals(listOf("notifie", "note"), done)
    }

    @Test
    fun nothingIsMarkedAnnouncedWithoutANotification() = runBlocking {
        var marked = false
        runCatching { announceThenMark({}, { error("pas de notification") }, { marked = true }) }
        assertFalse(marked)
    }

    private fun steam(id: String, title: String = "Jeu $id") = Offer(key = Offer.keyFor(Stores.STEAM, id, title), source = "steam", store = Stores.STEAM, storeId = id,
        title = title, url = "https://store.steampowered.com/app/$id", packageId = "1", keepable = true, end = now + 100 * h)

    @Test
    fun allSteamRatingsComeFromOneRequest() = runBlocking {
        val asked = mutableListOf<String>()
        val fetcher = object : Fetcher {
            override suspend fun get(url: String, withCookies: Boolean, accept: String): HttpResult {
                asked += url
                val body = """{"response":{"store_items":[
                    {"appid":10,"success":1,"reviews":{"summary_filtered":{"review_count":200,"percent_positive":97,"review_score":9}}},
                    {"appid":20,"success":1}]}}"""
                return HttpResult(200, if (url.contains("GetItems")) body else "{}")
            }
        }
        val found = Ratings.fetchAll(fetcher, listOf(steam("10"), steam("20"), steam("30")), emptyMap(), "FR", now)
        assertEquals(1, asked.size)
        assertTrue(asked.single().contains("GetItems"))
        assertEquals(97, found.getValue("app:10").percent)
        assertEquals(9, found.getValue("app:10").score)
        assertNull("sans avis : inconnue", found.getValue("app:20").percent)
        assertFalse("absent de la reponse : rien d'ecrit", "app:30" in found)
    }

    @Test
    fun aPassWhereEverySourceFailsIsNotNothingNew() {
        val st = Settings()
        fun r(name: String, ok: Boolean) = SourceResult(name, errors = if (ok) emptyList() else listOf("HTTP 500"), ok = ok)
        val down = listOf(r("EpicGames", false), r("GOG", false), r("Steam", false), r("GamerPower", false))
        // Les sources coupees rendent une liste vide « reussie » : elles ne comptent pas.
        assertTrue(Watcher.allSourcesDown(down + r(io.github.diaslamka.freegames.sources.EpicMobileSource.NAME, true) + r(io.github.diaslamka.freegames.sources.FabSource.NAME, true), st.copy(showMobile = false, showFab = false)))
        assertFalse("une seule suffit", Watcher.allSourcesDown(down.drop(1) + r("EpicGames", true), st))
    }

    private fun epic(id: String, end: Long = now + 100 * h) = Offer(key = "epic:$id", source = "EpicGames", store = Stores.EPIC, storeId = id, title = id,
        url = "https://store.epicgames.com/p/$id", keepable = true, end = end)

    private fun state(vararg offers: Offer, attempts: Map<String, Attempt> = emptyMap()) =
        AppState(offers = offers.associateBy { it.key }, attempts = attempts, settings = Settings(claimInBackground = true, claimSteam = true))

    @Test
    fun theRetryIsSetForTheTimeOfTheNextAttempt() {
        val a = epic("a")
        assertNull(BackgroundClaim.nextRetry(state(), now))
        assertEquals("un reste du passage : un quart d'heure", now + 15 * min, BackgroundClaim.nextRetry(state(a), now))
        val later = state(a, attempts = mapOf(a.key to Attempt(count = 1, lastAt = now, verdict = "failed", nextAt = now + 4 * h)))
        assertEquals(now + 4 * h, BackgroundClaim.nextRetry(later, now))
        assertNull("finie avant l'essai", BackgroundClaim.nextRetry(state(epic("a", end = now + h), attempts = later.attempts), now))
        val waiting = state(a, attempts = mapOf(a.key to Attempt(count = 1, lastAt = now, verdict = Verdicts.LOGIN, nextAt = null)))
        assertNull("un geste attendu n'est pas un essai promis", BackgroundClaim.nextRetry(waiting, now))
        assertNull(BackgroundClaim.nextRetry(later.copy(settings = later.settings.copy(claimInBackground = false)), now))
    }

    @Test
    fun aRetryThatCouldTryNothingDoesNotComeBackEveryQuarterHour() {
        val a = epic("a")
        assertEquals("la reprise n'a rien pu tenter", now + 4 * h, BackgroundClaim.nextRetry(state(a), now, stuck = true))
        val promised = state(a, attempts = mapOf(a.key to Attempt(count = 1, lastAt = now - h, verdict = "failed", nextAt = now + h)))
        assertEquals("une heure promise reste tenue", now + h, BackgroundClaim.nextRetry(promised, now, stuck = true))
        assertTrue(BackgroundClaim.triedSince(promised, now - 2 * h))
        assertFalse(BackgroundClaim.triedSince(promised, now))
    }

    @Test
    fun aFamilyThePhoneCannotServeNeverWakesIt() {
        val a = epic("a")
        val m = Member(id = "m1", name = "x", accounts = mapOf(Stores.EPIC to AccountState(Accounts.OK, now)))
        val taken = Attempt(count = 1, lastAt = now, verdict = Verdicts.CLAIMED)
        val s = state(a, attempts = mapOf(a.key to taken)).copy(family = listOf(m))
        assertEquals(now + 15 * min, BackgroundClaim.nextRetry(s, now, families = true))
        assertNull("WebView sans profils : familyTodo ne tenterait rien", BackgroundClaim.nextRetry(s, now, families = false))
    }

    @Test
    fun aSteamRetryLeavesTwentyMinutes() {
        val a = steam("10")
        val b = steam("20")
        val s = state(a, b, attempts = mapOf(a.key to Attempt(count = 1, lastAt = now, verdict = Verdicts.CLAIMED)))
        assertEquals(now + 20 * min, BackgroundClaim.nextRetry(s, now))
    }
}
