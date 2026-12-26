package io.github.diaslamka.freegames.ui

import io.github.diaslamka.freegames.ui.theme.Display
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.text.BasicText
import androidx.compose.material.icons.rounded.Download
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Facts
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.data.Money
import io.github.diaslamka.freegames.data.Ratings
import io.github.diaslamka.freegames.data.Relay
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.data.Taste
import io.github.diaslamka.freegames.data.UpcomingText
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Tiles
import io.github.diaslamka.freegames.model.Titles
import io.github.diaslamka.freegames.model.Upcoming
import io.github.diaslamka.freegames.sources.Countries
import io.github.diaslamka.freegames.sources.EpicMobileSource
import io.github.diaslamka.freegames.sources.FabSource
import io.github.diaslamka.freegames.sources.GamerPowerSource
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.remember

private val FILTERS = listOf(null, Stores.EPIC, Stores.GOG, Stores.STEAM, Stores.AMAZON)
private val PC = setOf(Stores.EPIC, Stores.GOG, Stores.STEAM, Stores.AMAZON)

/** Ce que l'ecran des jeux montre : les offres, ce qui arrive, ce qui attend, et les magasins a reconnecter. */
private class GamesView(
    val pc: List<Offer>, val mobile: List<Offer>, val fab: List<Offer>, val others: List<Offer>, val soon: List<Upcoming>,
    val pending: List<Offer>, val needLogin: List<String>,
    /** Ce que les regles d'ecart Steam (1.50.0) retiennent : propose avec « Recuperer quand meme ». */
    val skipped: List<Offer> = emptyList(),
)

