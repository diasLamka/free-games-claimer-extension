package io.github.diaslamka.freegames

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.test.ext.junit.runners.AndroidJUnit4
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.imageDecoderEnabled
import coil3.request.allowHardware
import com.github.takahirom.roborazzi.captureRoboImage
import io.github.diaslamka.freegames.data.Http
import io.github.diaslamka.freegames.data.Ratings
import io.github.diaslamka.freegames.data.Taste
import io.github.diaslamka.freegames.data.Watcher
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Rating
import io.github.diaslamka.freegames.model.SourceStatus
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.TasteGame
import io.github.diaslamka.freegames.model.TasteState
import io.github.diaslamka.freegames.sources.arr
import io.github.diaslamka.freegames.sources.get
import io.github.diaslamka.freegames.sources.num
import io.github.diaslamka.freegames.sources.parseJson
import io.github.diaslamka.freegames.sources.str
import io.github.diaslamka.freegames.sources.text
import io.github.diaslamka.freegames.sources.EpicMobileSource
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.GamerPowerSource
import io.github.diaslamka.freegames.sources.GogSource
import io.github.diaslamka.freegames.sources.SteamSource
import io.github.diaslamka.freegames.ui.ClaimedScreen
import io.github.diaslamka.freegames.ui.GamesScreen
import io.github.diaslamka.freegames.ui.SECTION_ACCOUNTS
import io.github.diaslamka.freegames.ui.SECTION_CLAIMING
import io.github.diaslamka.freegames.ui.SECTION_WATCH
import io.github.diaslamka.freegames.ui.SECTION_RELAY
import io.github.diaslamka.freegames.ui.SECTION_FAMILY
import io.github.diaslamka.freegames.ui.SECTION_DATA
import io.github.diaslamka.freegames.ui.SECTION_ABOUT
import io.github.diaslamka.freegames.ui.SettingsScreen
import io.github.diaslamka.freegames.ui.WishlistScreen
import io.github.diaslamka.freegames.claim.ClaimSession
import io.github.diaslamka.freegames.ui.BrutTabs
import io.github.diaslamka.freegames.ui.ClaimPanelContent
import io.github.diaslamka.freegames.ui.Cover
import io.github.diaslamka.freegames.ui.FamilyActions
import io.github.diaslamka.freegames.ui.FamilyGroup
import io.github.diaslamka.freegames.ui.SectionHeader
import androidx.compose.foundation.layout.padding
import io.github.diaslamka.freegames.R
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.ui.theme.Accent
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import io.github.diaslamka.freegames.ui.theme.LocalBrut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import kotlinx.coroutines.runBlocking
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.util.Locale

