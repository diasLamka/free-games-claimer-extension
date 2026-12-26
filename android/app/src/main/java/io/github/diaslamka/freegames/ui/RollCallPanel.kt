package io.github.diaslamka.freegames.ui

import android.animation.ValueAnimator
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.RollCall
import io.github.diaslamka.freegames.sources.EpicMobileSource
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.FabSource
import io.github.diaslamka.freegames.sources.GogSource
import io.github.diaslamka.freegames.sources.SteamSource
import io.github.diaslamka.freegames.ui.theme.Display
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first

/** Le chargement de la recherche (1.59.0) : l'appel des magasins, au lieu du rond d'Android. Voir [RollCall]. */
@Composable
fun RollCallPanel(modifier: Modifier = Modifier) {
    val roll by RollCall.state.collectAsStateWithLifecycle()
    RollCallView(roll.answers, modifier)
}

@Composable
internal fun RollCallView(answers: Map<String, RollCall.Answer>, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    val said = answers.values.count { it != RollCall.Answer.WAITING }
    val waiting = said < answers.size
    val animated = remember { ValueAnimator.areAnimatorsEnabled() }
    // La bande de chantier avance d'un cran tant qu'un magasin se fait attendre : huit dessins par seconde, et plus rien ensuite.
    val step = remember { mutableIntStateOf(0) }
    LaunchedEffect(waiting) {
        while (waiting && animated) {
            delay(120)
            step.intValue = (step.intValue + 1) % HAZARD_STEPS
        }
    }
    // Le panneau sort du bord, en cinq crans.
    val slide = remember { Animatable(if (animated) 0f else 1f) }
    LaunchedEffect(Unit) { slide.animateTo(1f, tween(170, easing = steps(5))) }
    Column(
        modifier.fillMaxWidth().graphicsLayer { clip = slide.value < 1f }.graphicsLayer { translationY = -size.height * (1f - slide.value) }
            .padding(start = 14.dp, end = 17.dp, bottom = 14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(painterResource(R.drawable.ic_stat_ticket), null, tint = b.ink, modifier = Modifier.size(20.dp))
            Text(
                (if (waiting) stringResource(R.string.roll_asking) else stringResource(R.string.roll_answered, answers.values.count { it == RollCall.Answer.OK }, answers.size)).uppercase(),
                style = MaterialTheme.typography.labelLarge, color = b.ink, modifier = Modifier.weight(1f),
            )
            Text("$said/${answers.size}", style = MaterialTheme.typography.labelLarge, color = b.ink)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            answers.forEach { (name, answer) -> RollCell(rollLabel(name), answer, { step.intValue }, Modifier.weight(1f)) }
        }
    }
}

/** Le nom d'une case : court, tel qu'il s'ecrit deja sur les pastilles de l'accueil. */
@Composable
internal fun rollLabel(source: String): String = when (source) {
    EpicSource.NAME -> "EPIC"
    GogSource.NAME -> "GOG"
    SteamSource.NAME -> "STEAM"
    EpicMobileSource.NAME -> "MOBILE"
    FabSource.NAME -> "FAB"
    else -> stringResource(R.string.roll_others).uppercase()
}

@Composable
private fun RollCell(label: String, answer: RollCall.Answer, step: () -> Int, modifier: Modifier) {
    val b = LocalBrut.current
    val ok = answer == RollCall.Answer.OK
    val ko = answer == RollCall.Answer.KO
    val fill = if (ok) b.accent else if (ko) b.ink else b.base
    val ink = if (ok) Color.Black else if (ko) b.base else b.ink
    // La reponse bascule comme un volet, et un magasin muet secoue sa case.
    val flap = remember { Animatable(1f) }
    val seen = remember { arrayOf(answer) }
    LaunchedEffect(answer) {
        val changed = seen[0] == RollCall.Answer.WAITING && answer != RollCall.Answer.WAITING
        seen[0] = answer
        if (!changed || !ValueAnimator.areAnimatorsEnabled()) return@LaunchedEffect
        flap.snapTo(0f)
        flap.animateTo(1f, tween(220, easing = steps(8)))
    }
    Column(
        modifier.graphicsLayer {
            val t = flap.value
            if (ko) translationX = SHAKE[(t * SHAKE.size).toInt().coerceIn(0, SHAKE.lastIndex)].dp.toPx()
            else translationY = (if (t < .4f) 3f else if (t < .8f) -2f else 0f).dp.toPx()
        }.brut(fill, shadow = if (ok) (if (b.dark) Color.White else Color.Black) else null, offset = 3.dp, line = if (ok) Color.Black else b.ink)
            .clearAndSetSemantics { contentDescription = if (answer == RollCall.Answer.WAITING) label else "$label $answer" }
            .padding(3.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Hauteur fixe : un nom long se resserre, sa case ne doit pas etre plus basse que les autres.
        Box(Modifier.fillMaxWidth().height(21.dp), contentAlignment = Alignment.Center) {
            BasicText(
                label, maxLines = 1,
                style = MaterialTheme.typography.labelSmall.copy(color = ink, textAlign = TextAlign.Center),
                autoSize = TextAutoSize.StepBased(minFontSize = 7.sp, maxFontSize = 11.sp, stepSize = 0.5.sp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp),
            )
        }
        Box(Modifier.fillMaxWidth().height(22.dp), contentAlignment = Alignment.Center) {
            if (answer == RollCall.Answer.WAITING) {
                Box(Modifier.fillMaxWidth().height(22.dp).drawBehind { hazard(step() / HAZARD_STEPS.toFloat(), b.accent, Color.Black) })
            } else {
                Text(
                    if (ok) "OK" else "KO", color = ink, fontFamily = Display, fontSize = 15.sp, lineHeight = 18.sp,
                    modifier = Modifier.graphicsLayer { rotationX = -90f * (1f - flap.value) },
                )
            }
        }
    }
}

/** Ce qui descend quand on tire la liste : un talon a la charte. Il dit quand lacher, puis laisse la place a l'appel. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BoxScope.PullTicket(state: PullToRefreshState, refreshing: Boolean) {
    // Apres une recherche, Android ramene la distance a zero : ce retour n'est pas un geste, il ne montre rien.
    var muted by remember { mutableStateOf(refreshing) }
    LaunchedEffect(refreshing) {
        if (refreshing) muted = true
        else {
            snapshotFlow { state.distanceFraction }.first { it <= 0f }
            muted = false
        }
    }
    if (refreshing || muted) return
    val pulled by remember(state) { derivedStateOf { state.distanceFraction > 0f } }
    if (!pulled) return
    val b = LocalBrut.current
    val armed by remember(state) { derivedStateOf { state.distanceFraction >= 1f } }
    Row(
        Modifier.align(Alignment.TopCenter)
            .graphicsLayer { translationY = -size.height + state.distanceFraction.coerceAtMost(1.15f) * (size.height + 10.dp.toPx()) }
            .padding(end = 4.dp, bottom = 4.dp)
            .background(if (armed) b.accent else Color.White).border(3.dp, Color.Black)
            .clearAndSetSemantics { }
            .padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(painterResource(R.drawable.ic_stat_ticket), null, tint = Color.Black, modifier = Modifier.size(20.dp))
        Text(stringResource(if (armed) R.string.roll_release else R.string.roll_pull).uppercase(), style = MaterialTheme.typography.labelLarge, color = Color.Black)
    }
}
