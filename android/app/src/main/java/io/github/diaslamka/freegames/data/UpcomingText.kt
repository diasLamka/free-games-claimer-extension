package io.github.diaslamka.freegames.data

import android.content.Context
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.model.Upcoming

/**
 * Le titre d'une ouverture annoncee, dit dans la langue de l'application.
 *
 * Epic annonce ses jeux mystere avec un titre de marketing en anglais, quelle que soit la langue de la
 * boutique : « Mystery Game 3 - Holiday Sale 2026 ». Il est long (la ligne le coupait) et anglais dans une
 * application francaise : on le dit « Jeu mystere 3 ». Tout autre titre reste tel que la source l'a donne.
 * La donnee stockee ne change pas : seul l'affichage.
 */
object UpcomingText {
    fun title(context: Context, title: String): String =
        Titles.mysteryNumber(title)?.let { context.getString(R.string.mystery_game, it).trim() } ?: title

    fun title(context: Context, w: Upcoming): String = title(context, w.title)
}
