package io.github.diaslamka.freegames.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.AppUpdate
import io.github.diaslamka.freegames.data.Install
import io.github.diaslamka.freegames.data.UpdateRunner
import io.github.diaslamka.freegames.data.WhatsNew
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import kotlinx.coroutines.launch

/**
 * La mise a jour, en haut de tous les onglets depuis la 1.59.0 (sur l'accueil seulement avant, et elle defilait avec la liste) : une version plus recente existe -> un bandeau et UN bouton ; elle se
 * telecharge -> sa progression ; Android refuse -> pourquoi, et reessayer. Rien du tout quand tout va bien, ou
 * quand la recherche n'a pas pu se faire (un depot prive sans jeton, pas de reseau) : cela se lit dans les
 * Reglages, pas sur l'ecran qu'on ouvre dix fois par jour.
 *
 * « Plus tard » replie le bandeau de cette version-la ; la pastille de l'onglet Reglages reste. Une fois installee, le
 * bandeau dit « installee » et ouvre les nouveautes ([WhatsNew]), jusqu'a ce qu'on le ferme.
 *
 * « Quoi de neuf ? » se lit aussi AVANT d'installer (1.75.0) : le texte vient avec la version publiee.
 *
 * L'etat vient de [AppUpdate.status], le meme que les Reglages : la recherche se fait a l'ouverture de l'appli puis a
 * chaque retour, quand la precedente date (AppRoot, [AppUpdate.stale]).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UpdateBanner(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val b = LocalBrut.current
    val status by AppUpdate.status.collectAsStateWithLifecycle()
    val later by AppUpdate.later.collectAsStateWithLifecycle()
    val unread by WhatsNew.unread.collectAsStateWithLifecycle()
    var allowDialog by remember { mutableStateOf(false) }
    var news by remember { mutableStateOf<String?>(null) }

    // Pas dans `scope` : ce bandeau sort de la liste quand on defile, et le telechargement irait avec lui.
    fun go(release: AppUpdate.Release) {
        UpdateRunner.installInBackground(context, release) { allowDialog = true }
    }

    when (val st = status) {
        is AppUpdate.Status.Available -> if (later != st.release.version) Notice(stringResource(R.string.update_banner, st.release.version), b.accent, modifier) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                BrutButton(stringResource(R.string.update_now), { go(st.release) }, icon = Icons.Rounded.SystemUpdate)
                BrutButton(stringResource(R.string.help_later), { AppUpdate.postpone(context, st.release.version) }, primary = false)
                ReleaseNews(st.release) { go(st.release) }
            }
        }
        is AppUpdate.Status.Downloading -> Notice(stringResource(R.string.update_downloading, st.percent), b.accent, modifier) {
            BrutProgress(st.percent)
        }
        is AppUpdate.Status.Installing -> Notice(stringResource(R.string.update_installing), b.accent, modifier)
        is AppUpdate.Status.Failed -> if (st.reason in SHOWN_ON_HOME) {
            Notice(
                when (st.reason) {
                    AppUpdate.Reason.BAD_FILE -> stringResource(R.string.update_fail_file, st.detail.orEmpty())
                    AppUpdate.Reason.WRONG_APP -> stringResource(R.string.update_fail_wrong)
                    else -> stringResource(R.string.update_fail_install, st.detail.orEmpty())
                },
                b.ink, modifier, inverted = true,
            ) { BrutButton(stringResource(R.string.update_check), { scope.launch { UpdateRunner.search(context) } }) }
        }
        else -> unread?.let { version ->
            Notice(stringResource(R.string.notif_update_done, version), b.accent, modifier) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (version == WhatsNew.VERSION) BrutButton(stringResource(R.string.whats_new), { news = version })
                    BrutButton(stringResource(R.string.close), { WhatsNew.read(context) }, primary = false)
                }
            }
        }
    }

    news?.let { version ->
        BrutDialog(
            onDismissRequest = { news = null; WhatsNew.read(context) },
            title = { Text("${stringResource(R.string.whats_new)} $version") },
            text = { Text(stringResource(R.string.whats_new_text)) },
            confirmButton = { TextButton(onClick = { news = null; WhatsNew.read(context) }) { Text(stringResource(R.string.close)) } },
        )
    }

    if (allowDialog) {
        BrutDialog(
            onDismissRequest = { allowDialog = false },
            title = { Text(stringResource(R.string.update_allow_title)) },
            text = { Text(stringResource(R.string.update_allow_text)) },
            confirmButton = {
                TextButton(onClick = {
                    allowDialog = false
                    runCatching { context.startActivity(Install.allowIntent(context)) }
                }) { Text(stringResource(R.string.update_allow_ok)) }
            },
            dismissButton = { TextButton(onClick = { allowDialog = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** « Quoi de neuf ? » d'une version pas encore installee : le bouton et sa fenetre, ou rien quand la publication n'en dit rien. */
@Composable
internal fun ReleaseNews(release: AppUpdate.Release, onInstall: () -> Unit) {
    val locales = LocalConfiguration.current.locales
    val text = remember(release, locales) { WhatsNew.published(release.notes, List(locales.size()) { locales[it] }) } ?: return
    var open by remember(release.version) { mutableStateOf(false) }
    BrutButton(stringResource(R.string.whats_new), { open = true }, primary = false)
    if (open) {
        BrutDialog(
            onDismissRequest = { open = false },
            title = { Text("${stringResource(R.string.whats_new)} ${release.version}") },
            text = { Text(text) },
            confirmButton = { TextButton(onClick = { open = false; onInstall() }) { Text(stringResource(R.string.update_now)) } },
            dismissButton = { TextButton(onClick = { open = false }) { Text(stringResource(R.string.close)) } },
        )
    }
}

/** Les echecs qui meritent l'accueil : ceux d'une installation en route. Les autres (reseau, depot prive) restent aux Reglages. */
private val SHOWN_ON_HOME = setOf(AppUpdate.Reason.INSTALL, AppUpdate.Reason.BAD_FILE, AppUpdate.Reason.WRONG_APP)
