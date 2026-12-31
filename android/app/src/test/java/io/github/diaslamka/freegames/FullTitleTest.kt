package io.github.diaslamka.freegames

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.OfferCard
import io.github.diaslamka.freegames.ui.OfferRow
import io.github.diaslamka.freegames.ui.OfferTile
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Le nom d'un jeu se lit en entier dans les trois affichages, meme tres long et sur un petit telephone (1.69.0). */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w320dp-h2400dp-xhdpi")
class FullTitleTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aVeryLongNameIsNeverCut() {
        val now = 1_790_000_000_000L
        val nom = "Warhammer 40,000: Space Marine - Master Crafted Edition and the Very Long Subtitle Nobody Asked For (Mobile)"
        val o = Offer(
            key = "epic:long", source = "test", store = Stores.EPIC, storeId = "long", title = nom, url = "https://exemple.test/long",
            end = now + 3_600_000L * 30, firstSeen = now, lastSeen = now,
        )
        compose.setContent {
            FreeGamesTheme(dark = false) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    OfferCard(o, AppState(), now, onOpen = {})
                    OfferTile(o, AppState(), now, onOpen = {}, modifier = Modifier.width(150.dp))
                    OfferRow(o, AppState(), now, onOpen = {})
                }
            }
        }
        val textes = compose.onAllNodes(hasText(o.shownTitle.uppercase()), useUnmergedTree = true).fetchSemanticsNodes().mapNotNull { n ->
            val rendu = mutableListOf<TextLayoutResult>()
            n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(rendu)
            rendu.firstOrNull()
        }
        // Une image absente peut aussi porter le nom : au moins un titre par affichage.
        assertTrue("trois affichages", textes.size >= 3)
        assertEquals("aucun nom termine par des points de suspension", 0, textes.count { t -> (0 until t.lineCount).any(t::isLineEllipsized) })
        assertFalse(textes.any { it.hasVisualOverflow })
    }
}
