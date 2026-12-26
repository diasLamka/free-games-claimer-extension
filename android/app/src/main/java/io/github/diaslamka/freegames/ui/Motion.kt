package io.github.diaslamka.freegames.ui

import android.animation.ValueAnimator
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import kotlin.math.floor

/*
 * Le mouvement de l'appli (1.59.0). La regle : on anime un EVENEMENT, une fois, par poses tenues, au trace seulement
 * (rien a remettre en page) ; au repos rien ne tourne, et rien ne joue quand le telephone coupe les animations.
 */

/** Un mouvement par crans, comme `steps(n)` en CSS : n poses tenues au lieu d'un glissement. */
internal fun steps(n: Int): Easing = Easing { f -> if (f >= 1f) 1f else floor(f * n) / n }

/** Les poses d'une secousse, en dp ; la derniere est le repos. */
internal val SHAKE = floatArrayOf(-6f, 5f, -3f, 2f, 0f)

internal const val HAZARD_STEPS = 4

/** La bande de chantier de la charte ; `phase` (0 a 1) la decale d'une rayure. */
internal fun DrawScope.hazard(phase: Float, a: Color, b: Color) = clipRect {
    val w = 9.dp.toPx()
    drawRect(a)
    var x = -size.height - 2 * w + phase * 2 * w
    val stripe = Path()
    while (x < size.width) {
        stripe.moveTo(x, size.height)
        stripe.lineTo(x + size.height, 0f)
        stripe.lineTo(x + size.height + w, 0f)
        stripe.lineTo(x + w, size.height)
        stripe.close()
        x += 2 * w
    }
    drawPath(stripe, b)
}

/**
 * Ce qui arrive sous les yeux : un jeu nouveau, un essai qui echoue. Le premier etat vu est le point de depart, il ne
 * joue rien ; un evenement ne se joue qu'une fois, et s'oublie s'il n'a pas ete vu a temps (une tuile plus bas dans la liste).
 */
class TileEvents(private val clock: () -> Long = SystemClock::uptimeMillis) {
    private var known: Set<String>? = null
    private var tries: Map<String, Long>? = null
    private val arrived = mutableMapOf<String, Long>()
    private val hurt = mutableMapOf<String, Long>()

    fun offers(present: Set<String>) {
        val before = known
        if (before != null) (present - before).forEach { arrived[it] = clock() }
        known = before.orEmpty() + present
    }

    /** `failures` : la cle d'une offre et l'heure de son dernier essai rate. */
    fun failures(failures: Map<String, Long>) {
        val before = tries
        if (before != null) failures.forEach { (k, at) -> if (at > (before[k] ?: 0L)) hurt[k] = clock() }
        tries = failures
    }

    fun arriving(key: String): Boolean = live(arrived, key)
    fun failing(key: String): Boolean = live(hurt, key)
    fun takeArrival(key: String): Boolean = live(arrived, key).also { arrived.remove(key) }
    fun takeFailure(key: String): Boolean = live(hurt, key).also { hurt.remove(key) }

    private fun live(m: Map<String, Long>, key: String): Boolean = m[key]?.let { clock() - it < WINDOW_MS } == true

    companion object {
        const val WINDOW_MS = 2_500L
    }
}

val LocalTileEvents = compositionLocalOf<TileEvents?> { null }

private const val SLIDE_MS = 420
private const val SLAT_MS = 210
private const val SLAT_GAP_MS = 52
private const val SLATS = 6
private const val ARRIVAL_MS = SLIDE_MS + SLATS * SLAT_GAP_MS + SLAT_MS
private const val FAIL_MS = 380
private const val FAIL_HIT_MS = 120

/** Le trajet du papier, de la fente a sa place : la meme duree pour les billets qu'il pousse (GamesScreen). */
internal val PaperSpec = tween<androidx.compose.ui.unit.IntOffset>(SLIDE_MS, easing = steps(9))

/** L'arrivee de cette offre : 1 = en place (l'etat normal). */
@Composable
fun rememberArrival(key: String): () -> Float {
    val events = LocalTileEvents.current
    return rememberOnce(key, events?.arriving(key) == true, ARRIVAL_MS) { events?.takeArrival(key) == true }
}

/** L'echec de cette offre ; `at` : l'heure du dernier essai rate, ou null. 1 = au repos. */
@Composable
fun rememberFailure(key: String, at: Long?): () -> Float {
    val events = LocalTileEvents.current
    return rememberOnce(key, at != null && events?.failing(key) == true, FAIL_MS, at) { at != null && events?.takeFailure(key) == true }
}

@Composable
private fun rememberOnce(key: String, due: Boolean, ms: Int, trigger: Any? = Unit, take: () -> Boolean): () -> Float {
    val t = remember(key) { Animatable(if (due && ValueAnimator.areAnimatorsEnabled()) 0f else 1f) }
    LaunchedEffect(key, trigger) {
        if (!take() || !ValueAnimator.areAnimatorsEnabled()) {
            t.snapTo(1f)
            return@LaunchedEffect
        }
        t.snapTo(0f)
        t.animateTo(1f, tween(ms, easing = LinearEasing))
    }
    return { t.value }
}

/** Le billet sort de la fente au-dessus de lui, en neuf crans. */
fun Modifier.arrive(t: () -> Float): Modifier = this
    .graphicsLayer { clip = t() * ARRIVAL_MS < SLIDE_MS && t() < 1f }
    .graphicsLayer { translationY = -size.height * (1f - PAPER.transform((t() * ARRIVAL_MS / SLIDE_MS).coerceIn(0f, 1f))) }

private val PAPER = steps(9)
private val SLAT = steps(6)

/** La jaquette arrive derriere six volets noirs, qui partent un sur deux vers le haut et vers le bas. */
fun Modifier.slats(t: () -> Float): Modifier = drawWithContent {
    drawContent()
    val ms = t() * ARRIVAL_MS
    if (t() >= 1f) return@drawWithContent
    clipRect {
        val w = size.width / SLATS
        for (i in 0 until SLATS) {
            val gone = SLAT.transform(((ms - SLIDE_MS - i * SLAT_GAP_MS) / SLAT_MS).coerceIn(0f, 1f))
            if (gone < 1f) drawRect(Color.Black, Offset(i * w, size.height * gone * if (i % 2 == 0) -1 else 1), Size(w + 1f, size.height))
        }
    }
}

/** Un essai rate : le tampon tombe, puis la carte est secouee. */
fun Modifier.shake(t: () -> Float): Modifier = graphicsLayer {
    val ms = t() * FAIL_MS - FAIL_HIT_MS
    val i = (ms / (FAIL_MS - FAIL_HIT_MS) * SHAKE.size).toInt()
    translationX = if (ms < 0f || t() >= 1f) 0f else SHAKE[i.coerceIn(0, SHAKE.lastIndex)].dp.toPx()
}

/** Le meme coup de tampon que « recupere », pour un echec. */
fun Modifier.failStrike(t: () -> Float): Modifier = stampStrike(t, FAIL_MS)
