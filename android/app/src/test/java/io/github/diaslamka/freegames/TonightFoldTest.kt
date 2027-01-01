package io.github.diaslamka.freegames

import android.app.Application
import android.content.Context
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.ClaimedScreen
import io.github.diaslamka.freegames.ui.TonightActions
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** « Ce soir je joue a... » est plie dans Butin (1.73.0) : les jeux recuperes passent devant, et l'ouvrir se retient. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = Application::class, qualifiers = "w400dp-h3000dp")
class TonightFoldTest {
    @get:Rule
    val compose = createComposeRule()

    private val now = 1_790_000_000_000L
    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private fun str(id: Int) = context.getString(id)
    private fun ui() = context.getSharedPreferences("ui", Context.MODE_PRIVATE)
    private val state = AppState(library = mapOf("epic:hades" to LibraryEntry(Stores.EPIC, "hades", "Hades", ts = now)))

    private fun title() = compose.onNodeWithText("// " + str(R.string.tonight_title).uppercase())

    @Test
    fun itWaitsFoldedAndRemembersThatItWasOpened() {
        compose.setContent { FreeGamesTheme(dark = false) { ClaimedScreen(state, onOpen = {}, now = now) } }
        compose.onNodeWithText(str(R.string.together_share), ignoreCase = true).assertDoesNotExist()
        title().performClick()
        compose.onNodeWithText(str(R.string.together_share), ignoreCase = true).assertExists()
        assertTrue(ui().getBoolean("tonight", false))
    }

    @Test
    fun theTwoFiltersAreChipsThatKeepTheOtherChoices() {
        val asked = mutableListOf<Triple<String, Boolean, Boolean>>()
        compose.setContent {
            FreeGamesTheme(dark = false) {
                ClaimedScreen(state, onOpen = {}, now = now, tonight = TonightActions(onSettings = { t, d, c -> asked += Triple(t, d, c) }), tonightOpen = true)
            }
        }
        compose.onNodeWithText(str(R.string.tonight_deck), ignoreCase = true).performClick()
        compose.onNodeWithText(str(R.string.tonight_coop_only), ignoreCase = true).performClick()
        assertEquals(listOf(Triple(state.tonight.time, true, false), Triple(state.tonight.time, false, true)), asked)
    }
}
