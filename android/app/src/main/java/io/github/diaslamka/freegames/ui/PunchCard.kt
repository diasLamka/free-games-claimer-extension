package io.github.diaslamka.freegames.ui

import android.animation.ValueAnimator
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.claim.ClaimSession
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.ui.theme.LocalBrut

/**
 * Ou en est la recuperation d'un jeu : `stage` 0 a 3 (ouvrir, lire, prendre, tampon). `done` : le magasin a dit oui, les
 * quatre cases sont poinconnees. `failed` : arretee a cette case-la.
 */
data class Punch(val stage: Int, val done: Boolean = false, val failed: Boolean = false)

/**
 * Lit les etapes REELLES de [ClaimSession.Ui] (1.59.0). Elle retient la derniere etape du jeu en cours : la session
 * l'efface en finissant, et c'est justement elle qui dit ou cela s'est arrete.
 */
class PunchMemo {
    private var index = -1
    private var before = 0
    private var reached = 0
    private var over = false

    fun read(ui: ClaimSession.Ui): Punch {
        // Un autre jeu, ou une recuperation relancee (la liste des issues repart de zero).
        if (ui.running && (ui.index != index || ui.outcomes.size < before || (over && ui.outcomes.size == before))) {
            index = ui.index
            before = ui.outcomes.size
            reached = 0
            over = false
        }
        when (ui.step) {
            ClaimSession.STEP_OPEN -> reached = 0
            ClaimSession.STEP_WAIT -> reached = 1
            ClaimSession.STEP_CLAIM -> reached = 2
        }
        val end = ui.outcomes.getOrNull(before) ?: return Punch(reached)
        over = true
        return if (end.verdict in Verdicts.ACQUIRED) Punch(3, done = true) else Punch(reached, failed = true)
    }
}

/** La carte a quatre cases, et les secondes passees sur ce jeu dans celle en cours : une case n'est poinconnee que si l'etape est franchie. Rien n'avance tout seul. */
@Composable
fun PunchCard(punch: Punch, seconds: Int = 0, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val at = remember { Animatable(punch.stage.toFloat()) }
    val plunge = remember { Animatable(1f) }
    LaunchedEffect(punch.stage, punch.done) {
        val target = punch.stage.toFloat()
        if (!ValueAnimator.areAnimatorsEnabled()) {
            at.snapTo(target)
            return@LaunchedEffect
        }
        // Un coup dans la case franchie, puis le poincon passe a la suivante ; en arriere (page rouverte), il revient sans frapper.
        if (target > at.value) {
            plunge.snapTo(0f)
            plunge.animateTo(1f, tween(120, easing = LinearEasing))
        }
        at.animateTo(target, tween(150, easing = steps(4)))
        if (punch.done) {
            plunge.snapTo(0f)
            plunge.animateTo(1f, tween(120, easing = LinearEasing))
        }
    }
    // Le texte de l'etape, au-dessus, dit deja tout a TalkBack.
    Row(
        modifier.fillMaxWidth().clearAndSetSemantics { }.padding(top = 10.dp).drawWithContent {
            drawContent()
            val cell = size.width / 4
            val x = (at.value + .5f) * cell
            val down = if (plunge.value > .33f && plunge.value < .85f) 9.dp.toPx() else 0f
            val half = 11.dp.toPx()
            val top = -8.dp.toPx() + down
            val cx = if (rtl) size.width - x else x
            drawPath(
                Path().apply {
                    moveTo(cx - half, top); lineTo(cx + half, top); lineTo(cx + half, top + 9.dp.toPx())
                    lineTo(cx, top + 18.dp.toPx()); lineTo(cx - half, top + 9.dp.toPx()); close()
                },
                Color.Black,
            )
        }.border(3.dp, Color.Black).padding(3.dp),
    ) {
        listOf(R.string.punch_open, R.string.punch_read, R.string.punch_take, R.string.punch_stamp).forEachIndexed { i, label ->
            val passed = punch.done || i < punch.stage
            val stopped = punch.failed && i == punch.stage
            val current = !passed && !stopped && i == punch.stage
            Column(
                Modifier.weight(1f).height(50.dp)
                    .background(if (passed) b.accent else if (stopped) Color.Black else Color.White)
                    .drawBehind {
                        if (current) hazard(0f, b.accent, Color.Black)
                        // La perforation entre deux cases.
                        if (i > 0) {
                            val edge = if (rtl) size.width else 0f
                            var y = 0f
                            while (y < size.height) {
                                drawLine(Color.Black, Offset(edge, y), Offset(edge, y + 5.dp.toPx()), 2.dp.toPx())
                                y += 9.dp.toPx()
                            }
                        }
                        if (passed) drawCircle(Color.Black, 7.dp.toPx(), Offset(size.width / 2, 20.dp.toPx()))
                        if (stopped) {
                            val r = 6.dp.toPx()
                            val c = Offset(size.width / 2, 20.dp.toPx())
                            drawLine(b.accent, c + Offset(-r, -r), c + Offset(r, r), 3.dp.toPx())
                            drawLine(b.accent, c + Offset(r, -r), c + Offset(-r, r), 3.dp.toPx())
                        }
                    },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(Modifier.weight(1f), contentAlignment = Alignment.BottomCenter) {
                    if (current && seconds > 0) Text(
                        "$seconds s", maxLines = 1, softWrap = false, color = Color.White, style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.background(Color.Black).padding(horizontal = 4.dp),
                    )
                }
                BasicText(
                    stringResource(label).uppercase(), maxLines = 1,
                    style = MaterialTheme.typography.labelSmall.copy(color = if (stopped) Color.White else Color.Black, textAlign = TextAlign.Center),
                    autoSize = TextAutoSize.StepBased(minFontSize = 7.sp, maxFontSize = 11.sp, stepSize = 0.5.sp),
                    modifier = Modifier.padding(horizontal = 4.dp).padding(bottom = 3.dp)
                        .background(if (stopped) Color.Black else if (passed) b.accent else Color.White).padding(horizontal = 3.dp),
                )
            }
        }
    }
}
