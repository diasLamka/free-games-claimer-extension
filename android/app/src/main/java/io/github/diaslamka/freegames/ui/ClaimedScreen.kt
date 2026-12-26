package io.github.diaslamka.freegames.ui

import androidx.compose.material.icons.rounded.Image
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.data.Money
import io.github.diaslamka.freegames.data.Relay
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.sources.Countries
import io.github.diaslamka.freegames.ui.theme.LocalBrut

/** Ce qui a ete recupere, par l'appli ou par l'extension, mois par mois. */
@Composable
fun ClaimedScreen(state: AppState, onOpen: (String) -> Unit, now: Long = System.currentTimeMillis(), tonight: TonightActions = TonightActions()) {
    val b = LocalBrut.current
    val entries = state.library.values.sortedByDescending { it.ts ?: 0 }
    val groups = entries.groupBy { e -> e.ts?.let { Fmt.month(it) } ?: "—" }
    var yearOpen by remember { mutableStateOf(false) }
    // Les mois dont on a inverse l'etat : le plus recent est ouvert d'office, les autres fermes.
    var toggled by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(emptyList<String>()) }
    Column(Modifier.fillMaxSize().background(b.base)) {
        TopBlock(stringResource(R.string.tab_claimed)) {
            // Mon annee en image (1.6.0) : a partager.
            if (entries.any { it.ts != null }) {
                SquareButton(androidx.compose.material.icons.Icons.Rounded.Image, stringResource(R.string.year_button), { yearOpen = true })
            }
        }
        if (yearOpen) YearDialog(state, onDismiss = { yearOpen = false })
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val cols = columnsFor(maxWidth)
            val full: LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
            LazyVerticalGrid(
                columns = GridCells.Fixed(cols),
                contentPadding = PaddingValues(start = 14.dp, end = 14.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                // Le grand chiffre n'a de sens qu'une fois un jeu obtenu (1.49.2), comme sur l'accueil : pas de « 0,00 EUR, 0 jeu » en grand.
                if (entries.isNotEmpty()) item("hero", span = full) {
                    val cur = Countries.of(state.settings.country).currency
                    // En devise de base quand un taux sert (1.47.0) : plus de « 123 $ » parce que GamerPower ecrit en dollars.
                    val total = io.github.diaslamka.freegames.data.Rates.showTotal(state.library.values.map { it.worth }, state.rates, cur, System.currentTimeMillis())
                    Hero(total ?: Money.format(0.0, cur), state.library.size, stringResource(R.string.hero_caption))
                }
                // Ce que ce chiffre vaut vraiment (1.22.0) : verifie, a confirmer, ecarte.
                item("verified", span = full) { VerifiedLine(state) }
                // Ce soir je joue a... (1.8.0) : un jeu de la pile, pour le temps qu'on a.
                if (entries.isNotEmpty() || state.owned.isNotEmpty()) item("tonight", span = full) {
                    TonightCard(state, now, tonight, onOpen)
                }
                if (entries.isEmpty()) item("empty", span = full) {
                    Text(stringResource(R.string.claimed_empty), style = MaterialTheme.typography.bodyMedium, color = b.ink)
                }
                groups.entries.forEachIndexed { g, (month, list) ->
                    // Le mois le plus recent reste ouvert ; les autres se deplient au toucher.
                    val open = if (month in toggled) g != 0 else g == 0
                    item("m:$month", span = full) { SectionHeader(month, list.size, open, { toggled = if (month in toggled) toggled - month else toggled + month }) }
                    if (open) itemsIndexed(list, key = { _, e -> "e:" + e.store + ":" + e.id }) { i, e ->
                        ClaimedRow(
                            state, e, onOpen,
                            if (cols > 1) Modifier else Modifier.padding(start = if (i % 3 == 1) 18.dp else 0.dp, end = if (i % 3 == 1) 0.dp else 8.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ClaimedRow(state: AppState, e: LibraryEntry, onOpen: (String) -> Unit, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    val title = e.title ?: e.id
    // La jaquette figee ; sinon celle de l'offre, par identifiant puis par titre (un jeu pris sur l'autre appareil n'en porte pas).
    val image = e.image ?: Relay.findOffer(state, e.store, e.id, title)?.image
    Row(
        modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp)
            .then(if (e.url != null) Modifier.clickableNoRipple { onOpen(e.url) } else Modifier),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box {
            Cover(image, title, e.store, Modifier.width(96.dp).height(64.dp), letterSize = 26)
            // Le tampon (1.3.0 ; un par etat depuis la 1.11.0), a cheval sur la jaquette.
            stampKindOf(e.status)?.let { kind ->
                KindStamp(kind, Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp), small = true)
            }
        }
        Column(Modifier.weight(1f).padding(horizontal = 10.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                StoreChip(e.store)
                Text(
                    listOfNotNull(e.ts?.let { Fmt.short(it) }, if (e.via == "extension") "EXT" else null).joinToString(" / "),
                    style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A), maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            // La capture de la confirmation, quand on l'a gardee.
            if (e.proof != null) {
                var shown by remember { mutableStateOf(false) }
                Text(
                    "> " + stringResource(R.string.rec_proof).uppercase(), style = MaterialTheme.typography.labelLarge, color = Color.Black,
                    modifier = Modifier.clickableNoRipple { shown = true },
                )
                if (shown) ProofDialog(e, onOpen, onDismiss = { shown = false })
            }
        }
        LocalMoney.current.worth(e.worth)?.let {
            Text(
                it, style = MaterialTheme.typography.labelLarge, color = b.onAccent,
                modifier = Modifier.padding(end = 8.dp).background(b.accent).padding(horizontal = 6.dp, vertical = 3.dp),
            )
        }
    }
}

/**
 * Ce que le grand chiffre vaut vraiment (1.22.0) : le prix donne par le magasin ou recoupe
 * avec Steam, ce qu'un site tiers annonce sans preuve, et ce qu'une valeur gonflee depasse.
 * Meme calcul que le tableau de bord de l'extension. Rien tant qu'aucun prix n'est connu.
 */
@Composable
private fun VerifiedLine(state: AppState) {
    val b = LocalBrut.current
    val c = remember(state.library, state.ratings, state.checks) { io.github.diaslamka.freegames.data.Bargain.certify(state.library.values, state) }
    val cur = Countries.of(state.settings.country).currency
    val now = System.currentTimeMillis()
    fun shown(bag: Map<String?, Double>): String? = io.github.diaslamka.freegames.data.Rates.showTotals(bag, state.rates, cur, now)
    val parts = listOfNotNull(
        shown(c.verified)?.let { stringResource(R.string.claimed_verified, it) },
        shown(c.unverified)?.let { stringResource(R.string.claimed_unverified, it) },
        shown(c.trimmed)?.let { stringResource(R.string.claimed_trimmed, it) },
        if (c.excluded > 0) stringResource(R.string.claimed_excluded, c.excluded) else null,
    )
    if (parts.isEmpty()) return
    var hint by remember { mutableStateOf(false) }
    Text(
        parts.joinToString(" · "),
        style = MaterialTheme.typography.bodySmall,
        color = b.ink,
        modifier = Modifier.padding(bottom = 4.dp).clickable { hint = !hint },
    )
    if (hint) Text(stringResource(R.string.claimed_verified_hint), style = MaterialTheme.typography.bodySmall, color = b.mute)
}
