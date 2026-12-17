package io.github.diaslamka.freegames

import android.content.Context
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.intercept.Interceptor
import coil3.request.ErrorResult
import coil3.request.ImageResult
import io.github.diaslamka.freegames.ui.Cover
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.concurrent.CopyOnWriteArrayList

/**
 * La jaquette (1.49.2) : l'image d'Epic est demandee a la taille de sa case, l'original ensuite ; quand rien ne charge, elle
 * est retentee deux fois, pas plus. Le reseau est un intercepteur de Coil qui echoue toujours et note ce qu'on lui demande.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w400dp-h800dp")
class CoverRetryTest {
    @get:Rule
    val compose = createComposeRule()

    private val asked = CopyOnWriteArrayList<String>()
    private val epic = "https://cdn1.epicgames.com/offer/abc/EGS_Game_2560x1440-0123456789abcdef"

    @Before
    fun offlineNetwork() {
        asked.clear()
        SingletonImageLoader.setUnsafe { ctx ->
            ImageLoader.Builder(ctx).components {
                add(object : Interceptor {
                    override suspend fun intercept(chain: Interceptor.Chain): ImageResult {
                        asked += chain.request.data.toString()
                        return ErrorResult(null, chain.request, java.io.IOException("hors ligne"))
                    }
                })
            }.build()
        }
    }

    /** Attend, en vrai temps, que Coil (qui tourne hors du fil de test) ait demande `n` adresses. */
    private fun waitFor(n: Int) {
        val end = System.currentTimeMillis() + 10_000
        while (asked.size < n && System.currentTimeMillis() < end) {
            compose.mainClock.advanceTimeByFrame()
            Thread.sleep(20)
        }
        assertEquals("demandes : $asked", n, asked.size)
    }

    private fun show(url: String?) = compose.setContent {
        FreeGamesTheme(dark = false) { Cover(url, "Hades", null, Modifier.width(400.dp).height(225.dp)) }
    }

    @Test
    fun anEpicImageIsAskedSmallThenAtFullSizeThenRetriedTwiceAndNoMore() {
        show(epic)
        // Les deux adresses d'abord, puis deux reprises de deux adresses : six demandes, pas une de plus.
        waitFor(2)
        compose.mainClock.autoAdvance = false
        compose.mainClock.advanceTimeBy(7_000)
        waitFor(4)
        compose.mainClock.advanceTimeBy(21_000)
        waitFor(6)
        compose.mainClock.advanceTimeBy(300_000)
        Thread.sleep(500)
        compose.waitForIdle()
        assertEquals(6, asked.size)
        assertEquals("$epic?resize=1&w=480", asked[0])
        assertEquals(epic, asked[1])
        assertEquals(listOf(asked[0], asked[1]), listOf(asked[2], asked[3]))
        assertEquals(listOf(asked[0], asked[1]), listOf(asked[4], asked[5]))
        // Faute d'image, l'initiale reste affichee.
        compose.onNodeWithText("H").assertExists()
    }

    @Test
    fun anotherStoreImageIsAskedAsItIs() {
        show("https://www.gamerpower.com/offers/1/x.jpg")
        waitFor(1)
        compose.mainClock.autoAdvance = false
        compose.mainClock.advanceTimeBy(7_000)
        waitFor(2)
        compose.mainClock.advanceTimeBy(21_000)
        waitFor(3)
        compose.mainClock.advanceTimeBy(300_000)
        Thread.sleep(500)
        compose.waitForIdle()
        assertEquals(List(3) { "https://www.gamerpower.com/offers/1/x.jpg" }, asked.toList())
    }

    @Test
    fun noImageAtAllAsksNothing() {
        show(null)
        compose.mainClock.advanceTimeBy(300_000)
        compose.waitForIdle()
        assertEquals(emptyList<String>(), asked.toList())
    }
}
