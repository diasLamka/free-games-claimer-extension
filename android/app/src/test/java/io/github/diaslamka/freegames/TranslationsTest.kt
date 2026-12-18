package io.github.diaslamka.freegames

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * L'appli est livree en dix langues, tirees d'une seule table (tools/strings.py + tools/strings_more.py). Les six dernieres (italien,
 * portugais, polonais, russe, turc, chinois) sont des traductions automatiques : ce test ne juge pas leur style, il garantit qu'aucune
 * ne perd une cle, un « %1$s » ou une forme de pluriel que sa langue exige (le russe et le polonais en ont quatre).
 */
class TranslationsTest {
    private val res: File = listOf(File("src/main/res"), File("app/src/main/res"), File("android/app/src/main/res")).first { it.isDirectory }
    private val langs = mapOf(
        "values" to setOf("one", "other"),
        "values-fr" to setOf("one", "many", "other"),
        "values-de" to setOf("one", "other"),
        "values-es" to setOf("one", "many", "other"),
        "values-it" to setOf("one", "many", "other"),
        "values-pt" to setOf("one", "many", "other"),
        "values-pl" to setOf("one", "few", "many", "other"),
        "values-ru" to setOf("one", "few", "many", "other"),
        "values-tr" to setOf("one", "other"),
        "values-zh" to setOf("other"),
    )
    private val token = Regex("""%\d+\$[sd]|%[sd]|%%""")

    private class Table(val strings: Map<String, String>, val plurals: Map<String, Map<String, String>>)

    private fun load(dir: String): Table {
        val doc = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File(res, "$dir/strings.xml"))
        val strings = mutableMapOf<String, String>()
        val plurals = mutableMapOf<String, Map<String, String>>()
        val nodes = doc.documentElement.childNodes
        for (i in 0 until nodes.length) {
            val n = nodes.item(i) as? Element ?: continue
            when (n.tagName) {
                "string" -> strings[n.getAttribute("name")] = n.textContent
                "plurals" -> {
                    val items = n.getElementsByTagName("item")
                    plurals[n.getAttribute("name")] = (0 until items.length).associate {
                        val e = items.item(it) as Element
                        e.getAttribute("quantity") to e.textContent
                    }
                }
            }
        }
        return Table(strings, plurals)
    }

    private val english = load("values")

    @Test
    fun everyLanguageHasEveryStringAndNoOther() {
        for (dir in langs.keys - "values") {
            val t = load(dir)
            // app_name n'est pas traduisible : seul le dossier de base le porte.
            assertEquals(dir, english.strings.keys - "app_name", t.strings.keys)
            assertEquals(dir, english.plurals.keys, t.plurals.keys)
        }
    }

    @Test
    fun everyTranslationKeepsThePlaceholdersOfTheEnglishOne() {
        for (dir in langs.keys - "values") {
            val t = load(dir)
            for ((k, v) in t.strings) {
                assertTrue("$dir/$k est vide", v.isNotBlank())
                assertEquals("$dir/$k", token.findAll(english.strings.getValue(k)).map { it.value }.sorted().toList(), token.findAll(v).map { it.value }.sorted().toList())
                assertEquals("$dir/$k : sauts de ligne", english.strings.getValue(k).count { it == '\n' }, v.count { it == '\n' })
            }
        }
    }

    @Test
    fun everyLanguageHasTheFormsOfPluralItsGrammarNeeds() {
        for ((dir, quantities) in langs) {
            val t = load(dir)
            assertEquals(8, t.plurals.size)
            for ((k, forms) in t.plurals) {
                assertEquals("$dir/$k", quantities, forms.keys)
                // Chaque forme garde son « %d » : une phrase sans nombre ne dit plus combien.
                for ((q, text) in forms) assertTrue("$dir/$k/$q sans %d : $text", text.contains("%d"))
            }
        }
    }

    @Test
    fun theSixNewLanguagesAreReallyTranslatedAndNotEnglishCopies() {
        for (dir in listOf("values-it", "values-pt", "values-pl", "values-ru", "values-tr", "values-zh")) {
            val t = load(dir)
            // Une poignee de chaines peut rester identique (noms de marques, « Gore »), pas une part notable.
            val same = t.strings.count { (k, v) -> english.strings[k] == v }
            assertFalse("$dir : $same chaines identiques a l'anglais", same > english.strings.size / 10)
        }
    }
}
