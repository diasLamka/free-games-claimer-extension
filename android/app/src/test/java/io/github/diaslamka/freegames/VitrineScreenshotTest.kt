package io.github.diaslamka.freegames

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.imageDecoderEnabled
import coil3.intercept.Interceptor
import coil3.request.allowHardware
import com.github.takahirom.roborazzi.captureRoboImage
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Tiles
import io.github.diaslamka.freegames.ui.AdaptiveFrame
import io.github.diaslamka.freegames.ui.ClaimedScreen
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
import java.io.File
import java.util.Locale

/**
 * Les images du telephone montrees sur GitHub : l'appli telle quelle, avec les jeux INVENTES de store/visuels/jaquettes.mjs.
 * FGC_JAQUETTES : le dossier ou `node store/visuels/faire.mjs --jaquettes <dossier>` les a ecrites.
 *
 *   ./gradlew testDebugUnitTest -Pscreens=true --tests '*VitrineScreenshotTest*'
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class)
class VitrineScreenshotTest {
    @get:Rule
    val compose = createComposeRule()

    private val dir = System.getProperty("screenshots") ?: "build/screenshots"
    private val covers = System.getenv("FGC_JAQUETTES")?.let(::File)
    private val today = System.currentTimeMillis()

    /** Le butin se range par mois : un jour fixe, en milieu de mois, les garde ensemble. Le compte a rebours, lui, lit la vraie heure. */
    private val midMonth = java.time.LocalDateTime.of(2027, 1, 20, 18, 0).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()

    @OptIn(coil3.annotation.DelicateCoilApi::class)
    @Before
    fun only() {
        assumeTrue(System.getProperty("fgc.screens") == "true" && covers?.isDirectory == true)
        val local = Interceptor { chain ->
            val name = chain.request.data.toString().substringAfterLast('/').substringBefore('?')
            chain.withRequest(chain.request.newBuilder().data(File(covers, name)).build()).proceed()
        }
        SingletonImageLoader.setUnsafe { ctx ->
            ImageLoader.Builder(ctx).allowHardware(false).imageDecoderEnabled(false).components { add(local) }.build()
        }
    }

    private fun slug(title: String) = title.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "-")
    private fun image(title: String) = "https://example.test/${slug(title)}.png"
    private fun price(fr: Boolean, v: String) = if (fr) v.replace('.', ',') + " €" else "$$v"

    private fun state(fr: Boolean, tiles: String, now: Long): AppState {
        fun offer(title: String, store: String, worth: String, hours: Long) = Offer(
            key = "$store:${slug(title)}", source = if (store == Stores.EPIC) "epic-api" else store, store = store, storeId = slug(title),
            title = title, worth = price(fr, worth), keepable = true, url = "https://example.test/${slug(title)}", image = image(title),
            end = now + hours * 3_600_000L + 50_000L, firstSeen = now, lastSeen = now,
        )
        fun got(title: String, store: String, worth: String, hours: Long) = "$store:${slug(title)}" to LibraryEntry(
            store, slug(title), title, null, price(fr, worth), image(title), now - hours * 3_600_000L, wsrc = "store",
        )
        return AppState(
            offers = listOf(
                offer("Star Courier", Stores.EPIC, "24.99", 5), offer("Moss & Iron", Stores.EPIC, "29.99", 52),
                offer("Paper Kingdoms", Stores.GOG, "9.99", 79), offer("Deep Lantern", Stores.STEAM, "14.99", 130),
                offer("Neon Harbor", Stores.EPIC, "19.99", 150), offer("Ghost Tram", Stores.GOG, "19.99", 170),
            ).associateBy { it.key },
            library = mapOf(
                got("Tiny Volcano", Stores.EPIC, "12.99", 3), got("Clockwork Orchard", Stores.AMAZON, "24.99", 50),
                got("Neon Harbor", Stores.EPIC, "19.99", 120), got("Ghost Tram", Stores.GOG, "19.99", 200), got("Deep Lantern", Stores.STEAM, "14.99", 320),
            ),
            lastCheck = now - 240_000L,
            settings = Settings(tiles = tiles, welcomeClosed = true),
        )
    }

    private fun shoot(name: String, tab: Int, dark: Boolean, screen: @Composable () -> Unit) {
        compose.setContent { FreeGamesTheme(dark = dark) { AdaptiveFrame(tab, {}) { screen() } } }
        val end = System.currentTimeMillis() + 2500
        while (System.currentTimeMillis() < end) {
            Thread.sleep(100)
            ShadowLooper.idleMainLooper()
            compose.mainClock.advanceTimeBy(100)
        }
        compose.onRoot().captureRoboImage("$dir/$name.png")
    }

    private fun games(fr: Boolean, tiles: String): @Composable () -> Unit {
        Locale.setDefault(if (fr) Locale.FRANCE else Locale.US)
        val s = state(fr, tiles, today)
        return { GamesScreen(s, today, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}) }
    }

    private fun claimed(fr: Boolean): @Composable () -> Unit {
        Locale.setDefault(if (fr) Locale.FRANCE else Locale.US)
        val s = state(fr, Tiles.LIST, midMonth)
        return { ClaimedScreen(s, onOpen = {}, now = midMonth) }
    }

    @Test @Config(qualifiers = "en-rUS-w400dp-h860dp-xxhdpi") fun gamesEn() = shoot("appli-1-en", 0, false, games(false, Tiles.CARDS))
    @Test @Config(qualifiers = "fr-rFR-w400dp-h860dp-xxhdpi") fun gamesFr() = shoot("appli-1-fr", 0, false, games(true, Tiles.CARDS))
    @Test @Config(qualifiers = "en-rUS-w400dp-h860dp-night-xxhdpi") fun gridEn() = shoot("appli-2-en", 0, true, games(false, Tiles.GRID))
    @Test @Config(qualifiers = "fr-rFR-w400dp-h860dp-night-xxhdpi") fun gridFr() = shoot("appli-2-fr", 0, true, games(true, Tiles.GRID))
    @Test @Config(qualifiers = "en-rUS-w400dp-h860dp-xxhdpi") fun claimedEn() = shoot("appli-3-en", 1, false, claimed(false))
    @Test @Config(qualifiers = "fr-rFR-w400dp-h860dp-xxhdpi") fun claimedFr() = shoot("appli-3-fr", 1, false, claimed(true))
}
