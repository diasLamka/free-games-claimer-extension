package io.github.diaslamka.freegames

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.imageDecoderEnabled
import coil3.request.allowHardware
import com.github.takahirom.roborazzi.captureRoboImage
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.AdaptiveFrame
import io.github.diaslamka.freegames.ui.GamesScreen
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
 * Le parcours d'accueil (1.51.0) en images : une installation vide, puis une installation dont tout est fait.
 *
 *   ./gradlew testDebugUnitTest -Pscreens=true --tests '*WelcomeScreenshotTest*'
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class)
class WelcomeScreenshotTest {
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

    private fun libre(id: String, title: String) = Offer(
        key = "${Stores.EPIC}:$id", source = "epic", store = Stores.EPIC, storeId = id, title = title, url = "https://store.epicgames.com/p/$id",
        keepable = true, end = now + 3 * 86_400_000L, firstSeen = now, lastSeen = now,
    )

    private val vide: AppState by lazy {
        AppState(
            offers = listOf(libre("hades", "Hades")).associateBy { it.key },
            settings = Settings(welcomeSeen = true),
            accounts = mapOf(
                Stores.EPIC to AccountState(status = Accounts.OK, checkedAt = now),
                Stores.GOG to AccountState(status = Accounts.LOGGED_OUT, checkedAt = now),
            ),
        )
    }

    private val fini: AppState by lazy {
        vide.copy(
            library = mapOf("epic:old" to LibraryEntry(Stores.EPIC, "old", "Celeste", ts = now - 3_600_000L)),
            accounts = vide.accounts + (Stores.GOG to AccountState(status = Accounts.OK, checkedAt = now)) + (Stores.AMAZON to AccountState(status = Accounts.PRESENT, checkedAt = now)),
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
    @Config(qualifiers = "fr-rFR-w411dp-h1500dp-xxhdpi")
    fun installationVide() = shoot("W-1-vide", 0, dark = false) {
        GamesScreen(vide, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }

    @Test
    @Config(qualifiers = "fr-rFR-w411dp-h1500dp-night-xxhdpi")
    fun toutEstFait() = shoot("W-2-fini", 0, dark = true) {
        GamesScreen(fini, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }
}
