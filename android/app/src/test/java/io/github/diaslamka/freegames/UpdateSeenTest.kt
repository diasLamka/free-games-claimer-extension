package io.github.diaslamka.freegames

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.diaslamka.freegames.data.AppUpdate
import io.github.diaslamka.freegames.data.AppUpdate.Status
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.Install
import io.github.diaslamka.freegames.data.UpdateReceiver
import io.github.diaslamka.freegames.data.UpdateRunner
import io.github.diaslamka.freegames.data.UpdatedReceiver
import io.github.diaslamka.freegames.data.WhatsNew
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.notify.Notifier
import io.github.diaslamka.freegames.ui.UpdateBanner
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File

/** Une mise a jour se voit (1.59.0) : disponible, prete, installee -- en notification et dans l'appli. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class)
class UpdateSeenTest {
    @get:Rule
    val compose = createComposeRule()

    private val context: Context get() = ApplicationProvider.getApplicationContext()
    private val manager get() = context.getSystemService(NotificationManager::class.java)
    private val prefs get() = context.getSharedPreferences("maj", Context.MODE_PRIVATE)
    private val release = AppUpdate.Release("9.9.0", "app-v9.9.0", 7, "free-games-claimer-android-9.9.0.apk", 100, null, "")
    private val listing = """[{"tag_name":"app-v9.9.0","draft":false,"prerelease":false,"body":"","assets":[{"id":7,"name":"free-games-claimer-android-9.9.0.apk","size":100,"state":"uploaded"}]}]"""
    private val h = 3_600_000L
    private val now = 1_790_000_000_000L

    private inner class Net(val code: Int = 200, val download: Int = 500) : AppUpdate.Net {
        var searches = 0
        override suspend fun releases(token: String?): AppUpdate.Listing { searches++; return AppUpdate.Listing(code, listing) }
        override suspend fun download(assetId: Long, token: String?, dest: File, onProgress: (Long, Long) -> Unit) = download
    }

    private fun settings(s: Settings) = runBlocking { Graph.store.update { AppState(settings = s) } }

    @Before
    fun setUp() {
        shadowOf(context as android.app.Application).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        shadowOf(context.packageManager).setCanRequestPackageInstalls(true)
        prefs.edit().clear().commit()
        Graph.init(context)
        Notifier.createChannels(context)
        AppUpdate.publish(Status.Idle)
        AppUpdate.last = null
        AppUpdate.loadLater(context)
        WhatsNew.start(context, "1.0.0", updated = false)
        Install.visible = false
    }

    @After
    fun reset() {
        UpdateRunner.net = { throw IllegalStateException("le reseau n'est pas remplace") }
        AppUpdate.publish(Status.Idle)
        WhatsNew.read(context)
        manager.cancelAll()
    }

    private fun shown(id: Int): Notification? = shadowOf(manager).getNotification(id)
    private fun title(n: Notification?) = n?.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()

    @Test
    fun aBackgroundInstallThatFailsIsNoLongerSilent() = runBlocking {
        settings(Settings(autoUpdate = true, notifyUpdate = true))
        UpdateRunner.net = { Net(download = 500) }
        UpdateRunner.background(context, now, "1.0.0")
        assertNotNull("avant la 1.59.0, rien ne le disait", shown(Notifier.ID_UPDATE))
        assertEquals("et le bandeau garde son bouton", Status.Available(release), AppUpdate.status.value.let { if (it is Status.Available) Status.Available(it.release.copy(size = 100)) else it })
    }

    @Test
    fun withoutNetworkTheWatchLooksAgainAnHourLaterNotHalfADayLater() = runBlocking {
        settings(Settings(autoUpdate = false, notifyUpdate = true))
        val down = Net(code = 500)
        assertNull(AppUpdate.latest(context, down, null, "1.0.0", now))
        assertNull(AppUpdate.latest(context, down, null, "1.0.0", now + h / 2))
        assertEquals(1, down.searches)
        assertNotNull(AppUpdate.latest(context, Net(), null, "1.0.0", now + h + 1))
    }

    @Test
    fun theReadyNotificationSurvivesTheEndOfTheDownload() {
        Notifier.updateConfirm(context, Intent("test"))
        Notifier.updateProgressClear(context)
        assertEquals(context.getString(R.string.notif_update_confirm_title), title(shown(Notifier.ID_UPDATE_CONFIRM)))
    }

    @Test
    fun whenAndroidWantsATapTheAppKeepsAButtonToo() {
        AppUpdate.last = release
        AppUpdate.publish(Status.Installing)
        UpdateReceiver().onReceive(
            context,
            Intent(Install.ACTION).putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_PENDING_USER_ACTION).putExtra(Intent.EXTRA_INTENT, Intent("test")),
        )
        assertNotNull(shown(Notifier.ID_UPDATE_CONFIRM))
        assertEquals(Status.Available(release), AppUpdate.status.value)
    }

    @Test
    fun anInstalledUpdateIsAnnouncedOnceAndCleansTheOldNotices() {
        settings(Settings(notifyUpdate = true))
        Notifier.updateAvailable(context, "1.1.0")
        WhatsNew.start(context, "1.1.0", updated = false)
        UpdatedReceiver().onReceive(context, Intent(Intent.ACTION_MY_PACKAGE_REPLACED))
        assertNull(shown(Notifier.ID_UPDATE))
        assertEquals(context.getString(R.string.notif_update_done, "1.1.0"), title(shown(Notifier.ID_UPDATED)))
        assertEquals("1.1.0", WhatsNew.unread.value)
        manager.cancelAll()
        WhatsNew.start(context, "1.1.0", updated = false)
        UpdatedReceiver().onReceive(context, Intent(Intent.ACTION_MY_PACKAGE_REPLACED))
        assertNull("la meme version reinstallee ne se reannonce pas", shown(Notifier.ID_UPDATED))
    }

    @Test
    fun aFirstInstallIsNotAnUpdateButComingFromAnOldVersionIs() {
        prefs.edit().clear().commit()
        WhatsNew.start(context, "1.59.0", updated = false)
        assertNull(WhatsNew.unread.value)
        prefs.edit().clear().commit()
        WhatsNew.start(context, "1.59.0", updated = true)
        assertEquals("la 1.58.0 ne notait rien : Android, lui, sait", "1.59.0", WhatsNew.unread.value)
    }

    @Test
    fun androidIsAskedToTellUsWhenTheAppIsReplaced() {
        val i = Intent(Intent.ACTION_MY_PACKAGE_REPLACED).setPackage(context.packageName)
        @Suppress("DEPRECATION")
        assertTrue(context.packageManager.queryBroadcastReceivers(i, 0).any { it.activityInfo.name == UpdatedReceiver::class.java.name })
    }

    @Test
    fun anAppLeftOpenForDaysLooksAgain() = runBlocking {
        assertTrue(AppUpdate.stale(System.currentTimeMillis()))
        AppUpdate.check(Net(), null, "9.9.0")
        val t = System.currentTimeMillis()
        assertFalse(AppUpdate.stale(t))
        assertTrue(AppUpdate.stale(t + 7 * h))
        AppUpdate.publish(Status.Downloading(release, 10))
        assertFalse("jamais pendant un telechargement", AppUpdate.stale(t + 7 * h))
    }

    @Test
    fun losingTheNetworkDoesNotHideAKnownUpdate() = runBlocking {
        AppUpdate.publish(Status.Available(release))
        AppUpdate.check(Net(code = 500), null, "1.0.0")
        assertEquals(Status.Available(release), AppUpdate.status.value)
    }

    @Test
    fun aSearchThatEndsLateDoesNotEraseADownload() = runBlocking {
        AppUpdate.publish(Status.Available(release))
        val late = object : AppUpdate.Net {
            override suspend fun releases(token: String?): AppUpdate.Listing {
                AppUpdate.publish(Status.Downloading(release, 40))
                return AppUpdate.Listing(200, listing)
            }
            override suspend fun download(assetId: Long, token: String?, dest: File, onProgress: (Long, Long) -> Unit) = 500
        }
        AppUpdate.check(late, null, "1.0.0")
        assertEquals(Status.Downloading(release, 40), AppUpdate.status.value)
    }

    @Test
    fun aPassCutDuringTheDownloadLeavesTheButton() = runBlocking {
        settings(Settings(autoUpdate = true, notifyUpdate = true))
        UpdateRunner.net = {
            object : AppUpdate.Net {
                override suspend fun releases(token: String?) = AppUpdate.Listing(200, listing)
                override suspend fun download(assetId: Long, token: String?, dest: File, onProgress: (Long, Long) -> Unit): Int {
                    onProgress(40, 100)
                    throw kotlinx.coroutines.CancellationException("le passage est coupe")
                }
            }
        }
        runCatching { UpdateRunner.background(context, now, "1.0.0") }
        assertTrue(AppUpdate.status.value is Status.Available)
    }

    private fun banner() = compose.setContent { FreeGamesTheme(dark = false) { UpdateBanner() } }

    @Test
    fun laterFoldsThatVersionOnly() {
        AppUpdate.publish(Status.Available(release))
        banner()
        compose.onNodeWithText(context.getString(R.string.help_later), ignoreCase = true).performClick()
        compose.onNodeWithText(context.getString(R.string.update_banner, "9.9.0"), ignoreCase = true).assertDoesNotExist()
        AppUpdate.publish(Status.Available(release.copy(version = "9.9.1")))
        compose.onNodeWithText(context.getString(R.string.update_banner, "9.9.1"), ignoreCase = true).assertExists()
    }

    @Test
    fun theInstalledVersionOpensItsNewsThenLeaves() {
        WhatsNew.start(context, WhatsNew.VERSION, updated = true)
        banner()
        compose.onNodeWithText(context.getString(R.string.notif_update_done, WhatsNew.VERSION), ignoreCase = true).assertExists()
        compose.onNodeWithText(context.getString(R.string.whats_new), ignoreCase = true).performClick()
        compose.onNodeWithText(context.getString(R.string.whats_new_text)).assertExists()
        WhatsNew.read(context)
        compose.waitForIdle()
        compose.onNodeWithText(context.getString(R.string.notif_update_done, WhatsNew.VERSION), ignoreCase = true).assertDoesNotExist()
    }

    /** Oublie deux fois (1.73.1, 1.74.0) : la mise a jour s'installait sans rien annoncer. */
    @Test
    fun theNewsDescribeTheVersionWeShip() = assertEquals(BuildConfig.VERSION_NAME, WhatsNew.VERSION)

    private val notes = "Bonjour\r\n\r\n<!-- whats-new:{\"en\":\"• New \\u003eA\",\"fr\":\"• Neuf\",\"es\":\"• Es\",\"es-419\":\"• Latam\",\"zh\":\"• Hans\",\"zh-Hant\":\"• Hant\"} -->\r\n"

    @Test
    fun thePublishedNewsFollowTheLanguage() {
        fun news(vararg tags: String) = WhatsNew.published(notes, tags.map(java.util.Locale::forLanguageTag))
        assertEquals("• Neuf", news("fr-CA"))
        assertEquals("• Es", news("es-ES"))
        assertEquals("• Latam", news("es-MX"))
        assertEquals("• Hant", news("zh-TW"))
        assertEquals("• Hans", news("zh-Hans-CN"))
        assertEquals("la deuxieme langue du telephone passe avant l'anglais", "• Neuf", news("ja-JP", "fr-FR"))
        assertEquals("• New >A", news("ja-JP"))
        assertNull(WhatsNew.published("Aucune nouveaute", listOf(java.util.Locale.FRENCH)))
        assertNull(WhatsNew.published("<!-- whats-new:{pas du json} -->", listOf(java.util.Locale.FRENCH)))
    }

    @Test
    fun theNewsAreReadableBeforeInstalling() {
        AppUpdate.publish(Status.Available(release.copy(notes = notes)))
        banner()
        compose.onNodeWithText(context.getString(R.string.whats_new), ignoreCase = true).performClick()
        compose.onNodeWithText("• New >A").assertExists()
        compose.onNodeWithText(context.getString(R.string.close), ignoreCase = true).performClick()
        compose.onNodeWithText("• New >A").assertDoesNotExist()
    }

    @Test
    fun aVersionWithoutNewsHasNoButton() {
        AppUpdate.publish(Status.Available(release.copy(notes = "")))
        banner()
        compose.onNodeWithText(context.getString(R.string.whats_new), ignoreCase = true).assertDoesNotExist()
    }
}
