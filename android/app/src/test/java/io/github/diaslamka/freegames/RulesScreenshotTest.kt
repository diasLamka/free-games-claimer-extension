package io.github.diaslamka.freegames

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.imageDecoderEnabled
import coil3.request.allowHardware
import com.github.takahirom.roborazzi.captureRoboImage
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Fact
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.AdaptiveFrame
import io.github.diaslamka.freegames.ui.GamesScreen
import io.github.diaslamka.freegames.ui.Group
import io.github.diaslamka.freegames.ui.TasteRules
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.util.Locale

/**
 * Les regles d'ecart Steam (1.50.0) en images : le reglage, et l'accueil avec un jeu ecarte et son bouton.
 *
 *   ./gradlew testDebugUnitTest -Pscreens=true --tests '*RulesScreenshotTest*'
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class)
class RulesScreenshotTest {
    @get:Rule
    val compose = createComposeRule()

    private val dir = System.getProperty("screenshots") ?: "build/screenshots"
    private val now = System.currentTimeMillis()

    @OptIn(coil3.annotation.DelicateCoilApi::class)
    @Before
    fun only() {
        assumeTrue(System.getProperty("fgc.screens") == "true")
        Locale.setDefault(Locale.FRANCE)
        SingletonImageLoader.setUnsafe { ctx -> ImageLoader.Builder(ctx).allowHardware(false).imageDecoderEnabled(false).build() }
    }

    private fun steam(id: String, title: String) = Offer(
        key = "${Stores.STEAM}:$id", source = "steam", store = Stores.STEAM, storeId = id, title = title, packageId = "p$id", url = "https://store.steampowered.com/app/$id",
        keepable = true, end = now + 3 * 86_400_000L, firstSeen = now, lastSeen = now,
    )

    private val reglages = Settings(minScore = 75, skipAdult = true, skipAi = true, skipTags = listOf(493, 1667), claimSteam = true)

    private val state: AppState by lazy {
        val hades = steam("1145360", "Hades")
        val bof = steam("222", "Navet Simulator")
        val nu = steam("333", "Soiree Privee")
        val horreur = steam("444", "Couloir Sombre")
        val ia = steam("1808500", "ARC Raiders")
        AppState(
            offers = listOf(hades, bof, nu, horreur, ia).associateBy { it.key },
            settings = reglages,
            facts = mapOf(
                "1145360" to Fact(now, 97, 289_240),
                "222" to Fact(now, 41, 3_200),
                "333" to Fact(now, 88, 900, desc = listOf(3)),
                "444" to Fact(now, 90, 1_500, tags = listOf(1667, 122)),
                "1808500" to Fact(now, 80, 12_000, ai = true, aiAt = now),
            ),
        )
    }

    private fun settle(ms: Long = 1500) {
        val end = System.currentTimeMillis() + ms
        while (System.currentTimeMillis() < end) {
            Thread.sleep(100)
            ShadowLooper.idleMainLooper()
            compose.mainClock.advanceTimeBy(100)
        }
    }

    private fun shoot(name: String, tab: Int, dark: Boolean, screen: @Composable () -> Unit) {
        compose.setContent { FreeGamesTheme(dark = dark) { AdaptiveFrame(tab, {}) { screen() } } }
        settle()
        compose.onRoot().captureRoboImage("$dir/$name.png")
    }

    @Test
    @Config(qualifiers = "fr-rFR-w411dp-h1100dp-xxhdpi")
    fun reglage() = shoot("R-1-reglage", 3, dark = false) {
        Column(Modifier.padding(14.dp)) { Group { TasteRules(reglages, onSettings = {}) } }
    }

    @Test
    @Config(qualifiers = "fr-rFR-w411dp-h1500dp-xxhdpi")
    fun accueil() = shoot("R-2-accueil", 0, dark = false) {
        GamesScreen(state, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }

    @Test
    @Config(qualifiers = "fr-rFR-w411dp-h1100dp-night-xxhdpi")
    fun reglageSombre() = shoot("R-3-reglage-sombre", 3, dark = true) {
        Column(Modifier.padding(14.dp)) { Group { TasteRules(reglages, onSettings = {}) } }
    }
}
