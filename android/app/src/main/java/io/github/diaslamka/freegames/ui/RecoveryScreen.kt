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

/**
 * Le centre de recuperation (1.31.0) : un seul ecran pour tout ce qui touche a « prendre les jeux ». En haut, l'etat et LE geste ;
 * dessous, ce que l'appli prendrait maintenant, ce qui attend ou demande de l'aide, ce qu'elle ne prend pas -- avec la raison --,
 * et ce qu'elle a pris. Le plan est calcule par [Recovery.plan], le meme calcul que le bouton « Tout recuperer ». Dans la charte
 * de l'appli : cartes cernees, ombre dure, accent jaune.
 */
@Composable
fun RecoveryScreen(
    state: AppState,
    now: Long,
    claiming: Boolean,
    onClaim: (Set<String>) -> Unit,
    onOpen: (String) -> Unit,
    onAccounts: () -> Unit,
    /** Effacer toutes les captures du carnet de preuves (1.34.0). */
    onClearProofs: () -> Unit = {},
    /** Ce qu'Android a fait de la veille (1.38.0), lu une fois par l'ecran qui l'appelle ; null : on n'en dit rien. */
    android: Restrictions.Snapshot? = null,
    /** Ouvrir les reglages, la ou se coupe et s'allume la recuperation ecran eteint (1.38.0). */
    onSettings: () -> Unit = {},
    /** « C'est fait » sur un code : il a ete echange. */
    onCodeDone: (Codes.Pending) -> Unit = {},
) {
    val codes = remember(state) { Codes.all(state) }
    var doneCode by remember { mutableStateOf<Codes.Pending?>(null) }
    val plan = remember(state, now) { Recovery.plan(state, now) }
    val autonomy = remember(state, android, now) { Autonomy.report(state, android, now) }
    var simulating by remember { mutableStateOf(false) }
    var proofOf by remember { mutableStateOf<LibraryEntry?>(null) }
    var reportOf by remember { mutableStateOf<Recovery.Item?>(null) }
    var openSkipped by rememberSaveable { mutableStateOf(false) }
    var openRecent by rememberSaveable { mutableStateOf(true) }
    val context = LocalContext.current
    val b = LocalBrut.current

    ReadableColumn {
        TopBlock(stringResource(R.string.rec_title))
        LazyColumn(
            Modifier.fillMaxWidth().weight(1f),
            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            item("status") { StatusBlock(plan, claiming, now, onClaimAll = { onClaim(emptySet()) }, onSimulate = { simulating = true }) }
            // Les codes d'abord : un jeu deja obtenu qui se perd si personne ne l'echange.
            if (codes.isNotEmpty()) {
                item("codes-h") { SectionHeader(stringResource(R.string.codes_title), codes.size) }
                items(codes, key = { "c:" + it.member.orEmpty() + it.code }) { p ->
                    CodeCard(p, state.family.firstOrNull { it.id == p.member }?.name, onOpen, onDone = { doneCode = p })
                }
            }
            item("autonomy") { AutonomyCard(autonomy, onSettings, onAccounts) }

            if (plan.ready.isNotEmpty()) {
                item("ready-h") { SectionHeader(stringResource(R.string.rec_section_ready), plan.ready.size) }
                items(plan.ready, key = { "r:" + it.offer.key }) { item ->
                    RecoveryRow(
                        item.offer,
                        support = listOfNotNull(Stores.label(item.offer.store), item.offer.end?.let { Fmt.left(context, it, now) }).joinToString(" / "),
                        action = stringResource(R.string.rec_claim), enabled = !claiming,
                    ) { onClaim(setOf(item.offer.key)) }
                }
            }

            if (plan.needsYou.isNotEmpty()) {
                item("needs-h") { SectionHeader(stringResource(R.string.rec_section_needs), plan.needsYou.size) }
                items(plan.needsYou, key = { "n:" + it.offer.key }) { item ->
                    val verdict = item.attempt?.verdict.orEmpty()
                    RecoveryRow(
                        item.offer,
                        support = verdictText(verdict, null),
                        action = stringResource(if (verdict == Verdicts.LOGIN) R.string.rec_sign_in else R.string.help_finish), enabled = !claiming,
                        extra = if (item.attempt?.failure != null) stringResource(R.string.rec_report) else null, onExtra = { reportOf = item },
                    ) { if (verdict == Verdicts.LOGIN) onAccounts() else onClaim(setOf(item.offer.key)) }
                }
            }

            if (plan.waiting.isNotEmpty()) {
                item("wait-h") { SectionHeader(stringResource(R.string.rec_section_waiting), plan.waiting.size) }
                items(plan.waiting, key = { "w:" + it.offer.key }) { item ->
                    val a = item.attempt
                    RecoveryRow(
                        item.offer,
                        support = listOfNotNull(
                            a?.verdict?.let { verdictText(it, null) },
                            item.retryAt?.let { stringResource(R.string.rec_retry_in, Fmt.left(context, it, now), (a?.count ?: 0) + 1, Verdicts.MAX_ATTEMPTS) },
                        ).joinToString(" / "),
                        action = stringResource(R.string.rec_retry_now), enabled = !claiming,
                        extra = if (a?.failure != null) stringResource(R.string.rec_report) else null, onExtra = { reportOf = item },
                    ) { onClaim(setOf(item.offer.key)) }
                }
            }

            if (plan.skipped.isNotEmpty()) {
                item("skip-h") { SectionHeader(stringResource(R.string.rec_section_skipped), plan.skipped.size, openSkipped, { openSkipped = !openSkipped }) }
                if (openSkipped) {
                    item("skip-hint") { Text(stringResource(R.string.rec_skipped_hint), style = MaterialTheme.typography.bodySmall, color = b.mute, modifier = Modifier.padding(bottom = 6.dp)) }
                    items(plan.skipped, key = { "s:" + it.offer.key }) { item ->
                        val open = item.offer.url ?: item.offer.resolveUrl
                        RecoveryRow(
                            item.offer, support = whyText(item),
                            action = if (open != null) stringResource(R.string.action_open) else null, enabled = true, primary = false,
                        ) { open?.let(onOpen) }
                    }
                }
            }

            item("recent-h") { SectionHeader(stringResource(R.string.rec_section_recent), plan.recent.size, openRecent, { openRecent = !openRecent }) }
            if (openRecent) {
                if (plan.recent.isEmpty()) item("recent-empty") { Text(stringResource(R.string.rec_recent_empty), style = MaterialTheme.typography.bodyMedium, color = b.mute, modifier = Modifier.padding(vertical = 8.dp)) }
                items(plan.recent, key = { "p:" + it.store + it.id }) { entry -> ProofRow(entry, onOpen, onProof = { proofOf = it }) }
                if (plan.recent.any { it.proof != null }) item("proofs-clear") {
                    BrutButton(stringResource(R.string.rec_proofs_clear), onClearProofs, Modifier.padding(top = 4.dp), primary = false)
                }
            }
        }
    }

    if (simulating) SimulationDialog(Recovery.simulate(state, now), now, onDismiss = { simulating = false })
    proofOf?.let { ProofDialog(it, onOpen, onDismiss = { proofOf = null }) }
    reportOf?.let { ReportDialog(it, now, onDismiss = { reportOf = null }) }
    doneCode?.let { p ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { doneCode = null },
            title = { Text(p.title) },
            text = { Text(stringResource(R.string.codes_done_confirm)) },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { doneCode = null }) { Text(stringResource(R.string.cancel)) } },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { doneCode = null; onCodeDone(p) }) { Text(stringResource(R.string.codes_done)) } },
        )
    }
}

