package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.sources.JSON
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import java.text.Normalizer
import java.time.LocalDate
import java.time.ZoneId

/**
 * Les codes d'echange que le moteur garde dans `FGC_pending_codes` (src/core/20-luna-codes.js) : jusqu'ici aucun ecran ne
 * les montrait, ils etaient perdus. Un code est un porteur : il ne sort de l'etat que vers l'ecran et le presse-papiers,
 * jamais vers le journal, le diagnostic, le relais ou une sauvegarde. Pur.
 */
object Codes {
    const val KEY = "FGC_pending_codes"

    /** `member` : l'identifiant du proche pour qui le code a ete obtenu, null pour le compte principal. */
    data class Pending(
        val code: String,
        val store: String,
        val title: String,
        val offerId: String?,
        val deadline: String?,
        val ts: Long?,
        val member: String? = null,
    ) {
        /** Sans le code : une trace de cet objet ne doit pas le donner. */
        override fun toString() = "Pending($store, $title)"
    }

    /** Les memes adresses que le popup (watch/codes.js) ; ailleurs, on ne promet rien. */
    fun redeemUrl(store: String): String? = when (store) {
        "gog" -> "https://www.gog.com/redeem"
        "microsoft" -> "https://account.microsoft.com/billing/redeem"
        else -> null
    }

    fun storeLabel(store: String): String = when (store) {
        "gog" -> "GOG"
        "microsoft" -> "Microsoft"
        "epic" -> "Epic Games"
        "amazon" -> "Amazon"
        "ubisoft" -> "Ubisoft"
        "ea" -> "EA"
        "blizzard" -> "Battle.net"
        "legacy" -> "Legacy Games"
        else -> "?"
    }

