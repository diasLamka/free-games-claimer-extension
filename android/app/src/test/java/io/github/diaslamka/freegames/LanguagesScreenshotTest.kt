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
 * L'accueil de l'installation vide (le plus de texte a l'ecran : parcours d'accueil, onglets, cartes) dans les langues les plus larges,
 * sur 360 dp : c'est la que le russe, le polonais ou le turc coupent un mot.
 *
 *   ./gradlew testDebugUnitTest -Pscreens=true --tests '*LanguagesScreenshotTest*'
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class)
class LanguagesScreenshotTest {
    @get:Rule
    val compose = createComposeRule()

    private val dir = System.getProperty("screenshots") ?: "build/screenshots"
    private val now = System.currentTimeMillis()

    @OptIn(coil3.annotation.DelicateCoilApi::class)
    @Before
    fun only() {
        assumeTrue(System.getProperty("fgc.screens") == "true")
        Locale.setDefault(Locale.ENGLISH)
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

    private fun home(name: String) = shoot(name, 0, dark = false) {
        GamesScreen(vide, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }

    @Test @Config(qualifiers = "ru-w360dp-h1500dp-xxhdpi") fun russian() = home("L-ru")
    @Test @Config(qualifiers = "pl-w360dp-h1500dp-xxhdpi") fun polish() = home("L-pl")
    @Test @Config(qualifiers = "tr-w360dp-h1500dp-xxhdpi") fun turkish() = home("L-tr")
    @Test @Config(qualifiers = "zh-w360dp-h1500dp-xxhdpi") fun chinese() = home("L-zh")
    @Test @Config(qualifiers = "it-w360dp-h1500dp-xxhdpi") fun italian() = home("L-it")
    @Test @Config(qualifiers = "pt-w360dp-h1500dp-xxhdpi") fun portuguese() = home("L-pt")
    @Test @Config(qualifiers = "b+es+419-w360dp-h1500dp-xxhdpi") fun latinAmericanSpanish() = home("L-es419")
    @Test @Config(qualifiers = "b+zh+Hant-w360dp-h1500dp-xxhdpi") fun traditionalChinese() = home("L-zhtw")
    @Test @Config(qualifiers = "uk-w360dp-h1500dp-xxhdpi") fun ukrainian() = home("L-uk")
    @Test @Config(qualifiers = "sk-w360dp-h1500dp-xxhdpi") fun slovak() = home("L-sk")
    @Test @Config(qualifiers = "sl-w360dp-h1500dp-xxhdpi") fun slovenian() = home("L-sl")
    @Test @Config(qualifiers = "vi-w360dp-h1500dp-xxhdpi") fun vietnamese() = home("L-vi")
    @Test @Config(qualifiers = "ar-w360dp-h1500dp-xxhdpi") fun arabic() = home("L-ar")
}
