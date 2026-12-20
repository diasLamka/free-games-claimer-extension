package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Relay
import io.github.diaslamka.freegames.data.SharedLibrary
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Mark
import io.github.diaslamka.freegames.model.RelayState
import io.github.diaslamka.freegames.model.SharedLib
import io.github.diaslamka.freegames.model.SharedMark
import io.github.diaslamka.freegames.model.SharedWish
import io.github.diaslamka.freegames.model.WishInfo
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.num
import io.github.diaslamka.freegames.sources.obj
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.str
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * La bibliotheque commune PC <-> telephone (1.55.0). Les scenarios de test/fixtures/partage.json sont ceux de l'extension
 * (test/shared-library.test.mjs) : les deux appareils doivent en tirer la meme chose.
 *
 * Ce qui coute si on se trompe : un souhait retire qui revient, un etat ecrase par un message plus ANCIEN, une note qui part
 * ou qui disparait, un envoi sans que le partage soit coche, un paquet trop gros pour ntfy.
 */
class SharedLibraryTest {
    private val fx = parseJson(File(System.getProperty("fixtures"), "partage.json").readText())!!.jsonObject
    private val now = fx["now"].num!!.toLong()

    /* ------------------------------------------------------------ lecture des vecteurs */

    private fun sharedOf(e: JsonElement?): SharedLib {
        val o = e.obj ?: return SharedLib()
        val wishes = o["wishes"].obj.orEmpty().mapValues { (_, v) ->
            val w = v.jsonObject
            SharedWish(w["t"].str!!, w["at"].num!!.toLong(), w["del"].num?.toLong() == 1L)
        }
        val marks = o["marks"].obj.orEmpty().mapValues { (_, v) -> SharedMark(v.jsonObject["s"].str!!, v.jsonObject["at"].num!!.toLong()) }
        return SharedLib(wishes, marks)
    }

    private fun titlesOf(e: JsonElement?): List<String> = e.arr.orEmpty().map { it.jsonObject["title"].str!! }

    private fun marksOf(e: JsonElement?): Map<String, Mark> =
        e.obj.orEmpty().mapValues { (_, v) -> Mark(v.jsonObject["status"].str!!, v.jsonObject["note"].str.orEmpty()) }

    private fun assertShared(expect: JsonElement?, got: SharedLib) {
        assertEquals(sharedOf(expect).wishes, got.wishes)
        assertEquals(sharedOf(expect).marks, got.marks)
    }

    /* --------------------------------------------------------------- les vecteurs communs */

    @Test
    fun reconcileVectors() {
        for (sc in fx["reconcile"].arr!!) {
            val o = sc.jsonObject
            val name = o["name"].str
            val r = SharedLibrary.reconcile(sharedOf(o["shared"]), titlesOf(o["wishes"]), marksOf(o["annotations"]), o["now"].num!!.toLong())
            assertEquals(name, o["changed"].num!!.toInt(), r.changed)
            assertShared(o["expect"], r.shared)
        }
    }

    @Test
    fun applyVectors() {
        for (sc in fx["apply"].arr!!) {
            val o = sc.jsonObject
            val name = o["name"].str
            val r = SharedLibrary.applyLibs(sharedOf(o["shared"]), titlesOf(o["wishes"]), marksOf(o["annotations"]), o["libs"].arr!!.toList(), now)
            val e = o["expect"].obj!!
            assertEquals(name, e["wishTitles"].arr!!.map { it.str!! }, r.wishlist)
            assertEquals(name, marksOf(e["annotations"]), r.marks)
            assertEquals(name, e["added"].num!!.toInt(), r.addedWishes)
            assertEquals(name, e["removed"].num!!.toInt(), r.removedWishes)
            assertEquals(name, e["marksSet"].num!!.toInt(), r.marksSet)
            assertShared(e["shared"], r.shared)
        }
    }

    /* ------------------------------------------------------------------------- le partage coche */

    private fun state(share: Boolean, wishlist: List<String> = emptyList(), marks: Map<String, Mark> = emptyMap(), shared: SharedLib = SharedLib()) =
        AppState(relay = RelayState(dev = "aaaa1111", pairedAt = 1, share = share), wishlist = wishlist, marks = marks, shared = shared)

    private fun lib(w: String = "", m: String = ""): JsonElement = parseJson("""{"w":[$w],"m":[$m]}""")!!

