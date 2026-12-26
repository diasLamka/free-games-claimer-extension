package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.data.Diagnostic
import io.github.diaslamka.freegames.data.PassLog
import io.github.diaslamka.freegames.data.Verdicts
import io.github.diaslamka.freegames.model.AccountState
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Attempt
import io.github.diaslamka.freegames.model.ImportedWish
import io.github.diaslamka.freegames.model.LibraryEntry
import io.github.diaslamka.freegames.model.Member
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.PassRecord
import io.github.diaslamka.freegames.model.RelayState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.SourceStatus
import io.github.diaslamka.freegames.model.Stores
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import io.github.diaslamka.freegames.data.StateStore
import io.github.diaslamka.freegames.data.Restrictions

/**
 * Le diagnostic partageable (1.27.0) : ce qu'il faut pour comprendre une veille qui ne tourne pas, SANS rien de personnel.
 * Il part par le menu « Partager » d'Android : ni cookies, ni identifiants, ni noms de proches, ni titres de la bibliotheque.
 */
class DiagnosticTest {
    private val hour = 3_600_000L
    private val now = 1_790_000_000_000L
    private val env = Diagnostic.Env(
        appVersion = "1.27.0", versionCode = 32, engineVersion = "2.107.0", androidRelease = "14", sdk = 34, device = "OnePlus CPH2173",
        notificationsAllowed = false, ignoringBatteryOptimizations = false, updateSilence = "FIRST_TIME",
    )

    private fun offer(title: String, store: String = Stores.EPIC, id: String = "x") =
        Offer(key = Offer.keyFor(store, id, title), source = "x", store = store, storeId = id, title = title, url = "https://example.test/$id", end = now + hour)

    /** Un etat chargé de secrets, que le diagnostic ne doit pas laisser passer. */
    private val secretive: AppState = run {
        val hades = offer("Hades")
        AppState(
            offers = mapOf(hades.key to hades),
            accounts = mapOf(Stores.GOG to AccountState(Accounts.OK, now - hour, name = "UtilisateurSecret", via = Accounts.PAGE)),
            engine = mapOf("FGC_cookie" to JsonPrimitive("SESSION=jeton-confidentiel")),
            wishlist = listOf("Mon Souhait Prive"),
            importedWishes = listOf(ImportedWish("Souhait Importe Prive", Stores.GOG, "g1")),
            library = mapOf("epic:a" to LibraryEntry(Stores.EPIC, "a", "Livre Prive de la Bibliotheque")),
            family = listOf(Member(id = "m1", name = "Mamie Jeanne")),
            relay = RelayState(dev = "c0ffee01", pairedAt = now - 5 * hour, lastError = "https://serveur-secret.example/topic"),
            lastCheck = now - 2 * hour,
            settings = Settings(checkHours = 3, claimInBackground = true),
            sources = mapOf("epic" to SourceStatus(now - hour, true, 5), "gog" to SourceStatus(now - hour, false, 0, "HTTP 502")),
            attempts = mapOf(hades.key to Attempt(count = 2, lastAt = now - hour, verdict = Verdicts.FAILURE, details = "le moteur ne s'est pas annonce")),
            watchLog = listOf(
                PassRecord(at = now - 2 * hour, ms = 4_200, reason = "fond", outcome = PassLog.OK, offers = 14, fresh = 1, screenOff = true, claimed = 0),
                PassRecord(at = now - 5 * hour, ms = 900, reason = "fond", outcome = PassLog.FAILED, errors = listOf("reseau coupe")),
            ),
        )
    }

    private val text = Diagnostic.build(secretive, env, now)

