package io.github.diaslamka.freegames

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.GamesScreen
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** « A toi de jouer » (1.64.0) : ce qui attend un geste se regle depuis l'accueil, sans centre de recuperation. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w400dp-h2000dp")
class HomeTodoTest {
    @get:Rule
    val compose = createComposeRule()

    private val now = 1_790_000_000_000L
    private val context = ApplicationProvider.getApplicationContext<android.content.Context>()

    @Test
    fun aGameStuckOnACheckIsFinishedFromHome() {
        val asked = mutableListOf<Set<String>>()
        val o = Offer(
            key = "epic:hades", source = "epic-api", store = Stores.EPIC, storeId = "hades", title = "Hades",
            url = "https://store.epicgames.com/p/hades", keepable = true, end = now + 3 * 86_400_000L, firstSeen = now, lastSeen = now,
        )
        val s = AppState(offers = mapOf(o.key to o), attempts = mapOf(o.key to Attempt(count = 0, lastAt = now, verdict = Verdicts.CHALLENGE)), settings = Settings(welcomeClosed = true))
        compose.setContent {
            FreeGamesTheme(dark = false) {
                GamesScreen(s, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = { asked += it }, onOpen = {}, onShare = {}, onAccounts = {})
            }
        }
        compose.onNodeWithText(context.getString(R.string.todo_title), substring = true, ignoreCase = true).assertExists()
        compose.onNodeWithText(context.getString(R.string.help_finish), ignoreCase = true).performClick()
        assertEquals(listOf(setOf("epic:hades")), asked)
    }
}
