package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Mark
import io.github.diaslamka.freegames.model.SharedLib
import io.github.diaslamka.freegames.model.SharedMark
import io.github.diaslamka.freegames.model.SharedWish
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.obj
import io.github.diaslamka.freegames.sources.str
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * La bibliotheque commune PC <-> telephone (1.55.0) : le portage de watch/shared-library.js (extension 2.138.0). Les souhaits
 * saisis a la main et les marques de jeu (a essayer, en cours, fini, abandonne, pas pour moi) suivent l'utilisateur par le
 * relais, dans un message chiffre de type `lib`. Coupe au depart, a cocher a part (`RelayState.share`) : un telephone dont la
 * case est decochee n'envoie rien et ignore ce qui arrive.
 *
 * Ce qui voyage : le titre d'un souhait, la cle et l'etat d'une marque. JAMAIS une note (texte libre), ni une liste importee de
 * Steam ou de GOG (ce sont les comptes de CET appareil).
 *
 * La fusion : le dernier qui a parle gagne, element par element, grace a un registre des heures (`AppState.shared`) mis au
 * niveau de ce que l'appareil a MAINTENANT a chaque passage. Un retrait est une pierre tombale gardee trente jours. Les
 * scenarios de test/fixtures/partage.json sont rejoues par SharedLibraryTest, comme par l'extension.
 *
 * Ce fichier est PUR : ni reseau, ni stockage (voir RelayLink).
 */
object SharedLibrary {
    /** Un snapshot complet repart toutes les six heures : ntfy.sh ne garde les messages que douze heures. */
    const val FULL_EVERY_MS = 6 * 3_600_000L
    const val TOMBSTONE_MS = 30 * 24 * 3_600_000L
    const val MAX_FUTURE_MS = 5 * 60_000L
    /** Taille du clair d'un message : le chiffre tient alors sous Relay.MAX_ENVELOPE (4 000), avec de la marge. */
    const val MAX_PLAIN = 2800
    const val MAX_MESSAGES = 8
    const val MAX_MARKS = 3000
    const val MAX_WISHES = 200
    const val LIB = "lib"

    private val STATUSES = setOf("none", "toTry", "playing", "done", "dropped", "notForMe")
    private val MARK_KEY = Regex("^[a-z0-9_.-]{1,24}:.{1,200}$")
    private val SPACES = Regex("\\s+")

    /* ------------------------------------------------------------------ la reconciliation */

    /** Ce que `reconcile` rend : le registre mis au niveau, et le nombre d'elements qui ont change. */
    data class Reconciled(val shared: SharedLib, val changed: Int)

    /**
     * Met le registre au niveau de ce que l'appareil a MAINTENANT : un souhait absent qui y figurait vivant est un retrait, un
     * etat different est un changement. Idempotent. L'instant de chaque element est `now` plus son rang (unique dans un passage) ;
     * les souhaits suivent l'ordre de la liste, les retraits et les marques l'ordre alphabetique des cles.
     */
    fun reconcile(shared: SharedLib, wishlist: List<String>, marks: Map<String, Mark>, now: Long): Reconciled {
        val wishes = shared.wishes.toMutableMap()
        val ms = shared.marks.toMutableMap()
        var rank = 0L
        var changed = 0

        val alive = LinkedHashMap<String, String>()
        for (title in wishlist) {
            val k = Titles.normalise(title)
            if (k.isNotEmpty() && title.isNotBlank()) alive[k] = title
        }
        for ((k, title) in alive) {
            val s = wishes[k]
            if (s == null || s.del) { wishes[k] = SharedWish(title.take(140), now + rank++); changed++ }
        }
        for (k in wishes.keys.sorted()) {
            val s = wishes.getValue(k)
            if (!s.del && k !in alive) { wishes[k] = SharedWish(s.t, now + rank++, del = true); changed++ }
        }

        val live = marks.filter { (k, m) -> m.status != "none" && m.status in STATUSES && MARK_KEY.matches(k) }
        for (k in live.keys.sorted()) {
            val status = live.getValue(k).status
            val s = ms[k]
            if (s == null || s.s != status) { ms[k] = SharedMark(status, now + rank++); changed++ }
        }
        for (k in ms.keys.sorted()) {
            val s = ms.getValue(k)
            if (s.s != "none" && k !in live) { ms[k] = SharedMark("none", now + rank++); changed++ }
        }
        return Reconciled(forget(shared.copy(wishes = wishes, marks = ms), now), changed)
    }

