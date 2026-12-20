package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Fact
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Rating
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.get
import io.github.diaslamka.freegames.sources.num
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.text
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.net.URLEncoder

/**
 * Les regles d'ecart Steam (1.50.0) : le portage de watch/steam-facts.js et de ruleVerdict (watch/filters.js).
 *
 * Trois regles de gout -- une note minimale, le contenu adulte, des etiquettes a eviter -- ont besoin des memes
 * faits sur un jeu. Une seule requete publique, sans cookie ni cle, les rend pour cinquante jeux d'un coup
 * (`IStoreBrowseService/GetItems`, comme « Tes gouts »). Les faits viennent de la meme capture que l'extension
 * (test/fixtures/steam-getitems-rules.json) : les deux cotes lisent la reponse de la meme facon.
 *
 * Rien n'est devine : un jeu dont Steam ne dit rien, ou dont la note repose sur trop peu d'avis, n'est JAMAIS
 * ecarte. Ecarter un jeu qu'on ne connait pas est la seule erreur qui coute -- un jeu offert perdu ne revient pas.
 * La regle « IA generative » (1.54.0, extension 2.137.0) n'est PAS dans cette reponse : la declaration n'existe que sur la
 * PAGE du jeu (`<h2>AI Generated Content Disclosure</h2>` dans `game_area_content_descriptors`, mesure du 2026-12-20, voir
 * test/fixtures/steam-ai-pages.json). Elle se lit donc a part, une page par jeu, seulement quand la case est cochee.
 */
object Facts {
    private const val DAY_MS = 24 * 3_600_000L

    /** Une fiche bouge lentement : une lecture toutes les deux semaines. */
    const val FRESH_MS = 14 * DAY_MS
    /** Un jeu que Steam ne rend pas : on redemande dans trois jours. */
    const val NONE_MS = 3 * DAY_MS
    const val MAX_ENTRIES = 400
    /** Cinquante jeux par requete : la limite que Steam accepte. */
    const val LOT = 50
    /** Sous ce nombre d'avis, un pourcentage ne veut rien dire : la note minimale n'ecarte pas. */
    const val MIN_REVIEWS = 20
    /** Une declaration lue vaut un mois ; une page non lue (age, jeu inconnu, panne) se redemande dans trois jours. */
    const val AI_FRESH_MS = 30 * DAY_MS
    const val AI_RETRY_MS = 3 * DAY_MS
    /** Pages lues par passage, une a une, avec une pause : une page pese 200 a 300 Ko. */
    const val AI_PER_RUN = 10
    const val AI_PAUSE_MS = 400L
    /** Les descripteurs de contenu de Steam : 3 = sexe reserve aux adultes, 4 = nudite ou sexe frequents. */
    val ADULT_DESCRIPTORS = setOf(3, 4)

    /** Les etiquettes a eviter qu'on propose : une liste fermee, chaque case dit ce qu'elle ecarte (numeros de GetTagList). */
    data class Preset(val key: String, val ids: List<Int>)

    val PRESETS = listOf(
        Preset("earlyAccess", listOf(493)),
        Preset("horror", listOf(1667)),
        Preset("gore", listOf(4345)),
        Preset("anime", listOf(4085)),
        Preset("visualNovel", listOf(3799)),
        Preset("idle", listOf(615955, 379975)),
        Preset("gambling", listOf(16250)),
    )

    /** Pourquoi une offre est ecartee. Le texte vit dans les ressources, ici seulement le motif. */
    enum class Reason { LOW_SCORE, ADULT, AI, TAG }

    /** Une regle de gout est-elle active ? Sans elle, aucune fiche n'est a lire. */
    fun active(st: Settings): Boolean = st.minScore > 0 || st.skipAdult || st.skipAi || st.skipTags.isNotEmpty()

    /** Une case est cochee quand tous ses numeros sont dans la liste. */
    fun isOn(st: Settings, p: Preset): Boolean = p.ids.all { it in st.skipTags }

    fun toggled(st: Settings, p: Preset, on: Boolean): List<Int> =
        if (on) (st.skipTags + p.ids).distinct() else st.skipTags.filter { it !in p.ids }

    /* ------------------------------------------------------------- le verdict */

    /** Le motif d'ecart de cette fiche sous ces reglages, ou null. Dans l'ordre de l'extension : adulte, IA, etiquette, note. */
    fun verdict(f: Fact?, st: Settings): Reason? {
        if (f == null || f.none) return null
        if (st.skipAdult && f.desc.any { it in ADULT_DESCRIPTORS }) return Reason.ADULT
        // `ai` : true (declaree), false (page lue, rien declare), null (page non lue) -- seul true ecarte.
        if (st.skipAi && f.ai == true) return Reason.AI
        if (st.skipTags.isNotEmpty() && f.tags.any { it in st.skipTags }) return Reason.TAG
        val p = f.percent
        if (st.minScore > 0 && p != null && f.count >= MIN_REVIEWS && p < st.minScore) return Reason.LOW_SCORE
        return null
    }

