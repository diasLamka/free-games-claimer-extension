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

    /**
     * La version de la recherche (1.49.8). Un echec note par une recherche plus pauvre (avant la page Epic devinee, 1.49.6 / 1.49.7)
     * ne vaut plus rien : sans cela, le jeu qu'elle sait maintenant trouver restait ecarte une semaine apres la mise a jour.
     * A monter chaque fois que la recherche apprend a trouver ce qu'elle ne trouvait pas.
     */
    const val LOGIC_V = 2

    /** Un titre est-il a (re)chercher ? Jamais cherche, ou echec d'une semaine, ou echec d'une recherche d'avant la version courante. */
    private fun due(note: CoverNote?, now: Long): Boolean =
        note == null || (note.url == null && (note.v < LOGIC_V || now - note.at >= MISS_MS))

    /** Les titres que rien dans l'appli n'illustre : les offres en cours d'abord (c'est ce qu'on voit en ouvrant), puis le registre. */
    private fun withoutImage(s: AppState, now: Long): List<String> {
        val index = Images.index(s)
        val titles = s.offers.values.filter { it.isOpen(now) }.map { it.title } +
            s.library.values.sortedByDescending { it.ts ?: 0 }.mapNotNull { it.title }
        return titles.filter { t -> Titles.normalise(t).isNotEmpty() && !index.hasReal(t) }.distinctBy { Titles.normalise(it) }
    }

    /** Les titres sans image connue, a chercher maintenant. */
    fun missing(s: AppState, now: Long): List<String> =
        withoutImage(s, now).filter { due(s.covers[Titles.normalise(it)], now) }

    /** Ce que le diagnostic dit des jaquettes, en comptes : sans image, a chercher maintenant, et le reste (echec recent, attend sa semaine). */
    data class Stats(val without: Int, val queued: Int)

    fun stats(s: AppState, now: Long): Stats = Stats(withoutImage(s, now).size, missing(s, now).size)

    /**
     * Le nom de page Epic d'un titre : celui de l'adresse de son entree au registre (un jeu obtenu par le PC porte
     * l'adresse de sa page) ou d'une offre Epic de ce nom.
     */
    internal fun epicSlug(s: AppState, key: String): String? {
        val libraryUrls = s.library.values.filter { it.store == Stores.EPIC && Titles.normalise(it.title) == key }.map { it.url }
        val offerUrls = s.offers.values.filter { it.store == Stores.EPIC && it.normalisedTitle == key }.map { it.url }
        return (libraryUrls + offerUrls).firstNotNullOfOrNull { EpicSource.slugOf(it) }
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
                next[k] = CoverNote(now, epic, null, LOGIC_V)
                continue
            }
            val hit = runCatchingSuspend {
                val r = fetcher.get(Wish.steamSearchUrl(Titles.display(title), country))
                if (r.ok) Wish.parseSteam(r.body).firstOrNull { Titles.normalise(it.title) == k } else null
            }.getOrNull()
            if (hit?.image != null) {
                next[k] = CoverNote(now, hit.image, hit.thumb, LOGIC_V)
                continue
            }
            // Ni adresse connue, ni Steam (« Master Crafted Edition » chez Epic et Amazon, « Anniversary Edition » chez Steam) : le nom de
            // page que le titre donnerait chez Epic (1.49.6), pris seulement si la fiche porte exactement ce titre -- quel que soit le
            // magasin du jeu (1.49.7 : celui de Warhammer venait d'Amazon Games), car la verification du titre ne laisse passer aucun autre jeu.
            val guess = epicGuess(fetcher, title, k, tried = epicSlug(s, k))
            next[k] = CoverNote(now, guess, null, LOGIC_V)
        }
        return next
    }
}