    /** Les pierres tombales trop vieilles s'oublient. */
    private fun forget(st: SharedLib, now: Long): SharedLib = st.copy(
        wishes = st.wishes.filterValues { !it.del || now - it.at < TOMBSTONE_MS },
        marks = st.marks.filterValues { it.s != "none" || now - it.at < TOMBSTONE_MS },
    )

    /* ------------------------------------------------------------------------- l'envoi */

    /** Un paquet : son clair (`w` et `m`), et l'instant de son dernier element, a retenir une fois parti. */
    data class Batch(val lib: JsonObject, val last: Long)

    data class Pending(val batches: List<Batch>, val complete: Boolean)

    private class Item(val at: Long, val kind: Char, val id: String, val wire: JsonArray)

    private fun wireWish(v: SharedWish) = JsonArray(listOf(JsonPrimitive(v.t), JsonPrimitive(v.at)) + if (v.del) listOf(JsonPrimitive(1)) else emptyList())
    private fun wireMark(k: String, v: SharedMark) = JsonArray(listOf(JsonPrimitive(k), JsonPrimitive(v.s), JsonPrimitive(v.at)))

    /**
     * Ce qui reste a envoyer : tout ce qui est plus recent que `sentAt`, du plus ancien au plus recent, en paquets dont le clair
     * tient sous `maxPlain` octets (au plus `maxMessages` paquets ; `complete` dit si tout y tient).
     */
    fun pending(shared: SharedLib, maxMessages: Int = MAX_MESSAGES, maxPlain: Int = MAX_PLAIN): Pending {
        val items = mutableListOf<Item>()
        for ((k, v) in shared.wishes) if (v.at > shared.sentAt) items += Item(v.at, 'w', k, wireWish(v))
        for ((k, v) in shared.marks) if (v.at > shared.sentAt) items += Item(v.at, 'm', k, wireMark(k, v))
        // Un instant, puis les souhaits avant les marques, puis la cle : le meme ordre que l'extension.
        items.sortWith(compareBy<Item> { it.at }.thenByDescending { it.kind }.thenBy { it.id })

        val batches = mutableListOf<Batch>()
        var w = mutableListOf<JsonElement>()
        var m = mutableListOf<JsonElement>()
        var last = 0L
        var size = 0
        var open = false
        var complete = true
        fun close() {
            if (open) batches += Batch(buildJsonObject { put("w", JsonArray(w)); put("m", JsonArray(m)) }, last)
            w = mutableListOf(); m = mutableListOf(); open = false
        }
        for (item in items) {
            val n = item.wire.toString().toByteArray(Charsets.UTF_8).size + 1
            if (open && size + n > maxPlain) close()
            if (!open) {
                if (batches.size >= maxMessages) { complete = false; break }
                open = true
                size = 16
            }
            if (item.kind == 'w') w.add(item.wire) else m.add(item.wire)
            last = item.at
            size += n
        }
        close()
        return Pending(batches, complete)
    }

    /**
     * Apres un envoi accepte : retient jusqu'ou c'est parti. Quand tout est parti, le premier passage complet EST le premier
     * snapshot ; ensuite, au bout de six heures, le prochain passage repart de zero (c'est ce qui rattrape un appareil reste eteint).
     */
    fun markSent(shared: SharedLib, last: Long, complete: Boolean, now: Long): SharedLib {
        var st = shared.copy(sentAt = maxOf(shared.sentAt, last))
        if (complete) {
            st = if (st.fullAt == 0L) st.copy(fullAt = now)
            else if (now - st.fullAt >= FULL_EVERY_MS) st.copy(sentAt = 0, fullAt = now)
            else st
        }
        return st
    }

    /* ---------------------------------------------------------------- la reception */

    data class Applied(
        val shared: SharedLib, val wishlist: List<String>, val marks: Map<String, Mark>,
        val addedWishes: Int, val removedWishes: Int, val marksSet: Int,
    )

    private fun JsonElement?.title(): String? = this.str?.replace(SPACES, " ")?.trim()?.take(140)?.takeIf { it.isNotEmpty() }

    /** Un nombre, et seulement un nombre (une chaine qui en a l'air n'en est pas un). */
    private fun JsonElement?.instant(): Long? =
        (this as? JsonPrimitive)?.takeIf { it !is JsonNull && !it.isString }?.doubleOrNull?.takeIf { it.isFinite() }?.toLong()

