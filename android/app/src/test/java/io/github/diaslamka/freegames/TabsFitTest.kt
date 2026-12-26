package io.github.diaslamka.freegames

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.ui.BrutTabs
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Les cinq onglets du bas sur un telephone de 360 dp (un OPPO, le 2026-12-18) : « SOUHAI... » et « REGLAG... » etaient coupes.
 * Un nom d'onglet coupe ne se lit plus : chacun doit tenir en entier, dans les dix-sept langues (l'arabe se lit de droite a gauche).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class)
class TabsFitTest {
    @get:Rule
    val compose = createComposeRule()

    private fun label(id: Int) = ApplicationProvider.getApplicationContext<android.content.Context>().getString(id).uppercase()

    private fun checkAllFit(fontScale: Float) {
        compose.setContent {
            FreeGamesTheme(dark = false) {
                val d = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale = fontScale)) {
                    BrutTabs(selected = 0, onSelect = {}, modifier = Modifier.width(360.dp))
                }
            }
        }
        val ids = listOf(R.string.tab_games_short, R.string.tab_recovery, R.string.tab_claimed, R.string.tab_wishlist_short, R.string.tab_settings_short)
        for (id in ids) {
            val text = label(id)
            val node = compose.onAllNodesWithText(text, useUnmergedTree = true).fetchSemanticsNodes().firstOrNull()
                ?: error("onglet introuvable : $text")
            val results = mutableListOf<TextLayoutResult>()
            node.config[SemanticsActions.GetTextLayoutResult].action?.invoke(results)
            assertEquals(text, 1, results.size)
            assertFalse("« $text » est coupe (fontScale $fontScale)", results[0].isLineEllipsized(0) || results[0].didOverflowWidth)
        }
    }

    @Test @Config(qualifiers = "fr-xxxhdpi") fun frenchTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "fr-xxxhdpi") fun frenchTabsFitBigFont() = checkAllFit(2f)
    @Test @Config(qualifiers = "de-xxxhdpi") fun germanTabsFitBigFont() = checkAllFit(2f)
    @Test @Config(qualifiers = "en-xxxhdpi") fun englishTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "de-xxxhdpi") fun germanTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "es-xxxhdpi") fun spanishTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "it-xxxhdpi") fun italianTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "pt-xxxhdpi") fun portugueseTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "pl-xxxhdpi") fun polishTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "ru-xxxhdpi") fun russianTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "tr-xxxhdpi") fun turkishTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "zh-xxxhdpi") fun chineseTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "b+es+419-xxxhdpi") fun latinAmericanSpanishTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "b+zh+Hant-xxxhdpi") fun traditionalChineseTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "uk-xxxhdpi") fun ukrainianTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "sk-xxxhdpi") fun slovakTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "sl-xxxhdpi") fun slovenianTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "vi-xxxhdpi") fun vietnameseTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "ar-xxxhdpi") fun arabicTabsFit() = checkAllFit(1f)
    @Test @Config(qualifiers = "fr-xxxhdpi") fun frenchTabsFitWithALargerFont() = checkAllFit(1.15f)
    @Test @Config(qualifiers = "uk-xxxhdpi") fun ukrainianTabsFitWithALargerFont() = checkAllFit(1.15f)
    @Test @Config(qualifiers = "vi-xxxhdpi") fun vietnameseTabsFitWithALargerFont() = checkAllFit(1.15f)

    /** « // BIENTOT GRATUIT SUR EPIC », avec son compteur et son [+], sur 360 dp : le titre de la section doit se lire en entier. */
    private fun checkSectionHeaderFits() {
        compose.setContent {
            FreeGamesTheme(dark = false) {
                io.github.diaslamka.freegames.ui.SectionHeader(
                    ApplicationProvider.getApplicationContext<android.content.Context>().getString(R.string.section_soon), 1, false, {},
                    Modifier.width(360.dp).padding(horizontal = 16.dp),
                )
            }
        }
        val text = "// " + ApplicationProvider.getApplicationContext<android.content.Context>().getString(R.string.section_soon).uppercase()
        val node = compose.onAllNodesWithText(text, useUnmergedTree = true).fetchSemanticsNodes().firstOrNull() ?: error("titre introuvable : $text")
        val results = mutableListOf<TextLayoutResult>()
        node.config[SemanticsActions.GetTextLayoutResult].action?.invoke(results)
        assertFalse("« $text » est coupe", results[0].isLineEllipsized(0) || results[0].didOverflowWidth)
    }

    @Test @Config(qualifiers = "fr-xxxhdpi") fun frenchSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "de-xxxhdpi") fun germanSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "es-xxxhdpi") fun spanishSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "it-xxxhdpi") fun italianSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "pt-xxxhdpi") fun portugueseSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "pl-xxxhdpi") fun polishSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "ru-xxxhdpi") fun russianSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "tr-xxxhdpi") fun turkishSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "zh-xxxhdpi") fun chineseSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "b+es+419-xxxhdpi") fun latinAmericanSpanishSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "b+zh+Hant-xxxhdpi") fun traditionalChineseSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "uk-xxxhdpi") fun ukrainianSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "sk-xxxhdpi") fun slovakSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "sl-xxxhdpi") fun slovenianSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "vi-xxxhdpi") fun vietnameseSectionHeaderFits() = checkSectionHeaderFits()
    @Test @Config(qualifiers = "ar-xxxhdpi") fun arabicSectionHeaderFits() = checkSectionHeaderFits()
}
