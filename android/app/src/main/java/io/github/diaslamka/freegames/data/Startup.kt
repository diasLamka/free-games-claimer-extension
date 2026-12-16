package io.github.diaslamka.freegames.data

import android.os.Process
import android.os.SystemClock

/**
 * Ce que le demarrage coute, mesure sur ce telephone (1.49.0) et dit dans le diagnostic : des durees, rien d'autre.
 * Garde en memoire, pour le processus en cours : un demarrage a froid donne les vrais chiffres.
 */
object Startup {
    @Volatile var appInitMs: Long? = null
        private set

    /** Du debut de l'activite a son premier dessin. */
    @Volatile var firstFrameMs: Long? = null
        private set

    /** L'age du processus quand l'activite a commence : quelques secondes, c'est un demarrage a froid ; plus, le processus servait deja (la veille). */
    @Volatile var processAgeMs: Long? = null
        private set

    /** Le debut d'une mesure, a rendre a [appInitDone] ou [firstFrameDone]. */
    fun begin(): Long = System.nanoTime()

    private fun since(t0: Long): Long = (System.nanoTime() - t0) / 1_000_000

    /** `Application.onCreate` est fini : le magasin d'etat est lu, les travaux sont programmes. */
    fun appInitDone(t0: Long) {
        appInitMs = since(t0)
    }

    /** L'activite commence : l'age du processus, retenu une fois. */
    fun activityStarted() {
        if (processAgeMs == null) processAgeMs = ageMs()
    }

    /** Le premier dessin de la premiere activite du processus, retenu une fois. */
    fun firstFrameDone(t0: Long) {
        if (firstFrameMs == null) firstFrameMs = since(t0)
    }

    private fun ageMs(): Long = (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()).coerceAtLeast(0)
}
