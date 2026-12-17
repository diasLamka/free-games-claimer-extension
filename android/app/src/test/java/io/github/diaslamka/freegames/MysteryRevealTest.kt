package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.model.Upcoming
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Les devoilements de jeux mystere que la veille suit (1.49.1) : seules les annonces a venir dont le titre est celui d'un jeu mystere,
 * les trois prochaines, chacune une fois.
 */
class MysteryRevealTest {
    private val now = 1_790_000_000_000L
    private val h = 3_600_000L

    private fun up(title: String, inHours: Long) = Upcoming(title = title, start = now + inHours * h)

    @Test
    fun onlyMysteryAnnouncementsStillToComeAreFollowed() {
        val list = listOf(
            up("Hades", 5),
            up("Mystery Game 4 - Holiday Sale 2026", 48),
            up("Mystery Game 3 - Holiday Sale 2026", 24),
            // Deja devoile : le passage de 90 secondes l'a vu, plus rien a suivre.
            up("Mystery Game 2 - Holiday Sale 2026", -1),
        )
        assertEquals(listOf(now + 24 * h, now + 48 * h), Watcher.mysteryReveals(list, now))
    }

    @Test
    fun atMostThreeAndEachStartOnce() {
        val list = (1L..6L).map { up("Mystery Game $it", it * 24) } + up("Mystery Game 1 bis", 24)
        assertEquals(listOf(now + 24 * h, now + 48 * h, now + 72 * h), Watcher.mysteryReveals(list, now))
    }

    @Test
    fun withoutAnyMysteryThereIsNothingToFollow() {
        assertEquals(emptyList<Long>(), Watcher.mysteryReveals(listOf(up("Hades", 5)), now))
        assertEquals(emptyList<Long>(), Watcher.mysteryReveals(emptyList(), now))
    }
}
