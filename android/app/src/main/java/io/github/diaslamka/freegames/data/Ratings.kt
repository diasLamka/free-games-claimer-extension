package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Rating
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.get
import io.github.diaslamka.freegames.sources.num
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.str
import io.github.diaslamka.freegames.sources.text
import java.net.URLEncoder

/**
 * La note Steam des jeux offerts -- portage de watch/steam-ratings.js : le
 * titre exact trouve par la recherche du magasin, puis le resume de ses
 * evaluations, toutes langues. Relue une fois par semaine.
 */
object Ratings {
    private const val DAY_MS = 24 * 3_600_000L
    const val FRESH_MS = 7 * DAY_MS
    const val NONE_MS = 3 * DAY_MS
    const val PER_RUN = 8

    fun key(o: Offer): String = if (o.store == Stores.STEAM && o.storeId != null) "app:${o.storeId}" else "t:${o.normalisedTitle}"

    /** Un jeu PC, pas un DLC : c'est ce que la note de Steam decrit. */
    fun eligible(o: Offer): Boolean = o.store != Stores.EPIC_MOBILE && !o.isExtra && o.normalisedTitle.isNotEmpty()

    fun needs(r: Rating?, now: Long): Boolean = r == null || now - r.at >= (if (r.percent == null) NONE_MS else FRESH_MS)

    fun tone(r: Rating?): String? {
        val s = r?.score ?: return null
        return when {
            s >= 6 -> "good"
            s == 5 -> "mixed"
            s > 0 -> "bad"
            else -> null
        }
    }

    fun searchUrl(title: String, country: String): String =
        "https://store.steampowered.com/api/storesearch/?term=" + URLEncoder.encode(Titles.display(title).take(100), "UTF-8") +
            "&cc=" + (if (Regex("^[A-Z]{2}$").matches(country)) country else "US") + "&l=english"

    fun matchSearch(body: String, title: String): String? {
        val cible = Titles.normalise(title)
        if (cible.isEmpty()) return null
        return parseJson(body)["items"].arr.orEmpty().firstOrNull { i ->
            val type = i["type"].str
            (type == null || type == "app") && Regex("^\\d+$").matches(i["id"].text.orEmpty()) && Titles.normalise(i["name"].str) == cible
        }?.get("id").text
    }

    /**
     * Les notes de ces jeux en UNE requete (GetItems), au lieu d'une par jeu par une adresse qui ne fait plus que rediriger.
     * Un jeu d'un autre magasin passe d'abord par la recherche, une fois : son appid est garde. Ce qui n'a pas pu etre lu
     * n'est pas rendu (on reessaiera) ; un jeu sans avis est rendu sans note -- inconnue, jamais zero.
     */
    suspend fun fetchAll(fetcher: Fetcher, offers: List<Offer>, known: Map<String, Rating>, country: String, now: Long): Map<String, Rating> {
        val out = LinkedHashMap<String, Rating>()
        val wanted = LinkedHashMap<String, String>()
        for (o in offers) {
            val k = key(o)
            val appid = o.storeId?.takeIf { o.store == Stores.STEAM } ?: known[k]?.appid ?: run {
                val r = runCatchingSuspend { fetcher.get(searchUrl(o.title, country)) }.getOrNull()?.takeIf { it.ok } ?: return@run null
                val found = runCatching { matchSearch(r.body, o.title) }
                if (found.isSuccess && found.getOrNull() == null) out[k] = Rating(at = now)
                found.getOrNull()
            }
            if (appid != null) wanted[k] = appid
        }
        if (wanted.isEmpty()) return out
        val r = runCatchingSuspend { fetcher.get(Facts.url(wanted.values.distinct(), country)) }.getOrNull()?.takeIf { it.ok } ?: return out
        val items = runCatching { parseJson(r.body)["response"]["store_items"].arr }.getOrNull() ?: return out
        val byId = items.associateBy { (it["id"] ?: it["appid"]).text }
        for ((k, appid) in wanted) {
            val item = byId[appid] ?: continue
            val q = item["reviews"]["summary_filtered"]
            val total = q["review_count"].num?.toInt() ?: 0
            val percent = q["percent_positive"].num?.takeIf { it in 0.0..100.0 }
            out[k] = if (total <= 0 || percent == null) Rating(at = now, appid = appid)
            else Rating(at = now, percent = Math.round(percent).toInt(), total = total, score = q["review_score"].num?.toInt(), appid = appid)
        }
        return out
    }
}
