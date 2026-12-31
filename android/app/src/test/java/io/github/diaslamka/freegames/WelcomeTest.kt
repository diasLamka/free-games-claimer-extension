package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Restrictions
import io.github.diaslamka.freegames.data.Welcome
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Le parcours d'accueil (1.51.0) : les memes regles que test/welcome.test.mjs -- qui le voit, et ou il en est.
 */
class WelcomeTest {
    private val now = 1_790_540_000_000L
    private val calme = Restrictions.Snapshot()

    private fun pris(title: String, status: String = "claimed", ts: Long = now) =
        "epic:$title" to LibraryEntry(Stores.EPIC, title, title, ts = ts, status = status)

    private fun etat(
        library: Map<String, LibraryEntry> = emptyMap(),
        comptes: Map<String, String> = emptyMap(),
        settings: Settings = Settings(claimGog = true),
    ) = AppState(library = library, accounts = comptes.mapValues { AccountState(status = it.value, checkedAt = now) }, settings = settings)

    @Test
    fun anEmptyInstallIsMarkedSeenOnce() {
        val s = Settings()
        val f = Welcome.flagged(s, emptyMap())
        assertTrue(f.welcomeSeen)
        assertFalse(f.welcomeClosed)
        assertSame("deja marque : rien a ecrire", f, Welcome.flagged(f, emptyMap()))
    }

    @Test
    fun someoneWhoAlreadyHasGamesIsNeverWelcomed() {
        assertTrue(Welcome.flagged(Settings(), mapOf(pris("Hades"))).welcomeClosed)
        assertTrue(Welcome.flagged(Settings(), mapOf(pris("Code", status = "redeemed"))).welcomeClosed)
        val echec = Welcome.flagged(Settings(), mapOf(pris("Rate", status = "failed")))
        assertTrue("un echec n'est pas un jeu pris", echec.welcomeSeen && !echec.welcomeClosed)
    }

    @Test
    fun aFirstGameTakenDuringTheGuideDoesNotMakeItDisappear() {
        val s = etat(library = mapOf(pris("Hades")), settings = Settings(welcomeSeen = true))
        assertSame(s.settings, Welcome.flagged(s.settings, s.library))
        assertTrue(Welcome.visible(s))
    }

    @Test
    fun aVeteranIsNotShownEvenBeforeTheFlagIsWritten() {
        assertFalse("pas de clignotement a l'ouverture", Welcome.visible(etat(library = mapOf(pris("Hades")))))
        assertTrue(Welcome.visible(etat()))
        assertFalse(Welcome.visible(etat(settings = Settings(welcomeClosed = true))))
    }

    @Test
    fun theStoresAskedAreThoseTheAppClaims() {
        assertEquals(listOf(Stores.EPIC, Stores.AMAZON), Welcome.stores(Settings()))
        assertEquals(listOf(Stores.EPIC, Stores.GOG, Stores.AMAZON), Welcome.stores(Settings(claimGog = true)))
        assertEquals(listOf(Stores.EPIC, Stores.GOG, Stores.AMAZON, Stores.STEAM), Welcome.stores(Settings(claimGog = true, claimSteam = true)))
        assertEquals(listOf(Stores.EPIC), Welcome.stores(Settings(claimGog = false, claimAmazon = false)))
    }

    @Test
    fun signedInMeansOneAccountOkAndNoneLoggedOut() {
        fun done(c: Map<String, String>) = Welcome.of(etat(comptes = c), true, calme, now).storesDone
        assertFalse("jamais mesure : pas fait", done(emptyMap()))
        assertFalse(done(mapOf(Stores.EPIC to Accounts.UNKNOWN)))
        assertTrue(done(mapOf(Stores.EPIC to Accounts.OK)))
        assertTrue("une session enregistree compte", done(mapOf(Stores.EPIC to Accounts.PRESENT)))
        assertFalse("une session perdue reste a faire", done(mapOf(Stores.EPIC to Accounts.OK, Stores.GOG to Accounts.LOGGED_OUT)))
        assertTrue(Welcome.of(etat(settings = Settings(claimEpic = false, claimGog = false, claimAmazon = false)), true, calme, now).storesDone)
    }

    @Test
    fun healthNeedsNotificationsAndAFreeBackground() {
        fun w(notif: Boolean, r: Restrictions.Snapshot) = Welcome.of(etat(), notif, r, now)
        assertTrue(w(true, calme).healthDone)
        assertFalse(w(false, calme).healthDone)
        assertFalse(w(true, Restrictions.Snapshot(backgroundRestricted = true)).healthDone)
        assertFalse(w(true, Restrictions.Snapshot(bucket = Restrictions.BUCKET_RARE)).healthDone)
        assertTrue("classe de veille active : rien a dire", w(true, Restrictions.Snapshot(bucket = 10, backgroundRestricted = false)).healthDone)
        // Un processus tue ou arrete a la main est une trouvaille de la Sante, pas un reglage a corriger ici.
        assertTrue(w(true, Restrictions.Snapshot(exits = listOf(Restrictions.Exit(now - 1000, Restrictions.REASON_USER_STOPPED, 100)))).healthDone)
    }

    @Test
    fun theFirstGameIsTheMostRecentOne() {
        val lib = mapOf(pris("Ancien", ts = now - 1000), pris("Recent", ts = now), pris("Rate", status = "failed", ts = now + 5))
        val w = Welcome.of(etat(library = lib, settings = Settings(welcomeSeen = true)), true, calme, now)
        assertTrue(w.firstDone)
        assertEquals("Recent", w.firstTitle)
        assertNull(Welcome.of(etat(), true, calme, now).firstTitle)
    }

    @Test
    fun progressAndTheStepInFront() {
        val w0 = Welcome.of(etat(), false, calme, now)
        assertEquals(0, w0.done)
        assertEquals(Welcome.Step.STORES, w0.current)

        val w1 = Welcome.of(etat(comptes = mapOf(Stores.EPIC to Accounts.OK)), false, calme, now)
        assertEquals(1, w1.done)
        assertEquals(Welcome.Step.HEALTH, w1.current)

        val w3 = Welcome.of(etat(library = mapOf(pris("Hades")), comptes = mapOf(Stores.EPIC to Accounts.OK), settings = Settings(welcomeSeen = true)), true, calme, now)
        assertEquals(3, w3.done)
        assertTrue(w3.complete)
        assertNull(w3.current)
    }
}
