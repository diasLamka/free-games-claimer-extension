package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.PassLog
import io.github.diaslamka.freegames.data.StateStore
import io.github.diaslamka.freegames.data.Watcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.sources.JSON
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * L'etat de l'appli, dans un fichier. Ce que l'ecran voit (la memoire) et ce que le fichier garde ne doivent pas
 * diverger, et une ecriture qui echoue (disque plein) ne doit pas faire planter celui qui l'a demandee.
 */
class StateStoreTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test
    fun anUpdateIsWrittenAndReadBack() = runBlocking {
        val file = File(tmp.root, "etat.json")
        StateStore(file).update { it.copy(lastCheck = 42L) }
        assertEquals(42L, StateStore(file).value.lastCheck)
    }

    @Test
    fun anUpdateThatIsCancelledOnTheWayStillReachesTheDisk() = runBlocking {
        val file = File(tmp.root, "etat.json")
        val store = StateStore(file)
        lateinit var job: Job
        // L'annulation arrive pendant le calcul du nouvel etat : la memoire a deja change.
        job = launch { store.update { s -> job.cancel(); s.copy(lastCheck = 7L) } }
        job.join()
        assertEquals(7L, store.value.lastCheck)
        // Avant, la sauvegarde partait dans un withContext annule d'emblee : le fichier gardait l'ancien etat.
        assertEquals(7L, StateStore(file).value.lastCheck)
    }

    private val file get() = File(tmp.root, "etat.json")
    private fun sibling(suffix: String) = File(tmp.root, "etat.json$suffix")

    /** Deux ecritures : le fichier garde la deuxieme, la copie a cote la premiere. */
    private fun twoGenerations() = runBlocking {
        val store = StateStore(file)
        store.update { it.copy(lastCheck = 1L) }
        store.update { it.copy(lastCheck = 2L) }
    }

    @Test
    fun aFirstOpeningStartsEmptyAndIsNotARecovery() {
        val store = StateStore(file)
        assertEquals(AppState(), store.value)
        assertEquals(StateStore.Origin.NEW, store.origin)
    }

    @Test
    fun aReadableFileIsUsedAsItIs() {
        twoGenerations()
        val store = StateStore(file)
        assertEquals(2L, store.value.lastCheck)
        assertEquals(StateStore.Origin.FILE, store.origin)
    }

    @Test
    fun everyWriteKeepsThePreviousGenerationBesideTheFile() {
        twoGenerations()
        assertEquals(1L, JSON.decodeFromString(AppState.serializer(), sibling(".bak").readText()).lastCheck)
    }

    @Test
    fun anUnreadableFileFallsBackToThePreviousGenerationAndIsKeptAside() {
        twoGenerations()
        file.writeText("{ pas du json")
        val store = StateStore(file)
        // Avant : l'appli repartait de zero alors qu'une copie lisible existait a cote.
        assertEquals(1L, store.value.lastCheck)
        assertEquals(StateStore.Origin.COPY, store.origin)
        assertEquals("{ pas du json", sibling(".illisible").readText())
    }

    @Test
    fun aFileLostBetweenTheTwoRenamesOfAWriteIsRecoveredFromTheNewestCompleteCopy() {
        twoGenerations()
        // Coupure apres l'ecriture complete du fichier temporaire et le rangement de l'ancien fichier, avant le renommage final.
        Files.move(file.toPath(), sibling(".bak").toPath(), StandardCopyOption.REPLACE_EXISTING)
        sibling(".tmp").writeText(JSON.encodeToString(AppState.serializer(), AppState(lastCheck = 3L)))
        val store = StateStore(file)
        assertEquals(3L, store.value.lastCheck)
        assertEquals(StateStore.Origin.COPY, store.origin)
    }

    @Test
    fun aHalfWrittenTemporaryFileIsNeverPreferredToAReadableCopy() {
        twoGenerations()
        file.delete()
        sibling(".tmp").writeText("{\"lastCheck\": 99")
        val store = StateStore(file)
        assertEquals(1L, store.value.lastCheck)
        assertEquals(StateStore.Origin.COPY, store.origin)
    }

    @Test
    fun withNothingReadableItStartsEmptySaysSoAndKeepsTheOldFile() {
        file.writeText("pas du json")
        val store = StateStore(file)
        assertEquals(AppState(), store.value)
        assertEquals(StateStore.Origin.RESET, store.origin)
        assertEquals("pas du json", sibling(".illisible").readText())
    }

    @Test
    fun theNextUpdateAfterARecoveryWritesAGoodFileAgain() = runBlocking {
        twoGenerations()
        file.writeText("{ pas du json")
        StateStore(file).update { it.copy(lastCheck = 5L) }
        val again = StateStore(file)
        assertEquals(5L, again.value.lastCheck)
        assertEquals(StateStore.Origin.FILE, again.origin)
    }

    @Test
    fun aDiskThatRefusesTheWriteDoesNotCrashTheCaller() = runBlocking {
        // Le dossier du fichier est un fichier : l'ecriture ne peut pas aboutir (disque plein, droits).
        val notADirectory = tmp.newFile("pas-un-dossier")
        val store = StateStore(File(notADirectory, "etat.json"))
        assertNull(store.lastSaveError)
        val next = store.update { it.copy(lastCheck = 9L) }
        assertEquals(9L, next.lastCheck)
        // L'ecran voit le changement, et l'echec est dit au lieu d'etre leve.
        assertEquals(9L, store.value.lastCheck)
        assertNotNull(store.lastSaveError)
    }

    // --- Les ecritures differees (1.49.0) : la memoire tout de suite, le fichier une fois pour tout un passage. ---

    /** Attend qu'une ecriture ait eu lieu (celle d'un delai ou d'un flushSoon), sans dormir plus que necessaire. */
    private fun waitForASave(store: StateStore) {
        val end = System.currentTimeMillis() + 10_000
        while (System.currentTimeMillis() < end && store.stats.saves == 0) Thread.sleep(20)
    }

    @Test
    fun aLaterUpdateIsSeenAtOnceButOnlyWrittenOnFlush() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        store.updateLater { it.copy(lastCheck = 5L) }
        // L'ecran voit le changement ; le fichier, pas encore.
        assertEquals(5L, store.value.lastCheck)
        assertEquals(0, store.stats.saves)
        assertNull(StateStore(file).value.lastCheck)
        store.flush()
        assertEquals(1, store.stats.saves)
        assertEquals(5L, StateStore(file).value.lastCheck)
    }

    @Test
    fun manyLaterUpdatesCostOneWrite() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        repeat(10) { n -> store.updateLater { it.copy(lastCheck = n.toLong()) } }
        assertEquals(10, store.stats.deferred)
        assertEquals(0, store.stats.saves)
        store.flush()
        // Dix mises a jour, une ecriture : c'est tout l'interet.
        assertEquals(1, store.stats.saves)
        assertEquals(9L, StateStore(file).value.lastCheck)
    }

    @Test
    fun anOrdinaryUpdateWritesWhatWasWaitingToo() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        store.updateLater { it.copy(lastCheck = 1L) }
        store.update { it.copy(oddsAt = 2L) }
        assertEquals(1, store.stats.saves)
        val back = StateStore(file).value
        assertEquals(1L, back.lastCheck)
        assertEquals(2L, back.oddsAt)
        // Plus rien n'attend : un flush ne reecrit pas.
        store.flush()
        assertEquals(1, store.stats.saves)
    }

    @Test
    fun aLaterUpdateThatChangesNothingWritesNothing() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        store.updateLater { it }
        store.flush()
        assertEquals(0, store.stats.deferred)
        assertEquals(0, store.stats.saves)
        assertFalse(file.exists())
    }

    @Test
    fun aLaterUpdateIsWrittenByItselfAfterTheDelay() = runBlocking {
        val store = StateStore(file, laterMs = 50)
        store.updateLater { it.copy(lastCheck = 8L) }
        waitForASave(store)
        assertEquals(1, store.stats.saves)
        assertEquals(8L, StateStore(file).value.lastCheck)
    }

    @Test
    fun flushSoonWritesWithoutMakingTheCallerWait() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        store.updateLater { it.copy(lastCheck = 6L) }
        store.flushSoon()
        waitForASave(store)
        assertEquals(6L, StateStore(file).value.lastCheck)
    }

    @Test
    fun aLaterWriteThatFailedIsRetriedByTheNextFlush() = runBlocking {
        // Le dossier n'existe pas encore : l'ecriture echoue, et le changement reste « a ecrire ».
        val dir = File(tmp.root, "pas-encore")
        val store = StateStore(File(dir, "etat.json"), laterMs = 60_000)
        store.updateLater { it.copy(lastCheck = 4L) }
        store.flush()
        assertNotNull(store.lastSaveError)
        assertEquals(0, store.stats.saves)
        assertEquals(4L, store.value.lastCheck)
        assertTrue(dir.mkdirs())
        store.flush()
        assertNull(store.lastSaveError)
        assertEquals(4L, StateStore(File(dir, "etat.json")).value.lastCheck)
    }

    @Test
    fun updatesFromManyPlacesAreNotLost() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        (1..20).map { n ->
            async(Dispatchers.Default) {
                if (n % 2 == 0) store.updateLater { it.copy(oddsAt = (it.oddsAt ?: 0L) + 1) }
                else store.update { it.copy(oddsAt = (it.oddsAt ?: 0L) + 1) }
            }
        }.awaitAll()
        store.flush()
        assertEquals(20L, store.value.oddsAt)
        assertEquals(20L, StateStore(file).value.oddsAt)
    }

    @Test
    fun theNoteThatEndsAPassCarriesWhatThePassDeferred() = runBlocking {
        val store = StateStore(file, laterMs = 60_000)
        PassLog.track(store, "test") {
            store.updateLater { it.copy(oddsAt = 3L) }
            store.updateLater { it.copy(lastCheck = 4L) }
            Watcher.Summary(1, 0, emptyList())
        }
        // Deux mises a jour differees et la note du journal : une seule ecriture, et rien n'est reste en memoire seulement.
        assertEquals(1, store.stats.saves)
        val back = StateStore(file).value
        assertEquals(3L, back.oddsAt)
        assertEquals(4L, back.lastCheck)
        assertEquals(1, back.watchLog.size)
    }

    @Test
    fun theCostOfTheFileIsMeasured() = runBlocking {
        val store = StateStore(file)
        store.update { it.copy(lastCheck = 3L) }
        val s = store.stats
        assertEquals(1, s.saves)
        assertTrue(s.lastBytes > 0)
        assertEquals(file.length(), s.lastBytes)
        // Relu, la taille lue est celle du fichier ; sans fichier, zero.
        assertEquals(file.length(), StateStore(file).stats.loadBytes)
        assertEquals(0L, StateStore(File(tmp.root, "autre.json")).stats.loadBytes)
    }
}
