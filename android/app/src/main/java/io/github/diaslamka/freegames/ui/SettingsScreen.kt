package io.github.diaslamka.freegames.ui

import androidx.compose.material.icons.rounded.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.activity.compose.BackHandler
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.Autorenew
import androidx.compose.material.icons.rounded.Backup
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.HealthAndSafety
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.ViewAgenda
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.diaslamka.freegames.BuildConfig
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Download
import io.github.diaslamka.freegames.R
import io.github.diaslamka.freegames.data.Support
import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.AppUpdate
import io.github.diaslamka.freegames.data.RollCall
import io.github.diaslamka.freegames.data.UpdateRunner
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.ItadKey
import io.github.diaslamka.freegames.data.ItadTest
import io.github.diaslamka.freegames.data.Wish
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.data.Install
import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.data.UpdateToken
import io.github.diaslamka.freegames.data.Fmt
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Tiles
import io.github.diaslamka.freegames.notify.Digest
import io.github.diaslamka.freegames.sources.Countries
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.height
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import io.github.diaslamka.freegames.work.Scheduler

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    state: AppState,
    now: Long,
    onLogin: (String) -> Unit,
    onSettings: ((Settings) -> Settings) -> Unit,
    onImport: () -> Unit,
    onExport: () -> Unit,
    onClearSessions: () -> Unit,
    onCheckNow: () -> Unit,
    /** Recuperer ce qui attend, maintenant (1.26.0) : l'accueil n'a plus de bouton pour cela. */
    onClaimNow: () -> Unit = {},
    /** La sauvegarde complete et chiffree (1.28.0). */
    onVaultExport: () -> Unit = {},
    onVaultRestore: () -> Unit = {},
    /** La sauvegarde automatique (1.28.0) : l'activer (phrase, puis dossier), la lancer maintenant, la couper. */
    onAutoEnable: () -> Unit = {},
    onAutoNow: () -> Unit = {},
    onAutoDisable: () -> Unit = {},
    onRelayScan: () -> Unit = {},
    onRelayCode: (String) -> Unit = {},
    onRelaySync: () -> Unit = {},
    onRelayUnpair: () -> Unit = {},
    onRelayShare: (Boolean) -> Unit = {},
    family: FamilyActions = FamilyActions(),
    familySupported: Boolean = io.github.diaslamka.freegames.data.Family.supported(),
    /** Les sections ouvertes au depart (captures d'ecran, tests) ; sinon toutes pliees. */
    open: List<String> = emptyList(),
) {
    val s = state.settings
    val shareScope = rememberCoroutineScope()
    var steamWarning by remember { mutableStateOf(false) }
    var gogWarning by remember { mutableStateOf(false) }
    var clearConfirm by remember { mutableStateOf(false) }
    var backgroundInfo by remember { mutableStateOf(false) }
    var lastChanceInfo by remember { mutableStateOf(false) }
    val b = LocalBrut.current
    val context = LocalContext.current
    val notificationsAllowed = rememberNotificationsAllowed()
    val restrictions = rememberRestrictions()
    /* Les reglages sont un MENU (1.32.0) : une liste de rubriques, chacune avec une ligne de resume, et une page par rubrique.
       Avant, tout etait une longue liste de sections repliables : on cherchait un interrupteur en defilant. */
    val lost = Accounts.STORES.any { state.accounts[it]?.status == Accounts.LOGGED_OUT }
    var shown by rememberSaveable { mutableStateOf(open) }
    // Une page de plusieurs rubriques les montre pliees (1.73.0) : « Avance » en empilait six ouvertes.
    var unfolded by rememberSaveable { mutableStateOf(open) }
    BackHandler(enabled = shown.isNotEmpty()) { shown = emptyList() }
    val health = io.github.diaslamka.freegames.data.Health.overview(state, now)
    val connected = Accounts.STORES.count { state.accounts[it]?.status == Accounts.OK || state.accounts[it]?.status == Accounts.PRESENT }
    val enabledStores = listOfNotNull(
        shortStore(Stores.EPIC).takeIf { s.claimEpic }, shortStore(Stores.GOG).takeIf { s.claimGog },
        shortStore(Stores.AMAZON).takeIf { s.claimAmazon }, shortStore(Stores.STEAM).takeIf { s.claimSteam },
    )
    val notifyOn = listOf(s.notifyNew, s.notifyEnding, s.watchdog, s.lastChance).count { it }
    val entries = listOf(
        Entry(
            SECTION_HEALTH, stringResource(R.string.section_health), Icons.Rounded.HealthAndSafety,
            summary = if (health.problems + (if (notificationsAllowed) 0 else 1) > 0) stringResource(R.string.hub_to_check, health.problems + (if (notificationsAllowed) 0 else 1)) else stringResource(R.string.hub_all_good), badge = null, alert = health.problems + (if (notificationsAllowed) 0 else 1) > 0,
        ) {
                HealthGroup(state, now, notificationsAllowed, onNotificationSettings = { openNotificationSettings(context) }, onAppSettings = { openAppSettings(context) }, restrictions = restrictions, maker = io.github.diaslamka.freegames.data.Restrictions.Maker.of(android.os.Build.MANUFACTURER, android.os.Build.BRAND), manufacturer = android.os.Build.MANUFACTURER, onBatterySettings = { openBatterySettings(context) }, onRunTest = {
                    Scheduler.testNow(context)
                    android.widget.Toast.makeText(context, context.getString(R.string.health_test_started), android.widget.Toast.LENGTH_LONG).show()
                }, onShareDiagnostic = {
                    // L'etat du planificateur est une lecture de base de donnees : hors du fil principal, puis le partage.
                    shareScope.launch {
                        val work = withContext(Dispatchers.IO) { Scheduler.status(context) }
                        shareText(context, io.github.diaslamka.freegames.data.Diagnostic.build(state, io.github.diaslamka.freegames.data.Diagnostic.env(context, work), System.currentTimeMillis()), context.getString(R.string.diag_subject))
                    }
                })
                    },
        Entry(
            SECTION_ACCOUNTS, stringResource(R.string.accounts), Icons.Rounded.AccountCircle,
            summary = stringResource(R.string.hub_accounts, connected, Accounts.STORES.size), badge = null, alert = lost,
        ) {
                Group {
                    Accounts.STORES.forEach { store -> AccountRow(store, state, now, onLogin) }
                }
                    },
        Entry(
            SECTION_CLAIMING, stringResource(R.string.section_claiming), Icons.Rounded.Download,
            summary = if (enabledStores.isEmpty()) stringResource(R.string.hub_none) else enabledStores.joinToString(", "), badge = null, alert = false,
        ) {
                Group {
                    val waiting = Rules.pending(state, now).size
                    if (waiting > 0) BrutButton(stringResource(R.string.claim_now) + " ($waiting)", onClaimNow, icon = Icons.Rounded.Download)
                    Toggle(stringResource(R.string.set_claim_on_open), null, s.claimOnOpen) { v -> onSettings { it.copy(claimOnOpen = v) } }
                    Toggle(stringResource(R.string.set_background), null, s.claimInBackground) { v ->
                        if (v) backgroundInfo = true else onSettings { it.copy(claimInBackground = false) }
                    }
                    Toggle(Stores.label(Stores.EPIC), null, s.claimEpic) { v -> onSettings { it.copy(claimEpic = v) } }
                    // Les activer les montre aussi : sans la section, il n'y aurait rien a prendre.
                    Toggle(stringResource(R.string.set_claim_mobile), null, s.claimMobile) { v -> onSettings { it.copy(claimMobile = v, showMobile = it.showMobile || v) } }
                    // Le risque se dit en entier dans la fenetre, au moment d'activer ; ensuite, une ligne le rappelle.
                    Toggle(stringResource(R.string.set_gog), if (s.claimGog) stringResource(R.string.set_gog_hint) else null, s.claimGog) { v ->
                        if (v) gogWarning = true else onSettings { it.copy(claimGog = false) }
                    }
                    Toggle(stringResource(R.string.set_amazon), null, s.claimAmazon) { v -> onSettings { it.copy(claimAmazon = v) } }
                    Toggle(stringResource(R.string.set_steam), if (s.claimSteam) stringResource(R.string.set_steam_hint) else null, s.claimSteam) { v ->
                        if (v) steamWarning = true else onSettings { it.copy(claimSteam = false) }
                    }
                    // Les regles d'ecart Steam (1.50.0) : une note minimale, le contenu adulte, des etiquettes a eviter.
                    Fold(stringResource(R.string.rules_title)) { TasteRules(s, onSettings) }
                }
                    },
        Entry(
            SECTION_WATCH, stringResource(R.string.section_watch), Icons.Rounded.Autorenew,
            summary = stringResource(R.string.every_hours, s.checkHours) + (if (s.wifiOnly) " · Wi-Fi" else "") + (if (s.chargingOnly || s.chargingPreferred) " · " + stringResource(R.string.hub_charging) else ""), badge = null, alert = false,
        ) {
            Group {
                Choice(
                    stringResource(R.string.set_frequency),
                    listOf(1, 3, 6, 12).map { it to stringResource(R.string.every_hours, it) },
                    s.checkHours,
                ) { v -> onSettings { it.copy(checkHours = v) } }
                Choice(
                    stringResource(R.string.set_country),
                    Countries.ALL.map { it.code to it.label },
                    s.country,
                ) { v -> onSettings { it.copy(country = v) } }
                Toggle(stringResource(R.string.set_last_chance), null, s.lastChance) { v ->
                    if (v) lastChanceInfo = true else onSettings { it.copy(lastChance = false) }
                }
                Box(Modifier.padding(top = 6.dp)) { BrutButton(stringResource(R.string.check_now), onCheckNow, primary = false) }
                val roll by RollCall.state.collectAsStateWithLifecycle()
                if (roll.active) Box(Modifier.padding(top = 10.dp).background(LocalBrut.current.base).border(3.dp, Color.Black).padding(top = 10.dp)) { RollCallPanel() }
                Fold(stringResource(R.string.hub_advanced)) {
                    Toggle(stringResource(R.string.set_wifi_only), null, s.wifiOnly) { v -> onSettings { it.copy(wifiOnly = v) } }
                    Choice(
                        stringResource(R.string.set_charge),
                        listOf(
                            Charge.ONLY to stringResource(R.string.set_charging_only),
                            Charge.PREFERRED to stringResource(R.string.charge_preferred),
                            Charge.ANY to stringResource(R.string.charge_any),
                        ),
                        Charge.of(s),
                        stacked = true,
                    ) { v -> onSettings { v.applyTo(it) } }
                    // Un passage a heure fixe n'attend jamais la charge : a dire a qui choisit de l'attendre.
                    if (Charge.of(s) != Charge.ANY) {
                        Text(stringResource(R.string.set_charging_only_hint), style = MaterialTheme.typography.bodySmall, color = MutedInk)
                    }
                    Toggle(stringResource(R.string.set_watchdog), null, s.watchdog) { v -> onSettings { it.copy(watchdog = v) } }
                }
                Fold(stringResource(R.string.itad_title), openAtStart = state.itadRefusedAt != null) { ItadGroup(state) }
            }
        },
        Entry(
            SECTION_NOTIFY, stringResource(R.string.section_notifications), Icons.Rounded.Notifications,
            summary = stringResource(R.string.hub_active, notifyOn, 4), badge = null, alert = !notificationsAllowed,
        ) {
            Group {
                Toggle(stringResource(R.string.set_notify_new), null, s.notifyNew) { v -> onSettings { it.copy(notifyNew = v) } }
                Toggle(stringResource(R.string.set_notify_price), null, s.notifyPrice) { v -> onSettings { it.copy(notifyPrice = v) } }
                if (s.notifyNew) {
                    Choice(
                        stringResource(R.string.set_digest),
                        listOf(Digest.OFF to stringResource(R.string.digest_off)) + Digest.HOURS.map { it to stringResource(R.string.every_hours_at, it) },
                        s.digestHour,
                    ) { v -> onSettings { it.copy(digestHour = v) } }
                }
                Toggle(stringResource(R.string.set_notify_ending), null, s.notifyEnding) { v -> onSettings { it.copy(notifyEnding = v) } }
            }
        },
        Entry(
            SECTION_DISPLAY, stringResource(R.string.section_display), Icons.Rounded.ViewAgenda,
            summary = when (Tiles.of(s.tiles)) { Tiles.LIST -> stringResource(R.string.tiles_list); Tiles.GRID -> stringResource(R.string.tiles_grid); else -> stringResource(R.string.tiles_cards) }, badge = null, alert = false,
        ) {
            Group {
                Choice(
                    stringResource(R.string.set_tiles),
                    listOf(
                        Tiles.CARDS to stringResource(R.string.tiles_cards),
                        Tiles.LIST to stringResource(R.string.tiles_list),
                        Tiles.GRID to stringResource(R.string.tiles_grid),
                    ),
                    Tiles.of(s.tiles),
                ) { v -> onSettings { it.copy(tiles = v) } }
                Toggle(stringResource(R.string.set_mobile), null, s.showMobile) { v -> onSettings { it.copy(showMobile = v) } }
                Toggle(stringResource(R.string.set_fab), null, s.showFab) { v -> onSettings { it.copy(showFab = v) } }
                Toggle(stringResource(R.string.set_others), null, s.showOthers) { v -> onSettings { it.copy(showOthers = v) } }
                Toggle(stringResource(R.string.set_dlc), null, s.showDlc) { v -> onSettings { it.copy(showDlc = v) } }
                Fold(stringResource(R.string.hub_advanced)) {
                    Toggle(stringResource(R.string.set_needs_base), null, s.showNeedsBase) { v -> onSettings { it.copy(showNeedsBase = v) } }
                    Toggle(stringResource(R.string.set_ratings), null, s.steamRatings) { v -> onSettings { it.copy(steamRatings = v) } }
                    Toggle(stringResource(R.string.set_tonight), null, s.tonight) { v -> onSettings { it.copy(tonight = v) } }
                    Toggle(stringResource(R.string.set_taste), null, s.taste) { v -> onSettings { it.copy(taste = v) } }
                    if (s.taste) Toggle(stringResource(R.string.set_taste_quiet), null, s.tasteQuiet) { v -> onSettings { it.copy(tasteQuiet = v) } }
                }
            }
        },
        Entry(
            SECTION_RELAY, stringResource(R.string.section_relay), Icons.Rounded.Devices,
            summary = stringResource(if (state.relay != null) R.string.hub_paired else R.string.hub_not_paired), badge = null, alert = false,
        ) {
            RelayGroup(state, now, onRelayScan, onRelayCode, onRelaySync, onRelayUnpair, onRelayShare)
        },
        Entry(
            SECTION_FAMILY, stringResource(R.string.section_family), Icons.Rounded.Groups,
            summary = if (state.family.isEmpty()) stringResource(R.string.hub_none) else pluralStringResource(R.plurals.hub_members, state.family.size, state.family.size), badge = null, alert = false,
        ) {
            FamilyGroup(state, familySupported, family)
        },
        Entry(
            SECTION_DATA, stringResource(R.string.section_data), Icons.Rounded.Backup,
            summary = stringResource(if (s.backupFolder != null) R.string.hub_backup_auto else R.string.hub_backup_manual), badge = null, alert = false,
        ) {
                Group {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        BrutButton(stringResource(R.string.import_backup), onImport)
                        BrutButton(stringResource(R.string.export_backup), onExport, primary = false)
                    }
                    Toggle(stringResource(R.string.set_keep_proofs), null, s.keepProofs) { v -> onSettings { it.copy(keepProofs = v) } }
                    val context = LocalContext.current
                    val scope = rememberCoroutineScope()
                    if (state.library.values.any { it.proof != null }) BrutButton(stringResource(R.string.rec_proofs_clear), { scope.launch(kotlinx.coroutines.Dispatchers.IO) { io.github.diaslamka.freegames.data.Proofs.forget(context) } }, primary = false)
                    state.importedAt?.let {
                        Text("> " + stringResource(R.string.imported_on, Fmt.date(it)), style = MaterialTheme.typography.bodySmall, color = Color.Black, modifier = Modifier.padding(top = 6.dp))
                    }
                    AutoBackupBlock(s, now, onAutoEnable, onAutoNow, onAutoDisable)
                    // La sauvegarde complete et chiffree (1.28.0) : changer de telephone sans tout refaire.
                    Fold(stringResource(R.string.backup_vault_title)) {
                        Text(stringResource(R.string.backup_vault_hint), style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A))
                        BrutButton(stringResource(R.string.backup_vault_export), onVaultExport)
                        BrutButton(stringResource(R.string.backup_vault_restore), onVaultRestore, primary = false)
                    }
                    val clearName = stringResource(R.string.clear_sessions)
                    Text(
                        "✕ " + stringResource(R.string.clear_sessions).uppercase(),
                        style = MaterialTheme.typography.labelLarge, color = Color.White,
                        modifier = Modifier.padding(top = 10.dp).background(Color.Black).semantics { contentDescription = clearName }.clickableNoRipple { clearConfirm = true }.padding(horizontal = 10.dp, vertical = 8.dp),
                    )
                }
                    },
        Entry(
            SECTION_ABOUT, stringResource(R.string.section_about), Icons.Rounded.Info,
            summary = BuildConfig.VERSION_NAME, badge = null, alert = false,
        ) {
                Group {
                    Text(
                        stringResource(R.string.app_name) + " " + BuildConfig.VERSION_NAME,
                        style = MaterialTheme.typography.titleSmall, color = Color.Black,
                    )
                    UpdateGroup(s, onSettings)
                    Fold(stringResource(R.string.section_privacy)) {
                        listOf(R.string.privacy_1, R.string.privacy_2, R.string.privacy_3, R.string.privacy_4, R.string.privacy_5, R.string.privacy_6, R.string.privacy_7).forEach { id ->
                            Text("> " + stringResource(id), style = MaterialTheme.typography.bodySmall, color = Color.Black)
                        }
                    }
                    if (Support.URL.isNotEmpty()) {
                        val context = LocalContext.current
                        BrutButton(stringResource(R.string.support_link), {
                            runCatching {
                                context.startActivity(
                                    android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(Support.URL))
                                        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
                                )
                            }
                        }, primary = false)
                    }
                }
                    },
    )

    /* Quatre portes au lieu de dix (1.68.0) : les reglages ne changent pas, seul le rangement. Sante ne passe devant que si
       quelque chose ne va pas ; sinon elle est dans « Avance ». */
    val byKey = entries.associateBy { it.key }
    val ailing = byKey[SECTION_HEALTH]?.takeIf { it.alert }
    val advanced = listOfNotNull(
        SECTION_HEALTH.takeIf { ailing == null }, SECTION_WATCH, SECTION_RELAY, SECTION_FAMILY, SECTION_DATA, SECTION_ABOUT,
    ).filter { it in byKey }
    fun hub(keys: List<String>, title: String, icon: ImageVector, summary: String) =
        Hub(keys, title, icon, summary, alert = keys.any { byKey[it]?.alert == true })
    val storesTitle = stringResource(R.string.hub_stores)
    val advancedTitle = stringResource(R.string.hub_advanced)
    val hubs = listOfNotNull(
        ailing?.let { hub(listOf(it.key), it.title, it.icon, it.summary) },
        hub(listOf(SECTION_ACCOUNTS, SECTION_CLAIMING), storesTitle, Icons.Rounded.AccountCircle, byKey[SECTION_ACCOUNTS]?.summary.orEmpty()),
        byKey[SECTION_NOTIFY]?.let { hub(listOf(it.key), it.title, it.icon, it.summary) },
        byKey[SECTION_DISPLAY]?.let { hub(listOf(it.key), it.title, it.icon, it.summary) },
        hub(advanced, advancedTitle, Icons.Rounded.Build, advanced.mapNotNull { byKey[it]?.title }.joinToString(", ")),
    )

    ReadableColumn {
        val page = entries.filter { it.key in shown }
        if (page.isEmpty()) {
            TopBlock(stringResource(R.string.tab_settings))
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                items(hubs, key = { "hub:" + it.keys.first() }) { h ->
                    HubRow(h) {
                        shown = h.keys
                        // Ce qui demande un regard est deja ouvert, et les comptes aussi ; le reste attend qu'on le touche.
                        unfolded = h.keys.filter { it == SECTION_ACCOUNTS || byKey[it]?.alert == true }
                    }
                }
            }
        } else {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                SquareButton(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.back), { shown = emptyList() })
                Text(
                    if (page.size == 1) page[0].title else hubs.firstOrNull { it.keys.toSet() == shown.toSet() }?.title ?: stringResource(R.string.tab_settings),
                    style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.padding(start = 12.dp).semantics { heading() },
                )
            }
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                page.forEach { e ->
                    val open = page.size == 1 || e.key in unfolded
                    if (page.size > 1) item("h:" + e.key) { SectionHeader(e.title, e.badge, open, { unfolded = if (open) unfolded - e.key else unfolded + e.key }) }
                    if (open) item("b:" + e.key) { e.body() }
                }
            }
        }
    }

    if (gogWarning) {
        BrutDialog(
            onDismissRequest = { gogWarning = false },
            title = { Text(stringResource(R.string.gog_warning_title)) },
            text = { Text(stringResource(R.string.gog_warning_text)) },
            confirmButton = {
                TextButton(onClick = { gogWarning = false; onSettings { it.copy(claimGog = true) } }) { Text(stringResource(R.string.steam_warning_ok)) }
            },
            dismissButton = { TextButton(onClick = { gogWarning = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (steamWarning) {
        BrutDialog(
            onDismissRequest = { steamWarning = false },
            title = { Text(stringResource(R.string.steam_warning_title)) },
            text = { Text(stringResource(R.string.steam_warning_text)) },
            confirmButton = {
                TextButton(onClick = { steamWarning = false; onSettings { it.copy(claimSteam = true) } }) { Text(stringResource(R.string.steam_warning_ok)) }
            },
            dismissButton = { TextButton(onClick = { steamWarning = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (backgroundInfo) {
        BrutDialog(
            onDismissRequest = { backgroundInfo = false },
            title = { Text(stringResource(R.string.background_title)) },
            text = { Text(stringResource(R.string.background_text)) },
            confirmButton = {
                TextButton(onClick = { backgroundInfo = false; onSettings { it.copy(claimInBackground = true) } }) { Text(stringResource(R.string.background_ok)) }
            },
            dismissButton = { TextButton(onClick = { backgroundInfo = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (lastChanceInfo) {
        BrutDialog(
            onDismissRequest = { lastChanceInfo = false },
            title = { Text(stringResource(R.string.last_chance_title)) },
            text = { Text(stringResource(R.string.last_chance_text)) },
            confirmButton = {
                TextButton(onClick = { lastChanceInfo = false; onSettings { it.copy(lastChance = true) } }) { Text(stringResource(R.string.last_chance_ok)) }
            },
            dismissButton = { TextButton(onClick = { lastChanceInfo = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (clearConfirm) {
        BrutDialog(
            onDismissRequest = { clearConfirm = false },
            title = { Text(stringResource(R.string.clear_sessions)) },
            text = { Text(stringResource(R.string.clear_sessions_text)) },
            confirmButton = { TextButton(onClick = { clearConfirm = false; onClearSessions() }) { Text(stringResource(R.string.clear)) } },
            dismissButton = { TextButton(onClick = { clearConfirm = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** Ce que dit l'essai de la cle. */
private fun itadNoteOf(t: ItadTest): Int = when (t) {
    ItadTest.OK -> R.string.itad_ok
    ItadTest.REFUSED -> R.string.itad_refused
    ItadTest.BUSY -> R.string.itad_busy
    ItadTest.NET -> R.string.itad_net
    ItadTest.UNEXPECTED -> R.string.itad_unexpected
}

/**
 * La cle IsThereAnyDeal (1.48.0), facultative et personnelle. Avec elle, les prix des souhaits sont ceux d'IsThereAnyDeal, dans
 * la devise du pays -- les memes que dans l'extension ; sans elle, ceux de CheapShark. Chiffree par le Keystore, envoyee a
 * IsThereAnyDeal et a personne d'autre, jamais dans l'etat, l'export ni une sauvegarde (data/ItadKey.kt) ; jamais reaffichee.
 */
@Composable
private fun ItadGroup(state: AppState) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var hasKey by remember { mutableStateOf(ItadKey.present(context)) }
    var input by remember { mutableStateOf("") }
    var note by remember { mutableStateOf<Int?>(null) }
    var working by remember { mutableStateOf(false) }

    Text(stringResource(R.string.itad_hint), style = MaterialTheme.typography.bodySmall, color = Color.Black)
    if (hasKey) {
        Text(
            "> " + stringResource(if (state.itadRefusedAt != null) R.string.itad_state_refused else R.string.itad_state_on),
            style = MaterialTheme.typography.bodySmall, color = Color.Black,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BrutButton(stringResource(R.string.itad_test), {
                if (!working) scope.launch {
                    working = true
                    val k = ItadKey.load(context)
                    note = if (k == null) R.string.itad_bad else itadNoteOf(Wish.testItad(Graph.http, k))
                    working = false
                }
            }, primary = false)
            BrutButton(stringResource(R.string.itad_clear), {
                ItadKey.clear(context); hasKey = false; note = null
                // Sans cle, la source visee redevient CheapShark : les fiches se relisent au prochain passage.
                scope.launch { Graph.store.update { it.copy(itadRefusedAt = null) } }
            }, primary = false)
        }
    } else {
        BrutField(input, { input = it.filter { c -> !c.isWhitespace() } }, stringResource(R.string.itad_placeholder), onDone = null, secret = true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BrutButton(stringResource(R.string.itad_save), {
                if (ItadKey.save(context, input)) {
                    hasKey = true; input = ""
                    scope.launch {
                        Graph.store.update { it.copy(itadRefusedAt = null) }
                        val k = ItadKey.load(context)
                        note = if (k == null) R.string.itad_saved else itadNoteOf(Wish.testItad(Graph.http, k))
                        runCatching { Watcher.refreshWishes(System.currentTimeMillis(), force = true) }
                    }
                } else {
                    note = R.string.itad_bad
                }
            })
            BrutButton(stringResource(R.string.itad_create), {
                runCatching {
                    context.startActivity(
                        android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://isthereanydeal.com/apps/my/"))
                            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
                    )
                }
            }, primary = false)
        }
    }
    note?.let { Text("> " + stringResource(it), style = MaterialTheme.typography.bodySmall, color = Color.Black) }
}

/**
 * La mise a jour de l'appli (1.20.0) : chercher, telecharger, installer, sans
 * repasser par le navigateur. Voir data/AppUpdate.kt pour ce qui la protege.
 */
@Composable
private fun UpdateGroup(settings: Settings, onSettings: ((Settings) -> Settings) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val status by AppUpdate.status.collectAsStateWithLifecycle()
    var tokenInput by remember { mutableStateOf("") }
    var hasToken by remember { mutableStateOf(UpdateToken.present(context)) }
    var tokenNote by remember { mutableStateOf<Int?>(null) }
    var allowDialog by remember { mutableStateOf(false) }

    fun search() { scope.launch { UpdateRunner.search(context) } }
    fun install(release: AppUpdate.Release) {
        UpdateRunner.installInBackground(context, release) { allowDialog = true }
    }
    // On regarde une fois en ouvrant la section : la reponse est la, sans geste de plus.
    LaunchedEffect(Unit) { if (AppUpdate.status.value is AppUpdate.Status.Idle) search() }

    Text(stringResource(R.string.update_section).uppercase(), style = MaterialTheme.typography.labelLarge, color = Color.Black, modifier = Modifier.padding(top = 10.dp))
    Text(
        when (val st = status) {
            is AppUpdate.Status.Idle -> ""
            is AppUpdate.Status.Checking -> stringResource(R.string.update_checking)
            is AppUpdate.Status.UpToDate -> stringResource(R.string.update_latest)
            is AppUpdate.Status.Available -> stringResource(R.string.update_available, st.release.version)
            is AppUpdate.Status.Downloading -> stringResource(R.string.update_downloading, st.percent)
            is AppUpdate.Status.Installing -> stringResource(R.string.update_installing)
            is AppUpdate.Status.Failed -> when (st.reason) {
                AppUpdate.Reason.PRIVATE -> stringResource(R.string.update_fail_private)
                AppUpdate.Reason.RATE_LIMIT -> stringResource(R.string.update_fail_rate)
                AppUpdate.Reason.NETWORK -> stringResource(R.string.update_fail_network)
                AppUpdate.Reason.NO_RELEASE -> stringResource(R.string.update_fail_none)
                AppUpdate.Reason.BAD_FILE -> stringResource(R.string.update_fail_file, st.detail.orEmpty())
                AppUpdate.Reason.WRONG_APP -> stringResource(R.string.update_fail_wrong)
                AppUpdate.Reason.INSTALL -> stringResource(R.string.update_fail_install, st.detail.orEmpty())
            }
        },
        style = MaterialTheme.typography.bodySmall, color = Color.Black,
    )
    Box(Modifier.padding(top = 6.dp)) {
        when (val st = status) {
            is AppUpdate.Status.Available -> @OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class) androidx.compose.foundation.layout.FlowRow(
                horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                BrutButton(stringResource(R.string.update_install, st.release.version), { install(st.release) })
                ReleaseNews(st.release) { install(st.release) }
            }
            is AppUpdate.Status.Checking, is AppUpdate.Status.Downloading, is AppUpdate.Status.Installing -> {}
            else -> BrutButton(stringResource(R.string.update_check), { search() }, primary = false)
        }
    }
    Toggle(stringResource(R.string.set_auto_update), null, settings.autoUpdate) { v -> onSettings { it.copy(autoUpdate = v) } }
    // Seulement ce qui demande un geste (1.73.0) : le reste, Android le montre le moment venu.
    if (settings.autoUpdate && Install.silence(context) == Install.Silence.NEEDS_PERMISSION) {
        Text(stringResource(R.string.update_silence_permission), style = MaterialTheme.typography.bodySmall, color = Color.Black)
    }
    Toggle(stringResource(R.string.set_notify_update), null, settings.notifyUpdate) { v -> onSettings { it.copy(notifyUpdate = v) } }

    // Le depot est public : le jeton ne se montre qu'a qui en a pose un, ou quand GitHub repond que rien n'est visible.
    val hidden = (status as? AppUpdate.Status.Failed)?.reason == AppUpdate.Reason.PRIVATE
    if (hasToken || hidden) Fold(stringResource(R.string.update_token_title)) {
        Text(stringResource(R.string.update_token_hint), style = MaterialTheme.typography.bodySmall, color = Color.Black)
        if (hasToken) {
            Text("> " + stringResource(R.string.update_token_saved), style = MaterialTheme.typography.bodySmall, color = Color.Black)
            BrutButton(stringResource(R.string.update_token_clear), {
                UpdateToken.clear(context); hasToken = false; tokenNote = null
            }, primary = false)
        } else {
            BrutField(tokenInput, { tokenInput = it.filter { c -> !c.isWhitespace() } }, "github_pat_…", onDone = null)
            BrutButton(stringResource(R.string.update_token_save), {
                if (UpdateToken.save(context, tokenInput)) {
                    hasToken = true; tokenInput = ""; tokenNote = null
                    search()
                } else {
                    tokenNote = R.string.update_token_bad
                }
            })
            tokenNote?.let { Text("> " + stringResource(it), style = MaterialTheme.typography.bodySmall, color = Color.Black) }
        }
    }

    if (allowDialog) {
        BrutDialog(
            onDismissRequest = { allowDialog = false },
            title = { Text(stringResource(R.string.update_allow_title)) },
            text = { Text(stringResource(R.string.update_allow_text)) },
            confirmButton = {
                TextButton(onClick = { allowDialog = false; runCatching { context.startActivity(Install.allowIntent(context)) } }) {
                    Text(stringResource(R.string.update_allow_ok))
                }
            },
            dismissButton = { TextButton(onClick = { allowDialog = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/**
 * Le relais avec le PC : associer (scanner le QR code du popup de
 * l'extension, ou coller son code), voir quand le PC a parle, dissocier.
 */
@Composable
private fun RelayGroup(
    state: AppState,
    now: Long,
    onScan: () -> Unit,
    onCode: (String) -> Unit,
    onSync: () -> Unit,
    onUnpair: () -> Unit,
    onShare: (Boolean) -> Unit,
) {
    var pasting by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf(false) }
    val r = state.relay
    Group {
        if (r == null) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 8.dp)) {
                BrutButton(stringResource(R.string.relay_scan), onScan)
                BrutButton(stringResource(R.string.relay_paste), { pasting = !pasting }, primary = false)
            }
            if (pasting) {
                BrutField(code, { code = it }, "FGC1-…", onDone = { onCode(code.trim()); code = ""; pasting = false })
                BrutButton(stringResource(R.string.relay_pair), { onCode(code.trim()); code = ""; pasting = false })
            }
        } else {
            Tag(
                (if (r.peerAt != null) stringResource(R.string.relay_heard, Fmt.ago(LocalContext.current, r.peerAt, now)) else stringResource(R.string.relay_not_heard)).uppercase(),
                if (r.peerAt != null) LocalBrut.current.accent else Color.White, Color.Black,
                bordered = r.peerAt == null, maxLines = 3,
            )
            r.lastError?.let { Text("> " + stringResource(R.string.relay_error, it), style = MaterialTheme.typography.bodySmall, color = Color.Black) }
            Toggle(stringResource(R.string.relay_share), stringResource(R.string.relay_share_hint), r.share, onShare)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 6.dp)) {
                BrutButton(stringResource(R.string.relay_sync), onSync, primary = false)
                BrutButton(stringResource(if (confirm) R.string.relay_unpair_confirm else R.string.relay_unpair), {
                    if (confirm) { confirm = false; onUnpair() } else confirm = true
                }, primary = false)
            }
        }
    }
}

const val SECTION_HEALTH = "health"
const val SECTION_ACCOUNTS = "accounts"
const val SECTION_CLAIMING = "claiming"
const val SECTION_WATCH = "watch"
const val SECTION_NOTIFY = "notify"
const val SECTION_DISPLAY = "display"
const val SECTION_RELAY = "relay"
const val SECTION_FAMILY = "family"
const val SECTION_DATA = "data"
const val SECTION_ABOUT = "about"

/** Une rubrique du menu des reglages : son nom, son icone, une ligne de resume, et sa page. */
private class Entry(
    val key: String,
    val title: String,
    val icon: ImageVector,
    val summary: String,
    val badge: Int? = null,
    val alert: Boolean = false,
    val body: @Composable () -> Unit,
)

/** Une porte du menu : un nom, une ligne, et les rubriques qu'elle ouvre sur la meme page. */
private class Hub(val keys: List<String>, val title: String, val icon: ImageVector, val summary: String, val alert: Boolean)

/** Une ligne du menu : une icone, le nom, ce qui est regle en une ligne, et ce qui demande un regard. */
@Composable
private fun HubRow(e: Hub, onOpen: () -> Unit) {
    val b = LocalBrut.current
    Row(
        Modifier.fillMaxWidth().padding(end = 5.dp, bottom = 5.dp).brut(Color.White, shadow = b.shadow, offset = 5.dp)
            .clickableNoRipple(role = Role.Button, onClick = onOpen).padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).brut(if (e.alert) b.accent else Color.White, border = 2.dp), contentAlignment = Alignment.Center) {
            Icon(e.icon, null, tint = Color.Black, modifier = Modifier.size(22.dp))
        }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            Text(e.title, style = MaterialTheme.typography.titleSmall, color = Color.Black, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(e.summary, style = MaterialTheme.typography.bodySmall, color = MutedInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (e.alert) Tag("!", Color.Black, Color.White)
        Text("›", style = MaterialTheme.typography.titleLarge, color = Color.Black, modifier = Modifier.padding(start = 8.dp))
    }
}

@Composable
internal fun Group(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val b = LocalBrut.current
    Column(
        modifier.fillMaxWidth().padding(end = 6.dp, bottom = 6.dp).brut(Color.White, shadow = b.shadow, offset = 6.dp).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) { content() }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AccountRow(store: String, state: AppState, now: Long, onLogin: (String) -> Unit) {
    val b = LocalBrut.current
    val a = state.accounts[store]
    val (text, ok) = when (a?.status) {
        Accounts.OK -> (a.name?.let { stringResource(R.string.account_ok_named, it) } ?: stringResource(R.string.account_ok)) to true
        Accounts.PRESENT -> (a.name?.let { stringResource(R.string.account_ok_named, it) } ?: stringResource(R.string.account_present)) to true
        Accounts.LOGGED_OUT -> stringResource(R.string.account_logged_out) to false
        else -> stringResource(R.string.account_unknown) to null
    }
    // Le bouton passe sous le nom quand la place manque (petit ecran, grande police).
    FlowRow(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.widthIn(min = 150.dp).weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                (if (store == Stores.AMAZON) stringResource(R.string.set_amazon) else Stores.label(store)).uppercase(),
                style = MaterialTheme.typography.titleSmall, color = Color.Black,
            )
            Tag(
                text.uppercase(),
                when (ok) { true -> b.accent; false -> Color.Black; null -> Color.White },
                if (ok == false) Color.White else Color.Black,
                bordered = ok == null,
                maxLines = 3,
            )
        }
        BrutButton(stringResource(if (ok == true) R.string.open_store else R.string.login), { onLogin(store) }, primary = ok != true)
    }
    Box(Modifier.fillMaxWidth().height(2.dp).background(Color.Black))
}

@Composable
internal fun Toggle(title: String, hint: String?, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black)
            if (hint != null) Text(hint, style = MaterialTheme.typography.bodySmall, color = Color(0xFF4A4A4A))
        }
        BrutToggle(checked, onChange)
    }
}

@Composable
internal fun <T> Choice(title: String, options: List<Pair<T, String>>, selected: T, stacked: Boolean = false, onPick: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val picker: @Composable () -> Unit = {
        Box {
            BrutButton((options.firstOrNull { it.first == selected }?.second ?: "—") + " ▾", { open = true }, primary = false)
            DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                options.forEach { (v, label) ->
                    DropdownMenuItem(text = { Text(label) }, onClick = { open = false; onPick(v) })
                }
            }
        }
    }
    val heading: @Composable (Modifier) -> Unit = { m -> Text(title.uppercase(), style = MaterialTheme.typography.titleSmall, color = Color.Black, modifier = m) }
    // Des choix longs a cote du titre ne lui laissent qu'une lettre par ligne sur un ecran etroit : le bouton passe dessous.
    if (stacked) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
            heading(Modifier)
            picker()
        }
    } else {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
            heading(Modifier.weight(1f))
            picker()
        }
    }
}

/** Les trois choix de charge, sur les deux reglages de l'etat : `chargingOnly` garde son sens, rien n'est converti. */
enum class Charge {
    ONLY, PREFERRED, ANY;

    fun applyTo(s: Settings): Settings = s.copy(chargingOnly = this == ONLY, chargingPreferred = this == PREFERRED)

    companion object {
        fun of(s: Settings): Charge = when {
            s.chargingOnly -> ONLY
            s.chargingPreferred -> PREFERRED
            else -> ANY
        }
    }
}
