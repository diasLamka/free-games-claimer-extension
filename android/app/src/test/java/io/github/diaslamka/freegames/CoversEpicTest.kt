package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Covers
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.CoverNote
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.HttpResult
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Un jeu d'Epic sans jaquette (1.49.2) : un jeu obtenu par le PC dont l'offre a expire n'a plus d'image dans le flux. Sa
 * recherche par le titre sur Steam ne trouve rien pour un exclusif Epic : on lit la fiche de sa page, d'apres l'adresse.
 */
class CoversEpicTest {
    private val now = 1_800_000_000_000L
    private val h = 3_600_000L

    // La forme mesuree sur le contenu de la page de My Time at Sandrock, le 2026-12-17 (reduite aux champs lus).
    private val page = """{"pages":[{"data":{"hero":{"backgroundImageUrl":"https://cdn2.unrealengine.com/egs-mtas-s1-2560x1440-9c43.jpg","portraitBackgroundImageUrl":"https://cdn2.unrealengine.com/egs-mtas-s2-1200x1600-cf40.jpg"}},"_images_":["https://cdn2.unrealengine.com/logo-400x170.png","https://cdn2.unrealengine.com/shot-1920x1080.jpg"]}]}"""

    private fun fetcher(vararg routes: Pair<String, String>) = object : Fetcher {
        val calls = mutableListOf<String>()
        override suspend fun get(url: String, withCookies: Boolean, accept: String): HttpResult {
            calls += url
            val hit = routes.firstOrNull { url.contains(it.first) } ?: return HttpResult(404, "")
            return HttpResult(200, hit.second)
        }
    }

    private fun entry(url: String?) = LibraryEntry(store = Stores.EPIC, id = "sandrock", title = "My Time at Sandrock", url = url, ts = now - h)

    @Test
    fun theSlugComesFromTheStoreAddressInAnyLanguage() {
        assertEquals("my-time-at-sandrock", EpicSource.slugOf("https://store.epicgames.com/fr/p/my-time-at-sandrock?lang=fr"))
        assertEquals("my-time-at-sandrock", EpicSource.slugOf("https://store.epicgames.com/p/my-time-at-sandrock"))
        assertEquals("my-time-at-sandrock", EpicSource.slugOf("https://store.epicgames.com/en-US/p/my-time-at-sandrock#x"))
        assertEquals("some-pack", EpicSource.slugOf("https://store.epicgames.com/fr/bundles/some-pack"))
        assertNull(EpicSource.slugOf("https://www.gog.com/game/hades"))
        assertNull(EpicSource.slugOf("https://evil.test/?u=https://store.epicgames.com/p/x"))
        assertNull(EpicSource.slugOf(null))
    }

    @Test
    fun thePageGivesItsWideHeaderThenItsFirstImageThatIsNotALogo() {
        assertEquals("https://cdn2.unrealengine.com/egs-mtas-s1-2560x1440-9c43.jpg", EpicSource.contentImage(page))
        val noHero = """{"pages":[{"data":{},"_images_":["https://cdn2.unrealengine.com/logo.png","https://cdn2.unrealengine.com/shot.jpg"]}]}"""
        assertEquals("https://cdn2.unrealengine.com/shot.jpg", EpicSource.contentImage(noHero))
        assertNull(EpicSource.contentImage("""{"pages":[]}"""))
        assertNull(EpicSource.contentImage("pas du json"))
        assertNull(EpicSource.contentImage("""{"pages":[{"data":{"hero":{"backgroundImageUrl":"http://cdn.test/a.jpg"}}}]}"""))
    }

    @Test
    fun anEpicGameWithoutImageTakesTheImageOfItsOwnPageBeforeAnySteamSearch() = runBlocking {
        val s = AppState(library = mapOf("epic:sandrock" to entry("https://store.epicgames.com/fr/p/my-time-at-sandrock")))
        assertEquals(listOf("My Time at Sandrock"), Covers.missing(s, now))
        val f = fetcher("content/products/my-time-at-sandrock" to page)
        val next = Covers.refresh(f, s, now, "FR")
        assertEquals("https://cdn2.unrealengine.com/egs-mtas-s1-2560x1440-9c43.jpg", next.getValue("my time at sandrock").url)
        assertEquals(1, f.calls.size)
        assertFalse(f.calls.any { it.contains("storesearch") })
        // Trouvee, elle n'est plus a chercher.
        assertTrue(Covers.missing(s.copy(covers = next), now + 30 * 24 * h).isEmpty())
    }

