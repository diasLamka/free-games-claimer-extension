package io.github.diaslamka.freegames.data

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** Ce que l'annonce attend au plus de ce qui l'habille (note, gouts). */
internal const val ENRICH_MS = 5_000L

/**
 * L'annonce d'abord. Ce qui habille la notification a cinq secondes ; lent, en panne ou coupe par le systeme, elle part
 * quand meme. Et rien n'est note « annonce » tant qu'elle n'est pas postee : un passage mort avant la reannoncera.
 */
internal suspend fun announceThenMark(enrich: suspend () -> Unit, post: suspend () -> Unit, mark: suspend () -> Unit, limitMs: Long = ENRICH_MS) {
    try {
        withTimeoutOrNull(limitMs) { runCatchingSuspend { enrich() } }
    } finally {
        withContext(NonCancellable) {
            post()
            mark()
        }
    }
}
