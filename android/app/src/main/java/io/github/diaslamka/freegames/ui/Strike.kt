package io.github.diaslamka.freegames.ui

import android.animation.ValueAnimator
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import kotlin.math.min

/**
 * Les jeux devenus « recuperes » sous les yeux : vus a l'ecran sans l'etre, puis l'etant. Ce qui etait deja pris a
 * l'arrivee ne compte pas, et chaque coup ne se joue qu'une fois (une tuile qui revient dans la liste ne le rejoue pas).
 */
class StampEvents {
    private var waiting = emptySet<String>()
    private val fresh = mutableSetOf<String>()

    fun update(present: Set<String>, claimed: Set<String>) {
        fresh += claimed.intersect(waiting)
        waiting = present - claimed
    }

    fun pending(key: String): Boolean = key in fresh
    fun take(key: String): Boolean = fresh.remove(key)
}

val LocalStampEvents = compositionLocalOf<StampEvents?> { null }

private const val STRIKE_MS = 220
private const val HIT_MS = 120
private const val SETTLE_MS = 170
private val Fall = CubicBezierEasing(.5f, 0f, 1f, .6f)

/** Ou en est le coup de tampon de cette offre : 1 = pose (l'etat normal, et le seul quand le systeme coupe les animations). */
@Composable
fun rememberStrike(key: String, claimed: Boolean): () -> Float {
    val events = LocalStampEvents.current
    val t = remember(key) { Animatable(if (claimed && events?.pending(key) == true && ValueAnimator.areAnimatorsEnabled()) 0f else 1f) }
    LaunchedEffect(key, claimed) {
        if (!claimed || events?.take(key) != true || !ValueAnimator.areAnimatorsEnabled()) return@LaunchedEffect
        t.snapTo(0f)
        t.animateTo(1f, tween(STRIKE_MS, easing = LinearEasing))
    }
    return { t.value }
}

/** Le tampon s'abat (120 ms d'elan), rebondit une pose, puis se pose. Lu au trace seulement. */
fun Modifier.stampStrike(t: () -> Float, total: Int = STRIKE_MS): Modifier = graphicsLayer {
    val ms = t() * total
    val scale = when {
        ms < HIT_MS -> 2.4f - 1.48f * Fall.transform(ms / HIT_MS)
        ms < SETTLE_MS -> 1.06f
        else -> 1f
    }
    scaleX = scale
    scaleY = scale
    alpha = min(1f, ms / 40f)
}

/** La carte encaisse le coup : quatre points vers son ombre, le temps d'une pose. */
fun Modifier.strikeShock(t: () -> Float): Modifier = graphicsLayer {
    val ms = t() * STRIKE_MS
    val d = if (ms >= HIT_MS && ms < SETTLE_MS) 4.dp.toPx() else 0f
    translationX = d
    translationY = d
}

/** La valeur recuperee bascule quand un jeu s'ajoute pendant qu'on la regarde ; jamais a l'arrivee sur l'ecran. */
@Composable
fun Modifier.flipOnGrowth(count: Int): Modifier {
    val angle = remember { Animatable(0f) }
    val seen = remember { intArrayOf(count) }
    LaunchedEffect(count) {
        val grew = count > seen[0]
        seen[0] = count
        if (!grew || !ValueAnimator.areAnimatorsEnabled()) return@LaunchedEffect
        angle.snapTo(-90f)
        angle.animateTo(0f, tween(STRIKE_MS, easing = LinearEasing))
    }
    return graphicsLayer { rotationX = angle.value }
}