/** Le code au presse-papiers, marque sensible : Android 13 n'en montre pas l'apercu. */
private fun copyCode(context: android.content.Context, code: String) {
    val clip = android.content.ClipData.newPlainText("code", code)
    if (android.os.Build.VERSION.SDK_INT >= 33) {
        clip.description.extras = android.os.PersistableBundle().apply { putBoolean(android.content.ClipDescription.EXTRA_IS_SENSITIVE, true) }
    }
    runCatching { context.getSystemService(android.content.ClipboardManager::class.java)?.setPrimaryClip(clip) }
}

/** Un code a echanger : le jeu, le magasin, le code en clair, sa date limite et les trois gestes. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun CodeCard(p: Codes.Pending, who: String?, onOpen: (String) -> Unit, onDone: () -> Unit) {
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

/** L'autonomie (1.38.0) : le telephone recupere-t-il seul, et qu'est-ce qui le freine ? Court : un titre, des freins, un compte. */
@Composable
private fun AutonomyCard(report: Autonomy.Report, onSettings: () -> Unit, onAccounts: () -> Unit) {
    val b = LocalBrut.current
    fun names(stores: List<String>) = stores.joinToString(", ") { Stores.label(it) }
    Column(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 12.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            stringResource(when (report.level) { Autonomy.Level.ON -> R.string.aut_on; Autonomy.Level.PARTIAL -> R.string.aut_partial; Autonomy.Level.OFF -> R.string.aut_off }),
            style = MaterialTheme.typography.titleSmall, color = Color.Black,
        )
        for (block in report.blocks) {
            val line = when (block) {
                Autonomy.Block.Off -> stringResource(R.string.aut_why_off)
                is Autonomy.Block.Sessions -> stringResource(R.string.aut_why_sessions, names(block.stores))
                is Autonomy.Block.Challenges -> stringResource(R.string.aut_why_challenges, names(block.stores))
                is Autonomy.Block.Android -> stringResource(R.string.aut_why_android)
            }
            Text(line, style = MaterialTheme.typography.bodySmall, color = MutedInk)
        }
        if (report.wifiOnly || report.chargingOnly) {
            Text(
                listOfNotNull(if (report.wifiOnly) stringResource(R.string.aut_wifi) else null, if (report.chargingOnly) stringResource(R.string.aut_charging) else null).joinToString(" "),
                style = MaterialTheme.typography.bodySmall, color = MutedInk,
            )
        }
        if (report.alone + report.withYou > 0) {
            Text(stringResource(R.string.aut_counts, Autonomy.WINDOW_DAYS, report.alone, report.withYou), style = MaterialTheme.typography.bodySmall, color = Color.Black)
        }
        val needsSession = report.blocks.any { it is Autonomy.Block.Sessions }
        if (report.level == Autonomy.Level.OFF || report.blocks.any { it is Autonomy.Block.Android }) {
            BrutButton(stringResource(R.string.aut_settings), onSettings, Modifier.padding(top = 4.dp), primary = report.level == Autonomy.Level.OFF)
        } else if (needsSession) {
            BrutButton(stringResource(R.string.rec_sign_in), onAccounts, Modifier.padding(top = 4.dp), primary = false)
        }
    }
}

