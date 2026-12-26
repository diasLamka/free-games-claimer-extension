package io.github.diaslamka.freegames

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.AdaptiveFrame
import io.github.diaslamka.freegames.ui.GamesScreen
import io.github.diaslamka.freegames.ui.WELCOME_TAG
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** La premiere mise en route tient sur une page (1.60.0) : la carte entiere, barre du bas comprise, sur un petit telephone. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w360dp-h700dp-xhdpi")
class WelcomeFitTest {
    @get:Rule
    val compose = createComposeRule()

    private val now = 1_790_000_000_000L

    private fun vide() = AppState(
        settings = Settings(welcomeSeen = true),
        accounts = mapOf(Stores.EPIC to AccountState(status = Accounts.UNKNOWN, checkedAt = now)),
    )

    private fun fits() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        compose.setContent {
            FreeGamesTheme(dark = false) {
                AdaptiveFrame(0, {}) {
                    GamesScreen(vide(), now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
                }
            }
        }
        // Une etape apres l'autre : chacune doit tenir, la barre du bas (70 dp au plus) restant visible.
        for (title in listOf(R.string.welcome_stores_title, R.string.welcome_health_title, R.string.welcome_first_title)) {
            val node = compose.onNodeWithText(context.getString(title).uppercase())
            if (title != R.string.welcome_stores_title) node.performClick()
            compose.waitForIdle()
            val bottom = compose.onNodeWithTag(WELCOME_TAG).getUnclippedBoundsInRoot().bottom
            assertTrue("$title : la carte finit a $bottom", bottom <= 630.dp)
        }
    }

    @Test
    fun francais() = fits()

    @Test
    @Config(qualifiers = "+de")
    fun allemand() = fits()

    @Test
    @Config(qualifiers = "+vi")
    fun vietnamien() = fits()
}
