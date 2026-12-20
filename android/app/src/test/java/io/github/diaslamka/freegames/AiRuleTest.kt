package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Facts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Fact
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.HttpResult
import io.github.diaslamka.freegames.sources.get
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.text
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * La regle « IA generative » (1.54.0), le portage de test/ai-rule.test.mjs sur les memes pages
 * (test/fixtures/steam-ai-pages.json, mesure du 2026-12-20 : ARC Raiders declare, Hades non, Cyberpunk n'a que son bloc
 * « mature », un controle d'age, un appid inconnu qui renvoie vers la vitrine).
 */
class AiRuleTest {
    private val now = 1_790_540_000_000L
    private val jour = 24 * 3_600_000L
    private val pages = parseJson(File(System.getProperty("fixtures"), "steam-ai-pages.json").readText())

    private fun html(k: String): String = pages[k]["html"].text.orEmpty()
    private fun url(k: String): String = pages[k]["url"].text ?: Facts.aiUrl(pages[k]["appid"].text.orEmpty())

    private fun fiche(ai: Boolean? = null, aiAt: Long? = null, at: Long = now, desc: List<Int> = emptyList(), tags: List<Int> = emptyList(), percent: Int? = 90) =
        Fact(at = at, percent = percent, count = 5000, desc = desc, tags = tags, ai = ai, aiAt = aiAt)

    private fun steam(appid: String, title: String = "Jeu $appid") = Offer(
        key = Offer.keyFor(Stores.STEAM, appid, title), source = "steam", store = Stores.STEAM, storeId = appid, title = title,
        url = "https://store.steampowered.com/app/$appid", packageId = "p$appid", end = now + 86_400_000, keepable = true,
    )

    private fun etat(offers: List<Offer>, settings: Settings, facts: Map<String, Fact>) =
        AppState(offers = offers.associateBy { it.key }, settings = settings.copy(claimSteam = true), facts = facts)

    /** Steam qui sert la page demandee (par appid), et note ce qu'on lui a demande. */
    private class FauxPages(private val reponse: (String) -> HttpResult) : Fetcher {
        val appels = mutableListOf<Triple<String, Boolean, String>>()
        override suspend fun get(url: String, withCookies: Boolean, accept: String): HttpResult {
            appels += Triple(url, withCookies, accept)
            return reponse(url)
        }
    }

    private fun page(k: String, code: Int = 200) = HttpResult(code, html(k), url(k))

    /* ------------------------------------------------------------ la lecture d'une page */

    @Test
    fun aPageSaysDeclaredNothingOrNotRead() {
        assertEquals(true, Facts.readAi(html("ai"), url("ai")))
        assertEquals(false, Facts.readAi(html("clean"), url("clean")))
        assertEquals("le bloc « contenu mature » n'est pas une declaration d'IA", false, Facts.readAi(html("mature"), url("mature")))
    }

    @Test
    fun anAgeCheckAnUnknownGameOrAnEmptyPageIsNotReadNeverFalse() {
        assertNull(Facts.readAi(html("agecheck"), url("agecheck")))
        assertNull(Facts.readAi(html("storefront"), url("storefront")))
        assertNull(Facts.readAi("", ""))
        assertNull(Facts.readAi(null, null))
        assertNull("l'adresse finale suffit a ne pas lire", Facts.readAi(html("ai"), "https://store.steampowered.com/agecheck/app/1808500/"))
    }

    @Test
    fun theAddressIsTheEnglishPageOfTheGame() {
        assertEquals("https://store.steampowered.com/app/1808500/?l=english", Facts.aiUrl("1808500"))
    }

    /* ------------------------------------------------------------------ la regle */

    @Test
    fun theRuleIsOffByDefaultAndOnlyADeclaredPageSkips() {
        assertFalse(Settings().skipAi)
        assertFalse(Facts.active(Settings()))
        assertTrue(Facts.active(Settings(skipAi = true)))
        val s = Settings(skipAi = true)
        assertEquals(Facts.Reason.AI, Facts.verdict(fiche(ai = true, aiAt = now), s))
        assertNull(Facts.verdict(fiche(ai = false, aiAt = now), s))
        assertNull("page non lue : ne pas savoir n'ecarte personne", Facts.verdict(fiche(ai = null, aiAt = now), s))
        assertNull("pas encore lue", Facts.verdict(fiche(), s))
        assertNull(Facts.verdict(null, s))
        assertNull(Facts.verdict(Fact(at = now, none = true), s))
        assertNull("regle coupee", Facts.verdict(fiche(ai = true, aiAt = now), Settings(skipAi = false)))
    }

    @Test
    fun theOrderIsAdultThenAiThenTagThenScore() {
        val s = Settings(minScore = 90, skipAdult = true, skipAi = true, skipTags = listOf(493))
        val tout = fiche(ai = true, aiAt = now, percent = 10, desc = listOf(4), tags = listOf(493))
        assertEquals(Facts.Reason.ADULT, Facts.verdict(tout, s))
        assertEquals(Facts.Reason.AI, Facts.verdict(tout.copy(desc = emptyList()), s))
        assertEquals(Facts.Reason.TAG, Facts.verdict(tout.copy(desc = emptyList(), ai = false), s))
    }

    @Test
    fun aDeclaredGameStaysInTheListWithItsReason() {
        val arc = steam("1808500", "ARC Raiders")
        val s = etat(listOf(arc), Settings(skipAi = true), mapOf("1808500" to fiche(ai = true, aiAt = now)))
        assertEquals(listOf(arc.key), Facts.skipped(s, now).map { it.key })
        assertEquals(Facts.Reason.AI, Facts.skipReason(arc, s))
        assertTrue(io.github.diaslamka.freegames.data.Rules.pending(s, now).isEmpty())
        assertEquals(listOf(arc.key), io.github.diaslamka.freegames.data.Rules.pending(s, now, force = setOf(arc.key)).map { it.key })
    }

    /* --------------------------------------------------------------- quand lire une page */

    @Test
    fun aPageIsReadWhenMissingOrOld() {
        val ids = mapOf("1" to fiche())
        assertTrue(Facts.needsAi(ids, "1", now))
        assertFalse(Facts.needsAi(mapOf("1" to fiche(ai = false, aiAt = now - 29 * jour)), "1", now))
        assertTrue(Facts.needsAi(mapOf("1" to fiche(ai = false, aiAt = now - 31 * jour)), "1", now))
        assertFalse(Facts.needsAi(mapOf("1" to fiche(ai = true, aiAt = now - 10 * jour)), "1", now))
    }

    @Test
    fun anUnreadPageIsAskedAgainInThreeDaysNotEveryPass() {
        assertFalse(Facts.needsAi(mapOf("1" to fiche(ai = null, aiAt = now - 2 * jour)), "1", now))
        assertTrue(Facts.needsAi(mapOf("1" to fiche(ai = null, aiAt = now - 4 * jour)), "1", now))
    }

    @Test
    fun noPageIsReadWithoutAFicheOrForAnUnknownGame() {
        assertFalse(Facts.needsAi(emptyMap(), "1", now))
        assertFalse(Facts.needsAi(mapOf("1" to Fact(at = now, none = true)), "1", now))
    }

    @Test
    fun wantedAiTakesTenGamesAtMostAndSkipsWhatIsFresh() {
        val ids = (5000 until 5025).map { it.toString() }
        val facts = ids.associateWith { fiche() } + ("9999" to fiche(ai = false, aiAt = now - jour))
        val s = etat(ids.map { steam(it) } + steam("9999"), Settings(skipAi = true), facts)
        val voulues = Facts.wantedAi(s, now)
        assertEquals(Facts.AI_PER_RUN, voulues.size)
        assertFalse("9999" in voulues)
    }

    /* ------------------------------------------------------------------ fetchAi */

    @Test
    fun everyPageIsReadOneByOneWithoutCookiesAndWithAPause() = runBlocking {
        val faux = FauxPages { u -> if ("1808500" in u) page("ai") else page("clean") }
        val pauses = mutableListOf<Long>()
        val facts = mapOf("1808500" to fiche(percent = 80), "1145360" to fiche(percent = 97))
        val lu = Facts.fetchAi(faux, facts, listOf("1808500", "1145360"), now) { pauses += it }
        assertEquals(listOf(Facts.aiUrl("1808500"), Facts.aiUrl("1145360")), faux.appels.map { it.first })
        assertTrue("jamais les cookies de Steam du telephone", faux.appels.none { it.second })
        assertTrue(faux.appels.all { it.third == "text/html" })
        assertEquals("une pause entre deux pages, pas avant la premiere", listOf(Facts.AI_PAUSE_MS), pauses)
        assertEquals(true, lu.getValue("1808500").ai)
        assertEquals(now, lu.getValue("1808500").aiAt)
        assertEquals("le reste de la fiche ne bouge pas", 80, lu.getValue("1808500").percent)
        assertEquals(false, lu.getValue("1145360").ai)
    }

    @Test
    fun anUnreadPageStoresNullAndSkipsNobody() = runBlocking {
        val faux = FauxPages { u -> if (u.contains("/1/")) page("agecheck") else page("storefront") }
        val lu = Facts.fetchAi(faux, mapOf("1" to fiche(), "2" to fiche()), listOf("1", "2"), now) {}
        assertNull(lu.getValue("1").ai)
        assertNull(lu.getValue("2").ai)
        assertEquals(now, lu.getValue("1").aiAt)
        assertNull(Facts.verdict(lu.getValue("1"), Settings(skipAi = true)))
        assertFalse(Facts.needsAi(lu, "1", now + jour))
        assertTrue(Facts.needsAi(lu, "1", now + 4 * jour))
    }

    @Test
    fun anOrdinaryRefusalIsAnUnreadPage() = runBlocking {
        val lu = Facts.fetchAi(FauxPages { HttpResult(404, "") }, mapOf("1" to fiche()), listOf("1"), now) {}
        assertNull(lu.getValue("1").ai)
        assertEquals(now, lu.getValue("1").aiAt)
    }

    @Test
    fun aBreathlessSteamOrNoNetworkStopsTheRunAndWritesNothing() = runBlocking {
        val facts = mapOf("1" to fiche(), "2" to fiche())
        for (reponse in listOf<(String) -> HttpResult>({ HttpResult(429, "") }, { HttpResult(503, "") }, { throw java.io.IOException("reseau coupe") })) {
            val faux = FauxPages(reponse)
            val lu = Facts.fetchAi(faux, facts, listOf("1", "2"), now) {}
            assertEquals("on n'insiste pas sur la deuxieme page", 1, faux.appels.size)
            assertTrue(lu.isEmpty())
        }
    }

    @Test
    fun aBreakdownAfterSomePagesKeepsWhatWasRead() = runBlocking {
        var n = 0
        val faux = FauxPages { n += 1; if (n == 2) throw java.io.IOException("reseau coupe") else page("ai") }
        val lu = Facts.fetchAi(faux, mapOf("1" to fiche(), "2" to fiche(), "3" to fiche()), listOf("1", "2", "3"), now) {}
        assertEquals(setOf("1"), lu.keys)
        assertEquals(true, lu.getValue("1").ai)
    }

    @Test
    fun noRequestForAGameWithoutAFiche() = runBlocking {
        val faux = FauxPages { page("ai") }
        val lu = Facts.fetchAi(faux, mapOf("7" to Fact(at = now, none = true)), listOf("7", "8"), now) {}
        assertTrue(faux.appels.isEmpty())
        assertTrue(lu.isEmpty())
    }

    /* -------------------------------------------- la declaration survit a la relecture */

    @Test
    fun readingTheScoreAgainKeepsWhatThePageSaidAboutAi() {
        val avant = mapOf("1" to fiche(ai = true, aiAt = now - 5 * jour, at = now - 15 * jour))
        val apres = Facts.stored(avant, mapOf("1" to fiche(percent = 60)))
        assertEquals(60, apres.getValue("1").percent)
        assertEquals(true, apres.getValue("1").ai)
        assertEquals(now - 5 * jour, apres.getValue("1").aiAt)
    }

    @Test
    fun aGameBecomingUnknownLosesItsDeclaration() {
        val apres = Facts.stored(mapOf("1" to fiche(ai = true, aiAt = now)), mapOf("1" to Fact(at = now, none = true)))
        assertTrue(apres.getValue("1").none)
        assertNull(apres.getValue("1").ai)
    }

    @Test
    fun storingDeclarationsTouchesOnlyTheFichesAlreadyThere() {
        val avant = mapOf("1" to fiche(percent = 80), "2" to Fact(at = now, none = true))
        val apres = Facts.storedAi(avant, mapOf("1" to fiche(ai = true, aiAt = now, percent = 1), "2" to fiche(ai = true, aiAt = now), "3" to fiche(ai = true, aiAt = now)))
        assertEquals(80, apres.getValue("1").percent)
        assertEquals(true, apres.getValue("1").ai)
        assertTrue(apres.getValue("2").none)
        assertFalse("3" in apres)
    }

    @Test
    fun anOldStoredFicheWithoutTheAiFieldsStillReads() {
        val f = kotlinx.serialization.json.Json { ignoreUnknownKeys = true }.decodeFromString(Fact.serializer(), """{"at":5,"percent":90,"count":10}""")
        assertNull(f.ai)
        assertNull(f.aiAt)
    }
}
