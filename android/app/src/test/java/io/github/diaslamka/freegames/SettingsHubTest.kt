package io.github.diaslamka.freegames

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.ui.SECTION_CLAIMING
import io.github.diaslamka.freegames.ui.SettingsScreen
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Les reglages sont un menu (1.32.0) : une liste de rubriques avec leur resume, et une page par rubrique. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = Application::class, qualifiers = "w400dp-h3000dp")
class SettingsHubTest {
    @get:Rule
    val compose = createComposeRule()

    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private fun str(id: Int) = context.getString(id)

    private fun show() = compose.setContent {
        FreeGamesTheme(dark = false) {
            SettingsScreen(AppState(), 1_790_000_000_000L, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {})
        }
    }

    /** Touche le titre d'une rubrique pliee (« // VEILLE »). */
    private fun unfold(title: Int) = compose.onNodeWithText("// " + str(title).uppercase()).performClick()

    @Test
    fun theSettingsOpenOnAMenuNotOnALongList() {
        show()
        for (title in listOf(R.string.hub_stores, R.string.section_notifications, R.string.section_display, R.string.hub_advanced)) {
            compose.onNodeWithText(str(title)).assertExists()
        }
        // Aucun interrupteur du menu n'est affiche : ils vivent dans les pages.
        compose.onNodeWithText(str(R.string.set_wifi_only), ignoreCase = true).assertDoesNotExist()
    }

    @Test
    fun aRowOpensItsPageAndBackReturnsToTheMenu() {
        show()
        compose.onNodeWithText(str(R.string.hub_advanced)).performClick()
        unfold(R.string.section_watch)
        compose.onNodeWithText(str(R.string.set_frequency), ignoreCase = true).assertExists()
        compose.onNodeWithContentDescription(str(R.string.back)).performClick()
        compose.onNodeWithText(str(R.string.set_frequency), ignoreCase = true).assertDoesNotExist()
        compose.onNodeWithText(str(R.string.hub_advanced)).assertExists()
    }

    /** Une page de plusieurs rubriques est un sommaire (1.73.0) : rien n'est ouvert avant qu'on le touche, et un second toucher referme. */
    @Test
    fun theAdvancedPageOpensFoldedAndEachTitleTogglesItsOwnPart() {
        show()
        compose.onNodeWithText(str(R.string.hub_advanced)).performClick()
        compose.onNodeWithText(str(R.string.set_frequency), ignoreCase = true).assertDoesNotExist()
        compose.onNodeWithText(str(R.string.import_backup), ignoreCase = true).assertDoesNotExist()
        unfold(R.string.section_watch)
        compose.onNodeWithText(str(R.string.set_frequency), ignoreCase = true).assertExists()
        compose.onNodeWithText(str(R.string.import_backup), ignoreCase = true).assertDoesNotExist()
        unfold(R.string.section_watch)
        compose.onNodeWithText(str(R.string.set_frequency), ignoreCase = true).assertDoesNotExist()
    }

    /** Les comptes, qu'on vient regarder, sont deja ouverts ; la recuperation attend. */
    @Test
    fun theStoresPageShowsTheAccountsFirst() {
        show()
        compose.onNodeWithText(str(R.string.hub_stores)).performClick()
        compose.onAllNodesWithText(str(R.string.login), ignoreCase = true).onFirst().assertExists()
        compose.onNodeWithText(str(R.string.set_claim_on_open), ignoreCase = true).assertDoesNotExist()
        unfold(R.string.section_claiming)
        compose.onNodeWithText(str(R.string.set_claim_on_open), ignoreCase = true).assertExists()
    }

    /** Le risque GOG et Steam : en entier au moment d'activer, puis rappele en une ligne tant que c'est actif. */
    @Test
    @Config(qualifiers = "fr-w400dp-h3000dp")
    fun theRiskOfGogIsRecalledOnlyWhileItIsOn() {
        var s by mutableStateOf(AppState())
        compose.setContent {
            FreeGamesTheme(dark = false) {
                SettingsScreen(s, 1_790_000_000_000L, onLogin = {}, onSettings = { c -> s = s.copy(settings = c(s.settings)) }, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = listOf(SECTION_CLAIMING))
            }
        }
        compose.onNodeWithText(str(R.string.set_gog_hint)).assertDoesNotExist()
        val row = compose.onNodeWithText(str(R.string.set_gog), ignoreCase = true).fetchSemanticsNode().boundsInRoot
        compose.onAllNodes(hasText(str(R.string.toggle_on), ignoreCase = true) and SemanticsMatcher("sur la ligne") { it.boundsInRoot.center.y in (row.top - 20f)..(row.bottom + 20f) }).onFirst().performClick()
        compose.onNodeWithText(str(R.string.gog_warning_text)).assertExists()
        assertTrue(!s.settings.claimGog)
        compose.onNodeWithText(str(R.string.steam_warning_ok), ignoreCase = true).performClick()
        assertTrue(s.settings.claimGog)
        compose.onNodeWithText(str(R.string.set_gog_hint)).assertExists()
    }

    @Test
    fun eachRowSaysInOneLineWhatIsSet() {
        show()
        compose.onNodeWithText(context.getString(R.string.hub_accounts, 0, 4)).assertExists()
    }

    /** Un choix long pousse contre le titre ne lui laissait qu'une lettre par ligne (vu en capture, 1.58.0). */
    @Test
    @Config(qualifiers = "fr-w360dp-h3000dp")
    fun theLongChargeChoiceLeavesItsTitleOnOneLine() {
        compose.setContent {
            FreeGamesTheme(dark = false) {
                SettingsScreen(AppState(settings = Settings(chargingPreferred = true)), 1_790_000_000_000L, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {})
            }
        }
        compose.onNodeWithText(str(R.string.hub_advanced)).performClick()
        unfold(R.string.section_watch)
        compose.onAllNodesWithText(str(R.string.hub_advanced), ignoreCase = true).onLast().performClick()
        val b = compose.onNodeWithText(str(R.string.set_charge).uppercase()).getUnclippedBoundsInRoot()
        assertTrue("titre haut de ${b.bottom - b.top}", b.bottom - b.top < 40.dp)
    }
}