    @Test
    fun whatAndroidDidToTheAppIsSaid() {
        val s = Restrictions.Snapshot(
            bucket = 40, backgroundRestricted = true,
            exits = listOf(
                Restrictions.Exit(now - 2 * hour, Restrictions.REASON_FREEZER, 300),
                Restrictions.Exit(now - 3 * hour, Restrictions.REASON_USER_REQUESTED, 400),
                Restrictions.Exit(now - 9 * 24 * hour, Restrictions.REASON_LOW_MEMORY, 300),
            ),
        )
        val t = Diagnostic.build(secretive, env.copy(restrictions = s), now)
        for (needle in listOf("standby bucket: rare (40)", "background restricted: yes", "freezer", "user-requested")) {
            assertTrue("$needle dans : $t", t.contains(needle))
        }
        // Un arret vieux de neuf jours n'est plus dans la semaine : il ne figure pas.
        assertFalse(t, t.contains("low-memory"))
        // Sans lecture du systeme (avant Android 9), rien d'invente.
        assertFalse(text.contains("standby bucket"))
    }

    @Test
    fun theWorkOfTheLastDayIsSaid() {
        // Deux passages dans le jour : 4,2 s + 0,9 s.
        assertTrue(text, text.contains("work last 24 h: 2 passes, 5 s"))
    }

    @Test
    fun theSharingOfWishesAndMarksIsSaidAsOnOrOffAndNothingMore() {
        assertTrue(text, text.contains("sharing off"))
        val on = Diagnostic.build(secretive.copy(relay = secretive.relay!!.copy(share = true)), env, now)
        assertTrue(on, on.contains("sharing on"))
        // Ni titre, ni marque, ni heure du registre : un etat et rien d'autre.
        assertFalse(on, on.contains("Mon Souhait Prive"))
    }

    @Test
    fun aStateThatWasRestoredOrResetIsSaid() {
        val restored = Diagnostic.build(secretive, env.copy(stateOrigin = StateStore.Origin.COPY), now)
        assertTrue(restored, restored.contains("state file: unreadable, restored from the previous copy"))
        val reset = Diagnostic.build(secretive, env.copy(stateOrigin = StateStore.Origin.RESET), now)
        assertTrue(reset, reset.contains("state file: unreadable, started empty"))
        // Un fichier en bon etat, ou une premiere ouverture : rien a dire.
        assertFalse(text.contains("state file"))
        assertFalse(Diagnostic.build(secretive, env.copy(stateOrigin = StateStore.Origin.NEW), now).contains("state file"))
    }

    @Test
    fun itSaysWhatIsNeededToUnderstandAWatchThatDoesNotRun() {
        for (needle in listOf(
            "1.27.0", "32", "2.107.0", "Android 14", "API 34", "OnePlus CPH2173",
            "notifications: off", "battery optimisation: restricted",
            // La veille : le dernier passage, et chaque passage du journal.
            "fond ok", "14 offers", "4200 ms", "screen off", "fond failed", "reseau coupe",
            // Les magasins et les sources, sans identifiant.
            "gog: ${Accounts.OK}", "via ${Accounts.PAGE}", "HTTP 502",
            // Les echecs de recuperation.
            "Hades", Verdicts.FAILURE, "le moteur ne s'est pas annonce",
            "claim in background: yes",
        )) assertTrue("manque « $needle » dans :\n$text", text.contains(needle, ignoreCase = true))
    }

    @Test
    fun whatTheAppCostsIsSaidInNumbersOnly() {
        val perf = Diagnostic.Perf(
            store = StateStore.Stats(loadBytes = 312_000, loadMs = 18, saves = 3, lastBytes = 313_000, lastMs = 12, slowestMs = 15, deferred = 9),
            appInitMs = 64, firstFrameMs = 410, processAgeMs = 1_280,
        )
        val t = Diagnostic.build(secretive, env.copy(perf = perf), now)
        for (needle in listOf(
            "== performance", "state read: 304.7 KB in 18 ms at start",
            "state writes since start: 3 (last 305.7 KB in 12 ms, slowest 15 ms)", "updates held for a later write: 9",
            "app init: 64 ms", "first screen: 410 ms after the activity started, process 1280 ms old then",
        )) assertTrue("manque « $needle » dans :\n$t", t.contains(needle))
        // Des nombres, pas de contenu : rien de personnel n'y entre.
        for (secret in listOf("UtilisateurSecret", "Mon Souhait Prive", "Livre Prive", "Mamie Jeanne", "c0ffee01", "serveur-secret")) assertFalse(t.contains(secret))
        // Sans mesure (l'appel d'un test), la section ne figure pas ; le lecteur du diagnostic ne la cherche pas en vain.
        assertFalse(text.contains("== performance"))
    }

