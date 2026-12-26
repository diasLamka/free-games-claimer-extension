package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** La meme regle pour toutes les annonces (1.62.0), et une offre qui revient repart de zero. */
class RulesWantedTest {
    private val now = 1_790_000_000_000L
    private val day = 24 * 3_600_000L
    private val hades = Offer(
        key = "epic:hades", source = "epic-api", store = Stores.EPIC, storeId = "hades", title = "Hades",
        url = "https://store.epicgames.com/p/hades", keepable = true, end = now + 3 * day, firstSeen = now, lastSeen = now,
    )

    @Test
    fun whatIsAlreadyYoursOrSetAsideIsNeverAnnounced() {
        val s = AppState(offers = mapOf(hades.key to hades))
        assertTrue(Rules.wanted(hades, s))
        assertFalse(Rules.wanted(hades, s.copy(deja = Rules.remember(emptyMap(), hades, now))))
        assertFalse(Rules.wanted(hades, s.copy(settings = Settings(hidden = listOf(hades.key)))))
        assertFalse("un code attend ton geste : ce n'est plus « a prendre »", Rules.wanted(hades, s.copy(attempts = mapOf(hades.key to Attempt(count = 0, lastAt = now, verdict = io.github.diaslamka.freegames.data.Verdicts.WAITING_CODE.first())))))
    }

    @Test
    fun anOfferBackAfterWeeksStartsAgain() {
        val old = now - 200 * day
        val s = AppState(
            attempts = mapOf(hades.key to Attempt(count = 5, lastAt = old, verdict = "expired")),
            announced = mapOf(hades.key to old), settings = Settings(hidden = listOf(hades.key)),
        )
        val back = Rules.forget(s, setOf(hades.key), now)
        assertEquals(emptyMap<String, Attempt>(), back.attempts)
        assertEquals(emptyMap<String, Long>(), back.announced)
        assertEquals(emptyList<String>(), back.settings.hidden)
        val blink = Rules.forget(s.copy(attempts = mapOf(hades.key to Attempt(count = 5, lastAt = now - day)), announced = mapOf(hades.key to now - day)), setOf(hades.key), now)
        assertEquals("une source qui clignote ne re-annonce rien", 1, blink.announced.size)
        assertEquals(1, blink.attempts.size)
    }
}
