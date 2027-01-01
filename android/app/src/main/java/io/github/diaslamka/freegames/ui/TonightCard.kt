package io.github.diaslamka.freegames.ui

import io.github.diaslamka.freegames.data.Together
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedTextField
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.CalendarReader
import io.github.diaslamka.freegames.data.Evening
import io.github.diaslamka.freegames.data.Tonight
import io.github.diaslamka.freegames.model.EveningState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.TonightPick
import io.github.diaslamka.freegames.ui.theme.Display
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import io.github.diaslamka.freegames.widget.TonightWidget

/** Ce que la carte demande a l'appli ; rien par defaut (les apercus, les tests). */
data class TonightActions(
    val onKeep: (TonightPick) -> Unit = {},
    val onSettings: (time: String, deckOnly: Boolean, coop: Boolean) -> Unit = { _, _, _ -> },
    val onAnother: () -> Unit = {},
    val onPlaying: (Tonight.Scored) -> Unit = {},
    val onNotForMe: (Tonight.Scored) -> Unit = {},
    /** Le creneau libre lu dans l'agenda (1.23.0), a enregistrer. */
    val onEvening: (EveningState?) -> Unit = {},
)

/**
 * « Ce soir je joue a... » (1.8.0), en tete de l'onglet Recuperes : le temps
 * qu'on a, le Steam Deck, puis UN jeu, ses raisons et quatre gestes.
 */
