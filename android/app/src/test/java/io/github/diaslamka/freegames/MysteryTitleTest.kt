package io.github.diaslamka.freegames

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.data.ShareText
import io.github.diaslamka.freegames.data.UpcomingText
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.model.Upcoming
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Le jeu mystere d'Epic arrive avec un titre de marketing en anglais, « Mystery Game 3 - Holiday Sale 2026 », quelle que soit la
 * langue de la boutique. L'appli le dit dans sa langue (comme watch/offer.js et le popup de l'extension, meme regle).
 */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = Application::class)
class MysteryTitleTest {
    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private val mystery = "Mystery Game 3 - Holiday Sale 2026"

    @Test
    fun aMysteryTitleIsRecognisedWithOrWithoutANumberOrACampaign() {
        assertEquals("3", Titles.mysteryNumber(mystery))
        assertEquals("12", Titles.mysteryNumber("Mystery Game 12"))
        assertEquals("1", Titles.mysteryNumber("  mystery game 1 "))
        assertEquals("4", Titles.mysteryNumber("Mystery Game #4: Winter Sale"))
        assertEquals("", Titles.mysteryNumber("Mystery Game"))
        assertEquals("", Titles.mysteryNumber("Mystery Game - Holiday Sale 2026"))
    }

    @Test
    fun aRealGameWithASimilarNameIsNotTakenForAMystery() {
        for (title in listOf("Mystery Game Deluxe", "Mystery Game 3D", "Mystery Games 2", "Mystery of the Abbey", "Hollow Knight", "", null)) {
            assertNull(title, Titles.mysteryNumber(title))
        }
    }

    @Test
    @Config(qualifiers = "fr")
    fun inFrench() {
        assertEquals("Jeu mystère 3", UpcomingText.title(context, mystery))
        assertEquals("Jeu mystère", UpcomingText.title(context, "Mystery Game"))
    }

    @Test
    @Config(qualifiers = "en")
    fun inEnglish() = assertEquals("Mystery game 3", UpcomingText.title(context, mystery))

    @Test
    @Config(qualifiers = "de")
    fun inGerman() = assertEquals("Mystery-Spiel 3", UpcomingText.title(context, mystery))

    @Test
    @Config(qualifiers = "es")
    fun inSpanish() = assertEquals("Juego misterioso 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "it") fun inItalian() = assertEquals("Gioco misterioso 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "pt") fun inPortuguese() = assertEquals("Jogo misterioso 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "pl") fun inPolish() = assertEquals("Tajemnicza gra 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "ru") fun inRussian() = assertEquals("Загадочная игра 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "tr") fun inTurkish() = assertEquals("Gizemli oyun 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "zh") fun inChinese() = assertEquals("神秘游戏 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "b+es+419") fun inLatinAmericanSpanish() = assertEquals("Juego misterioso 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "b+zh+Hant") fun inTraditionalChinese() = assertEquals("神秘遊戲 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "uk") fun inUkrainian() = assertEquals("Таємнича гра 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "sk") fun inSlovak() = assertEquals("Tajomná hra 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "sl") fun inSlovenian() = assertEquals("Skrivnostna igra 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "vi") fun inVietnamese() = assertEquals("Trò chơi bí ẩn 3", UpcomingText.title(context, mystery))

    @Test @Config(qualifiers = "ar") fun inArabic() = assertEquals("لعبة غامضة 3", UpcomingText.title(context, mystery))

    @Test
    @Config(qualifiers = "fr")
    fun anotherTitleKeepsItsName() {
        assertEquals("Hades II", UpcomingText.title(context, "Hades II"))
        assertEquals("Mystery Game Deluxe", UpcomingText.title(context, "Mystery Game Deluxe"))
    }

    @Test
    @Config(qualifiers = "fr")
    fun theSharedListSaysItInTheChosenLanguage() {
        val soon = listOf(Upcoming(title = mystery, start = 2_000_000L, url = "https://store.epicgames.com/fr/free-games"))
        val text = ShareText.compose(context, emptyList(), soon, now = 1_000_000L)
        assertTrue(text, text.contains("• Jeu mystère 3 — "))
        assertFalse(text, text.contains("Holiday"))
    }
}
