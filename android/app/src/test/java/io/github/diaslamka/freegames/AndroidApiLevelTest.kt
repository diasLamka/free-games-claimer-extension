package io.github.diaslamka.freegames

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Les tests tournent sur un JDK 21 ; le telephone, lui, a l'API 26 au minimum (Android 8). Une methode de Java 9 ou plus compile,
 * passe tous les tests de l'ordinateur, puis plante sur le telephone avec `NoSuchMethodError` : c'est ce qui est arrive a la 1.49.3
 * (`LocalDate.ofInstant`, absente avant Android 13), dont chaque passage de la veille echouait sur les Android 8 a 12. Les tests
 * d'appareil ne l'ont attrapee que sur l'emulateur Android 11, apres la publication. Cette liste en ferme la porte : le code de l'appli
 * n'emploie aucune de ces methodes. Chaque entree dit par quoi la remplacer.
 */
class AndroidApiLevelTest {
    private val banned = listOf(
        Regex("""\b(LocalDate|LocalDateTime|LocalTime|OffsetDateTime)\.ofInstant\(""") to "Java 9 (API 33) : instant.atZone(zone).toLocalDate()",
        Regex("""\b(List|Set|Map)\.(of|copyOf|ofEntries)\(""") to "Java 9/10 (API 30/31) : listOf, setOf, mapOf",
        Regex("""\bOptional\.(isEmpty|stream|ifPresentOrElse|or)\b""") to "Java 9/11 (API 33) : un null Kotlin",
        Regex("""\.(readAllBytes|readNBytes|transferTo)\(""") to "Java 9 (API 33) : readBytes(), copyTo()",
        Regex("""\.(strip|stripLeading|stripTrailing|stripIndent|translateEscapes)\(\)""") to "Java 11/15 (API 33) : trim()",
        Regex("""\bCollectors\.toUnmodifiable""") to "Java 10 (API 33) : toList()",
        Regex("""\bObjects\.(requireNonNullElse|requireNonNullElseGet|checkIndex)\(""") to "Java 9 (API 30) : ?:",
    )

    private fun sources(): List<File> =
        File("src/main/java").walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()

    @Test
    fun theAppUsesNoJavaMethodThatIsMissingBeforeAndroid13() {
        val files = sources()
        assertTrue("les sources de l'appli doivent etre trouvees", files.size > 50)
        val hits = files.flatMap { f ->
            f.readLines().mapIndexedNotNull { i, line ->
                val code = line.substringBefore("//")
                banned.firstOrNull { (re, _) -> re.containsMatchIn(code) }?.let { "${f.path}:${i + 1} : ${line.trim()}  -> ${it.second}" }
            }
        }
        assertEquals("methodes absentes d'Android avant la version 13 :\n" + hits.joinToString("\n"), emptyList<String>(), hits)
    }

    @Test
    fun theListWouldHaveCaughtTheOneThatBrokeTheWatch() {
        val broken = "LocalDate.ofInstant(Instant.ofEpochMilli(at), zone).toString()"
        assertTrue(banned.any { (re, _) -> re.containsMatchIn(broken) })
        // Et laisse passer ce qui marche partout.
        val fine = "Instant.ofEpochMilli(at).atZone(zone).toLocalDate().toString() + ZonedDateTime.ofInstant(i, zone)"
        assertTrue(banned.none { (re, _) -> re.containsMatchIn(fine) })
    }
}
