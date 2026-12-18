package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Facts
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Fact
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Rating
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.HttpResult
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.get
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.text
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.net.URLDecoder

/**
 * Les regles d'ecart Steam (1.50.0) : les memes verdicts que test/taste-rules.test.mjs, sur la meme capture de Steam
 * (test/fixtures/steam-getitems-rules.json, 2026-12-18 : Hades 97 % sur 289 240 avis, Baldur's Gate 3 [1, 2, 5],
 * Black Myth: Wukong [2, 5], un appid inconnu).
 */
class FactsTest {
    private val now = 1_790_540_000_000L
    private val capture = File(System.getProperty("fixtures"), "steam-getitems-rules.json").readText()
    private val lues = Facts.parse(capture, now).toMap()

    private fun fiche(percent: Int? = 90, count: Int = 5000, desc: List<Int> = emptyList(), tags: List<Int> = emptyList()) =
        Fact(at = now, percent = percent, count = count, desc = desc, tags = tags)

    private fun steam(appid: String, title: String = "Jeu $appid") = Offer(
        key = Offer.keyFor(Stores.STEAM, appid, title), source = "steam", store = Stores.STEAM, storeId = appid, title = title,
        url = "https://store.steampowered.com/app/$appid", packageId = "p$appid", end = now + 86_400_000, keepable = true,
    )

    private fun etat(offers: List<Offer>, settings: Settings, facts: Map<String, Fact> = emptyMap()) =
        AppState(offers = offers.associateBy { it.key }, settings = settings.copy(claimSteam = true), facts = facts)

    /* ------------------------------------------------------------ la capture */

    @Test
    fun theCaptureIsReadLikeTheExtensionReadsIt() {
        val hades = lues.getValue("1145360")
        assertEquals(97, hades.percent)
        assertEquals(289_240, hades.count)
        assertTrue(hades.desc.isEmpty())
        assertTrue(hades.tags.isNotEmpty() && hades.tags.size <= 20)
        assertTrue("Roguelike est une etiquette de Hades", 1716 in hades.tags)
        assertEquals(listOf(1, 2, 5), lues.getValue("1086940").desc)
        assertEquals(listOf(2, 5), lues.getValue("2358720").desc)
        assertTrue("un appid inconnu : success 15, rien d'autre", lues.getValue("99999999").none)
    }

    @Test
    fun anUnreadableAnswerGivesNothing() {
        assertTrue(Facts.parse("{}", now).isEmpty())
        assertTrue(Facts.parse("""{"response":{}}""", now).isEmpty())
        assertTrue(Facts.parse("""{"response":{"store_items":[{"success":1},{"id":0,"success":1},{"id":"x","success":1}]}}""", now).isEmpty())
    }

    @Test
    fun theFlatReviewShapeIsStillRead() {
        val f = Facts.parse("""{"response":{"store_items":[{"id":7,"success":1,"reviews":{"percent_positive":71.6,"review_count":300},"tagids":[1667]}]}}""", now).toMap().getValue("7")
        assertEquals(72, f.percent)
        assertEquals(300, f.count)
        assertEquals(listOf(1667), f.tags)
    }

    @Test
    fun theUrlAsksForReviewsAndTags() {
        val u = Facts.url(listOf("1145360", "1086940"), "FR")
        val input = parseJson(URLDecoder.decode(u.substringAfter("input_json="), "UTF-8"))
        assertEquals(2, input["ids"].arr!!.size)
        assertTrue(u.startsWith("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/"))
        assertTrue(URLDecoder.decode(u, "UTF-8").contains("\"include_reviews\":true"))
        assertTrue(Facts.url(listOf("1"), "zz").contains("FR"))
    }

    /* ----------------------------------------------------------- les verdicts */

    @Test
    fun aGameWithNoRuleIsNeverSkipped() {
        val s = Settings()
        assertFalse(Facts.active(s))
        assertNull(Facts.verdict(fiche(percent = 5, desc = listOf(3), tags = listOf(493)), s))
    }

    @Test
    fun theScoreRuleNeedsEnoughReviews() {
        val s = Settings(minScore = 70)
        assertEquals(Facts.Reason.LOW_SCORE, Facts.verdict(fiche(percent = 69), s))
        assertNull(Facts.verdict(fiche(percent = 70), s))
        assertNull("sous vingt avis, la note ne compte pas", Facts.verdict(fiche(percent = 10, count = 19), s))
        assertEquals(Facts.Reason.LOW_SCORE, Facts.verdict(fiche(percent = 10, count = 20), s))
        assertNull("une note absente n'ecarte rien", Facts.verdict(fiche(percent = null), s))
    }

