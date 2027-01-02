package io.github.diaslamka.freegames.ui

import androidx.compose.runtime.remember
import androidx.compose.ui.composed
import androidx.compose.material.icons.rounded.Close
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.ViewAgenda
import androidx.compose.material.icons.rounded.ViewList
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.data.Facts
import io.github.diaslamka.freegames.data.Ratings
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.data.Taste
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Tiles
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import androidx.compose.foundation.layout.heightIn

/*
 * Les trois facons de poser un jeu sur l'accueil (1.25.0) : de grandes tuiles, une liste, une grille.
 *
 * Aucune n'a de bouton « Recuperer » : l'appli recupere toute seule, et « Tout recuperer » du haut de
 * l'ecran reste le seul geste. Toucher une tuile ouvre la page du magasin.
 */

/** Ce que l'accueil sait d'une offre, calcule une fois pour les trois facons de la montrer. */
private class Look(val o: Offer, state: AppState, now: Long) {
    val claimed = Rules.claimedEntry(o, state.library)
    val owned = Rules.ownedOnSteam(o, state)
    val wished = Rules.wished(o, state)
    val attempt = state.attempts[o.key]
    val rating = state.ratings[Ratings.key(o)]
    val urgent = o.end != null && o.end - now < 24 * 3_600_000L
    val secondChance = Rules.secondChance(o, state, now) != null
    val forYou = Taste.matchFor(state, Taste.appidOf(o, state)) != null
    /** Ecartee par tes regles Steam (1.50.0), et pas deja prise : le motif se lit sur la carte. */
    val skipped = claimed == null && !owned && Facts.skipReason(o, state) != null

    /** Le tampon : pris, deja a toi, ou l'issue du dernier essai. */
    val stamp: StampKind? = when {
        claimed != null -> stampOf(claimed) ?: StampKind.CLAIMED
        owned -> StampKind.OWNED
        attempt?.verdict != null -> stampKindOf(attempt.verdict)
        else -> null
    }
    val url: String? = o.url ?: o.resolveUrl

    /** Un essai rate, et quand : ce qui secoue la tuile s'il vient d'arriver. */
    val failedAt = attempt?.takeIf { claimed == null && !owned && failedTry(it) }?.lastAt
    /** L'essai suivant est promis pour cette heure-la. */
    val retryAt = attempt?.nextAt?.takeIf { failedAt != null && it > now }
}

/** Un essai qui n'a rien donne : ni pris, ni deja a toi, ni ecarte. */
internal fun failedTry(a: io.github.diaslamka.freegames.model.Attempt): Boolean =
    stampKindOf(a.verdict).let { it == StampKind.FAILED || it == StampKind.WAITING }

/** Toucher la tuile ouvre le magasin, quand on sait ou. */
@OptIn(ExperimentalFoundationApi::class)
private fun Modifier.opens(url: String?, onOpen: (String) -> Unit, hideLabel: String? = null, onHide: (() -> Unit)? = null): Modifier = when {
    // Grille et liste : un appui long range le jeu dans « Pas pour moi » (la grande tuile a une croix).
    onHide != null -> composed {
        combinedClickable(remember { MutableInteractionSource() }, null, role = Role.Button, onLongClickLabel = hideLabel, onLongClick = onHide) { url?.let(onOpen) }
    }
    url != null -> clickableNoRipple(Role.Button) { onOpen(url) }
    else -> this
}

@Composable
private fun TimeLeft(o: Offer, now: Long, urgent: Boolean, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val b = LocalBrut.current
    Text(
        if (o.end != null) Fmt.left(context, o.end, now).uppercase() else "∞",
        style = MaterialTheme.typography.labelLarge,
        color = if (urgent) b.accent else Color.White,
        maxLines = 1,
        modifier = modifier.background(Color.Black).padding(horizontal = 8.dp, vertical = 4.dp),
    )
}