/** Le rapport d'echec (1.37.0) : ce que la page montrait, sa capture, et le texte a coller dans un message. */
@Composable
private fun ReportDialog(item: Recovery.Item, now: Long, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }
    val text = remember(item, now) { FailureReport.report(item.offer, item.attempt, BuildConfig.VERSION_NAME, now) }
    val image = remember(item.attempt?.failure?.shot) {
        Proofs.file(Proofs.failDir(context), item.attempt?.failure?.shot)?.let { f -> android.graphics.BitmapFactory.decodeFile(f.path)?.asImageBitmap() }
    }
    androidx.compose.material3.AlertDialog(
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

/** L'etat, et le geste : « Tout recuperer » quand il y a quelque chose a prendre. Un bloc d'accent, ombre dure. */
@Composable
private fun StatusBlock(plan: Recovery.Plan, claiming: Boolean, now: Long, onClaimAll: () -> Unit, onSimulate: () -> Unit) {
    val b = LocalBrut.current
    val context = LocalContext.current
    val title = when {
        claiming -> stringResource(R.string.rec_status_busy)
        plan.ready.isNotEmpty() -> pluralStringResource(R.plurals.pending_claims, plan.ready.size, plan.ready.size)
        plan.needsYou.isNotEmpty() -> pluralStringResource(R.plurals.rec_needs_you_count, plan.needsYou.size, plan.needsYou.size)
        else -> stringResource(R.string.rec_status_quiet)
    }
    val detail = listOfNotNull(
        if (plan.ready.isNotEmpty()) stringResource(R.string.rec_simulation_hint) else null,
        if (plan.ready.isNotEmpty() && plan.needsYou.isNotEmpty()) pluralStringResource(R.plurals.rec_needs_you_count, plan.needsYou.size, plan.needsYou.size) else null,
        plan.nextRetry?.let { stringResource(R.string.rec_next_retry, Fmt.left(context, it, now)) },
    ).joinToString("\n")
    Column(
        Modifier.fillMaxWidth().padding(end = 6.dp, bottom = 10.dp)
            .brut(if (plan.quiet) Color.White else b.accent, shadow = b.shadow, offset = 6.dp).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge, color = Color.Black)
        if (detail.isNotEmpty()) Text(detail, style = MaterialTheme.typography.bodySmall, color = Color.Black)
        if (!claiming && (plan.ready.isNotEmpty() || plan.needsYou.isNotEmpty())) {
            Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (plan.ready.isNotEmpty()) BrutButton(stringResource(R.string.rec_claim_all), onClaimAll, primary = false)
                BrutButton(stringResource(R.string.rec_simulate), onSimulate, primary = false)
            }
        }
    }
}