    /** La case d'etiquettes qui a fait ecarter cette fiche (la premiere), ou null. */
    fun skippedPreset(f: Fact?, st: Settings): Preset? =
        if (f == null || f.none) null else PRESETS.firstOrNull { p -> p.ids.any { it in st.skipTags && it in f.tags } }

    /** L'appid d'une offre : le sien, ou celui que la recherche de sa note a trouve. */
    fun appId(o: Offer, ratings: Map<String, Rating>): String? = Bargain.appId(o, ratings)

    /** La fiche connue d'une offre, ou null (jeu inconnu de Steam, ou pas encore lu). */
    fun factFor(o: Offer, s: AppState): Fact? = appId(o, s.ratings)?.let { s.facts[it] }?.takeIf { !it.none }

    /** Les offres en cours que tes regles ecartent de la recuperation automatique : ce que « Recuperer quand meme » propose. */
    fun skipped(s: AppState, now: Long): List<Offer> {
        if (!active(s.settings)) return emptyList()
        return s.offers.values
            .filter { it.isOpen(now) && Rules.claimable(it, s.settings) }
            .filter { Rules.claimedEntry(it, s.library) == null && !Rules.ownedOnSteam(it, s) && !Rules.inDeja(it, s) }
            .filter { skipReason(it, s) != null }
            .sortedWith(compareBy<Offer> { it.end ?: Long.MAX_VALUE }.thenBy { it.title })
    }

    /** Pourquoi cette offre est ecartee par tes regles, ou null. Sans regle active, jamais. */
    fun skipReason(o: Offer, s: AppState): Reason? = if (active(s.settings)) verdict(factFor(o, s), s.settings) else null

    /* ------------------------------------------------------------- la lecture */

    fun needs(facts: Map<String, Fact>, appid: String, now: Long): Boolean {
        val f = facts[appid] ?: return true
        return now - f.at >= (if (f.none) NONE_MS else FRESH_MS)
    }

    fun url(appids: List<String>, country: String): String {
        val input = buildJsonObject {
            put("ids", buildJsonArray { appids.forEach { add(buildJsonObject { put("appid", it.toLong()) }) } })
            put("context", buildJsonObject {
                put("language", "english")
                put("country_code", if (Regex("^[A-Z]{2}$").matches(country)) country else "FR")
            })
            put("data_request", buildJsonObject {
                put("include_tag_count", 20)
                put("include_reviews", true)
            })
        }
        return Tonight.ITEMS_URL + "?input_json=" + URLEncoder.encode(input.toString(), "UTF-8")
    }

    private fun ints(list: List<JsonElement>?): List<Int> = list.orEmpty().mapNotNull { e ->
        e.num?.toInt()?.takeIf { it >= 0 && it.toDouble() == e.num }
    }

    /** La fiche compacte d'un element de la reponse, ou null si l'element n'est pas un jeu lu. */
    fun readItem(item: JsonElement, now: Long): Pair<String, Fact>? {
        val appid = (item["id"] ?: item["appid"]).text.orEmpty()
        if (!Regex("^\\d+$").matches(appid) || appid == "0") return null
        if (item["success"].num?.toInt() != 1) return appid to Fact(at = now, none = true)
        // Les avis sont dans `reviews.summary_filtered` (toutes langues, hors vagues d'avis hors-sujet) : mesure du 2026-12-18.
        val rv = item["reviews"]
        val r = item["reviews"]["summary_filtered"] ?: rv
        val pct = r["percent_positive"].num?.takeIf { it in 0.0..100.0 }?.let { Math.round(it).toInt() }
        val count = r["review_count"].num?.takeIf { it >= 0 }?.toInt() ?: 0
        val direct = ints(item["tagids"].arr)
        val tags = if (direct.isNotEmpty()) direct else ints(item["tags"].arr.orEmpty().mapNotNull { it["tagid"] })
        return appid to Fact(at = now, percent = pct, count = count, desc = ints(item["content_descriptorids"].arr), tags = tags.take(20))
    }

    fun parse(body: String, now: Long): List<Pair<String, Fact>> {
        val items = parseJson(body)["response"]["store_items"].arr ?: return emptyList()
        return items.mapNotNull { readItem(it, now) }
    }

    /** Les offres dont la fiche manque ou a vieilli : leurs appid, cinquante au plus, sans doublon. */
    fun wanted(s: AppState, now: Long): List<String> =
        s.offers.values.filter { it.isOpen(now) && Rules.claimable(it, s.settings) }
            .mapNotNull { appId(it, s.ratings) }.distinct()
            .filter { needs(s.facts, it, now) }.take(LOT)