/** Les etiquettes posees sur la jaquette : le magasin, DLC, souhait, deuxieme chance, tes gouts. */
@Composable
private fun CoverTags(l: Look, compact: Boolean = false) {
    val b = LocalBrut.current
    // A droite du coin coupe : il rognait le logo.
    Row(Modifier.padding(start = 18.dp, top = 3.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(0.dp)) {
        StoreChip(l.o.store)
        if (l.o.isExtra) Tag("DLC", Color.White, Color.Black)
        if (l.wished) Tag(if (compact) "★" else "★ " + stringResource(R.string.wished).uppercase(), b.accent, b.onAccent)
        if (l.skipped) Tag(if (compact) "✕" else "✕ " + stringResource(R.string.tag_rules_skipped).uppercase(), Color.Black, Color.White)
        if (!compact) {
            // Deuxieme chance (1.12.0) : deja vu passer, jamais eu.
            if (l.secondChance) Tag(stringResource(R.string.tag_second_chance).uppercase(), Color.White, Color.Black, bordered = true)
            // Tes gouts (1.14.0) : une offre qui ressemble a ce que tu aimes.
            if (l.forYou) Tag(stringResource(R.string.tag_for_you).uppercase(), Color.Black, b.accent)
        }
    }
}

/* ------------------------------------------------------------- grandes tuiles */

/** La grande tuile : la jaquette en 16/9, le titre, la valeur et le temps qui reste. Un toucher ouvre le magasin. */
@Composable
fun OfferCard(o: Offer, state: AppState, now: Long, onOpen: (String) -> Unit, modifier: Modifier = Modifier, onClaim: (() -> Unit)? = null, claiming: Boolean = false, onHide: (() -> Unit)? = null) {
    val context = LocalContext.current
    val b = LocalBrut.current
    val l = Look(o, state, now)
    val coup = rememberStrike(o.key, l.stamp == StampKind.CLAIMED)
    val rate = rememberFailure(o.key, l.failedAt)
    val arrivee = rememberArrival(o.key)

    Column(modifier.fillMaxWidth().arrive(arrivee).shake(rate).strikeShock(coup).padding(end = 6.dp, bottom = 6.dp).ticket(coverTicket(), Color.White, b.shadow, 6.dp).opens(l.url, onOpen)) {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
            Cover(o.image, o.shownTitle, o.store, Modifier.fillMaxSize().slats(arrivee), letterSize = 64)
            CoverTags(l)
            if (l.rating?.percent != null) {
                Text(
                    stringResource(R.string.rating_short, l.rating.percent).uppercase(),
                    style = MaterialTheme.typography.labelLarge, color = Color.Black,
                    modifier = Modifier.align(Alignment.TopEnd).padding(top = 12.dp, end = 10.dp).rotate(4f)
                        .brut(if (Ratings.tone(l.rating) == "good") b.accent else Color.White, shadow = Color.Black, offset = 3.dp)
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
        }
        Perforation()
        Column(Modifier.padding(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Text(o.shownTitle.uppercase(), style = MaterialTheme.typography.titleLarge, color = Color.Black, modifier = Modifier.weight(1f))
                if (l.url != null) Text(" ↗", style = MaterialTheme.typography.titleLarge, color = Color.Black)
            }
            // Le tampon sous la jaquette (1.78.0) : pose dessus, il cachait le titre dessine dedans.
            if (l.claimed != null || l.stamp != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { l.claimed?.let { ClaimedLine(it) } }
                l.stamp?.let { KindStamp(it, Modifier.padding(vertical = 4.dp).stampStrike(coup).failStrike(rate)) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LocalMoney.current.worth(o.worth)?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = Color.Black, textDecoration = TextDecoration.LineThrough) }
                Spacer(Modifier.weight(1f))
                TimeLeft(o, now, l.urgent)
            }
            // Le verdict seul sur la carte (1.49.2) : le detail technique (« bouton introuvable ») est dans Sante et le panneau de recuperation.
            // Piege ou bonne affaire ? (1.22.0) : rien a juger sur un jeu qu'on a deja.
            if (l.claimed == null && !l.owned) BargainRow(o, state)
            if (l.skipped) skipText(o, state)?.let {
                Text("✕ " + it, style = MaterialTheme.typography.bodySmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (l.claimed?.ts != null) {
                Text("> " + stringResource(R.string.claimed_on, Fmt.date(l.claimed.ts)), style = MaterialTheme.typography.bodySmall, color = Color.Black)
            } else if (l.attempt?.verdict != null && l.attempt.verdict !in Verdicts.ACQUIRED) {
                Text("! " + verdictText(l.attempt.verdict, null), style = MaterialTheme.typography.bodySmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (l.retryAt != null) Text("> " + stringResource(R.string.rec_next_retry, Fmt.left(context, l.retryAt, now)), style = MaterialTheme.typography.bodySmall, color = Color.Black)
            }
            // Prendre le jeu d'ou on le voit (1.60.0) : il fallait aller dans Recup ou les Reglages.
            if (onClaim != null || onHide != null) Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onClaim != null) BrutButton(stringResource(R.string.rec_claim), onClaim, Modifier.weight(1f), enabled = !claiming, icon = Icons.Rounded.Download) else Spacer(Modifier.weight(1f))
                if (onHide != null) SquareButton(Icons.Rounded.Close, stringResource(R.string.tonight_not_for_me) + " " + o.shownTitle, onHide)
            }
        }
    }
}

/* --------------------------------------------------------------------- grille */

/** La tuile de la grille : la jaquette, le titre en entier, le temps qui reste. Beaucoup de jeux d'un coup d'oeil. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun OfferTile(o: Offer, state: AppState, now: Long, onOpen: (String) -> Unit, modifier: Modifier = Modifier, onClaim: (() -> Unit)? = null, claiming: Boolean = false, onHide: (() -> Unit)? = null) {
    val b = LocalBrut.current
    val l = Look(o, state, now)
    val coup = rememberStrike(o.key, l.stamp == StampKind.CLAIMED)
    val rate = rememberFailure(o.key, l.failedAt)
    val arrivee = rememberArrival(o.key)
    Column(modifier.fillMaxWidth().arrive(arrivee).shake(rate).strikeShock(coup).padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp, shape = CutShape()).opens(l.url, onOpen, stringResource(R.string.tonight_not_for_me), onHide)) {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
            Cover(o.image, o.shownTitle, o.store, Modifier.fillMaxSize().slats(arrivee), letterSize = 40)
            CoverTags(l, compact = true)
        }
        Column(Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(o.shownTitle.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, modifier = Modifier.heightIn(min = 40.dp))
            l.claimed?.let { ClaimedLine(it) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                TimeLeft(o, now, l.urgent)
                l.stamp?.let { KindStamp(it, Modifier.stampStrike(coup).failStrike(rate), small = true) }
            }
            if (onClaim != null) BrutButton(stringResource(R.string.rec_claim), onClaim, Modifier.fillMaxWidth(), enabled = !claiming)
        }
    }
}

/* ---------------------------------------------------------------------- liste */

/** Quand, et par qui, un jeu deja a toi a ete pris (1.70.0). */
@Composable
private fun ClaimedLine(e: io.github.diaslamka.freegames.model.LibraryEntry) {
    claimedText(e)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Color.Black) }
}