@Composable
fun TonightCard(state: AppState, now: Long, actions: TonightActions, onOpen: (String) -> Unit, openAtStart: Boolean? = null) {
    val b = LocalBrut.current
    val context = LocalContext.current
    val p = state.tonight
    val pile = remember(state.owned, state.library, state.marks, state.tonightTitles) { Tonight.buildPile(state) }
    // Le tirage se fait une fois, puis il est retenu : une recomposition ne change pas le jeu.
    val (jeu, suivant) = remember(p, pile, state.tonightApps) { Tonight.current(state, now) }
    LaunchedEffect(suivant) { if (suivant != p) actions.onKeep(suivant) }
    val playing = Tonight.playing(p, now)

    // « Agenda » (1.23.0) : la permission se demande au toucher, jamais avant.
    var calendarOk by remember { mutableStateOf(CalendarReader.granted(context)) }
    val askCalendar = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        calendarOk = granted
        if (granted) actions.onSettings(Tonight.CALENDAR, p.deckOnly, p.coop)
    }
    // En mode agenda, on relit le creneau (hors du fil principal) a l'ouverture, puis toutes les trois heures.
    LaunchedEffect(p.time, calendarOk) {
        if (p.time == Tonight.CALENDAR && calendarOk && Evening.fresh(state.evening, now) == null) {
            val e = withContext(Dispatchers.IO) { CalendarReader.evening(context, System.currentTimeMillis()) }
            if (e != null) actions.onEvening(e)
        }
    }

    Column(Modifier.fillMaxWidth().padding(top = 6.dp)) {
        // Pliee tant qu'on ne l'a pas ouverte (1.73.0) : tes jeux passent devant. Le choix se retient d'une fois sur l'autre.
        val ui = remember { context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE) }
        var open by remember { mutableStateOf(openAtStart ?: ui.getBoolean("tonight", false)) }
        SectionHeader(stringResource(R.string.tonight_title), pile.size.takeIf { it > 0 }, open, { open = !open; ui.edit().putBoolean("tonight", open).apply() })
        if (!open) return@Column
        if (pile.isEmpty() && !playing) {
            Text(stringResource(R.string.tonight_empty), style = MaterialTheme.typography.bodyMedium, color = b.ink, modifier = Modifier.padding(top = 6.dp))
            return@Column
        }
        Spacer(Modifier.height(8.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (t in Tonight.TIMES) {
                val on = t == p.time
                Text(
                    stringResource(TonightWidget.timeLabel(t)).uppercase(),
                    style = MaterialTheme.typography.labelLarge,
                    color = Color.Black,
                    maxLines = 1,
                    modifier = Modifier.padding(end = 3.dp, bottom = 3.dp)
                        .heightIn(min = 40.dp)
                        .brutButton(if (on) b.accent else Color.White, shadow = if (b.dark) Color.White else Color.Black, offset = 3.dp, border = 2.dp, role = Role.RadioButton) {
                            if (t == Tonight.CALENDAR && !calendarOk) askCalendar.launch(android.Manifest.permission.READ_CALENDAR)
                            else actions.onSettings(t, p.deckOnly, p.coop)
                        }
                        .semantics { selected = on }
                        .padding(horizontal = 10.dp, vertical = 10.dp),
                )
            }
            // Deux filtres qui s'ajoutent au temps : des pastilles comme les autres, cochees quand elles comptent.
            FilterChip(R.string.tonight_deck, p.deckOnly) { actions.onSettings(p.time, !p.deckOnly, p.coop) }
            FilterChip(R.string.tonight_coop_only, p.coop) { actions.onSettings(p.time, p.deckOnly, !p.coop) }
        }
        if (p.time == Tonight.CALENDAR) EveningLine(state.evening, now, calendarOk)
        Spacer(Modifier.height(10.dp))

        when {
            playing -> {
                Column(Modifier.fillMaxWidth().padding(end = 6.dp, bottom = 6.dp).brut(b.accent, shadow = if (b.dark) Color.White else Color.Black, offset = 6.dp).padding(14.dp)) {
                    Kicker()
                    Title(p.playingTitle.orEmpty())
                    Text(stringResource(R.string.tonight_started), style = MaterialTheme.typography.bodyMedium, color = Color.Black)
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
                    p.playingPage?.let { page -> BrutButton(stringResource(R.string.tonight_open), { onOpen(page) }) }
                    BrutButton(stringResource(R.string.tonight_other), actions.onAnother, primary = false)
                }
            }
            jeu == null -> Text(stringResource(R.string.tonight_empty_filter), style = MaterialTheme.typography.bodyMedium, color = b.ink)
            else -> {
                BoxWithConstraints(Modifier.fillMaxWidth()) {
                    val large = maxWidth >= 520.dp
                    val carte = Modifier.fillMaxWidth().padding(end = 6.dp, bottom = 6.dp)
                        .brut(b.accent, shadow = if (b.dark) Color.White else Color.Black, offset = 6.dp).padding(14.dp)
                    if (large) {
                        Row(carte, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            Cover(Tonight.image(jeu.c, jeu.info), jeu.c.title, jeu.c.stores.keys.firstOrNull(), Modifier.width(240.dp).aspectRatio(460f / 215f))
                            Column(Modifier.weight(1f)) { Body(jeu) }
                        }
                    } else {
                        Column(carte, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Cover(Tonight.image(jeu.c, jeu.info), jeu.c.title, jeu.c.stores.keys.firstOrNull(), Modifier.fillMaxWidth().aspectRatio(460f / 215f))
                            Column { Body(jeu) }
                        }
                    }
                }
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(top = 10.dp),
                ) {
                    Tonight.page(jeu.c)?.let { page -> BrutButton(stringResource(R.string.tonight_open), { onOpen(page) }) }
                    BrutButton(stringResource(R.string.tonight_playing), { actions.onPlaying(jeu) }, primary = false)
                    BrutButton(stringResource(R.string.tonight_another), actions.onAnother, primary = false)
                    BrutButton(stringResource(R.string.tonight_not_for_me), { actions.onNotForMe(jeu) }, primary = false)
                }
                if (jeu.info == null && jeu.c.appid != null) {
                    Text(stringResource(R.string.tonight_reading), style = MaterialTheme.typography.bodySmall, color = b.mute, modifier = Modifier.padding(top = 6.dp))
                }
            }
        }
        TogetherRow(state, now)
    }
}

@Composable
private fun FilterChip(label: Int, on: Boolean, onToggle: () -> Unit) {
    val b = LocalBrut.current
    Text(
        (if (on) "✓ " else "") + stringResource(label).uppercase(),
        style = MaterialTheme.typography.labelLarge, color = Color.Black, maxLines = 1,
        modifier = Modifier.padding(end = 3.dp, bottom = 3.dp).heightIn(min = 40.dp)
            .brutButton(if (on) b.accent else Color.White, shadow = if (b.dark) Color.White else Color.Black, offset = 3.dp, border = 2.dp, role = Role.Checkbox, onClick = onToggle)
            .semantics { selected = on }
            .padding(horizontal = 10.dp, vertical = 10.dp),
    )
}

@Composable
private fun Kicker() {
    Text(stringResource(R.string.tonight_kicker).uppercase(), style = MaterialTheme.typography.labelMedium, color = Color.Black)
}

@Composable
private fun Title(text: String) {
    Text(text.uppercase(), fontFamily = Display, fontSize = 24.sp, lineHeight = 26.sp, color = Color.Black, modifier = Modifier.padding(vertical = 2.dp))
}