    /**
     * Integre des champs `lib` de messages ouverts, dans l'ordre : pour chaque element, le plus recent gagne. Ne touche que ce qui
     * doit changer ; une note n'est jamais effacee.
     */
    fun applyLibs(shared: SharedLib, wishlist: List<String>, marks: Map<String, Mark>, libs: List<JsonElement?>, now: Long): Applied {
        val wishes = shared.wishes.toMutableMap()
        val ms = shared.marks.toMutableMap()
        var list = wishlist
        val ann = marks.toMutableMap()
        var added = 0
        var removed = 0
        var set = 0
        fun bound(at: Long) = minOf(at, now + MAX_FUTURE_MS)

        for (lib in libs) {
            val o = lib.obj ?: continue
            for (e in o["w"].arr.orEmpty()) {
                val a = e.arr ?: continue
                val title = a.getOrNull(0).title() ?: continue
                val at = bound(a.getOrNull(1).instant() ?: continue)
                val k = Titles.normalise(title)
                if (k.isEmpty()) continue
                val s = wishes[k]
                if (s != null && s.at >= at) continue
                val del = (a.getOrNull(2) as? JsonPrimitive)?.takeIf { it !is JsonNull && !it.isString }?.longOrNull == 1L
                if (del) {
                    wishes[k] = SharedWish(title, at, del = true)
                    if (list.any { Titles.normalise(it) == k }) { list = list.filter { Titles.normalise(it) != k }; removed++ }
                } else {
                    wishes[k] = SharedWish(title, at)
                    if (list.none { Titles.normalise(it) == k }) { list = (listOf(title) + list).take(MAX_WISHES); added++ }
                }
            }
            for (e in o["m"].arr.orEmpty()) {
                val a = e.arr ?: continue
                val key = a.getOrNull(0).str?.takeIf { MARK_KEY.matches(it) } ?: continue
                val status = a.getOrNull(1).str?.takeIf { it in STATUSES } ?: continue
                val at = bound(a.getOrNull(2).instant() ?: continue)
                val s = ms[key]
                if (s != null && s.at >= at) continue
                ms[key] = SharedMark(status, at)
                if ((ann[key]?.status ?: "none") != status) {
                    val note = ann[key]?.note.orEmpty()
                    if (status == "none" && note.isEmpty()) ann.remove(key) else ann[key] = Mark(status, note)
                    set++
                }
            }
        }
        var next = SharedLib(wishes, ms, shared.sentAt, shared.fullAt)
        if (next.marks.size > MAX_MARKS) next = next.copy(marks = next.marks.entries.sortedByDescending { it.value.at }.take(MAX_MARKS).associate { it.toPair() })
        return Applied(forget(next, now), list.take(MAX_WISHES), ann, added, removed, set)
    }

    /**
     * Les champs `lib` des messages ouverts qui comptent : du bon format, d'un AUTRE appareil, ni trop vieux ni de l'avenir
     * lointain. Rien n'est integre sans cela.
     */
    fun libsOf(messages: List<JsonObject>, ownDev: String, now: Long): List<JsonObject> = messages.filter { m ->
        val ts = m["ts"].instant()
        m["type"].str == LIB && m["v"].instant() == Relay.VERSION.toLong() && m["dev"].str != ownDev && ts != null &&
            now - ts <= Relay.MAX_AGE_MS && ts - now <= MAX_FUTURE_MS
    }.mapNotNull { it["lib"].obj }

    /**
     * Applique des messages `lib` a l'etat, seulement si le partage est coche : reconcilie d'abord ce que le telephone a
     * maintenant, puis integre. Pure ; le nombre d'elements changes va dans `Applied`.
     */
    fun applyTo(state: AppState, libs: List<JsonElement?>, now: Long): Pair<AppState, Applied?> {
        if (state.relay?.share != true || libs.isEmpty()) return state to null
        val base = reconcile(state.shared, state.wishlist, state.marks, now)
        val r = applyLibs(base.shared, state.wishlist, state.marks, libs, now)
        var next = state.copy(shared = r.shared, wishlist = r.wishlist, marks = r.marks)
        if (r.removedWishes > 0) {
            val gone = state.wishlist.filter { it !in r.wishlist }
            next = next.copy(wishInfo = next.wishInfo - gone.map { Wish.key(it) }.toSet())
        }
        return next to r
    }

    /** Met le registre au niveau de l'etat, seulement si le partage est coche. */
    fun reconciled(state: AppState, now: Long): AppState =
        if (state.relay?.share != true) state else state.copy(shared = reconcile(state.shared, state.wishlist, state.marks, now).shared)
}