    @Test
    fun aFreshProcessSaysWhatItHasNotDoneYet() {
        val t = Diagnostic.build(secretive, env.copy(perf = Diagnostic.Perf(StateStore.Stats(loadBytes = 2_048, loadMs = 3))), now)
        assertTrue(t, t.contains("state read: 2.0 KB in 3 ms at start"))
        assertTrue(t, t.contains("state writes since start: none"))
        // Pas d'ecran dessine dans ce processus (la veille seule) : pas de ligne inventee.
        assertFalse(t, t.contains("first screen"))
        assertFalse(t, t.contains("app init"))
    }

    @Test
    fun itCarriesNothingPersonal() {
        for (secret in listOf(
            "UtilisateurSecret", "jeton-confidentiel", "SESSION=", "Mon Souhait Prive", "Souhait Importe Prive",
            "Livre Prive", "Mamie Jeanne", "c0ffee01", "serveur-secret",
        )) assertFalse("« $secret » ne doit pas partir :\n$text", text.contains(secret))
    }

    @Test
    fun theGeneratedTimeIsUtcSoTheTextDoesNotDependOnTheCaller() {
        assertTrue(text.contains("generated: 2026-"))
        assertTrue(text.lines().first { it.startsWith("generated:") }.endsWith("Z"))
    }

    @Test
    fun aSilentWatchIsSaidAsSuch() {
        val silent = Diagnostic.build(secretive.copy(lastCheck = now - 9 * hour), env, now)
        assertTrue(silent, silent.contains("silent: yes"))
        assertTrue(Diagnostic.build(secretive.copy(lastCheck = now - hour), env, now).contains("silent: no"))
    }

    @Test
    fun itSaysWhatHoldsTheBackgroundWatchBackAndHowOftenItReallyRan() {
        val withDays = secretive.copy(
            settings = secretive.settings.copy(wifiOnly = true, chargingOnly = true, checkHours = 6),
            passDays = io.github.diaslamka.freegames.model.PassDays(
                since = PassLog.dayKey(now - 2 * 24 * hour), fond = mapOf(PassLog.dayKey(now) to 2, PassLog.dayKey(now - 2 * 24 * hour) to 1),
            ),
        )
        val work = Diagnostic.WorkStatus(
            state = "ENQUEUED", nextAt = now + 3 * hour, attempts = 0, stopReason = 6, network = "UNMETERED", charging = true, batteryNotLow = false,
        )
        val t = Diagnostic.build(withDays, env.copy(work = work), now)
        assertTrue(t, t.contains("background constraints: wifi only yes, charging only yes"))
        assertTrue(t, t.contains("background passes per day (about 4 expected, counted since ${PassLog.dayKey(now - 2 * 24 * hour)}, today first):"))
        // Aujourd'hui 2, hier 0 (le compte avait commence : un vrai zero), avant-hier 1.
        val day = { d: Long -> PassLog.dayKey(now - d * 24 * hour).substring(5) }
        assertTrue(t, t.contains("${day(0)} 2, ${day(1)} 0, ${day(2)} 1"))
        assertTrue(t, t.contains("scheduler: ENQUEUED, next run "))
        assertTrue(t, t.contains("(in 3 h)"))
        assertTrue(t, t.contains("scheduler constraints: network UNMETERED, charging yes, battery not low no"))
        assertTrue(t, t.contains("scheduler last stop: constraint: charging"))
    }

