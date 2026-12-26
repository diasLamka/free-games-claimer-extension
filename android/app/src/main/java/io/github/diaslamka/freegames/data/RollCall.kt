package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.sources.EpicMobileSource
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.FabSource
import io.github.diaslamka.freegames.sources.GamerPowerSource
import io.github.diaslamka.freegames.sources.GogSource
import io.github.diaslamka.freegames.sources.SourceResult
import io.github.diaslamka.freegames.sources.SteamSource
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * L'appel des magasins (1.59.0) : pendant une recherche, qui a repondu, qui manque. L'ecran en fait son chargement --
 * une case par source, qui bascule a sa VRAIE reponse. Rien n'est garde : c'est l'instant, pas l'etat.
 */
object RollCall {
    enum class Answer { WAITING, OK, KO }

    /** `answers` dans l'ordre des cases ; il reste lisible apres l'appel (`active` faux), le temps que l'ecran se referme. */
    data class Roll(val answers: Map<String, Answer> = emptyMap(), val active: Boolean = false)

    private val mutable = MutableStateFlow(Roll())
    val state: StateFlow<Roll> = mutable.asStateFlow()

    /** Les sources interrogees avec ces reglages : celles qu'on a coupees n'ont pas de case. */
    fun names(st: Settings): List<String> = listOfNotNull(
        EpicSource.NAME, GogSource.NAME, SteamSource.NAME, GamerPowerSource.NAME,
        EpicMobileSource.NAME.takeIf { st.showMobile }, FabSource.NAME.takeIf { st.showFab },
    )

    fun open(names: List<String>) {
        mutable.value = Roll(names.associateWith { Answer.WAITING }, active = true)
    }

    /** Interroge une source et note sa reponse des qu'elle arrive. */
    suspend fun ask(name: String, block: suspend () -> SourceResult): SourceResult {
        val r = block()
        mutable.update { roll -> if (name in roll.answers) roll.copy(answers = roll.answers + (name to if (r.ok) Answer.OK else Answer.KO)) else roll }
        return r
    }

    fun close() = mutable.update { it.copy(active = false) }
}
