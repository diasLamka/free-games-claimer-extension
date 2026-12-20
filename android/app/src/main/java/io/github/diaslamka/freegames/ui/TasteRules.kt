package io.github.diaslamka.freegames.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Facts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.theme.LocalBrut

/*
 * Les regles d'ecart Steam (1.50.0) : le reglage, le motif sur la carte, et le bandeau qui permet de prendre quand meme.
 * Le calcul vit dans data/Facts.kt ; ici, seulement ce qu'on montre.
 */

/** Combien de jeux ecartes le bandeau de l'accueil detaille. */
private const val SHOWN = 3

/** Les notes minimales proposees : « aucune », puis de 50 a 90 %. */
private val MIN_SCORES = listOf(50, 60, 70, 75, 80, 85, 90)

@Composable
internal fun presetLabel(key: String): String = stringResource(
    when (key) {
        "earlyAccess" -> R.string.rules_tag_early_access
        "horror" -> R.string.rules_tag_horror
        "gore" -> R.string.rules_tag_gore
        "anime" -> R.string.rules_tag_anime
        "visualNovel" -> R.string.rules_tag_visual_novel
        "idle" -> R.string.rules_tag_idle
        else -> R.string.rules_tag_gambling
    },
)

/** Pourquoi cette offre est ecartee par tes regles, en une phrase ; null quand elle ne l'est pas. */
@Composable
internal fun skipText(o: Offer, s: AppState): String? {
    val st = s.settings
    val f = Facts.factFor(o, s)
    return when (Facts.skipReason(o, s)) {
        null -> null
        Facts.Reason.LOW_SCORE -> stringResource(R.string.rules_drop_score, f?.percent ?: 0, st.minScore)
        Facts.Reason.ADULT -> stringResource(R.string.rules_drop_adult)
        Facts.Reason.AI -> stringResource(R.string.rules_drop_ai)
        Facts.Reason.TAG -> stringResource(
            R.string.rules_drop_tag,
            Facts.skippedPreset(f, st)?.let { presetLabel(it.key) } ?: ("#" + f?.tags?.firstOrNull { it in st.skipTags }),
        )
    }
}

/** Reglages > Recuperation : la note minimale, le contenu adulte, l'IA generative declaree, les etiquettes a eviter. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TasteRulesGroup(s: Settings, onSettings: ((Settings) -> Settings) -> Unit) {
    Group {
        Text(stringResource(R.string.rules_title).uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, modifier = Modifier.semantics { heading() })
        Text(stringResource(R.string.rules_hint), style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A))
        Choice(
            stringResource(R.string.rules_min_score),
            listOf(0 to stringResource(R.string.rules_min_off)) + MIN_SCORES.map { it to stringResource(R.string.rating_short, it) },
            s.minScore,
        ) { v -> onSettings { it.copy(minScore = v) } }
        Toggle(stringResource(R.string.rules_adult), stringResource(R.string.rules_adult_hint), s.skipAdult) { v -> onSettings { it.copy(skipAdult = v) } }
        Toggle(stringResource(R.string.rules_ai), stringResource(R.string.rules_ai_hint), s.skipAi) { v -> onSettings { it.copy(skipAi = v) } }
        Text(stringResource(R.string.rules_tags).uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, modifier = Modifier.padding(top = 4.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Facts.PRESETS.forEach { p ->
                RuleChip(presetLabel(p.key), Facts.isOn(s, p)) { on -> onSettings { it.copy(skipTags = Facts.toggled(it, p, on)) } }
            }
        }
    }
}

@Composable
private fun RuleChip(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Box(
        Modifier.padding(end = 3.dp, bottom = 3.dp).heightIn(min = 48.dp)
            .brut(if (on) Color.Black else Color.White, shadow = if (on) null else Color.Black, offset = 3.dp, border = 2.dp)
            .clickableNoRipple(Role.Checkbox) { onChange(!on) }
            .semantics { selected = on }
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text((if (on) "✕ " else "") + label.uppercase(), style = MaterialTheme.typography.labelLarge, color = if (on) Color.White else Color.Black)
    }
}

/**
 * L'accueil : les jeux que tes regles ecartent, chacun avec son motif et « Recuperer quand meme ».
 * Rien tant qu'aucune offre n'est ecartee.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SkippedBanner(skipped: List<Offer>, state: AppState, claiming: Boolean, onClaim: (Offer) -> Unit, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    Column(
        modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp)
            .brut(Color.Black, shadow = b.accent, line = if (b.dark) Color.White else Color.Black)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Stamp(stringResource(R.string.rules_skipped_title), Modifier.padding(bottom = 6.dp).semantics { heading() })
        skipped.take(SHOWN).forEach { o ->
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.widthIn(min = 140.dp).weight(1f)) {
                    Text(o.shownTitle.uppercase(), style = MaterialTheme.typography.titleSmall, color = b.accent, maxLines = 2)
                    Text(skipText(o, state).orEmpty() + " · " + Stores.label(o.store), style = MaterialTheme.typography.labelSmall, color = Color.White)
                }
                BrutButton(stringResource(R.string.rules_claim_anyway), { onClaim(o) }, enabled = !claiming)
            }
        }
        // Le bandeau ne mange pas l'ecran : trois jeux au plus, le reste se compte. Les autres portent leur motif sur leur carte.
        if (skipped.size > SHOWN) Text(stringResource(R.string.rules_skipped_more, skipped.size - SHOWN), style = MaterialTheme.typography.labelSmall, color = Color.White)
    }
}