    @Test
    fun aPageThatAnswersNothingFallsBackToTheSteamSearchAndAnEntryWithoutAddressGoesStraightThere() = runBlocking {
        val withUrl = AppState(library = mapOf("epic:sandrock" to entry("https://store.epicgames.com/fr/p/my-time-at-sandrock")))
        val f1 = fetcher()
        val next1 = Covers.refresh(f1, withUrl, now, "FR")
        assertNull(next1.getValue("my time at sandrock").url)
        assertTrue(f1.calls[0].contains("content/products/my-time-at-sandrock"))
        assertTrue(f1.calls[1].contains("storesearch"))

        val noUrl = AppState(library = mapOf("epic:sandrock" to entry(null)))
        val f2 = fetcher()
        Covers.refresh(f2, noUrl, now, "FR")
        assertTrue(f2.calls[0].contains("storesearch"))
        // Rien sur Steam non plus : le dernier recours est le nom de page que le titre donnerait chez Epic.
        assertEquals(2, f2.calls.size)
        assertTrue(f2.calls[1].contains("content/products/my-time-at-sandrock"))
    }

    // Mesure du 2026-12-18 : chez Epic « Master Crafted Edition », chez Steam « Anniversary Edition » ; la recherche Steam du titre d'Epic ne
    // trouve rien, et la fiche existe au nom de page que le titre donne.
    private val warhammer = "Warhammer 40,000: Space Marine - Master Crafted Edition"
    private val warhammerPage = """{"pages":[{"productName":"$warhammer","data":{"hero":{"backgroundImageUrl":"https://cdn2.unrealengine.com/egs-warhammer-s1-2560x1440-bd3f.jpg"}}}]}"""
    private fun warhammerState(store: String) = AppState(library = mapOf("$store:wh" to LibraryEntry(store = store, id = "wh", title = warhammer, url = null, ts = now - h)))

    @Test
    fun theSlugAnEpicTitleWouldGet() {
        assertEquals("warhammer-40000-space-marine-master-crafted-edition", EpicSource.slugGuess(warhammer))
        assertEquals("hades-ii", EpicSource.slugGuess("Hades II"))
        assertEquals("assassins-creed-valhalla", EpicSource.slugGuess("Assassin\u2019s Creed\u00ae Valhalla".replace("\u00ae", "")))
        assertEquals("pokemon-legends", EpicSource.slugGuess("Pok\u00e9mon Legends (Epic Games) Giveaway"))
        assertEquals("a-b", EpicSource.slugGuess("A: B!"))
        assertNull(EpicSource.slugGuess(""))
        assertNull(EpicSource.slugGuess(null))
        assertNull(EpicSource.slugGuess("!!!"))
    }

    @Test
    fun anEpicGameThatSteamCannotFindTakesTheImageOfThePageItsTitleSuggests() = runBlocking {
        val s = warhammerState(Stores.EPIC)
        assertEquals(listOf(warhammer), Covers.missing(s, now))
        val f = fetcher("content/products/warhammer-40000-space-marine-master-crafted-edition" to warhammerPage)
        val next = Covers.refresh(f, s, now, "FR")
        assertEquals("https://cdn2.unrealengine.com/egs-warhammer-s1-2560x1440-bd3f.jpg", next.getValue(io.github.diaslamka.freegames.model.Titles.normalise(warhammer)).url)
        assertTrue(Covers.missing(s.copy(covers = next), now + 30 * 24 * h).isEmpty())
    }

    @Test
    fun aGameFromAnotherStoreTakesTheEpicPageOfTheSameNameToo() = runBlocking {
        // Le cas mesure le 2026-12-18 sur un telephone : « Master Crafted Edition » est une offre d'Amazon Games, pas d'Epic.
        val f = fetcher("content/products/warhammer-40000-space-marine-master-crafted-edition" to warhammerPage)
        for (store in listOf(Stores.AMAZON, Stores.GOG, Stores.STEAM)) {
            val next = Covers.refresh(f, warhammerState(store), now, "FR")
            assertEquals(store, "https://cdn2.unrealengine.com/egs-warhammer-s1-2560x1440-bd3f.jpg", next.getValue(io.github.diaslamka.freegames.model.Titles.normalise(warhammer)).url)
        }
    }

