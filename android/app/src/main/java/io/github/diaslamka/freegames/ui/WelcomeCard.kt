package io.github.diaslamka.freegames.ui

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Welcome
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.theme.LocalBrut

/*
 * Le parcours d'accueil (1.51.0) : trois etapes en tete de l'accueil, pour une installation vide. Le calcul est dans
 * data/Welcome.kt ; ici, l'affichage et des boutons branches sur les gestes qui existent deja (la connexion d'un magasin, les
 * reglages de notification et de batterie d'Android, « Recuperer maintenant »).
 */

/** Une pastille d'etape : jaune pour celle qu'on met en avant, noire et cochee pour une etape faite, vide sinon. */
@Composable
private fun StepMark(n: Int, done: Boolean, current: Boolean) {
    val b = LocalBrut.current
    Box(
        Modifier.size(30.dp).brut(if (done) Color.Black else if (current) b.accent else Color.White, border = 2.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(if (done) "✓" else n.toString(), style = MaterialTheme.typography.labelLarge, color = if (done) Color.White else Color.Black)
    }
}

@Composable
private fun StatusTag(ok: Boolean?, text: String) {
    val b = LocalBrut.current
    Tag(text.uppercase(), when (ok) { true -> b.accent; false -> Color.Black; null -> Color.White }, if (ok == false) Color.White else Color.Black, bordered = ok == null, maxLines = 2)
}

@Composable
private fun StepBody(title: String, done: Boolean, hint: String?, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title.uppercase(), style = MaterialTheme.typography.titleSmall, color = if (done) Color(0xFF4A4A4A) else Color.Black)
        if (hint != null && !done) Text(hint, style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A))
        content()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WelcomeCard(
    state: AppState,
    now: Long,
    claiming: Boolean,
    onLogin: (String) -> Unit,
    onClaim: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    context: Context = LocalContext.current,
    notificationsAllowed: Boolean = rememberNotificationsAllowed(),
    restrictions: io.github.diaslamka.freegames.data.Restrictions.Snapshot = rememberRestrictions(),
) {
    val w = Welcome.of(state, notificationsAllowed, restrictions, now)
    if (!w.visible) return
    Group(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                stringResource(R.string.welcome_title).uppercase(), style = MaterialTheme.typography.titleMedium, color = Color.Black,
                modifier = Modifier.weight(1f).semantics { heading() },
            )
            Tag(stringResource(R.string.welcome_progress, w.done, w.total), Color.Black, Color.White)
        }

        // 1. Les magasins.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StepMark(1, w.storesDone, w.current == Welcome.Step.STORES)
            StepBody(stringResource(R.string.welcome_stores_title), w.storesDone, stringResource(R.string.welcome_stores_hint)) {
                // Un seul bouton en avant : celui du premier magasin pas connecte.
                val premier = w.rows.firstOrNull { !it.ok }
                w.rows.forEach { r ->
                    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                        Text(
                            (if (r.store == Stores.AMAZON) stringResource(R.string.set_amazon) else Stores.label(r.store)).uppercase(),
                            style = MaterialTheme.typography.labelLarge, color = Color.Black, modifier = Modifier.widthIn(min = 96.dp),
                        )
                        StatusTag(
                            if (r.ok) true else if (r.out) false else null,
                            stringResource(if (r.ok) R.string.account_ok else if (r.out) R.string.account_logged_out else R.string.account_unknown),
                        )
                        if (!r.ok) BrutButton(stringResource(R.string.login), { onLogin(r.store) }, primary = w.current == Welcome.Step.STORES && r === premier)
                    }
                }
            }
        }

        // 2. La veille : notifications permises, fond non bride.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StepMark(2, w.healthDone, w.current == Welcome.Step.HEALTH)
            StepBody(stringResource(R.string.welcome_health_title), w.healthDone, stringResource(R.string.welcome_health_hint)) {
                FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                    StatusTag(w.notifications, stringResource(if (w.notifications) R.string.welcome_notif_on else R.string.welcome_notif_off))
                    if (!w.notifications) BrutButton(stringResource(R.string.welcome_notif_fix), { openNotificationSettings(context) }, primary = w.current == Welcome.Step.HEALTH)
                }
                FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                    StatusTag(w.background, stringResource(if (w.background) R.string.welcome_bg_on else R.string.welcome_bg_off))
                    if (!w.background) BrutButton(stringResource(R.string.welcome_bg_fix), { openBatterySettings(context) }, primary = w.current == Welcome.Step.HEALTH)
                }
            }
        }

        // 3. Le premier jeu.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StepMark(3, w.firstDone, w.current == Welcome.Step.FIRST)
            StepBody(stringResource(R.string.welcome_first_title), w.firstDone, stringResource(R.string.welcome_first_hint)) {
                if (w.firstDone) {
                    Text(stringResource(R.string.welcome_first_done, w.firstTitle ?: "—"), style = MaterialTheme.typography.bodySmall, color = Color.Black)
                } else {
                    BrutButton(stringResource(R.string.claim_now), onClaim, enabled = !claiming, primary = w.current == Welcome.Step.FIRST)
                }
            }
        }

        if (w.complete) Text(stringResource(R.string.welcome_all_done), style = MaterialTheme.typography.bodySmall, color = Color.Black)
        Box(Modifier.fillMaxWidth().padding(top = 2.dp), contentAlignment = Alignment.CenterEnd) {
            BrutButton(stringResource(if (w.complete) R.string.welcome_finish else R.string.welcome_close), onClose, primary = w.complete)
        }
    }
}