private fun gamesView(state: AppState, now: Long, filter: String?, query: String): GamesView {
    val q = Titles.normalise(query)
    fun keep(o: Offer) = (filter == null || o.store == filter) && (q.isEmpty() || o.normalisedTitle.contains(q))
    val open = state.offers.values.filter { it.isOpen(now) && it.keepable != false }
    val pc = open.filter { it.store in PC && !(it.source == GamerPowerSource.NAME && it.isExtra) }
        .filter { it.key !in state.settings.hidden }
        // Les DLC, et ce qui demande un jeu de base qu'on n'a pas : au choix (1.33.0).
        .filter { state.settings.showDlc || !it.isExtra }
        .filter { state.settings.showNeedsBase || !Rules.needsBase(it, state) }
        .filter(::keep)
        // Ce qui est deja a toi (1.61.0) passe en bas : en haut, ce qui reste a prendre.
        .sortedWith(compareBy<Offer> { Rules.claimedEntry(it, state.library) != null || Rules.ownedOnSteam(it, state) }.thenByDescending { Rules.wished(it, state) }.thenBy { it.end ?: Long.MAX_VALUE })
    val mobile = if (state.settings.showMobile) open.filter { it.source == EpicMobileSource.NAME }.filter(::keep) else emptyList()
    val fab = if (state.settings.showFab) open.filter { it.source == FabSource.NAME }.filter(::keep) else emptyList()
    val others = if (state.settings.showOthers) open.filter { it.source == GamerPowerSource.NAME && it.store !in PC }
        .filter { filter == null && (q.isEmpty() || it.normalisedTitle.contains(q)) } else emptyList()
    val soon = state.upcoming.filter { it.start > now && (filter == null || filter == Stores.EPIC) && (q.isEmpty() || Titles.normalise(it.title).contains(q)) }
    val pending = Rules.pending(state, now)
    val needLogin = pending.map { it.store }.distinct().filter { state.accounts[it]?.status == Accounts.LOGGED_OUT }
    return GamesView(pc, mobile, fab, others, soon, pending, needLogin, Facts.skipped(state, now).filter(::keep))
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GamesScreen(
    state: AppState,
    now: Long,
    refreshing: Boolean,
    claiming: Boolean,
    onRefresh: () -> Unit,
    onClaim: (Set<String>) -> Unit,
    onOpen: (String) -> Unit,
    onShare: (List<Offer>) -> Unit,
    onAccounts: () -> Unit,
    /** Ecarter une demande d'aide du PC (1.4.0). */
    onHelpDismiss: (String) -> Unit = {},
    /** Choisir comment les jeux sont poses (1.25.0) : « cards », « list » ou « grid ». */
    onTiles: (String) -> Unit = {},
    /** « Pas pour moi » : la liste complete des offres rangees. */
    onHidden: (List<String>) -> Unit = {},
    /** La ligne du jour mene a l'onglet Recup. */
    onRecovery: () -> Unit = {},
    /** Le parcours d'accueil (1.51.0) : ouvrir la connexion d'un magasin, et fermer le parcours. */
    onLogin: (String) -> Unit = {},
    onWelcomeClose: () -> Unit = {},
) {
    val b = LocalBrut.current
    val context = LocalContext.current
    val tiles = Tiles.of(state.settings.tiles)
    var filter by rememberSaveable { mutableStateOf<String?>(null) }
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    // Repliees par defaut, comme dans le popup (1.3.0) : leur compte reste dans le titre.
    var openUpcoming by rememberSaveable { mutableStateOf(false) }
    var openMobile by rememberSaveable { mutableStateOf(false) }
    var openFab by rememberSaveable { mutableStateOf(false) }
    var openOthers by rememberSaveable { mutableStateOf(false) }

    // Les listes sont recalculees quand l'etat, l'heure, le filtre ou la recherche changent -- pas a chaque recomposition
    // (la veille, une recuperation en cours, un onglet qu'on ouvre).
    val view = remember(state, now, filter, query) { gamesView(state, now, filter, query) }
    // Le tampon frappe quand un jeu devient « recupere » pendant qu'on regarde (voir StampEvents).
    val stamps = remember { StampEvents() }
    remember(state.offers, state.library) {
        val claimed = state.offers.values.filter { o -> Rules.claimedEntry(o, state.library)?.let { (stampKindOf(it.status) ?: StampKind.CLAIMED) == StampKind.CLAIMED } == true }
        stamps.update(state.offers.keys, claimed.mapTo(mutableSetOf()) { it.key })
    }
    // Un jeu qui arrive sort de la fente, un essai rate secoue sa tuile (voir TileEvents).
    val events = remember { TileEvents() }
    remember(state.offers, state.attempts) {
        events.offers(state.offers.keys)
        events.failures(state.attempts.filterValues(::failedTry).mapValues { it.value.lastAt })
    }
    // « takeable » : ce qu'un appui sur la tuile peut prendre (un essai rate compris).
    val takeable = remember(state, now) { Rules.pending(state, now, force = state.offers.keys, anyDelay = true).mapTo(mutableSetOf()) { it.key } }
    val pull = rememberPullToRefreshState()
    var justHidden by rememberSaveable { mutableStateOf<String?>(null) }
    // Seules les offres encore ouvertes comptent : les cles perimees sont oubliees a la prochaine mise a l'ecart.
    val hiddenNow = state.settings.hidden.filter { state.offers[it]?.isOpen(now) == true }
    fun hide(o: Offer) {
        justHidden = o.shownTitle
        onHidden(hiddenNow + o.key)
    }
    val midnight = remember(now) { java.util.Calendar.getInstance().apply { timeInMillis = now; set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis }
    val claimedToday = state.library.values.count { (it.ts ?: 0) >= midnight }
    val needYou = remember(state, now) { io.github.diaslamka.freegames.data.Recovery.plan(state, now).needsYou.size }
    // Les billets deja la descendent du meme pas que celui qui sort ; rien si le telephone coupe les animations.
    val moves = remember { android.animation.ValueAnimator.areAnimatorsEnabled() }
    val pc = view.pc
    val mobile = view.mobile
    val fab = view.fab
    val others = view.others
    val soon = view.soon
    val pending = view.pending
    val needLogin = view.needLogin
    val skipped = view.skipped

    Column(Modifier.fillMaxSize().background(b.base)) {
        TopBlock(stringResource(R.string.tab_games)) {
            SquareButton(if (searching) Icons.Rounded.Close else Icons.Rounded.Search, stringResource(R.string.search), { searching = !searching; if (!searching) query = "" })
            SquareButton(Icons.Rounded.Share, stringResource(R.string.share_list), { onShare(pc) }, enabled = pc.isNotEmpty())
            SquareButton(Icons.Rounded.Refresh, stringResource(R.string.refresh), onRefresh, enabled = !refreshing)
        }
        if (searching) BrutField(query, { query = it }, stringResource(R.string.search_hint), Modifier.padding(horizontal = 14.dp).padding(bottom = 8.dp))
        // Le chargement (1.59.0) : l'appel des magasins pousse la liste, au lieu d'un rond pose dessus.
        if (refreshing) RollCallPanel()
        CompositionLocalProvider(LocalStampEvents provides stamps, LocalTileEvents provides events) {
        PullToRefreshBox(isRefreshing = refreshing, onRefresh = onRefresh, modifier = Modifier.fillMaxSize(), state = pull, indicator = { PullTicket(pull, refreshing) }) {
          BoxWithConstraints(Modifier.fillMaxSize()) {
            // Grandes tuiles : une colonne au telephone, deux sur un pliable ou en paysage, trois sur une tablette.
            // Liste : une colonne (deux des 840 dp). Grille : deux colonnes au telephone, jusqu'a quatre.
            val cols = when (tiles) {
                Tiles.GRID -> gridColumnsFor(maxWidth)
                Tiles.LIST -> if (maxWidth >= 840.dp) 2 else 1
                else -> columnsFor(maxWidth)
            }
            val full: LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
            LazyVerticalGrid(
                columns = GridCells.Fixed(cols),
                contentPadding = PaddingValues(start = 14.dp, end = 14.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                // Le PC a besoin de toi (1.4.0) : en tete, c'est le plus urgent.
                val help = Relay.openHelp(state, now)
                if (help.isNotEmpty()) item("help", span = full) {
                    HelpBanner(help, state, claiming, onFinish = { onClaim(setOf(it.key)) }, onDismiss = onHelpDismiss)
                }
                // Le parcours d'accueil (1.51.0) : une installation vide, trois gestes. Rien pour qui a deja des jeux.
                if (io.github.diaslamka.freegames.data.Welcome.visible(state)) item("welcome", span = full) {
                    WelcomeCard(state, now, claiming, onLogin = onLogin, onClaim = { onClaim(emptySet()) }, onClose = onWelcomeClose)
                }
                // Le grand chiffre n'a de sens qu'une fois un jeu recupere : un « 0,00 EUR, 0 jeu » ne dit rien (1.32.0).
                if (state.library.isNotEmpty()) item("hero", span = full) {
                    val cur = Countries.of(state.settings.country).currency
                    // En devise de base quand un taux sert (1.47.0) : plus de « 123 $ » parce que GamerPower ecrit en dollars.
                    val total = io.github.diaslamka.freegames.data.Rates.showTotal(state.library.values.map { it.worth }, state.rates, cur, System.currentTimeMillis())
                    ValueStrip(total ?: Money.format(0.0, cur), state.library.size, stringResource(R.string.hero_caption),
                        if (claimedToday > 0 || needYou > 0) stringResource(R.string.today_line, claimedToday, needYou) else null, onRecovery)
                }
                val next = pc.filter { it.end != null && it.end > now && it.end - now < 8 * 86_400_000L && Rules.claimedEntry(it, state.library) == null }.minByOrNull { it.end!! }
                if (next != null) item("timecode", span = full) {
                    Timecode(next.end!!, next.shownTitle, stringResource(R.string.timecode_label), { d -> context.getString(R.string.timecode_days, d.toInt()) }, { h -> context.getString(R.string.left_hours, h).uppercase() })
                }
                // Plus aucun bouton de recuperation sur l'accueil (1.26.0) : l'appli recupere a l'ouverture et en fond ;
                // « Recuperer maintenant » vit dans Reglages > Recuperation, et dans la notification.
                if (needLogin.isNotEmpty()) item("login", span = full) {
                    Notice(
                        stringResource(R.string.need_login, needLogin.joinToString(", ") { Stores.label(it) }),
                        b.ink, Modifier.padding(end = 22.dp), inverted = true,
                    ) {
                        // Droit a la page du magasin (1.62.0) : le sommaire des Reglages demandait encore deux gestes.
                        if (needLogin.size == 1) BrutButton(stringResource(R.string.login), { onLogin(needLogin.first()) })
                        else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { needLogin.forEach { s -> BrutButton(Stores.label(s), { onLogin(s) }) } }
                    }
                }
                // Les regles d'ecart Steam (1.50.0) : ce qu'elles retiennent, avec le motif et le geste pour le prendre quand meme.
                if (skipped.isNotEmpty()) item("skipped", span = full) {
                    SkippedBanner(skipped, state, claiming, onClaim = { onClaim(setOf(it.key)) })
                }
                item("filters", span = full) {
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        // Comment poser les jeux (1.25.0) : trois pastilles, a gauche des magasins, un toucher et c'est retenu.
                        TilePicker(tiles, onTiles, Modifier.padding(end = 6.dp))
                        FILTERS.forEach { f ->
                            val on = filter == f
                            val ink = if (on && !b.dark) b.accent else Color.Black
                            val logo = storeLogo(f)
                            val chip = Modifier.padding(end = 3.dp, bottom = 3.dp)
                                .brutButton(if (on) (if (b.dark) b.accent else Color.Black) else Color.White, shadow = if (on) null else (if (b.dark) b.accent else Color.Black), offset = 3.dp, role = Role.Tab) { filter = f }
                                .semantics { selected = on }
                                .padding(horizontal = 12.dp, vertical = 8.dp)
                            // Le logo du magasin quand on l'a (1.33.0), son nom sinon.
                            if (logo != null) {
                                Icon(
                                    androidx.compose.ui.res.painterResource(logo), Stores.label(f), tint = if (on && !b.dark) b.accent else Color.Black,
                                    modifier = chip.size(if (logo == R.drawable.logo_epic) 42.dp else 24.dp),
                                )
                            } else Text(
                                if (f == null) stringResource(R.string.filter_all).uppercase() else shortStore(f),
                                style = MaterialTheme.typography.labelLarge,
                                color = ink,
                                modifier = chip,
                            )
                        }
                    }
                }
                item("free-h", span = full) { SectionHeader(stringResource(R.string.section_free), pc.size) }
                // Deux jeux prenables ou plus : tout d'un coup, sans quitter l'accueil (1.60.0).
                val ready = pc.count { o -> pending.any { it.key == o.key } }
                if (ready >= 2) item("claim-all", span = full) {
                    // Un magasin choisi ou une recherche : « tout » veut dire ce qui est a l'ecran, pas les autres magasins.
                    val shown = if (filter == null && query.isBlank()) emptySet() else pc.map { it.key }.filterTo(mutableSetOf()) { k -> pending.any { it.key == k } }
                    BrutButton(stringResource(R.string.rec_claim_all) + " ($ready)", { onClaim(shown) }, Modifier.fillMaxWidth(), enabled = !claiming, icon = Icons.Rounded.Download)
                }
                if (pc.isEmpty()) item("free-empty", span = full) {
                    Text(
                        stringResource(if (state.lastCheck == null) R.string.first_check else R.string.nothing_free),
                        style = MaterialTheme.typography.bodyMedium, color = b.ink,
                    )
                }
                justHidden?.let { title ->
                    item("hidden-undo", span = full) {
                        Notice(stringResource(R.string.hidden_one, title), b.ink, Modifier.padding(end = 6.dp), inverted = true) {
                            BrutButton(stringResource(R.string.cancel), { justHidden = null; onHidden(hiddenNow.dropLast(1)) })
                        }
                    }
                }
                itemsIndexed(pc, key = { _, o -> "o:" + o.key }) { i, o ->
                    val place = if (moves) Modifier.animateItem(fadeInSpec = null, placementSpec = PaperSpec, fadeOutSpec = null) else Modifier
                    val take: (() -> Unit)? = if (o.key in takeable) ({ onClaim(setOf(o.key)) }) else null
                    val drop: (() -> Unit)? = if (Rules.claimedEntry(o, state.library) == null) ({ hide(o) }) else null
                    when (tiles) {
                        Tiles.GRID -> OfferTile(o, state, now, onOpen, place, take, claiming, drop)
                        Tiles.LIST -> OfferRow(o, state, now, onOpen, place, take, claiming, drop)
                        // L'asymetrie voulue : en colonne unique, une carte sur deux decalee de l'autre cote ; en grille, les colonnes font l'asymetrie.
                        else -> OfferCard(
                            o, state, now, onOpen,
                            modifier = place.then(if (cols > 1) Modifier else if (i % 2 == 0) Modifier.padding(end = 20.dp) else Modifier.padding(start = 20.dp)),
                            onClaim = take, claiming = claiming, onHide = drop,
                        )
                    }
                }
                if (soon.isNotEmpty()) {
                    item("soon-h", span = full) { SectionHeader(stringResource(R.string.section_soon), soon.size, openUpcoming, { openUpcoming = !openUpcoming }) }
                    if (openUpcoming) itemsIndexed(soon, key = { _, w -> "u:" + w.title + w.start }) { i, w -> UpcomingRow(w, onOpen, Modifier.padding(start = if (cols > 1 || i % 2 == 0) 0.dp else 26.dp)) }
                }
                if (mobile.isNotEmpty()) {
                    item("mob-h", span = full) { SectionHeader(stringResource(R.string.section_mobile), mobile.size, openMobile, { openMobile = !openMobile }) }
                    if (openMobile) itemsIndexed(mobile, key = { _, o -> "m:" + o.key }) { _, o -> CompactRow(o, now, stringResource(R.string.mobile_hint), onOpen) }
                }
                if (fab.isNotEmpty()) {
                    item("fab-h", span = full) { SectionHeader(stringResource(R.string.section_fab), fab.size, openFab, { openFab = !openFab }) }
                    if (openFab) itemsIndexed(fab, key = { _, o -> "f:" + o.key }) { _, o -> CompactRow(o, now, stringResource(R.string.fab_hint), onOpen) }
                }
                if (others.isNotEmpty()) {
                    item("oth-h", span = full) { SectionHeader(stringResource(R.string.section_others), others.size, openOthers, { openOthers = !openOthers }) }
                    if (openOthers) itemsIndexed(others, key = { _, o -> "g:" + o.key }) { _, o -> CompactRow(o, now, Stores.LABELS[o.store] ?: o.platforms.orEmpty(), onOpen) }
                }
                if (hiddenNow.isNotEmpty()) item("hidden-restore", span = full) {
                    BrutButton(stringResource(R.string.hidden_restore, hiddenNow.size), { justHidden = null; onHidden(emptyList()) }, primary = false)
                }
                item("status", span = full) { SourcesLine(state, now) }
            }
          }
        }
        }
    }
}

/** Les colonnes de la grille (1.25.0) : deux au telephone, puis une de plus a 600 dp et a 1000 dp. */
fun gridColumnsFor(width: Dp): Int = when {
    width >= 1000.dp -> 4
    width >= 600.dp -> 3
    else -> 2
}

/** Le nombre de colonnes pour une largeur : les seuils des classes de taille d'Android (600, 840 dp). */
fun columnsFor(width: Dp): Int = when {
    width >= 1000.dp -> 3
    width >= 600.dp -> 2
    else -> 1
}

@Composable
private fun SourcesLine(state: AppState, now: Long) {
    val context = LocalContext.current
    val b = LocalBrut.current
    val last = state.lastCheck ?: return
    val names = mapOf("epic-api" to "EPIC", "gog" to "GOG", "steam" to "STEAM", "gamerpower" to "GAMERPOWER", "epic-mobile" to "MOBILE", "fab" to "FAB")
    val parts = names.mapNotNull { (k, label) -> state.sources[k]?.let { "$label[${if (it.ok) "OK" else "KO"}]" } }
    Text(
        // La seconde ligne seulement quand une source a repondu (1.49.2) : sinon un « > » seul pendait sous le texte.
        "> " + stringResource(R.string.checked_ago, Fmt.ago(context, last, now)).uppercase() + (if (parts.isEmpty()) "" else "\n> " + parts.joinToString(" ")),
        style = MaterialTheme.typography.bodySmall, color = b.mute,
        modifier = Modifier.padding(top = 8.dp),
    )
}

@Composable
fun verdictText(verdict: String, details: String?): String {
    val base = when (verdict) {
        Verdicts.LOGIN -> stringResource(R.string.verdict_login)
        Verdicts.CHALLENGE -> stringResource(R.string.verdict_challenge)
        Verdicts.TEACH -> stringResource(R.string.verdict_teach)
        Verdicts.OWNED -> stringResource(R.string.verdict_owned)
        Verdicts.GONE -> stringResource(R.string.verdict_gone)
        io.github.diaslamka.freegames.claim.STEAM_WAIT -> stringResource(R.string.verdict_steam_wait)
        Verdicts.NEEDS_BASE -> stringResource(R.string.verdict_base)
        Verdicts.LINK_ACCOUNT -> stringResource(R.string.verdict_link)
        Verdicts.OUT_OF_SCOPE -> stringResource(R.string.verdict_out_of_scope)
        Verdicts.FAILURE -> stringResource(R.string.verdict_failed)
        Verdicts.CODE_PENDING, Verdicts.CODE_COPIED -> stringResource(R.string.verdict_code)
        Verdicts.CODE_MISSING -> stringResource(R.string.verdict_code_missing)
        Verdicts.SKIPPED -> stringResource(R.string.verdict_skipped)
        else -> verdict
    }
    return if (!details.isNullOrBlank() && verdict != Verdicts.NEEDS_BASE && verdict != Verdicts.OUT_OF_SCOPE) "$base — $details" else base
}

/** Une ouverture annoncee : la date en gros bloc d'accent, a gauche. */
@Composable
private fun UpcomingRow(w: Upcoming, onOpen: (String) -> Unit, modifier: Modifier = Modifier) {
    val b = LocalBrut.current
    val context = LocalContext.current
    val at = Instant.ofEpochMilli(w.start).atZone(ZoneId.systemDefault())
    val name = remember(w.title) { UpcomingText.title(context, w) }
    Row(
        modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp)
            .then(if (w.url != null) Modifier.clickableNoRipple { onOpen(w.url) } else Modifier),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(
            Modifier.widthIn(min = 78.dp).background(b.accent).padding(vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(DateTimeFormatter.ofPattern("dd.MM").format(at), style = MaterialTheme.typography.titleLarge, color = b.onAccent)
            Text(DateTimeFormatter.ofPattern("HH:mm").format(at), style = MaterialTheme.typography.labelMedium, color = b.onAccent)
        }
        Box(Modifier.width(3.dp).height(64.dp).background(Color.Black))
        Cover(w.image, w.title, Stores.EPIC, Modifier.padding(start = 10.dp).width(78.dp).height(44.dp), letterSize = 18)
        Text(
            name.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black,
            maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(horizontal = 10.dp),
        )
    }
}

@Composable
private fun CompactRow(o: Offer, now: Long, hint: String, onOpen: (String) -> Unit) {
    val context = LocalContext.current
    val b = LocalBrut.current
    Row(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp).padding(8.dp)
            .then((o.url ?: o.resolveUrl)?.let { u -> Modifier.clickableNoRipple { onOpen(u) } } ?: Modifier),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Cover(o.image, o.shownTitle, o.store, Modifier.width(92.dp).height(52.dp), letterSize = 20)
        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
            Text(o.shownTitle.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val extra = listOfNotNull(LocalMoney.current.worth(o.worth), o.end?.let { Fmt.left(context, it, now) }, hint.takeIf { it.isNotBlank() }).joinToString(" / ")
            Text(extra, style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A), maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Text("↗", style = MaterialTheme.typography.titleLarge, color = Color.Black)
    }
}

/** La valeur recuperee en une ligne (1.61.0) : le grand bloc poussait le premier jeu hors de l'ecran. Le detail est dans Butin. */
@Composable
private fun ValueStrip(value: String, count: Int, caption: String, today: String?, onToday: () -> Unit) {
    val b = LocalBrut.current
    val fill = if (b.dark) b.accent else Color.Black
    val ink = if (b.dark) Color.Black else b.accent
    val plain = if (b.dark) Color.Black else Color.White
    val games = pluralStringResource(R.plurals.games_count, count, count)
    Column(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp).brut(fill, shadow = if (b.dark) Color.White else b.accent, offset = 5.dp)
            // Le resume du jour mene a Recup, ou est ce qui attend un geste.
            .then(if (today != null) Modifier.clickableNoRipple { onToday() } else Modifier)
            .padding(horizontal = 12.dp, vertical = 6.dp)
            .clearAndSetSemantics { contentDescription = listOfNotNull("$caption : $value, $games", today).joinToString(". ") },
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            BasicText(
                value, maxLines = 1, style = MaterialTheme.typography.titleLarge.copy(fontFamily = Display, color = ink),
                autoSize = TextAutoSize.StepBased(minFontSize = 14.sp, maxFontSize = 24.sp), modifier = Modifier.weight(1f).flipOnGrowth(count),
            )
            Text(games.uppercase(), style = MaterialTheme.typography.labelLarge, color = plain)
        }
        if (today != null) Text("> $today", style = MaterialTheme.typography.labelSmall, color = plain)
    }
}
