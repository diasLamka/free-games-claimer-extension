package io.github.diaslamka.freegames

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.width
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.data.RollCall
import io.github.diaslamka.freegames.data.RollCall.Answer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.ui.RollCallView
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** L'appel des magasins tient sur un telephone etroit : six cases de meme taille, qui disent leur reponse a TalkBack. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w360dp-h700dp-xhdpi")
class RollCallPanelTest {
    @get:Rule
    val compose = createComposeRule()

    private fun sixCells() {
        val names = RollCall.names(Settings(showMobile = true, showFab = true))
        val answers = names.mapIndexed { i, n -> n to if (i == 2) Answer.KO else Answer.OK }.toMap()
        compose.setContent { FreeGamesTheme(dark = false) { RollCallView(answers) } }
        val cells = compose.onAllNodes(hasContentDescription("OK", substring = true) or hasContentDescription("KO", substring = true))
        assertEquals(6, cells.fetchSemanticsNodes().size)
        val sizes = (0 until 6).map { cells[it].assertIsDisplayed().getUnclippedBoundsInRoot().let { b -> b.width.value.toInt() to b.height.value.toInt() } }
        assertEquals("toutes de meme hauteur", 1, sizes.map { it.second }.toSet().size)
        assertEquals("et lisibles", true, sizes.all { it.first >= 44 })
    }

    @Test
    fun francais() = sixCells()

    @Test
    @Config(qualifiers = "+de")
    fun allemand() = sixCells()

    @Test
    @Config(qualifiers = "+ar-ldrtl")
    fun arabe() = sixCells()
}
