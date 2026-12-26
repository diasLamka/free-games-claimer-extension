package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.claim.ClaimSession
import io.github.diaslamka.freegames.data.Verdicts
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Le verdict du bon jeu, et ce qu'on conclut quand le moteur ne s'annonce pas. */
class ClaimOrderTest {
    private fun message(orderId: String?) = buildJsonObject { put("verdict", "claimed"); if (orderId != null) put("orderId", orderId) }

    @Test
    fun aVerdictOfAnotherOrderIsIgnored() {
        assertTrue(ClaimSession.acceptsVerdict(message("a1"), "a1"))
        assertFalse(ClaimSession.acceptsVerdict(message("b2"), "a1"))
        assertTrue("un vieux moteur ne renvoie rien", ClaimSession.acceptsVerdict(message(null), "a1"))
        assertFalse("aucun ordre parti : rien n'est attendu", ClaimSession.acceptsVerdict(message(null), null))
        assertFalse(ClaimSession.acceptsVerdict(JsonNull, null))
    }

    private fun silent(landed: String?, loaded: Boolean = true, error: String? = null, direct: Boolean = false) =
        ClaimSession.unannounced(direct, landed, loaded, error).first

    @Test
    fun aBrokenAggregatorLinkIsRetriedNotBuried() {
        assertEquals(Verdicts.FAILURE, silent("https://www.gamerpower.com/open/x"))
        assertEquals(Verdicts.FAILURE, silent("https://gamerpower.com/open/x", error = "HTTP 502"))
        assertEquals(Verdicts.FAILURE, silent("https://itch.io/x", error = "net::ERR_NAME_NOT_RESOLVED"))
        assertEquals(Verdicts.FAILURE, silent("https://itch.io/x", loaded = false))
        assertEquals(Verdicts.FAILURE, silent(null))
        assertEquals(Verdicts.FAILURE, silent("about:blank"))
        assertEquals(Verdicts.FAILURE, silent("https://www.gog.com/game/x"))
        assertEquals(Verdicts.FAILURE, silent("https://itch.io/x", direct = true))
        assertEquals("un vrai site tiers", Verdicts.OUT_OF_SCOPE, silent("https://itch.io/x"))
    }
}
