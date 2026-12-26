package io.github.diaslamka.freegames.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.asImageBitmap
import io.github.diaslamka.freegames.BuildConfig
import io.github.diaslamka.freegames.data.Autonomy
import io.github.diaslamka.freegames.data.Codes
import io.github.diaslamka.freegames.data.FailureReport
import io.github.diaslamka.freegames.data.Restrictions
import io.github.diaslamka.freegames.data.Proofs
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.data.Recovery
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.ui.theme.LocalBrut

/** Le code au presse-papiers, marque sensible : Android 13 n'en montre pas l'apercu. */
internal fun copyCode(context: android.content.Context, code: String) {
    val clip = android.content.ClipData.newPlainText("code", code)
    if (android.os.Build.VERSION.SDK_INT >= 33) {
        clip.description.extras = android.os.PersistableBundle().apply { putBoolean(android.content.ClipDescription.EXTRA_IS_SENSITIVE, true) }
    }
    runCatching { context.getSystemService(android.content.ClipboardManager::class.java)?.setPrimaryClip(clip) }
}

/** Un code a echanger : le jeu, le magasin, le code en clair, sa date limite et les trois gestes. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun CodeCard(p: Codes.Pending, who: String?, onOpen: (String) -> Unit, onDone: () -> Unit) {
    val b = LocalBrut.current
    val context = LocalContext.current
    var copied by remember(p.code) { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 9.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(p.title, style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(listOfNotNull(Codes.storeLabel(p.store), who).joinToString(" / "), style = MaterialTheme.typography.bodySmall, color = MutedInk)
        // Un code se lit de gauche a droite, meme dans une interface arabe.
        Text(
            p.code,
            style = MaterialTheme.typography.titleLarge.copy(fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, textDirection = androidx.compose.ui.text.style.TextDirection.Ltr),
            color = Color.Black,
        )
        p.deadline?.let { Text(stringResource(R.string.codes_before, it), style = MaterialTheme.typography.bodySmall, color = Color.Black) }
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            BrutButton(stringResource(if (copied) R.string.rec_report_copied else R.string.rec_report_copy), { copyCode(context, p.code); copied = true })
            Codes.redeemUrl(p.store)?.let { url -> BrutButton(stringResource(R.string.codes_redeem), { onOpen(url) }, primary = false) }
            BrutButton(stringResource(R.string.codes_done), onDone, primary = false)
        }
    }
}

/** Le rapport d'echec (1.37.0) : ce que la page montrait, sa capture, et le texte a coller dans un message. */
@Composable
internal fun ReportDialog(item: Recovery.Item, now: Long, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }
    val text = remember(item, now) { FailureReport.report(item.offer, item.attempt, BuildConfig.VERSION_NAME, now) }
    val image = remember(item.attempt?.failure?.shot) {
        Proofs.file(Proofs.failDir(context), item.attempt?.failure?.shot)?.let { f -> android.graphics.BitmapFactory.decodeFile(f.path)?.asImageBitmap() }
    }
    BrutDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.rec_report_title)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (image != null) androidx.compose.foundation.Image(image, item.offer.shownTitle, Modifier.fillMaxWidth(), contentScale = androidx.compose.ui.layout.ContentScale.FillWidth)
                Text(text, style = MaterialTheme.typography.bodySmall)
            }
        },
        dismissButton = {
            Row {
                androidx.compose.material3.TextButton(onClick = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(text)); copied = true }) {
                    Text(stringResource(if (copied) R.string.rec_report_copied else R.string.rec_report_copy))
                }
                /* Le signalement en un geste (1.45.0) : le meme rapport, dans un ticket GitHub deja rempli. Rien ne part d'ici : le
                   formulaire s'ouvre dans le navigateur, et c'est l'utilisateur qui l'envoie, apres relecture. */
                androidx.compose.material3.TextButton(onClick = { openIssue(context, FailureReport.issueUrl(item.offer, item.attempt, BuildConfig.VERSION_NAME, now)) }) {
                    Text(stringResource(R.string.rec_report_issue))
                }
            }
        },
        confirmButton = { androidx.compose.material3.TextButton(onClick = onDismiss) { Text(stringResource(R.string.close)) } },
    )
}