/** La ligne de la liste : une petite jaquette, le titre, la valeur et le temps qui reste. Le plus compact. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun OfferRow(o: Offer, state: AppState, now: Long, onOpen: (String) -> Unit, modifier: Modifier = Modifier, onClaim: (() -> Unit)? = null, claiming: Boolean = false, onHide: (() -> Unit)? = null) {
    val context = LocalContext.current
    val b = LocalBrut.current
    val l = Look(o, state, now)
    val coup = rememberStrike(o.key, l.stamp == StampKind.CLAIMED)
    val rate = rememberFailure(o.key, l.failedAt)
    val arrivee = rememberArrival(o.key)
    ArtRow(
        art = { place ->
            Box(place) {
                Cover(o.image, o.shownTitle, o.store, Modifier.fillMaxSize().slats(arrivee), letterSize = 26)
            }
        },
        modifier = modifier.fillMaxWidth().arrive(arrivee).shake(rate).strikeShock(coup).padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp, shape = CutShape(12.dp)).opens(l.url, onOpen, stringResource(R.string.tonight_not_for_me), onHide),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(o.shownTitle.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black)
            l.claimed?.let { ClaimedLine(it) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                StoreChip(o.store)
                if (l.wished) Tag("★", b.accent, b.onAccent)
                if (l.skipped) Tag("✕", Color.Black, Color.White)
                LocalMoney.current.worth(o.worth)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Color.Black, textDecoration = TextDecoration.LineThrough, maxLines = 1) }
                TimeLeft(o, now, l.urgent)
                l.stamp?.let { KindStamp(it, Modifier.stampStrike(coup).failStrike(rate), small = true) }
            }
            if (l.attempt?.verdict != null && l.claimed == null && l.attempt.verdict !in Verdicts.ACQUIRED) {
                Text("! " + verdictText(l.attempt.verdict, null), style = MaterialTheme.typography.bodySmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        if (onClaim != null) {
            Spacer(Modifier.width(8.dp))
            SquareButton(Icons.Rounded.Download, stringResource(R.string.rec_claim) + " " + o.shownTitle, onClaim, enabled = !claiming)
        }
    }
}

/* ---------------------------------------------------------------- le choix */

/** Trois pastilles : comment poser les jeux. L'active est pleine ; un toucher change, et c'est retenu. */
@Composable
fun TilePicker(selected: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Tiles.ALL.forEach { t ->
            val on = t == selected
            val (icon, label) = tileLook(t)
            Box(
                Modifier.padding(end = 3.dp, bottom = 3.dp).size(40.dp)
                    .brutButton(if (on) b.ink else Color.White, shadow = if (on) null else (if (b.dark) b.accent else Color.Black), offset = 3.dp, border = 2.dp, role = Role.RadioButton) { onPick(t) }
                    .semantics { contentDescription = label; this.selected = on },
                contentAlignment = Alignment.Center,
            ) { Icon(icon, null, tint = if (on) b.base else Color.Black, modifier = Modifier.size(22.dp)) }
        }
    }
}

@Composable
private fun tileLook(t: String): Pair<ImageVector, String> = when (t) {
    Tiles.LIST -> Icons.Rounded.ViewList to stringResource(R.string.tiles_list)
    Tiles.GRID -> Icons.Rounded.GridView to stringResource(R.string.tiles_grid)
    else -> Icons.Rounded.ViewAgenda to stringResource(R.string.tiles_cards)
}