/**
 * Les ecrans, rendus hors telephone, sur les VRAIES offres du moment -- pour
 * les regarder, pas pour les comparer. Sur demande seulement (reseau) :
 *
 *   ./gradlew testDebugUnitTest -Pscreens=true --tests '*ScreenshotTest*'
 *
 * Les images arrivent dans app/build/screenshots/.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "fr-rFR-w400dp-h880dp-night-xxhdpi", application = android.app.Application::class)
class ScreenshotTest {
    /** Toutes les sections des Reglages ouvertes : pour photographier ce qu'elles contiennent. */
    private val TOUT_OUVERT = listOf(SECTION_ACCOUNTS, SECTION_CLAIMING, SECTION_WATCH, SECTION_RELAY, SECTION_FAMILY, SECTION_DATA, SECTION_ABOUT, io.github.diaslamka.freegames.ui.SECTION_NOTIFY, io.github.diaslamka.freegames.ui.SECTION_DISPLAY)

    @get:Rule
    val compose = createComposeRule()

    private val dir = System.getProperty("screenshots") ?: "build/screenshots"
    private val now = System.currentTimeMillis()

    @OptIn(coil3.annotation.DelicateCoilApi::class)
    @Before
    fun only() {
        assumeTrue(System.getProperty("fgc.screens") == "true")
        Locale.setDefault(Locale.FRANCE)
        // Robolectric ne sait pas faire de bitmap materielle : Coil y renoncerait en silence.
        SingletonImageLoader.setUnsafe { ctx -> ImageLoader.Builder(ctx).allowHardware(false).imageDecoderEnabled(false).build() }
    }

    private val live: AppState by lazy {
        val http = Http({ "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" }, { null })
        runBlocking {
            val results = listOf(
                EpicSource.discover(http, now, "FR"), GogSource.discover(http, now), SteamSource.discover(http, now, "FR"),
                GamerPowerSource.discover(http, now), EpicMobileSource.discover(http, now, "FR"),
            )
            val offers = Watcher.merge(emptyMap(), results, now)
            val ratings = Ratings.fetchAll(http, offers.values.filter { Ratings.eligible(it) }.take(6), emptyMap(), "FR", now)
            val first = offers.values.firstOrNull { it.store == Stores.EPIC }
            AppState(
                offers = offers,
                upcoming = results[0].upcoming,
                library = listOfNotNull(
                    first?.takeIf { it.storeId != null }?.let { "epic:${it.storeId}" to LibraryEntry(Stores.EPIC, it.storeId!!, it.shownTitle, it.url, it.worth, it.image, now - 3_600_000) },
                    "epic:hades" to LibraryEntry(Stores.EPIC, "hades", "Hades", null, "24,99 €", null, now - 40L * 86_400_000),
                    "gog:x" to LibraryEntry(Stores.GOG, "x", "Tyrian 2000", null, "5,99 €", null, now - 75L * 86_400_000, via = "extension"),
                    "amazon:y" to LibraryEntry(Stores.AMAZON, "y", "Fallout 76", null, "39,99 €", null, now - 80L * 86_400_000, via = "extension"),
                ).toMap(),
                wishlist = listOf("Hollow Knight: Silksong", "Hades II"),
                ratings = ratings,
                sources = results.associate { it.name to SourceStatus(now - 600_000, it.ok, it.offers.size) },
                lastCheck = now - 600_000,
                accounts = mapOf(
                    Stores.EPIC to AccountState("present", now), Stores.GOG to AccountState("ok", now, "diasLamka"),
                    Stores.AMAZON to AccountState("logged_out", now),
                ),
            )
        }
    }

    /** Coil charge sur le reseau : on laisse le temps aux jaquettes d'arriver. */
    private fun settle(ms: Long = 6000) {
        val end = System.currentTimeMillis() + ms
        while (System.currentTimeMillis() < end) {
            Thread.sleep(150)
            ShadowLooper.idleMainLooper()
            compose.mainClock.advanceTimeBy(100)
        }
    }

    private fun shoot(name: String, accent: Accent = Accent.JAUNE, dark: Boolean = true, tabs: Int? = null, scrollTo: String? = null, touch: List<String> = emptyList(), content: @Composable () -> Unit) {
        compose.setContent {
            FreeGamesTheme(accent = accent, dark = dark) {
                Column(Modifier.fillMaxSize().background(LocalBrut.current.base)) {
                    Box(Modifier.weight(1f)) { content() }
                    if (tabs != null) BrutTabs(tabs) {}
                }
            }
        }
        settle()
        // Ce qui est plie s'ouvre comme au doigt, dans l'ordre.
        touch.forEach { compose.onAllNodes(androidx.compose.ui.test.hasText(it, ignoreCase = true)).onLast().performClick(); settle(800) }
        if (scrollTo != null) {
            compose.onNode(androidx.compose.ui.test.hasScrollAction())
                .performScrollToNode(androidx.compose.ui.test.hasText(scrollTo, substring = true, ignoreCase = true))
            settle(1500)
        }
        compose.onRoot().captureRoboImage("$dir/$name.png")
    }

    private val games: @Composable () -> Unit = {
        GamesScreen(live, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }

    @Test
    fun jeuxJauneNuit() = shoot("A-jeux-sombre", Accent.JAUNE, dark = true, tabs = 0, content = games)

    @Test
    fun jeuxJaunePapier() = shoot("B-jeux-clair", Accent.JAUNE, dark = false, tabs = 0, content = games)

    @Test
    fun reglagesJaunePapier() = shoot("B-reglages-clair", Accent.JAUNE, dark = false, tabs = 3) {
        SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }




    @Test
    @Config(qualifiers = "+h2600dp")
    fun jeuxLong() = shoot("A-jeux-long", Accent.JAUNE, dark = true, content = games)

    @Test
    fun claimed() = shoot("A-recuperes", Accent.JAUNE, dark = true, tabs = 1) { ClaimedScreen(live, onOpen = {}) }

    @Test
    fun wishlist() = shoot("A-souhaits", Accent.JAUNE, dark = true, tabs = 2) { WishlistScreen(live, now, onAdd = {}, onRemove = {}) }

    @Test
    @Config(qualifiers = "+h1500dp")
    fun settings() = shoot("A-reglages", Accent.JAUNE, dark = true, tabs = 3) {
        SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }

    /* 1.2.0 : la recuperation ecran eteint, le relais avec le PC, la confidentialite. */
    private val paired: AppState by lazy {
        live.copy(
            settings = live.settings.copy(claimInBackground = true),
            relay = io.github.diaslamka.freegames.model.RelayState(dev = "c0ffee01", pairedAt = now - 86_400_000, peerRole = "pc", peerAt = now - 1_800_000),
        )
    }

    @Test
    fun reglagesEcranEteint() = shoot("C-reglages-ecran-eteint", Accent.JAUNE, dark = true, tabs = 3, scrollTo = "Steam") {
        SettingsScreen(paired, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }

    /* 1.20.0 : la mise a jour depuis l'appli, une version plus recente trouvee. */
    @Test
    @Config(qualifiers = "+h2300dp")
    fun reglagesMiseAJour() {
        io.github.diaslamka.freegames.data.AppUpdate.publish(io.github.diaslamka.freegames.data.AppUpdate.Status.Available(
            io.github.diaslamka.freegames.data.AppUpdate.Release("1.21.0", "app-v1.21.0", 1, "free-games-claimer-android-1.21.0.apk", 2_300_000, null, ""),
        ))
        try {
            shoot("C-reglages-mise-a-jour", Accent.JAUNE, dark = true, tabs = 3) {
                SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = listOf(SECTION_ABOUT))
            }
        } finally {
            io.github.diaslamka.freegames.data.AppUpdate.publish(io.github.diaslamka.freegames.data.AppUpdate.Status.Idle)
        }
    }

    @Test
    fun reglagesRelais() = shoot("C-reglages-relais", Accent.JAUNE, dark = false, tabs = 3, scrollTo = "Dissocier") {
        SettingsScreen(paired, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }

    @Test
    fun reglagesRelaisLibre() = shoot("C-reglages-relais-libre", Accent.JAUNE, dark = true, tabs = 3, scrollTo = "Scanner") {
        SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }

    @Test
    @Config(qualifiers = "+h1400dp")
    fun reglagesConfidentialite() = shoot("C-reglages-confidentialite", Accent.JAUNE, dark = true, tabs = 3, touch = listOf("Confidentialité")) {
        SettingsScreen(paired, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = listOf(SECTION_ABOUT))
    }

    /* 1.73.0 : les pages pliees, telles qu'on les ouvre, puis une rubrique depliee. */
    private fun menu(name: String, vararg touch: String) = shoot(name, Accent.JAUNE, dark = true, tabs = 3, touch = touch.toList()) {
        SettingsScreen(paired, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {})
    }

    @Test
    fun pliAvance() = menu("F-1-avance", "Avancé")

    @Test
    fun pliVeille() = menu("F-2-veille", "Avancé", "// Veille")

    @Test
    fun pliMagasins() = menu("F-3-magasins", "Magasins")

    @Test
    @Config(qualifiers = "+h1400dp")
    fun pliRecuperation() = menu("F-4-recuperation", "Magasins", "// Récupération")

    @Test
    fun pliAffichage() = menu("F-5-affichage", "Affichage")

    @Test
    fun pliSauvegarde() = menu("F-6-sauvegarde", "Avancé", "// Sauvegarde et données de l'extension")

    @Test
    fun pliSante() = menu("F-7-sante", "Santé")

    @Test
    fun claimPanel() = shoot("A-recuperation", Accent.JAUNE, dark = true) {
        val first = live.offers.values.first { it.store == Stores.EPIC }
        Column {
            ClaimPanelContent(
                ClaimSession.Ui(
                    running = true, title = first.shownTitle, store = Stores.EPIC, index = 2, total = 3, step = ClaimSession.STEP_CLAIM, visible = true,
                    outcomes = listOf(ClaimSession.Outcome("x", "Hades", Stores.EPIC, "claimed", null)),
                ),
                onToggle = null, onStop = {}, onDismiss = {}, onUser = {},
            ) { m -> Cover(first.image, first.shownTitle, first.store, m) }
            ClaimPanelContent(
                ClaimSession.Ui(running = true, title = "Tyrian 2000", store = Stores.GOG, index = 3, total = 3, needsUser = true, visible = true),
                onToggle = null, onStop = {}, onDismiss = {}, onUser = {},
            ) { m -> Box(m.background(androidx.compose.ui.graphics.Color(0xFFEDEDED))) }
        }
    }


    /** Le logo (1.14.1) : l'icone adaptative sous trois masques, la version thematique et l'icone de la barre d'etat. */
    @Test
    fun logo() = shoot("C-logo", Accent.JAUNE, dark = true) {
        val fond = androidx.compose.ui.graphics.Color(0xFF3A3F47)
        @Composable
        fun icone(forme: androidx.compose.ui.graphics.Shape) {
            Box(Modifier.size(132.dp).clip(forme)) {
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.ic_launcher_background), null, Modifier.fillMaxSize())
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.ic_launcher_foreground), null, Modifier.fillMaxSize())
            }
        }
        Column(Modifier.background(fond).padding(20.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp)) {
            androidx.compose.foundation.layout.Row(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp)) {
                icone(androidx.compose.foundation.shape.CircleShape)
                icone(androidx.compose.foundation.shape.RoundedCornerShape(36.dp))
                icone(androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
            }
            androidx.compose.foundation.layout.Row(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                // Themee : une couleur, sur un disque pastel.
                Box(Modifier.size(132.dp).clip(androidx.compose.foundation.shape.CircleShape).background(androidx.compose.ui.graphics.Color(0xFFD7E3FF))) {
                    androidx.compose.foundation.Image(
                        androidx.compose.ui.res.painterResource(R.drawable.ic_launcher_monochrome), null, Modifier.fillMaxSize(),
                        colorFilter = androidx.compose.ui.graphics.ColorFilter.tint(androidx.compose.ui.graphics.Color(0xFF1B3A6B)),
                    )
                }
                // La barre d'etat : 24 dp, montree a 4 fois sa taille.
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.ic_stat_ticket), null, Modifier.size(96.dp))
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.ic_stat_ticket), null, Modifier.size(24.dp))
            }
        }
    }

    /** Tes gouts (1.14.0) : « Pour toi » sur la carte d'une offre qui ressemble a ce que tu aimes. */
    @Test
    fun pourToi() = shoot("C-pour-toi", Accent.JAUNE, dark = true, tabs = 0) {
        val dossier = System.getProperty("fixtures")
        val items = parseJson(java.io.File(dossier, "steam-getitems-taste.json").readText())["response"]["store_items"].arr!!
        val noms = parseJson(java.io.File(dossier, "steam-taglist-fr.json").readText())["response"]["tags"].arr!!
            .associate { it["tagid"].num!!.toInt().toString() to it["name"].str!! }
        val jeux = items.associate { it ->
            it["appid"].text!! to TasteGame(now, tags = Taste.compact(it["tags"].arr!!.map { t -> t["tagid"].num!!.toInt() to t["weight"].num!! }))
        }
        fun id(n: String) = items.first { it["name"].str!!.startsWith(n) }["appid"].text!!
        val profil = Taste.buildProfile(listOf("Hades", "Celeste", "Hollow Knight", "Slay the Spire").map { Taste.Signal(id(it), 1.0) }, jeux)
        val o = live.offers.values.first { Ratings.eligible(it) }.let { it.copy(end = now + 2 * 3_600_000L) }
        val s = live.copy(
            offers = live.offers + (o.key to o),
            ratings = live.ratings + (Ratings.key(o) to Rating(now, percent = 96, total = 900, score = 9, appid = id("Dead Cells"))),
            taste = TasteState(at = now, imported = profil, games = jeux, names = noms),
        )
        GamesScreen(s, now, refreshing = false, claiming = false, onRefresh = {}, onClaim = {}, onOpen = {}, onShare = {}, onAccounts = {})
    }

    /** Les Reglages tels qu'on les ouvre (1.17.0) : un sommaire, tout est plie. */
    @Test
    fun reglagesPlies() = shoot("C-reglages-plies", Accent.JAUNE, dark = true, tabs = 3) {
        SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {})
    }

    /** « A propos » : les versions et la confidentialite, au meme endroit. */
    @Test
    fun aPropos() = shoot("C-a-propos", Accent.JAUNE, dark = true, tabs = 3, scrollTo = "Confidentialité") {
        SettingsScreen(live, now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = listOf(SECTION_ABOUT))
    }

    /** Le resume du jour (1.13.0) : le reglage, l'heure choisie et ce qui passe quand meme tout de suite. */
    @Test
    fun resume() = shoot("C-reglages-resume", Accent.JAUNE, dark = true, tabs = 3, scrollTo = "un seul résumé") {
        SettingsScreen(live.copy(settings = live.settings.copy(digestHour = 20)), now, onLogin = {}, onSettings = {}, onImport = {}, onExport = {}, onClearSessions = {}, onCheckNow = {}, open = TOUT_OUVERT)
    }

    /** Toute la famille (1.9.0) : la section des Reglages, et le panneau au nom d'un membre. */
    @Test
    fun famille() = shoot("C-reglages-famille", Accent.JAUNE, dark = true, tabs = 3) {
        var s = io.github.diaslamka.freegames.data.Family.add(live, "Léa", now)
        s = io.github.diaslamka.freegames.data.Family.add(s, "Tom", now + 1)
        val lea = s.family[0].id
        s = io.github.diaslamka.freegames.data.Family.setAccount(s, lea, Stores.EPIC, io.github.diaslamka.freegames.model.AccountState(io.github.diaslamka.freegames.data.Accounts.PRESENT, now))
        s = io.github.diaslamka.freegames.data.Family.setAccount(s, lea, Stores.GOG, io.github.diaslamka.freegames.model.AccountState(io.github.diaslamka.freegames.data.Accounts.OK, now, "lea"))
        s = s.copy(family = s.family.map { if (it.id == lea) it.copy(library = mapOf("epic:x" to io.github.diaslamka.freegames.model.LibraryEntry(Stores.EPIC, "x", "Hades", ts = now))) else it })
        Column(Modifier.padding(16.dp).verticalScroll(androidx.compose.foundation.rememberScrollState())) {
            SectionHeader("Toute la famille", s.family.size)
            FamilyGroup(s, supported = true, actions = FamilyActions())
            ClaimPanelContent(
                ClaimSession.Ui(running = true, title = "Tunic", store = Stores.EPIC, index = 1, total = 2, step = ClaimSession.STEP_CLAIM, visible = true),
                onToggle = null, onStop = {}, onDismiss = {}, onUser = {}, who = "Léa",
            ) { m -> Box(m.background(androidx.compose.ui.graphics.Color(0xFFEDEDED))) }
        }
    }

    /** Un tampon par etat (1.11.0), comme l'extension : grands, petits, et dans le panneau. */
    @Test
    fun tampons() = shoot("C-tampons", Accent.JAUNE, dark = true) {
        Column(Modifier.padding(16.dp).verticalScroll(androidx.compose.foundation.rememberScrollState())) {
            SectionHeader("Tampons", 5)
            androidx.compose.foundation.layout.FlowRow(
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(18.dp),
                verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(18.dp),
                modifier = Modifier.padding(vertical = 18.dp),
            ) {
                for (k in io.github.diaslamka.freegames.ui.StampKind.values()) io.github.diaslamka.freegames.ui.KindStamp(k)
                for (k in io.github.diaslamka.freegames.ui.StampKind.values()) io.github.diaslamka.freegames.ui.KindStamp(k, small = true)
            }
            ClaimPanelContent(
                ClaimSession.Ui(
                    running = false, visible = true,
                    outcomes = listOf(
                        ClaimSession.Outcome("a", "High on Life", Stores.AMAZON, "claimed", null),
                        ClaimSession.Outcome("b", "RiMS Racing", Stores.AMAZON, "already_redeemed", null),
                        ClaimSession.Outcome("c", "Botany Manor", Stores.AMAZON, "needs_login", "session expiree"),
                        ClaimSession.Outcome("d", "DOOM Eternal", Stores.AMAZON, "failed", "le bouton n'est pas venu"),
                        ClaimSession.Outcome("e", "The Da Vinci Cryptex", Stores.AMAZON, "skipped", null),
                    ),
                ),
                onToggle = null, onStop = {}, onDismiss = {}, onUser = {},
            ) { m -> Box(m) }
        }
    }
}