/** Ouvre le formulaire de ticket dans le navigateur : une adresse web fixe (le depot), jamais une autre appli. */
private fun openIssue(context: android.content.Context, url: String) {
    runCatching {
        context.startActivity(
            android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }
}

/** Une ligne : la jaquette, le titre, une phrase, et un geste. Meme carte que les autres listes de l'appli. */
@Composable
internal fun TodoRow(
    offer: Offer, support: String, action: String?, enabled: Boolean, primary: Boolean = true,
    /** Un second geste, discret, sous le texte : le rapport d'echec (1.37.0). */
    extra: String? = null, onExtra: () -> Unit = {},
    onAction: () -> Unit,
) {
    val b = LocalBrut.current
    Row(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 7.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Cover(offer.image, offer.shownTitle, offer.store, Modifier.width(78.dp).height(44.dp), letterSize = 18)
        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
            Text(offer.shownTitle, style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (support.isNotEmpty()) Text(support, style = MaterialTheme.typography.bodySmall, color = MutedInk, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (extra != null) BrutButton(extra, onExtra, Modifier.padding(top = 4.dp), primary = false)
        }
        if (action != null) BrutButton(action, onAction, primary = primary, enabled = enabled)
    }
}

/** Une preuve : la capture de la page de confirmation, prise au moment ou le jeu a ete recupere. */
@Composable
internal fun ProofDialog(e: LibraryEntry, onOpen: (String) -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val image = remember(e.proof) {
        Proofs.file(Proofs.dir(context), e.proof)?.let { f -> android.graphics.BitmapFactory.decodeFile(f.path)?.asImageBitmap() }
    }
    BrutDialog(
        onDismissRequest = onDismiss,
        title = { Text(e.title ?: e.id) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(listOfNotNull(Stores.label(e.store), e.ts?.let { Fmt.dateTime(it) }).joinToString(" / "), style = MaterialTheme.typography.bodySmall)
                if (image != null) androidx.compose.foundation.Image(image, e.title, Modifier.fillMaxWidth(), contentScale = androidx.compose.ui.layout.ContentScale.FillWidth)
                else Text(stringResource(R.string.rec_proof_missing), style = MaterialTheme.typography.bodyMedium)
                e.proofUrl?.let { Text(stringResource(R.string.rec_proof_page, it), style = MaterialTheme.typography.bodySmall) }
            }
        },
        dismissButton = e.proofUrl?.let { u -> { androidx.compose.material3.TextButton(onClick = { onOpen(u) }) { Text(stringResource(R.string.action_open)) } } },
        confirmButton = { androidx.compose.material3.TextButton(onClick = onDismiss) { Text(stringResource(R.string.close)) } },
    )
}

/** Pourquoi cette offre n'est pas prise, en toutes lettres. */
@Composable
private fun whyText(item: Recovery.Item): String = when (item.why) {
    Recovery.Why.STORE_OFF -> stringResource(R.string.rec_why_store_off)
    Recovery.Why.NO_ENGINE -> stringResource(R.string.rec_why_no_engine)
    Recovery.Why.NOTHING_TO_KEEP -> stringResource(R.string.rec_why_nothing)
    Recovery.Why.ALREADY_CLAIMED -> stringResource(R.string.rec_why_claimed)
    Recovery.Why.OWNED_STEAM -> stringResource(R.string.rec_why_steam)
    Recovery.Why.MARKED_OWNED -> stringResource(R.string.rec_why_marked)
    Recovery.Why.GAVE_UP -> stringResource(R.string.rec_why_gave_up, item.attempt?.count ?: Verdicts.MAX_ATTEMPTS)
    Recovery.Why.FINISHED -> item.attempt?.verdict?.let { verdictText(it, null) } ?: stringResource(R.string.rec_why_closed)
    null -> ""
}
