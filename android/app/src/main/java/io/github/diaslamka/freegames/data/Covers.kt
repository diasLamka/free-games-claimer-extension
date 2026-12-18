package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.CoverNote
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.Fetcher

/**
 * Les jaquettes qui manquent encore apres `Images` (1.42.0) : un jeu du registre venu du PC, une offre Luna... sans image
 * nulle part dans l'appli. Une recherche Steam par le titre exact en trouve l'en-tete. Huit au plus par passage ; un jeu
 * introuvable n'est pas recherche avant une semaine, un jeu trouve, jamais deux fois.
 */
object Covers {
    const val PER_RUN = 8
    const val MISS_MS = 7 * 24 * 3_600_000L

    /** Les titres sans image connue, a chercher : le registre d'abord (c'est ce qu'on regarde), puis les offres en cours. */
    fun missing(s: AppState, now: Long): List<String> {
        val index = Images.index(s)
        val titles = s.library.values.sortedByDescending { it.ts ?: 0 }.mapNotNull { it.title } +
            s.offers.values.filter { it.isOpen(now) }.map { it.title }
        return titles.filter { t ->
            val k = Titles.normalise(t)
            k.isNotEmpty() && !index.hasReal(t) && s.covers[k].let { it == null || (it.url == null && now - it.at >= MISS_MS) }
        }.distinctBy { Titles.normalise(it) }
    }

    /**
     * Le nom de page Epic d'un titre : celui de l'adresse de son entree au registre (un jeu obtenu par le PC porte
     * l'adresse de sa page) ou d'une offre Epic de ce nom.
     */
    internal fun epicSlug(s: AppState, key: String): String? {
        val libraryUrls = s.library.values.filter { it.store == Stores.EPIC && Titles.normalise(it.title) == key }.map { it.url }
        val offerUrls = s.offers.values.filter { it.store == Stores.EPIC && it.normalisedTitle == key }.map { it.url }
        return (libraryUrls + offerUrls).firstNotNullOfOrNull { EpicSource.slugOf(it) }
    }

    /** Le jeu est-il de chez Epic, a ce qu'en dit le registre ou les offres ? Un jeu d'un autre magasin ne va pas chercher sa page chez Epic. */
    internal fun couldBeEpic(s: AppState, key: String): Boolean {
        val stores = s.library.values.filter { Titles.normalise(it.title) == key }.map { it.store } +
            s.offers.values.filter { it.normalisedTitle == key }.map { it.store }
        return stores.any { it == Stores.EPIC || it == Stores.UNKNOWN }
    }

    /** L'image de la fiche Epic que le titre laisse deviner, ou null : page absente, ou page d'un autre jeu. */
    private suspend fun epicGuess(fetcher: Fetcher, title: String, key: String, tried: String?): String? {
        val slug = EpicSource.slugGuess(title)?.takeIf { it != tried } ?: return null
        return runCatchingSuspend {
            val r = fetcher.get(EpicSource.contentUrl(slug))
            if (r.ok && Titles.normalise(EpicSource.contentName(r.body)) == key) EpicSource.contentImage(r.body) else null
        }.getOrNull()
    }

    suspend fun refresh(fetcher: Fetcher, s: AppState, now: Long, country: String): Map<String, CoverNote> {
        val next = s.covers.toMutableMap()
        for (title in missing(s, now).take(PER_RUN)) {
            val k = Titles.normalise(title)
            // Un jeu d'Epic : l'image de sa propre fiche (1.49.2). Elle ne se trompe pas de jeu, et un jeu qui n'est
            // pas sur Steam (un exclusif Epic) n'en avait aucune. Le reste, ou un echec : la recherche Steam par le titre.
            val epic = epicSlug(s, k)?.let { slug ->
                runCatchingSuspend {
                    val r = fetcher.get(EpicSource.contentUrl(slug))
                    if (r.ok) EpicSource.contentImage(r.body) else null
                }.getOrNull()
            }
            if (epic != null) {
                next[k] = CoverNote(now, epic, null)
                continue
            }
            val hit = runCatchingSuspend {
                val r = fetcher.get(Wish.steamSearchUrl(Titles.display(title), country))
                if (r.ok) Wish.parseSteam(r.body).firstOrNull { Titles.normalise(it.title) == k } else null
            }.getOrNull()
            if (hit?.image != null) {
                next[k] = CoverNote(now, hit.image, hit.thumb)
                continue
            }
            // Ni adresse connue, ni Steam (« Master Crafted Edition » chez Epic, « Anniversary Edition » chez Steam) : le nom de page
            // que le titre donnerait chez Epic (1.49.5), pris seulement si la fiche porte exactement ce titre.
            val guess = if (couldBeEpic(s, k)) epicGuess(fetcher, title, k, tried = epicSlug(s, k)) else null
            next[k] = CoverNote(now, guess, null)
        }
        return next
    }
}
