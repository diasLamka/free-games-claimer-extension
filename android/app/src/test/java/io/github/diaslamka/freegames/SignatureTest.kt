package io.github.diaslamka.freegames

import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.ui.columnsFor
import io.github.diaslamka.freegames.ui.timecodeText
import io.github.diaslamka.freegames.ui.timecodeWait
import org.junit.Assert.assertEquals
import org.junit.Test

class SignatureTest {
    private val jours = { d: Long -> "${d}J" }

    @Test
    fun timecodeShowsSecondsOnlyInTheLastHour() {
        val h = { v: Long -> "$v H" }
        assertEquals("18 H 32", timecodeText((18 * 3600 + 32 * 60 + 7) * 1000L, jours, h))
        assertEquals("00:59:59", timecodeText(3_599_999, jours, h))
        assertEquals("1 H 00", timecodeText(3_600_000, jours, h))
        assertEquals("00:00:59", timecodeText(59_999, jours, h))
        assertEquals("2J 23 H 59", timecodeText((3 * 86_400 - 1) * 1000L, jours, h))
        assertEquals("1J 0 H 00", timecodeText(86_400_000, jours, h))
        assertEquals("00:00:00", timecodeText(-5_000, jours, h))
        // Le reveil : a la seconde dans la derniere heure, a la minute avant.
        assertEquals(1_000, timecodeWait(3_599_999))
        assertEquals(60_000, timecodeWait(3_659_999))
    }

    @Test
    fun columnsFollowTheWindowWidth() {
        assertEquals(1, columnsFor(360.dp))
        assertEquals(1, columnsFor(599.dp))
        assertEquals(2, columnsFor(600.dp))
        assertEquals(2, columnsFor(840.dp))
        assertEquals(3, columnsFor(1176.dp))
    }
}