    @Test
    fun aGuessedPageOfAnotherGameIsNeverTakenWhateverTheStore() = runBlocking {
        val other = """{"pages":[{"productName":"Warhammer 40,000: Space Marine 2","data":{"hero":{"backgroundImageUrl":"https://cdn2.unrealengine.com/other-2560x1440.jpg"}}}]}"""
        for (store in listOf(Stores.AMAZON, Stores.EPIC)) {
            val f = fetcher("content/products/warhammer-40000-space-marine-master-crafted-edition" to other)
            val next = Covers.refresh(f, warhammerState(store), now, "FR")
            assertNull(store, next.getValue(io.github.diaslamka.freegames.model.Titles.normalise(warhammer)).url)
        }
    }

    @Test
    fun anAddressOfAnotherStoresEntryIsNotTakenForAnEpicPage() = runBlocking {
        // Un jeu Steam qui porte une adresse Epic (un lien partage) : l'adresse n'est pas la sienne, seul le titre peut en deviner une.
        val steam = LibraryEntry(store = Stores.STEAM, id = "x", title = "Other Game", url = "https://store.epicgames.com/p/not-this-one", ts = now)
        val f = fetcher()
        Covers.refresh(f, AppState(library = mapOf("steam:x" to steam)), now, "FR")
        assertTrue(f.calls.none { it.contains("not-this-one") })
    }

    @Test
    fun aMissNotedByAnOlderSearchIsTriedAgainOnceTheSearchHasImproved() = runBlocking {
        // Le cas du 2026-12-18 : le passage d'avant la mise a jour avait note « introuvable » ; la semaine d'attente cachait la nouvelle recherche.
        val k = Titles.normalise(warhammer)
        val old = warhammerState(Stores.AMAZON).copy(covers = mapOf(k to CoverNote(now - 2 * h)))
        assertEquals(listOf(warhammer), Covers.missing(old, now))
        val f = fetcher("content/products/warhammer-40000-space-marine-master-crafted-edition" to warhammerPage)
        val next = Covers.refresh(f, old, now, "FR")
        assertEquals("https://cdn2.unrealengine.com/egs-warhammer-s1-2560x1440-bd3f.jpg", next.getValue(k).url)
        assertEquals(Covers.LOGIC_V, next.getValue(k).v)
    }

    @Test
    fun aMissOfTheCurrentSearchStillWaitsItsWeek() = runBlocking {
        val k = Titles.normalise(warhammer)
        val s = warhammerState(Stores.AMAZON)
        val missed = Covers.refresh(fetcher(), s, now, "FR")
        assertNull(missed.getValue(k).url)
        assertEquals(Covers.LOGIC_V, missed.getValue(k).v)
        val after = s.copy(covers = missed)
        assertTrue(Covers.missing(after, now + h).isEmpty())
        assertTrue(Covers.missing(after, now + 6 * 24 * h).isEmpty())
        assertEquals(listOf(warhammer), Covers.missing(after, now + 8 * 24 * h))
    }

    @Test
    fun aFoundImageIsNeverSearchedAgain() = runBlocking {
        val k = Titles.normalise(warhammer)
        val s = warhammerState(Stores.AMAZON).copy(covers = mapOf(k to CoverNote(now - 100 * 24 * h, "https://cdn2.unrealengine.com/x-2560x1440.jpg")))
        assertTrue(Covers.missing(s, now).isEmpty())
    }

    @Test
    fun theOffersOnShowComeBeforeTheRegisterInTheQueue() {
        val others = (1..20).associate { i -> "epic:g$i" to LibraryEntry(store = Stores.EPIC, id = "g$i", title = "Old Game $i", url = null, ts = now - i * h) }
        val offer = Offer(key = "luna:wh", source = "luna", store = Stores.AMAZON, title = warhammer, start = now - h, end = now + 24 * h, firstSeen = now - h, lastSeen = now)
        val s = AppState(library = others, offers = mapOf(offer.key to offer))
        val queue = Covers.missing(s, now)
        assertEquals(warhammer, queue.first())
        assertEquals(21, queue.size)
        assertTrue(queue.indexOf(warhammer) < Covers.PER_RUN)
    }

    @Test
    fun theDiagnosticCountsCoversWithoutNamingAnyGame() {
        val s = warhammerState(Stores.AMAZON)
        assertEquals(Covers.Stats(without = 1, queued = 1), Covers.stats(s, now))
        val missed = s.copy(covers = mapOf(Titles.normalise(warhammer) to CoverNote(now - h, null, null, Covers.LOGIC_V)))
        assertEquals(Covers.Stats(without = 1, queued = 0), Covers.stats(missed, now))
    }
}