    @Test
    fun noSharingMeansNothingIsAppliedAndNothingIsStamped() {
        val s = state(share = false, wishlist = listOf("Hades II"))
        val (next, applied) = SharedLibrary.applyTo(s, listOf(lib(w = """["Celeste",1789999999000]""")), now)
        assertEquals(s, next)
        assertNull(applied)
        // Et le registre ne se met pas au niveau : rien n'est note tant que le partage est coupe.
        assertEquals(s, SharedLibrary.reconciled(s, now))
    }

    @Test
    fun withSharingTheLocalStateIsStampedBeforeTheIncomingOne() {
        // Le telephone a deja « Hades II », que personne ne lui a envoye : son heure est maintenant, un retrait plus ancien venu du PC perd.
        val s = state(share = true, wishlist = listOf("Hades II"))
        val (next, applied) = SharedLibrary.applyTo(s, listOf(lib(w = """["Hades II",1789999000000,1],["Celeste",1789999999000]""")), now)
        assertEquals(listOf("Celeste", "Hades II"), next.wishlist)
        assertEquals(1, applied!!.addedWishes)
        assertEquals(0, applied.removedWishes)
        assertEquals(now, next.shared.wishes["hades ii"]!!.at)
        assertEquals(1789999999000L, next.shared.wishes["celeste"]!!.at)
    }

    @Test
    fun aRemovalComingFromTheOtherDeviceDropsTheWishAndItsDetails() {
        val before = state(share = true, wishlist = listOf("Hades II", "Celeste"), shared = SharedLib(
            wishes = mapOf("hades ii" to SharedWish("Hades II", now - 5000), "celeste" to SharedWish("Celeste", now - 5000)),
        )).copy(wishInfo = mapOf("hades ii" to WishInfo(at = 1), "celeste" to WishInfo(at = 1)))
        val (next, applied) = SharedLibrary.applyTo(before, listOf(lib(w = """["Hades II",${now - 1000},1]""")), now)
        assertEquals(listOf("Celeste"), next.wishlist)
        assertEquals(setOf("celeste"), next.wishInfo.keys)
        assertEquals(1, applied!!.removedWishes)
        assertTrue(next.shared.wishes["hades ii"]!!.del)
    }

    @Test
    fun aNoteIsNeverTouchedByAnIncomingState() {
        val s = state(share = true, marks = mapOf("steam:1" to Mark("toTry", "a garder")))
            .let { it.copy(shared = SharedLibrary.reconcile(it.shared, it.wishlist, it.marks, now - 10_000).shared) }
        val (next, _) = SharedLibrary.applyTo(s, listOf(lib(m = """["steam:1","done",${now - 1000}]""")), now)
        assertEquals(Mark("done", "a garder"), next.marks["steam:1"])
    }

    @Test
    fun theWireNeverCarriesNotesNorImportedLists() {
        val s = state(
            share = true, wishlist = listOf("Hades II"),
            marks = mapOf("steam:1" to Mark("playing", "MON-SECRET-DE-NOTE")),
        ).copy(importedWishes = listOf(io.github.diaslamka.freegames.model.ImportedWish(store = "steam", id = "7", title = "Titre-importe-prive")))
        val r = SharedLibrary.reconcile(s.shared, s.wishlist, s.marks, now)
        val wire = SharedLibrary.pending(r.shared).batches.joinToString { it.lib.toString() }
        assertTrue(wire.contains("Hades II"))
        assertTrue(wire.contains("steam:1"))
        assertFalse(wire.contains("MON-SECRET-DE-NOTE"))
        assertFalse(wire.contains("Titre-importe-prive"))
    }

    /* ------------------------------------------------------------------ les messages recus */

    private fun msg(type: String = "lib", dev: String = "bbbb2222", ts: Long = now, v: Int = 1, lib: JsonElement? = lib()): JsonObject = buildJsonObject {
        put("v", v)
        put("dev", dev)
        put("role", "pc")
        put("type", type)
        put("ts", ts)
        put("games", JsonArray(emptyList()))
        if (lib != null) put("lib", lib)
    }

    @Test
    fun onlyWellFormedMessagesFromTheOtherDeviceCount() {
        val ok = msg()
        val libs = SharedLibrary.libsOf(
            listOf(
                ok,
                msg(dev = "aaaa1111"),                                // le notre
                msg(type = "claimed"),                                // un autre type
                msg(v = 2),                                           // une autre version
                msg(ts = now - Relay.MAX_AGE_MS - 1),                 // trop vieux
                msg(ts = now + 6 * 60_000L),                          // de l'avenir
                msg(lib = JsonPrimitive("pas un objet")),             // pas un objet
                msg(lib = null),                                      // pas de champ
            ),
            ownDev = "aaaa1111", now = now,
        )
        assertEquals(listOf(ok["lib"]!!.jsonObject), libs)
    }