    private fun text(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.takeIf { it.isNotBlank() }

    /** La liste, telle que le moteur l'ecrit (une chaine JSON) ; illisible, elle vaut vide. */
    private fun rows(raw: JsonElement?): List<JsonObject> {
        val array = raw as? JsonArray
            ?: runCatching { JSON.parseToJsonElement(text(raw) ?: return emptyList()) as? JsonArray }.getOrNull()
        return array.orEmpty().filterIsInstance<JsonObject>()
    }

    /** Les codes encore a echanger : ni deja echanges, ni refuses pour de bon. Une entree bancale est ignoree, pas la liste. */
    fun parse(raw: JsonElement?, member: String? = null): List<Pending> = rows(raw).mapNotNull { o ->
        val code = text(o["code"]) ?: return@mapNotNull null
        if (text(o["status"]) in setOf("redeemed", "invalid")) return@mapNotNull null
        Pending(
            code = code, store = text(o["store"]) ?: "unknown", title = text(o["title"]).orEmpty(), offerId = text(o["offerId"]),
            deadline = text(o["deadline"]), ts = (o["ts"] as? JsonPrimitive)?.longOrNull, member = member,
        )
    }

    // Un code relu deux fois ne fait qu'une ligne : la liste de l'ecran exige des cles uniques.
    fun all(s: AppState): List<Pending> =
        (parse(s.engine[KEY]) + s.family.flatMap { parse(it.engine[KEY], it.id) }).distinctBy { it.member to it.code }

    /** Les codes de `after` qui n'etaient pas dans `before`. */
    fun arrived(before: JsonElement?, after: JsonElement?): List<Pending> {
        val known = rows(before).mapNotNull { text(it["code"]) }.toSet()
        return parse(after).filter { it.code !in known }
    }

    private val MONTHS = listOf(
        listOf("january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"),
        listOf("janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"),
    )
    private val DATE = Regex("(\\d{1,2})(?:er|st|nd|rd|th)?\\s+([\\p{L}.]+)\\s+(\\d{4})", RegexOption.IGNORE_CASE)
    private val MARKS = Regex("\\p{M}")

    /** Le jour d'une date limite ecrite en toutes lettres (watch/codes.js, deadlineDay) ; null plutot qu'une date fausse. */
    fun deadlineDay(deadline: String?): LocalDate? {
        val m = DATE.find(deadline ?: return null) ?: return null
        val word = Normalizer.normalize(m.groupValues[2].lowercase().replace(".", ""), Normalizer.Form.NFD).replace(MARKS, "")
        var month = MONTHS.firstNotNullOfOrNull { names -> names.indexOf(word).takeIf { it >= 0 } }
        if (month == null && word.length >= 3) month = MONTHS.firstNotNullOfOrNull { names ->
            names.filter { it.startsWith(word) }.singleOrNull()?.let { names.indexOf(it) }
        }
        return runCatching { LocalDate.of(m.groupValues[3].toInt(), (month ?: return null) + 1, m.groupValues[1].toInt()) }.getOrNull()
    }

    /** Les codes dont la date limite tombe aujourd'hui, demain ou apres-demain. */
    fun ending(s: AppState, now: Long, zone: ZoneId = ZoneId.systemDefault()): List<Pending> {
        val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        return all(s).filter { p -> deadlineDay(p.deadline)?.let { !it.isBefore(today) && !it.isAfter(today.plusDays(2)) } == true }
    }

    /** La cle d'un rappel deja donne : le jeu et la date, jamais le code. */
    fun reminderKey(p: Pending): String = "code:${p.member.orEmpty()}:${p.title}:${p.deadline}"

    /**
     * « C'est fait » : le code quitte la liste (le moteur ne le reverra plus) et le jeu rejoint la bibliotheque, au magasin
     * Amazon -- c'est la que se trouve son offre Luna, et ce qui empeche de la rouvrir.
     */
    fun done(s: AppState, p: Pending, now: Long): AppState {
        fun without(engine: Map<String, JsonElement>): Map<String, JsonElement> {
            val kept = rows(engine[KEY]).filter { text(it["code"]) != p.code }
            return engine + (KEY to JsonPrimitive(JsonArray(kept).toString()))
        }
        val title = Titles.normalise(p.title)
        val offer = s.offers.values.firstOrNull { it.store == Stores.AMAZON && title.isNotEmpty() && it.normalisedTitle == title }
        val id = offer?.let { it.storeId ?: it.sourceId } ?: p.offerId ?: title
        val entry = LibraryEntry(
            store = Stores.AMAZON, id = id, title = offer?.shownTitle ?: p.title, url = offer?.url, worth = offer?.worth,
            image = offer?.image, ts = now, status = Verdicts.REDEEMED,
        )
        val key = offer?.let { Rules.libraryKeyOf(it) } ?: Rules.libraryKey(Stores.AMAZON, id)
        if (p.member != null) {
            return s.copy(family = s.family.map {
                if (it.id != p.member) it else it.copy(engine = without(it.engine), library = it.library + (key to entry), attempts = it.attempts - listOfNotNull(offer?.key).toSet())
            })
        }
        return s.copy(engine = without(s.engine), library = s.library + (key to entry), attempts = s.attempts - listOfNotNull(offer?.key).toSet())
    }

    /** Les deux formes d'un code (src/core/19-luna-parse.js, REDEEM_CODE_PATTERN). */
    private val PATTERN = Regex("\\b[A-Z0-9]{4,8}(?:-[A-Z0-9]{4,8}){1,5}\\b|\\b(?=[A-Z]*[0-9])[A-Z0-9]{12,30}\\b")

    /** Retire d'un texte destine au journal ou a un rapport tout ce qui ressemble a un code. */
    // Deux groupes sans un seul chiffre sont un nom (« COUNTER-STRIKE »), pas un code : on les laisse.
    fun redact(value: String): String = PATTERN.replace(value) { m ->
        if (m.value.any { it.isDigit() } || m.value.count { it == '-' } >= 2) "[code]" else m.value
    }
}
