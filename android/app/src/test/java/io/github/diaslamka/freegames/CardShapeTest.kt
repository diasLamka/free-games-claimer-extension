package io.github.diaslamka.freegames

import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.CutShape
import io.github.diaslamka.freegames.ui.StampKind
import io.github.diaslamka.freegames.ui.coverTicket
import io.github.diaslamka.freegames.ui.stampOf
import io.github.diaslamka.freegames.ui.storeLogo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.ZonedDateTime

/** Les cartes au style jeu (1.70.0) : leur forme, leur tampon et leur date. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "fr-rFR")
class CardShapeTest {
    private fun dedans(o: Outline, x: Int, y: Int): Boolean {
        val r = android.graphics.Region()
        r.setPath((o as Outline.Generic).path.asAndroidPath(), android.graphics.Region(0, 0, 1000, 1000))
        return r.contains(x, y)
    }

    @Test
    fun twoCornersAreCutAndTheOthersAreSquare() {
        for (forme in listOf(CutShape(16.dp), coverTicket())) for (sens in LayoutDirection.entries) {
            val o = forme.createOutline(Size(300f, 300f), sens, Density(1f))
            assertFalse("haut gauche", dedans(o, 2, 2))
            assertFalse("bas droite", dedans(o, 297, 297))
            assertTrue("haut droite", dedans(o, 297, 2))
            assertTrue("bas gauche", dedans(o, 2, 297))
        }
    }

    @Test
    fun aGameOnlySeenIsNotStampedAsTaken() {
        val pris = LibraryEntry(Stores.EPIC, "a", "A", ts = 1L)
        assertEquals(StampKind.CLAIMED, stampOf(pris))
        assertEquals(StampKind.OWNED, stampOf(pris.copy(seen = true)))
        assertEquals(true, Verdicts.seenOnly("ALREADY_OWNED"))
        assertEquals(true, Verdicts.seenOnly("ALREADY_CLAIMED"))
        assertNull(Verdicts.seenOnly("CLAIMED"))
        assertNull(Verdicts.seenOnly(null))
    }

    @Test
    fun theYearShowsOnlyWhenItIsNotThisOne() {
        val jour = ZonedDateTime.now().withYear(2026).withMonth(12).withDayOfMonth(24).toInstant().toEpochMilli()
        assertFalse(Fmt.dayShort(jour, now = jour).contains("2026"))
        assertTrue(Fmt.dayShort(jour, now = jour + 30L * 86_400_000L).contains("2026"))
    }

    @Test
    fun microsoftHasItsLogoAndFabKeepsItsName() {
        assertNotNull(storeLogo(Stores.MICROSOFT))
        assertNull(storeLogo(Stores.FAB))
    }
}
