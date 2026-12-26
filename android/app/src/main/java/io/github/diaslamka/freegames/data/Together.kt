package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.str
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import java.util.Base64

/**
 * « On joue a quoi ensemble ? » (1.63.0) : une liste des jeux A PLUSIEURS, en texte, qu'un ami colle chez lui. Des titres et
 * rien d'autre, aucun serveur ; le meme format que watch/together.js, pour comparer un telephone et un PC.
 */
object Together {
    const val PREFIX = "FGC-JEUX1:"
    private const val MAX = 500

    data class Result(val common: List<String>, val freeNow: List<String>)

    fun encode(titles: List<String>): String =
        PREFIX + Base64.getEncoder().encodeToString(JsonArray(titles.take(MAX).map { JsonPrimitive(it) }).toString().toByteArray(Charsets.UTF_8))

    /** La liste cachee dans un message colle, ou null : le reste du message est ignore. */
    fun decode(text: String?): List<String>? {
        val at = text?.indexOf(PREFIX)?.takeIf { it >= 0 } ?: return null
        val code = text.substring(at + PREFIX.length).takeWhile { !it.isWhitespace() }.take(200_000)
        val json = runCatching { String(Base64.getDecoder().decode(code), Charsets.UTF_8) }.getOrNull() ?: return null
        return parseJson(json).arr?.mapNotNull { it.str?.trim()?.take(120)?.takeIf(String::isNotEmpty) }?.take(MAX)?.takeIf { it.isNotEmpty() }
    }

    /** Tes jeux a plusieurs : ceux de la pile que la fiche Steam dit jouables a plusieurs. */
    fun mine(s: AppState): List<String> =
        Tonight.buildPile(s).filter { c -> c.appid?.let { s.tonightApps[it]?.coop } == true }.map { it.title }.distinct().sorted()

    fun compare(mine: List<String>, theirs: List<String>, s: AppState, now: Long): Result {
        val own = mine.mapTo(HashSet()) { Titles.normalise(it) }
        val his = theirs.mapTo(HashSet()) { Titles.normalise(it) }
        val common = theirs.filter { Titles.normalise(it) in own }.distinct().sorted()
        val free = s.offers.values.filter { it.isOpen(now) && it.normalisedTitle in his && !Rules.settled(it, s) }.map { it.shownTitle }.distinct()
        return Result(common, free)
    }
}