@Composable
private fun Body(jeu: Tonight.Scored) {
    val context = LocalContext.current
    Kicker()
    Title(jeu.c.title)
    val magasins = listOf("steam", "gog", "epic", "amazon").filter { it in jeu.c.stores }
    if (magasins.isNotEmpty()) Row(Modifier.padding(top = 3.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { magasins.forEach { StoreChip(it) } }
    // Ce que le jeu est, en deux ou trois lignes : la description courte de sa fiche Steam.
    jeu.info?.description?.let {
        Text(it, style = MaterialTheme.typography.bodySmall, color = Color.Black, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
    }
    val raisons = jeu.reasons.map { TonightWidget.reasonText(context, it) }.filter { it.isNotEmpty() }
    if (raisons.isNotEmpty()) {
        Column(Modifier.padding(top = 6.dp)) {
            for (r in raisons) Text("• $r", style = MaterialTheme.typography.bodySmall, color = Color.Black)
        }
    }
}

/** Ce que l'agenda dit de ta soiree, en une ligne -- ou pourquoi on ne le sait pas. */
@Composable
private fun EveningLine(e: EveningState?, now: Long, granted: Boolean) {
    val b = LocalBrut.current
    val fresh = Evening.fresh(e, now)
    val zone = ZoneId.systemDefault()
    val hm = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    fun at(ms: Long) = Instant.ofEpochMilli(ms).atZone(zone).format(hm)
    val text = when {
        !granted -> stringResource(R.string.tonight_calendar_denied)
        fresh == null -> stringResource(R.string.tonight_calendar_reading)
        fresh.minutes <= 0 -> stringResource(if (fresh.tomorrow) R.string.tonight_calendar_busy_tomorrow else R.string.tonight_calendar_busy)
        else -> stringResource(
            if (fresh.tomorrow) R.string.tonight_calendar_free_tomorrow else R.string.tonight_calendar_free,
            at(fresh.from), at(fresh.to), Evening.durationText(fresh.minutes),
        )
    }
    Column(Modifier.padding(top = 10.dp)) {
        Text(text, style = MaterialTheme.typography.bodySmall, color = b.ink)
        if (granted && fresh != null && fresh.earlyWake) {
            Text(stringResource(R.string.tonight_calendar_early), style = MaterialTheme.typography.bodySmall, color = b.mute)
        }
    }
}

/** « On joue a quoi ensemble ? » (1.63.0) : envoyer sa liste de jeux a plusieurs, coller celle d'un ami. Voir [Together]. */
@Composable
private fun TogetherRow(state: AppState, now: Long) {
    val context = LocalContext.current
    val b = LocalBrut.current
    var asking by remember { mutableStateOf(false) }
    var pasted by remember { mutableStateOf("") }
    var result by remember { mutableStateOf<String?>(null) }
    val mine = remember(state) { Together.mine(state) }
    val noGames = stringResource(R.string.together_empty)
    val bad = stringResource(R.string.together_bad)
    val common = stringResource(R.string.together_common)
    val none = stringResource(R.string.together_none)
    val free = stringResource(R.string.together_free)
    Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        BrutButton(stringResource(R.string.together_share), {
            if (mine.isEmpty()) result = noGames
            else runCatching {
                context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, Together.encode(mine)), null))
            }
        }, Modifier.weight(1f), primary = false)
        BrutButton(stringResource(R.string.together_compare), { asking = true; pasted = ""; result = null }, Modifier.weight(1f), primary = false)
    }
    result?.takeIf { !asking }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = b.ink) }
    if (asking) BrutDialog(
        onDismissRequest = { asking = false },
        title = { Text(stringResource(R.string.together_compare)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(pasted, { pasted = it.take(200_000); result = null }, label = { Text(stringResource(R.string.together_paste)) }, maxLines = 3, modifier = Modifier.fillMaxWidth())
                result?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val theirs = Together.decode(pasted)
                result = if (theirs == null) bad else {
                    val r = Together.compare(mine, theirs, state, now)
                    listOfNotNull(
                        if (r.common.isEmpty()) none else common.format(r.common.size) + "\n" + r.common.take(30).joinToString("\n"),
                        r.freeNow.takeIf { it.isNotEmpty() }?.let { free.format(it.joinToString(", ")) },
                    ).joinToString("\n\n")
                }
            }) { Text(stringResource(R.string.together_go)) }
        },
        dismissButton = { TextButton(onClick = { asking = false }) { Text(stringResource(R.string.close)) } },
    )
}
