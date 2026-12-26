package io.github.diaslamka.freegames.ui

import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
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

/**
 * Une etape : son titre, toujours visible, et son contenu, seulement quand elle est ouverte (1.60.0). Les trois titres tenaient
 * sur une page a condition qu'une seule etape soit deployee : la carte entiere depassait l'ecran d'un telephone. `footer` reste
 * lisible une fois repliee : ce qu'une etape faite a donne.
 */
@Composable
private fun StepRow(
    n: Int, done: Boolean, current: Boolean, open: Boolean, title: String, onToggle: () -> Unit,
    footer: (@Composable () -> Unit)? = null, content: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 40.dp).clickable(role = Role.Button, onClick = onToggle)
                .semantics { if (open) collapse { onToggle(); true } else expand { onToggle(); true } },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            StepMark(n, done, current)
            Text(title.uppercase(), style = MaterialTheme.typography.titleSmall, color = if (done) Color(0xFF4A4A4A) else Color.Black, modifier = Modifier.weight(1f))
            Text(if (open) "\u2212" else "+", style = MaterialTheme.typography.titleMedium, color = Color.Black)
        }
        if (footer != null) Box(Modifier.padding(start = 40.dp)) { footer() }
        if (open) Column(Modifier.fillMaxWidth().padding(start = 40.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { content() }
    }
}

@Composable
private fun Hint(text: String) = Text(text, style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A))

/** Une ligne du parcours : ce qui est mesure a gauche, le geste a droite. Le bouton garde sa largeur, le texte se resserre. */
@Composable
private fun Line(label: @Composable () -> Unit, button: (@Composable () -> Unit)?) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) { label() }
        button?.invoke()
    }
}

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
    // L'etape a faire est ouverte ; un titre en ouvre une autre. Quand le parcours avance, il reprend la main.
    var open by rememberSaveable(w.current) { mutableStateOf(w.current) }
    fun toggle(step: Welcome.Step) { open = if (open == step) null else step }
    Group(modifier.testTag(WELCOME_TAG)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                stringResource(R.string.welcome_title).uppercase(), style = MaterialTheme.typography.titleMedium, color = Color.Black,
                modifier = Modifier.weight(1f).semantics { heading() },
            )
            Tag(stringResource(R.string.welcome_progress, w.done, w.total), Color.Black, Color.White)
            // « Passer le guide » : une croix dans l'en-tete, au lieu d'une ligne de plus qui poussait la carte hors de l'ecran.
            if (!w.complete) SquareButton(Icons.Rounded.Close, stringResource(R.string.welcome_close), onClose)
        }

        // 1. Les magasins.
        StepRow(1, w.storesDone, w.current == Welcome.Step.STORES, open == Welcome.Step.STORES, stringResource(R.string.welcome_stores_title), { toggle(Welcome.Step.STORES) }) {
            if (!w.storesDone) Hint(stringResource(R.string.welcome_stores_hint))
            // Un seul bouton en avant : celui du premier magasin pas connecte.
            val premier = w.rows.firstOrNull { !it.ok }
            w.rows.forEach { r ->
                Line(
                    label = {
                        Text(
                            (if (r.store == Stores.AMAZON) stringResource(R.string.set_amazon) else Stores.label(r.store)).uppercase(),
                            style = MaterialTheme.typography.labelLarge, color = Color.Black,
                        )
                        // « Inconnu » ne s'ecrit pas : le bouton « Se connecter » le dit deja.
                        if (r.ok || r.out) StatusTag(r.ok, stringResource(if (r.ok) R.string.account_ok else R.string.account_logged_out))
                    },
                    button = if (r.ok) null else ({ BrutButton(stringResource(R.string.login), { onLogin(r.store) }, primary = w.current == Welcome.Step.STORES && r === premier) }),
                )
            }
        }

        // 2. La veille : notifications permises, fond non bride.
        StepRow(2, w.healthDone, w.current == Welcome.Step.HEALTH, open == Welcome.Step.HEALTH, stringResource(R.string.welcome_health_title), { toggle(Welcome.Step.HEALTH) }) {
            if (!w.healthDone) Hint(stringResource(R.string.welcome_health_hint))
            Line(
                label = { StatusTag(w.notifications, stringResource(if (w.notifications) R.string.welcome_notif_on else R.string.welcome_notif_off)) },
                button = if (w.notifications) null else ({ BrutButton(stringResource(R.string.welcome_notif_fix), { openNotificationSettings(context) }, primary = w.current == Welcome.Step.HEALTH) }),
            )
            Line(
                label = { StatusTag(w.background, stringResource(if (w.background) R.string.welcome_bg_on else R.string.welcome_bg_off)) },
                button = if (w.background) null else ({ BrutButton(stringResource(R.string.welcome_bg_fix), { openBatterySettings(context) }, primary = w.current == Welcome.Step.HEALTH) }),
            )
        }

        // 3. Le premier jeu.
        StepRow(
            3, w.firstDone, w.current == Welcome.Step.FIRST, open == Welcome.Step.FIRST, stringResource(R.string.welcome_first_title), { toggle(Welcome.Step.FIRST) },
            footer = if (w.firstDone) ({ Text(stringResource(R.string.welcome_first_done, w.firstTitle ?: "—"), style = MaterialTheme.typography.bodySmall, color = Color.Black) }) else null,
        ) {
            if (!w.firstDone) {
                Hint(stringResource(R.string.welcome_first_hint))
                BrutButton(stringResource(R.string.claim_now), onClaim, enabled = !claiming, primary = w.current == Welcome.Step.FIRST)
            }
        }

        if (w.complete) {
            Text(stringResource(R.string.welcome_all_done), style = MaterialTheme.typography.bodySmall, color = Color.Black)
            Box(Modifier.fillMaxWidth().padding(top = 2.dp), contentAlignment = Alignment.CenterEnd) {
                BrutButton(stringResource(R.string.welcome_finish), onClose, primary = true)
            }
        }
    }
}

const val WELCOME_TAG = "welcome"