    /**
     * Lit les fiches de ces appid en UNE requete sans cookie. Rend null quand Steam ne repond pas : on reessaiera au
     * prochain passage, rien n'est ecrit. Seuls les numeros demandes sont gardes.
     */
    suspend fun fetch(fetcher: Fetcher, appids: List<String>, now: Long, country: String): Map<String, Fact>? {
        val ids = appids.filter { Regex("^\\d+$").matches(it) }.distinct().take(LOT)
        if (ids.isEmpty()) return emptyMap()
        val r = runCatchingSuspend { fetcher.get(url(ids, country)) }.getOrNull()?.takeIf { it.ok } ?: return null
        // Une reponse sans la liste attendue n'est pas « aucun jeu » : c'est une panne, on reessaiera.
        val items = runCatching { parseJson(r.body)["response"]["store_items"].arr }.getOrNull() ?: return null
        return items.mapNotNull { readItem(it, now) }.filter { it.first in ids }.toMap()
    }

    /* ------------------------------------------------- la declaration d'IA (1.54.0) */

    fun aiUrl(appid: String): String = "https://store.steampowered.com/app/" + URLEncoder.encode(appid, "UTF-8") + "/?l=english"

    private val APP_NAME = Regex("id=\"appHubAppName\"")
    private val AI_TITLE = Regex("""<h2[^>]*>\s*AI Generated Content Disclosure\s*</h2>""", RegexOption.IGNORE_CASE)

    /**
     * Ce que dit une page de fiche : true (declaration d'IA), false (page lue, rien declare) ou null (page non lue : controle
     * d'age, jeu inconnu, page vide). `finalUrl` est l'adresse apres redirection.
     */
    fun readAi(html: String?, finalUrl: String?): Boolean? {
        if (html.isNullOrEmpty()) return null
        if (finalUrl != null && finalUrl.contains("/agecheck/", ignoreCase = true)) return null
        if (!APP_NAME.containsMatchIn(html)) return null
        return AI_TITLE.containsMatchIn(html)
    }

    /** Faut-il lire la page de cet appid ? La fiche doit exister : sans elle, rien ne dit que c'est un jeu. */
    fun needsAi(facts: Map<String, Fact>, appid: String, now: Long): Boolean {
        val f = facts[appid] ?: return false
        if (f.none) return false
        val at = f.aiAt ?: return true
        return now - at >= (if (f.ai != null) AI_FRESH_MS else AI_RETRY_MS)
    }

    /** Les offres en cours dont la page est a lire : leurs appid, dix au plus, sans doublon. */
    fun wantedAi(s: AppState, now: Long): List<String> =
        s.offers.values.filter { it.isOpen(now) && Rules.claimable(it, s.settings) }
            .mapNotNull { appId(it, s.ratings) }.distinct()
            .filter { needsAi(s.facts, it, now) }.take(AI_PER_RUN)

    /**
     * Lit, une a une, les pages de ces jeux (sans cookie) et rend les fiches avec leur declaration. Une page non lue range `null`
     * (donc n'ecarte personne) ; Steam essouffle (429, 5xx) ou pas de reseau : on arrete, sans rien ecrire de plus.
     */
    suspend fun fetchAi(
        fetcher: Fetcher, facts: Map<String, Fact>, appids: List<String>, now: Long,
        pause: suspend (Long) -> Unit = { kotlinx.coroutines.delay(it) },
    ): Map<String, Fact> {
        val out = LinkedHashMap<String, Fact>()
        for ((i, appid) in appids.filter { Regex("^\\d+$").matches(it) }.distinct().take(AI_PER_RUN).withIndex()) {
            val base = facts[appid]?.takeIf { !it.none } ?: continue
            if (i > 0) pause(AI_PAUSE_MS)
            val r = runCatchingSuspend { fetcher.get(aiUrl(appid), accept = "text/html") }.getOrNull() ?: break
            if (r.code == 429 || r.code >= 500) break
            out[appid] = base.copy(ai = if (r.ok) readAi(r.body, r.finalUrl) else null, aiAt = now)
        }
        return out
    }

    /** Range des fiches lues : relire la note d'un jeu ne perd pas ce que sa page a dit de l'IA. */
    fun stored(old: Map<String, Fact>, found: Map<String, Fact>): Map<String, Fact> =
        old + found.mapValues { (k, v) ->
            val avant = old[k]
            if (!v.none && avant != null && !avant.none && avant.aiAt != null) v.copy(ai = avant.ai, aiAt = avant.aiAt) else v
        }

    /** Range des declarations d'IA lues sur les pages, sur les fiches deja la : rien d'autre n'est touche. */
    fun storedAi(old: Map<String, Fact>, found: Map<String, Fact>): Map<String, Fact> =
        old + found.mapNotNull { (k, v) -> old[k]?.takeIf { !it.none }?.copy(ai = v.ai, aiAt = v.aiAt)?.let { k to it } }

    /** Range des fiches et garde les MAX_ENTRIES plus recentes. */
    fun trimmed(facts: Map<String, Fact>): Map<String, Fact> =
        if (facts.size <= MAX_ENTRIES) facts else facts.entries.sortedByDescending { it.value.at }.take(MAX_ENTRIES).associate { it.toPair() }
}
