package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.PriceAlert
import io.github.diaslamka.freegames.model.WishInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** L'alerte au plus bas (1.63.0) : une fois, puis seulement si le prix descend encore ou revient apres etre remonte. */
class PriceAlertTest {
    private fun info(best: Double, lowest: Double = 5.0, retail: Double = 20.0) = WishInfo(at = 1, best = best, lowest = lowest, retail = retail)

    @Test
    fun aHistoricLowWithARealCutIsSaidOnce() {
        val (first, told) = PriceAlert.drops(mapOf("hades" to info(5.0)), emptyMap())
        assertEquals(1, first.size)
        assertTrue(PriceAlert.drops(mapOf("hades" to info(5.0)), told).first.isEmpty())
        assertEquals("encore plus bas", 1, PriceAlert.drops(mapOf("hades" to info(4.0, lowest = 4.0)), told).first.size)
        val (none, forgotten) = PriceAlert.drops(mapOf("hades" to info(12.0)), told)
        assertTrue(none.isEmpty() && forgotten.isEmpty())
        assertEquals(1, PriceAlert.drops(mapOf("hades" to info(5.0)), forgotten).first.size)
    }

    @Test
    fun neitherASmallCutNorAPriceAboveTheLowIsSaid() {
        assertTrue(PriceAlert.drops(mapOf("a" to info(19.0, lowest = 19.0)), emptyMap()).first.isEmpty())
        assertTrue(PriceAlert.drops(mapOf("b" to info(9.0, lowest = 5.0)), emptyMap()).first.isEmpty())
    }
}