    @Test
    fun aPassThatIsOverdueSaysSoInsteadOfInZeroMinutes() {
        // Le diagnostic d'un telephone, le 2026-12-18 : le passage prevu la veille a 03 h 27 attendait toujours (Wi-Fi + charge), et
        // l'ancienne ligne disait « in 0 min ».
        val work = Diagnostic.WorkStatus(
            state = "ENQUEUED", nextAt = now - 29 * hour, attempts = 0, stopReason = Diagnostic.STOP_NOT_STOPPED, network = "UNMETERED", charging = true, batteryNotLow = true,
        )
        val t = Diagnostic.build(secretive, env.copy(work = work), now)
        assertTrue(t, t.contains("overdue by 29 h, waiting for its constraints"))
        assertTrue(t, !t.contains("(in 0 min)"))
    }

    @Test
    fun coversAreCountedNeverNamed() {
        // Le diagnostic du 2026-12-18 ne disait rien des jaquettes : on ne savait pas si la recherche avait tourne. Des comptes, aucun titre.
        val t = Diagnostic.build(secretive, env, now)
        assertTrue(t, Regex("covers: \\d+ games without image, \\d+ to search, \\d+ searched \\(search v\\d+\\)").containsMatchIn(t))
        assertFalse(t, t.contains("Livre Prive"))
    }

    @Test
    fun rulesAreCountedOnlyWhenOneIsSetAndNeverNamed() {
        assertFalse(Diagnostic.build(secretive, env, now).contains("rules:"))
        val avec = secretive.copy(settings = secretive.settings.copy(minScore = 75, skipAdult = true, skipAi = true, skipTags = listOf(493, 1667)))
        val t = Diagnostic.build(avec, env, now)
        assertTrue(t, Regex("rules: min 75%, adult skipped, AI skipped, 2 tag\\(s\\) avoided, \\d+ facts read, \\d+ offer\\(s\\) skipped now").containsMatchIn(t))
        assertFalse(t, t.contains("Livre Prive"))
        val sans = Diagnostic.build(secretive.copy(settings = secretive.settings.copy(skipAi = false, minScore = 75)), env, now)
        assertTrue(sans, sans.contains("adult kept, AI kept,"))
    }

    @Test
    fun withoutACountOrAScheduleItSaysSoInsteadOfInventingAnything() {
        val t = Diagnostic.build(secretive, env, now)
        assertTrue(t, t.contains("background constraints: wifi only no, charging only no"))
        assertTrue(t, t.contains("background passes per day: not counted yet"))
        assertTrue(t, t.contains("scheduler: no work found"))
    }

    @Test
    fun theStepsTheLastStopAndWhatHoldsTheWorkAreSaid() {
        val s = AppState(watchLog = listOf(PassRecord(at = now, ms = 9, reason = "fond", outcome = PassLog.CANCELLED, steps = mapOf("sources" to 4L, "claim" to 5L))))
        val text = Diagnostic.build(
            s,
            env.copy(
                powerSave = true,
                restrictions = Restrictions.Snapshot(exits = listOf(Restrictions.Exit(now - hour, 10, 100, "stop\ncom.example.secret due to remove task " + "x".repeat(200)))),
                work = Diagnostic.WorkStatus("ENQUEUED", pendingReason = 5),
            ),
            now,
        )
        assertTrue(text.contains("steps sources=4 claim=5"))
        assertTrue(text.contains("battery saver: on"))
        assertTrue(text.contains("scheduler waiting for: constraint: charging"))
        val stop = text.lines().first { it.startsWith("last process stop:") }
        assertTrue(stop, stop.contains("user-requested - stop [app] due to remove task"))
        assertTrue(stop.length < 130)
        assertFalse(text.contains("com.example.secret"))
    }

    @Test
    fun everyStopReasonHasAReadableName() {
        for (code in listOf(Diagnostic.STOP_NOT_STOPPED, -512) + (1..15)) {
            assertFalse("code $code", Diagnostic.stopReasonName(code).startsWith("code "))
        }
        assertTrue(Diagnostic.stopReasonName(11) == "background restriction")
        assertTrue(Diagnostic.stopReasonName(12) == "app standby")
        assertTrue(Diagnostic.stopReasonName(99) == "code 99")
    }
}