    @Test
    fun theAdultRuleReadsDescriptorsThreeAndFourOnly() {
        val s = Settings(skipAdult = true)
        assertEquals(Facts.Reason.ADULT, Facts.verdict(fiche(desc = listOf(3)), s))
        assertEquals(Facts.Reason.ADULT, Facts.verdict(fiche(desc = listOf(2, 4)), s))
        assertNull("Baldur's Gate 3, [1, 2, 5]", Facts.verdict(lues.getValue("1086940"), s))
        assertNull("Black Myth: Wukong, [2, 5]", Facts.verdict(lues.getValue("2358720"), s))
        assertNull(Facts.verdict(fiche(desc = listOf(3)), Settings(skipAdult = false)))
    }

    @Test
    fun theTagRuleSkipsWhenOneAvoidedTagIsThere() {
        val s = Settings(skipTags = listOf(493, 1667))
        assertEquals(Facts.Reason.TAG, Facts.verdict(fiche(tags = listOf(122, 493)), s))
        assertEquals(Facts.Reason.TAG, Facts.verdict(fiche(tags = listOf(1667)), s))
        assertNull(Facts.verdict(fiche(tags = listOf(122, 1716)), s))
        assertNull(Facts.verdict(lues.getValue("1145360"), s))
    }

    @Test
    fun theOrderIsAdultThenTagThenScore() {
        val s = Settings(minScore = 90, skipAdult = true, skipTags = listOf(493))
        val tout = fiche(percent = 10, desc = listOf(4), tags = listOf(493))
        assertEquals(Facts.Reason.ADULT, Facts.verdict(tout, s))
        assertEquals(Facts.Reason.TAG, Facts.verdict(tout.copy(desc = emptyList()), s))
        assertEquals(Facts.Reason.LOW_SCORE, Facts.verdict(tout.copy(desc = emptyList(), tags = emptyList()), s))
    }

    @Test
    fun aGameSteamDoesNotKnowIsNeverSkipped() {
        val s = Settings(minScore = 99, skipAdult = true, skipTags = listOf(493))
        assertNull(Facts.verdict(null, s))
        assertNull(Facts.verdict(lues.getValue("99999999"), s))
    }

    @Test
    fun presetsToggleAllTheirTags() {
        val idle = Facts.PRESETS.first { it.key == "idle" }
        var s = Settings()
        assertFalse(Facts.isOn(s, idle))
        s = s.copy(skipTags = Facts.toggled(s, idle, true))
        assertEquals(setOf(615955, 379975), s.skipTags.toSet())
        assertTrue(Facts.isOn(s, idle))
        s = s.copy(skipTags = Facts.toggled(s, Facts.PRESETS.first { it.key == "horror" }, true))
        s = s.copy(skipTags = Facts.toggled(s, idle, false))
        assertEquals(listOf(1667), s.skipTags)
        assertEquals("horror", Facts.skippedPreset(fiche(tags = listOf(1667, 122)), s)!!.key)
    }

    /* --------------------------------------------------- ce qui est recupere */

    @Test
    fun pendingLeavesSkippedGamesUnlessForced() {
        val hades = steam("1145360", "Hades")
        val bg3 = steam("1086940", "Baldurs Gate 3")
        val s = etat(listOf(hades, bg3), Settings(skipAdult = true, minScore = 98), lues)
        // Hades : 97 % sous 98 % -> ecarte ; Baldur's Gate 3 : 96 % aussi.
        assertTrue(Rules.pending(s, now).isEmpty())
        assertEquals(listOf(hades.key), Rules.pending(s, now, force = setOf(hades.key)).map { it.key })
        assertEquals(setOf(hades.key, bg3.key), Facts.skipped(s, now).map { it.key }.toSet())
    }

    @Test
    fun pendingIsUntouchedWithoutRulesOrWithoutFacts() {
        val hades = steam("1145360", "Hades")
        assertEquals(1, Rules.pending(etat(listOf(hades), Settings(), lues), now).size)
        assertEquals("pas encore lu : rien n'est ecarte", 1, Rules.pending(etat(listOf(hades), Settings(minScore = 99)), now).size)
        assertTrue(Facts.skipped(etat(listOf(hades), Settings(), lues), now).isEmpty())
    }

