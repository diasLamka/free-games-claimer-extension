package io.github.diaslamka.freegames

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import io.github.diaslamka.freegames.data.Rules
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Tiles
import io.github.diaslamka.freegames.ui.GamesScreen
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Prendre un jeu d'ou on le voit (1.60.0) : un bouton sur la tuile, un « Tout recuperer » des deux, rien sur un jeu deja pris. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w360dp-h2000dp-xhdpi")
class ClaimFromHomeTest {
    @get:Rule
    val compose = createComposeRule()

    private val now = 1_790_000_000_000L
    private val context = ApplicationProvider.getApplicationContext<android.content.Context>()
    private val asked = mutableListOf<Set<String>>()

    private fun offer(id: String, title: String) = Offer(
        key = "${Stores.EPIC}:$id", source = "epic-api", store = Stores.EPIC, storeId = id, title = title,
        url = "https://store.epicgames.com/p/$id", keepable = true, end = now + 3 * 86_400_000L, firstSeen = now, lastSeen = now,
    )

    private fun show(state: AppState) = compose.setContent {
        FreeGamesTheme(dark = false) {
            GamesScreen(state, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = { asked += it }, onOpen = {}, onShare = {}, onAccounts = {})
        }
    }

    private fun state(vararg offers: Offer, library: Map<String, LibraryEntry> = emptyMap(), tiles: String = Tiles.CARDS) = AppState(
        offers = offers.associateBy { it.key }, library = library, settings = Settings(welcomeClosed = true, tiles = tiles),
    )

    private val button get() = context.getString(R.string.rec_claim).uppercase()
    private val all get() = context.getString(R.string.rec_claim_all).uppercase()

    @Test
    fun oneGameIsTakenFromItsTile() {
        show(state(offer("hades", "Hades")))
        compose.onNodeWithText(button).performClick()
        assertEquals(listOf(setOf("epic:hades")), asked)
        compose.onNodeWithText("$all (", substring = true).assertDoesNotExist()
    }

    @Test
    fun twoGamesAlsoOfferToTakeThemAll() {
        show(state(offer("hades", "Hades"), offer("tunic", "Tunic")))
        compose.onNodeWithText("$all (2)").performClick()
        assertEquals("tout : la liste vide, comme ailleurs dans l'appli", listOf(emptySet<String>()), asked)
    }

    @Test
    fun aGameAlreadyTakenHasNoButton() {
        val entry = LibraryEntry(Stores.EPIC, "hades", "Hades", ts = now - 3_600_000L)
        show(state(offer("hades", "Hades"), library = mapOf("epic:hades" to entry)))
        compose.onNodeWithText(button).assertDoesNotExist()
    }

    @Test
    fun withAStoreChosenTakeThemAllStaysOnThatStore() {
        val gog = offer("bounty", "Bounty").copy(key = "gog:bounty", store = Stores.GOG, storeId = "bounty", source = "gog")
        show(state(offer("hades", "Hades"), offer("tunic", "Tunic"), gog))
        compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(Stores.label(Stores.EPIC)) and androidx.compose.ui.test.hasClickAction())[0].performClick()
        compose.onNodeWithText("$all (2)").performClick()
        assertEquals(listOf(setOf("epic:hades", "epic:tunic")), asked)
    }

    @Test
    fun aGameSetAsideLeavesTheHomeAndIsNeverTakenOnItsOwn() {
        var kept = emptyList<String>()
        val s = state(offer("hades", "Hades"), offer("tunic", "Tunic"))
        compose.setContent {
            FreeGamesTheme(dark = false) {
                GamesScreen(s, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {}, onHidden = { kept = it })
            }
        }
        compose.onNodeWithContentDescription(context.getString(R.string.tonight_not_for_me) + " Hades").performClick()
        assertEquals(listOf("epic:hades"), kept)
        compose.onNodeWithText(context.getString(R.string.hidden_one, "Hades"), ignoreCase = true).assertExists()
        val hidden = s.copy(settings = s.settings.copy(hidden = kept))
        assertEquals(listOf("epic:tunic"), Rules.pending(hidden, now).map { it.key })
        assertEquals("un geste explicite reste possible", 2, Rules.pending(hidden, now, force = setOf("epic:hades")).size)
    }
}
