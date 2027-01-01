package io.github.diaslamka.freegames

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Un bouton qui ne mene nulle part se compile sans un mot : « C'est fait » ecrivait un etat que plus rien ne lisait, et son
 * rappel n'etait plus appele. Deux formes, cherchees dans tout le code des ecrans.
 */
class DeadControlsTest {
    private val files = File("src/main/java").walkTopDown().filter { it.extension == "kt" }
        .associate { it.name to it.readText().replace(Regex("(?m)(?<![\\w*\"/])/\\*[\\s\\S]*?\\*/"), "").replace(Regex("(?<!:)//.*"), "") }

    @Test
    fun everyScreenStateIsRead() {
        assertTrue(files.size > 50)
        val dead = files.flatMap { (name, text) ->
            Regex("\\bvar (\\w+) by remember").findAll(text).map { it.groupValues[1] }.distinct().filter { v ->
                Regex("\\b$v\\b(?!\\s*=[^=])(?! by remember)").find(text) == null
            }.map { "$name : $it" }.toList()
        }
        assertEquals(emptyList<String>(), dead)
    }

    @Test
    fun everyCallbackOfAScreenIsUsed() {
        val dead = files.flatMap { (name, text) ->
            Regex("\\b(on[A-Z]\\w*)\\s*:\\s*\\(").findAll(text).map { it.groupValues[1] }.distinct()
                .filter { v -> Regex("\\b$v\\b").findAll(text).count() < 2 }.map { "$name : $it" }.toList()
        }
        assertEquals(emptyList<String>(), dead)
    }

    /** Une page posee sans « toute la place » se croit haute de zero : la verification du magasin sortait du cadre. */
    @Test
    fun everyShownPageFillsItsPlace() {
        for (name in listOf("ClaimSession.kt", "LoginScreen.kt")) {
            val page = files.getValue(name).substringAfter("WebView(context).apply {", "").take(600)
            assertTrue(name, Regex("layoutParams = .*MATCH_PARENT, .*MATCH_PARENT\\)").containsMatchIn(page))
        }
    }
}