    @Test
    fun aGameYouAlreadyHaveIsNotOfferedAgain() {
        val hades = steam("1145360", "Hades")
        val s = etat(listOf(hades), Settings(minScore = 99), lues).copy(
            library = mapOf(Rules.libraryKeyOf(hades) to LibraryEntry(Stores.STEAM, "1145360", "Hades", ts = now)),
        )
        assertTrue(Facts.skipped(s, now).isEmpty())
    }

    @Test
    fun aTitleFromAnotherStoreUsesTheAppIdOfItsRating() {
        val epic = Offer(key = "epic:hades", source = "epic", store = Stores.EPIC, storeId = "hades", title = "Hades", url = "https://x.test/hades", end = now + 86_400_000, keepable = true)
        val s = etat(listOf(epic), Settings(minScore = 99), lues).copy(
            ratings = mapOf("t:${epic.normalisedTitle}" to Rating(now, percent = 97, appid = "1145360")),
        ).let { it.copy(settings = it.settings.copy(claimEpic = true)) }
        assertEquals(Facts.Reason.LOW_SCORE, Facts.skipReason(epic, s))
        assertTrue(Rules.pending(s, now).isEmpty())
    }

    /* ------------------------------------------------------------- la lecture */

    @Test
    fun onlyFreshOrMissingFactsAreWanted() {
        val a = steam("1145360")
        val b = steam("1086940")
        val c = steam("99999999")
        val s = etat(
            listOf(a, b, c), Settings(skipAdult = true),
            mapOf(
                "1145360" to Fact(at = now - 13 * 24 * 3_600_000L, percent = 97, count = 10),
                "1086940" to Fact(at = now - 15 * 24 * 3_600_000L, percent = 96, count = 10),
                "99999999" to Fact(at = now - 4 * 24 * 3_600_000L, none = true),
            ),
        )
        assertEquals(listOf("1086940", "99999999"), Facts.wanted(s, now).sorted())
        assertTrue("un jeu que Steam ne rend pas se redemande dans trois jours, pas avant", Facts.wanted(s.copy(facts = s.facts + ("99999999" to Fact(at = now - 2 * 24 * 3_600_000L, none = true))), now).none { it == "99999999" })
    }

    @Test
    fun thingsTheAppCannotClaimAreNotRead() {
        val s = etat(listOf(steam("1145360")), Settings(skipAdult = true, claimSteam = false)).copy(settings = Settings(skipAdult = true, claimSteam = false))
        assertTrue(Facts.wanted(s, now).isEmpty())
    }

    private class FauxSteam(private val capture: String, private val code: Int = 200, private val panne: Boolean = false) : Fetcher {
        val appels = mutableListOf<Pair<String, Boolean>>()
        override suspend fun get(url: String, withCookies: Boolean, accept: String): HttpResult {
            appels += url to withCookies
            if (panne) throw java.io.IOException("reseau coupe")
            return HttpResult(code, capture)
        }
    }

    @Test
    fun oneRequestWithoutCookiesStoresOnlyWhatWasAsked() = runBlocking {
        val steam = FauxSteam(capture)
        val found = Facts.fetch(steam, listOf("1145360", "1086940", "99999999"), now, "FR")!!
        assertEquals(1, steam.appels.size)
        assertFalse(steam.appels.single().second)
        assertEquals(setOf("1145360", "1086940", "99999999"), found.keys)
        // La capture porte aussi 2358720 : il n'a pas ete demande, il n'entre pas.
        assertNull(Facts.fetch(steam, listOf("1145360"), now, "FR")!!["2358720"])
        assertTrue(found.getValue("99999999").none)
    }

    @Test
    fun aSteamThatDoesNotAnswerChangesNothing() = runBlocking {
        assertNull(Facts.fetch(FauxSteam(capture, code = 500), listOf("1145360"), now, "FR"))
        assertNull(Facts.fetch(FauxSteam(capture, panne = true), listOf("1145360"), now, "FR"))
        assertNull(Facts.fetch(FauxSteam("pas du json"), listOf("1145360"), now, "FR"))
        assertNotNull(Facts.fetch(FauxSteam(capture), emptyList(), now, "FR"))
    }

    @Test
    fun theMemoryStaysBounded() {
        val many = (1..450).associate { it.toString() to Fact(at = it.toLong()) }
        val kept = Facts.trimmed(many)
        assertEquals(Facts.MAX_ENTRIES, kept.size)
        assertTrue("450" in kept && "51" in kept && "50" !in kept)
    }
}