/** Une ligne : la jaquette, le titre, une phrase, et un geste. Meme carte que les autres listes de l'appli. */
@Composable
private fun RecoveryRow(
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

/** Une preuve : ce qui a ete pris, quand, par quoi, et pour combien. */
@Composable
private fun ProofRow(e: LibraryEntry, onOpen: (String) -> Unit, onProof: (LibraryEntry) -> Unit) {
    val b = LocalBrut.current
    val line = listOfNotNull(
        Stores.label(e.store),
        e.ts?.let { Fmt.dateTime(it) },
        stringResource(if (e.via == "extension") R.string.rec_via_extension else R.string.rec_via_app),
        LocalMoney.current.worth(e.worth),
    ).joinToString(" / ")
    Row(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 7.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp).padding(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(e.title ?: e.id, style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(line, style = MaterialTheme.typography.bodySmall, color = MutedInk, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (e.proof != null) BrutButton(stringResource(R.string.rec_proof), { onProof(e) }, primary = false)
        else e.url?.let { u -> BrutButton(stringResource(R.string.action_open), { onOpen(u) }, primary = false) }
    }
}

/** La simulation : ce que « Tout recuperer » ferait maintenant, dans l'ordre, sans rien ouvrir ni cliquer. */
@Composable
private fun SimulationDialog(sim: Recovery.Simulation, now: Long, onDismiss: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.rec_sim_title)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    if (sim.steps.isEmpty()) stringResource(R.string.rec_status_quiet) else stringResource(R.string.rec_sim_summary, sim.likely, sim.blocked),
                    style = MaterialTheme.typography.bodyMedium,
                )
                sim.steps.forEachIndexed { i, step ->
                    val line = when (step.outcome) {
                        Recovery.Outcome.CLAIM -> stringResource(R.string.rec_sim_claim)
                        Recovery.Outcome.LOGIN -> stringResource(R.string.rec_sim_login)
                        Recovery.Outcome.HELP -> stringResource(R.string.rec_sim_help)
                    }
                    Column {
                        Text("${i + 1}. ${step.offer.shownTitle}", style = MaterialTheme.typography.titleSmall)
                        Text("${Stores.label(step.offer.store)} — $line", style = MaterialTheme.typography.bodySmall)
                    }
                }
                Text(stringResource(R.string.rec_sim_nothing), style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = { androidx.compose.material3.TextButton(onClick = onDismiss) { Text(stringResource(R.string.close)) } },
    )
}

/** Une preuve : la capture de la page de confirmation, prise au moment ou le jeu a ete recupere. */
@Composable
private fun ProofDialog(e: LibraryEntry, onOpen: (String) -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val image = remember(e.proof) {
        Proofs.file(Proofs.dir(context), e.proof)?.let { f -> android.graphics.BitmapFactory.decodeFile(f.path)?.asImageBitmap() }
    }
    androidx.compose.material3.AlertDialog(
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