    /* ------------------------------------------------------------------------- l'envoi */

    private fun many(n: Int): SharedLib = SharedLib(
        wishes = (0 until n).associate { i -> "jeu %04d".format(i) to SharedWish("Un jeu qui a un nom assez long numero %04d".format(i), now + i) },
    )

    @Test
    fun pendingCutsIntoBatchesThatFitAndStopsAtTheLimit() {
        val all = SharedLibrary.pending(many(100), maxMessages = 100)
        assertTrue(all.complete)
        assertTrue(all.batches.size > 1)
        assertEquals(100, all.batches.sumOf { it.lib["w"].arr!!.size })
        for (b in all.batches) assertTrue(b.lib.toString().toByteArray().size <= SharedLibrary.MAX_PLAIN)
        // Du plus ancien au plus recent, et le dernier instant de chaque paquet est retenu.
        assertEquals(now + 99, all.batches.last().last)
        val cut = SharedLibrary.pending(many(100), maxMessages = 2)
        assertFalse(cut.complete)
        assertEquals(2, cut.batches.size)
    }

    @Test
    fun aFullBatchOfTheLongestTitlesStillFitsInAnNtfyMessage() {
        val long = SharedLib(wishes = (0 until 40).associate { i -> "k$i" to SharedWish("é".repeat(70) + "%02d".format(i), now + i) })
        val key = Relay.key("s".repeat(43))
        val topic = Relay.topic("s".repeat(43))
        for (b in SharedLibrary.pending(long).batches) {
            val m = JsonObject(Relay.message(Relay.LIB, "aaaa1111", now, emptyList()) + (SharedLibrary.LIB to b.lib))
            assertTrue(Relay.seal(m.toString(), key, topic).length <= Relay.MAX_ENVELOPE)
        }
    }

    @Test
    fun whatIsAlreadySentIsNotSentAgain() {
        val st = many(3).copy(sentAt = now + 1)
        val p = SharedLibrary.pending(st)
        assertEquals(1, p.batches.size)
        assertEquals(1, p.batches[0].lib["w"].arr!!.size)
        assertTrue(SharedLibrary.pending(st.copy(sentAt = now + 5)).batches.isEmpty())
    }

    @Test
    fun tiesGoWishesBeforeMarksThenByKey() {
        val st = SharedLib(
            wishes = mapOf("b" to SharedWish("B", now), "a" to SharedWish("A", now)),
            marks = mapOf("steam:2" to SharedMark("done", now), "steam:1" to SharedMark("done", now)),
        )
        val b = SharedLibrary.pending(st).batches.single()
        assertEquals(listOf("A", "B"), b.lib["w"].arr!!.map { it.arr!![0].str })
        assertEquals(listOf("steam:1", "steam:2"), b.lib["m"].arr!!.map { it.arr!![0].str })
    }

    @Test
    fun markSentFollowsTheSixHourRhythm() {
        val h = 3_600_000L
        // Pas tout parti : le repere avance, mais ce n'est pas un snapshot.
        val partial = SharedLibrary.markSent(SharedLib(), now + 3, complete = false, now = now)
        assertEquals(now + 3, partial.sentAt)
        assertEquals(0L, partial.fullAt)
        // Le premier passage complet EST le premier snapshot : rien n'est remis a zero.
        val first = SharedLibrary.markSent(SharedLib(), now + 3, complete = true, now = now)
        assertEquals(now + 3, first.sentAt)
        assertEquals(now, first.fullAt)
        // Moins de six heures apres : rien ne bouge. Six heures apres : on repart de zero.
        assertEquals(now + 3, SharedLibrary.markSent(first, now + 3, true, now + 5 * h).sentAt)
        val again = SharedLibrary.markSent(first, now + 3, true, now + 6 * h)
        assertEquals(0L, again.sentAt)
        assertEquals(now + 6 * h, again.fullAt)
        // Le repere ne recule jamais.
        assertEquals(now + 9, SharedLibrary.markSent(SharedLib(sentAt = now + 9), now + 3, false, now).sentAt)
    }
}
