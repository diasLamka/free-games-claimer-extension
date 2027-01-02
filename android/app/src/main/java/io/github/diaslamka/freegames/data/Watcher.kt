package io.github.diaslamka.freegames.data

import android.content.Context
import io.github.diaslamka.freegames.claim.SessionProbe
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Offer
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.SourceStatus
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.model.Upcoming
import io.github.diaslamka.freegames.notify.Digest
import io.github.diaslamka.freegames.notify.Notifier
import io.github.diaslamka.freegames.sources.Countries
import io.github.diaslamka.freegames.sources.EpicMobileSource
import io.github.diaslamka.freegames.sources.FabSource
import io.github.diaslamka.freegames.sources.EpicSource
import io.github.diaslamka.freegames.sources.GamerPowerSource
import io.github.diaslamka.freegames.sources.GogSource
import io.github.diaslamka.freegames.sources.Localize
import io.github.diaslamka.freegames.sources.SourceResult
import io.github.diaslamka.freegames.sources.SteamSource
import io.github.diaslamka.freegames.work.Scheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.time.ZoneId

/**
 * Un passage de la veille : lire les sources, fusionner, annoncer ce qui est
 * nouveau, rappeler ce qui se termine ; puis, a part, le confort. Rejouable a volonte :
 * ce qui a ete annonce est note, jamais annonce deux fois.
 */
object Watcher {
    private val running = Mutex()
    private const val DAY_MS = 24 * 3_600_000L

    data class Summary(val offers: Int, val fresh: Int, val errors: List<String>)

    /** Les offres d'agregateur deja vues par la source du magasin lui-meme sont des doublons. */
    fun merge(previous: Map<String, Offer>, results: List<SourceResult>, now: Long): Map<String, Offer> {
        val out = LinkedHashMap<String, Offer>()
        val okSources = results.filter { it.ok }.map { it.name }.toSet()
        // Une source en panne ne vide rien : on garde ce qu'elle avait dit, tant que ce n'est pas fini.
        // Luna n'a pas de date de fin : une liste qu'on ne relit plus (magasin coupe, session perdue) s'oublie au bout d'une semaine.
        previous.values.filter { it.source !in okSources && !it.isExpired(now) && !(it.source == LunaList.NAME && now - it.lastSeen > 7 * DAY_MS) }.forEach { out[it.key] = it }
        for (r in results.filter { it.ok }) for (o in r.offers) {
            val before = previous[o.key]
            out[o.key] = o.copy(firstSeen = before?.firstSeen ?: now, lastSeen = now)
        }
        val nativeOffers = out.values.filter { it.source != GamerPowerSource.NAME }
        val native = nativeOffers.map { "${it.store}:${it.normalisedTitle}" }.toSet()
        return out.filterValues { o ->
            !o.isExpired(now) && !(o.source == GamerPowerSource.NAME && ("${o.store}:${o.normalisedTitle}" in native || sameEpicWindow(o, nativeOffers)))
        }
    }

    /**
     * Les devoilements de jeux mystere a suivre (1.49.1) : le debut des trois prochaines offres annoncees dont le titre est celui
     * d'un jeu mystere (« Mystery Game 3 - Holiday Sale 2026 »). Les autres annonces gardent la seule verification de l'ouverture :
     * leur jeu est dans le flux d'Epic des l'ouverture.
     */
    fun mysteryReveals(upcoming: List<Upcoming>, now: Long): List<Long> =
        upcoming.filter { it.start > now && Scheduler.isMystery(it.title) }.map { it.start }.distinct().sorted().take(3)

    /** Epic donne ses titres dans la langue du pays, l'agregateur en anglais : le meme jeu n'a pas le meme titre (1.41.0). */
    private const val SAME_END_MS = 36 * 3_600_000L

    /**
     * Une offre Epic de l'agregateur qui finit en meme temps qu'une offre de la source Epic est CETTE offre : l'API
     * d'Epic liste toutes les promotions en cours, et l'agregateur arrondit la fin a 23:59 (heure de New York), soit une
     * douzaine d'heures d'ecart au plus. Sans date de fin des deux cotes, rien ne le prouve : on garde. Epic seul --
     * ailleurs, un autre jeu peut tres bien finir le meme jour.
     */
    private fun sameEpicWindow(o: Offer, natives: List<Offer>): Boolean {
        val end = o.end ?: return false
        if (o.store != Stores.EPIC) return false
        return natives.any { n -> n.store == Stores.EPIC && n.end != null && kotlin.math.abs(n.end - end) <= SAME_END_MS }
    }

    /** Aucune source interrogee n'a repondu : ce passage ne sait rien, et le dire vaut mieux que « rien de neuf ». */
    class SourcesDown(errors: List<String>) : Exception(errors.joinToString(" | "))

    /** Les sources coupees rendent une liste vide « reussie » : elles ne comptent ni d'un cote ni de l'autre. */
    fun allSourcesDown(results: List<SourceResult>, st: Settings): Boolean {
        val off = setOfNotNull(EpicMobileSource.NAME.takeUnless { st.showMobile }, FabSource.NAME.takeUnless { st.showFab })
        val asked = results.filterNot { it.name in off }
        return asked.isNotEmpty() && asked.none { it.ok }
    }

    private suspend fun discover(st: Settings, now: Long): List<SourceResult> = coroutineScope {
        val http = Graph.http
        listOf(
            async { RollCall.ask(EpicSource.NAME) { EpicSource.discover(http, now, st.country) } },
            async { RollCall.ask(GogSource.NAME) { GogSource.discover(http, now) } },
            async { RollCall.ask(SteamSource.NAME) { SteamSource.discover(http, now, st.country) } },
            async { RollCall.ask(GamerPowerSource.NAME) { GamerPowerSource.discover(http, now) } },
            async { if (st.showMobile) RollCall.ask(EpicMobileSource.NAME) { EpicMobileSource.discover(http, now, st.country) } else SourceResult(EpicMobileSource.NAME) },
            // Fab (1.29.0) : une page d'un demi-megaoctet, lue seulement si on suit ce magasin.
            async { if (st.showFab) RollCall.ask(FabSource.NAME) { FabSource.discover(http, now) } else SourceResult(FabSource.NAME) },
        ).map { it.await() }
    }

    /**
     * L'essentiel d'un passage, dans l'ordre : relais, sources, sessions, fusion, annonce, puis ce dont la recuperation a besoin.
     * Le confort (notes, prix, jaquettes...) vient apres la recuperation : voir [comfort].
     */
    suspend fun check(
        context: Context,
        reason: String,
        sources: suspend (Settings, Long) -> List<SourceResult> = ::discover,
    ): Summary = withContext(Dispatchers.IO) {
        Graph.init(context)
        // Ecran eteint pendant le passage : le cas qu'on n'avait jamais vu sur un telephone, note pour le journal.
        val screenOff = runCatching { context.getSystemService(android.os.PowerManager::class.java)?.isInteractive == false }.getOrDefault(false)
        running.withLock {
            RollCall.open(RollCall.names(Graph.store.value.settings))
            try {
                // Chaque passage laisse une trace dans le journal de la veille (page Sante) et dans `adb logcat -s FGC`.
                PassLog.track(Graph.store, reason, screenOff, onRecord = { android.util.Log.i("FGC", PassLog.line(it)) }) { checkLocked(context, reason, it, sources) }
            } finally {
                RollCall.close()
            }
        }
    }

    private suspend fun checkLocked(
        context: Context,
        reason: String,
        steps: PassLog.Steps,
        sources: suspend (Settings, Long) -> List<SourceResult>,
    ): Summary {
        Graph.init(context)
        val store = Graph.store
        val now = System.currentTimeMillis()
        // Le relais avant tout : un jeu deja pris par le PC n'est ni annonce ni retente.
        runCatchingSuspend { RelayLink.sync(context, now) }
        val st = store.value.settings
        // La page Epic suit la langue du PAYS choisi (francais ou anglais : les deux seules que le moteur lit), pas celle du telephone.
        EpicSource.pageLang = Localize.epicPageLang(Countries.of(st.country).lang, forClaim = true)

        steps.enter(PassLog.STEP_SOURCES)
        val results = sources(st, now)
        if (allSourcesDown(results, st)) {
            // Ni `lastCheck` ni les offres ne bougent : le travail se relancera (recul de WorkManager).
            store.update { s -> s.copy(sources = s.sources + results.associate { it.name to SourceStatus(now, it.ok, it.offers.size, it.errors.firstOrNull()) }) }
            throw SourcesDown(results.flatMap { r -> r.errors.map { "${r.name} : $it" } })
        }

        steps.enter(PassLog.STEP_SESSIONS)
        // Les sessions : Steam dit aussi ce qu'il possede, GOG si on est connecte.
        val accounts = Accounts.STORES.associateWith { store ->
            val first = Accounts.check(store, st.country, now)
            // Un « non » des cookies ou de l'API n'est cru qu'apres la page (1.17.0) : voir claim/SessionProbe.kt.
            val prev = Graph.store.value.accounts[store]
            runCatchingSuspend { SessionProbe.confirm(context, store, st.country, first, prev, now) }
                // La page n'a pas pu etre lue : des cookies « presents » n'effacent pas une session declaree perdue.
                .getOrDefault(if (first.first.status == Accounts.PRESENT && prev?.status == Accounts.LOGGED_OUT) prev to null else first)
        }

        // Des lectures de session avalent leur echec : un passage arrete entre-temps ne doit rien ecrire de ce qu'elles n'ont pas lu.
        currentCoroutineContext().ensureActive()
        // Tout le reste du passage : l'annonce et l'enrichissement.
        steps.enter(PassLog.STEP_ENRICH)
        val firstRun = store.value.lastCheck == null
        var fresh: List<Offer> = emptyList()
        val after = store.update { before ->
            val offers = merge(before.offers, results, now)
            // Une offre qui revient apres des semaines repart de zero (voir Rules.forget).
            val s = if (before.lastCheck == null) before else Rules.forget(before, offers.keys - before.offers.keys, now)
            val epic = results.first { it.name == EpicSource.NAME }
            val upcoming = (if (epic.ok) epic.upcoming else s.upcoming).filter { it.start > now }
            val steamOwned = accounts[Stores.STEAM]?.second?.toList() ?: s.steamOwned
            val base = s.copy(
                offers = offers,
                upcoming = upcoming,
                steamOwned = steamOwned,
                accounts = s.accounts + accounts.mapValues { (k, v) ->
                    // Une recuperation a pu trouver la session perdue pendant que les sources se lisaient : son constat est le plus neuf.
                    val prev = s.accounts[k]
                    if (prev?.status == Accounts.LOGGED_OUT && prev.checkedAt > now) prev else Accounts.keepName(v.first, prev)
                },
                sources = s.sources + results.associate { it.name to SourceStatus(now, it.ok, it.offers.size, it.errors.firstOrNull()) },
                lastCheck = now,
                // « Attends, il sera offert » (1.7.0) : qui offre, et ce qui a deja ete offert.
                passes = Odds.recordPasses(s.passes, offers.values),
                givers = Odds.recordGivers(s.givers, offers.values, now),
            )
            fresh = offers.values.filter { o ->
                o.isOpen(now) && o.key !in s.announced && o.keepable != false &&
                    Rules.wanted(o, base)
            }
            base
        }

        // La notification d'abord (voir announceThenMark) : les notes et « Tes gouts » (1.14.0) ne l'habillent que s'ils arrivent a temps.
        val due = after.settings.notifyNew && fresh.isNotEmpty()
        var held: List<Offer> = emptyList()
        announceThenMark(
            enrich = {
                if (due) {
                    refreshRatings(now)
                    refreshTaste(now)
                }
            },
            post = { if (due) held = announce(context, fresh, after, now, firstRun) },
            mark = {
                store.update { s ->
                    s.copy(
                        digestHeld = s.digestHeld + held.associate { it.key to now },
                        announced = (s.announced + fresh.associate { it.key to now }).filterValues { now - it < 90 * DAY_MS },
                    )
                }
            },
        )
        // Les regles d'ecart servent a la recuperation qui suit : leurs fiches d'abord (l'appid vient de la note).
        if (Facts.active(after.settings)) {
            refreshRatings(now)
            refreshFacts(now)
        }

        remindEnding(context, now)
        // La derniere chance (1.5.0) : ce qui est deja dans la fenetre sonne, le reste est programme.
        io.github.diaslamka.freegames.notify.LastChance.ring(context, now)
        io.github.diaslamka.freegames.notify.LastChance.schedule(context, Graph.store.value, now)
        // « Plus tard » (1.12.0) : ce dont le rappel est venu, meme si l'alarme n'a pas survecu a un redemarrage.
        io.github.diaslamka.freegames.notify.Snooze.ring(context, now)
        // Le resume du jour (1.13.0) : envoye s'il est du, puis reprogramme pour la prochaine heure.
        Digest.ring(context, now)
        Digest.effectiveHour(Graph.store.value).takeIf { Digest.enabled(it) }?.let {
            Scheduler.digestAt(context, Digest.nextSlot(it, now, ZoneId.systemDefault()) + 60_000)
        }
        runCatchingSuspend { io.github.diaslamka.freegames.widget.TonightWidget.refresh(context) }
        runCatchingSuspend { io.github.diaslamka.freegames.widget.FreeNowWidget.refresh(context) }
        // Depuis la veille ("fond"), sans remplacer : c'est peut-etre le passage d'une ouverture, et il tourne sous ce nom.
        after.upcoming.firstOrNull()?.let { Scheduler.checkAt(context, it.start + 90_000, replace = reason == "ecran") }
        // Un jeu mystere (1.49.1) : l'agregateur n'a le jeu que quelques minutes apres son devoilement, bien apres la verification
        // de 90 secondes. Deux passages de plus, sous des noms a eux : voir Scheduler.afterOpening.
        mysteryReveals(after.upcoming, now).forEach { Scheduler.afterOpening(context, it) }
        runCatchingSuspend { RelayLink.alive(context, System.currentTimeMillis()) }
        runCatchingSuspend { RelayLink.share(context, System.currentTimeMillis()) }
        // La sentinelle (1.27.0) : la veille vient de tourner, son alarme est repoussee.
        io.github.diaslamka.freegames.notify.Watchdog.arm(context, Graph.store.value, System.currentTimeMillis())
        // « De preference en charge » : le rattrapage recompte 24 h depuis ce passage.
        Scheduler.catchUp(context, Graph.store.value)
        val errors = results.flatMap { r -> r.errors.map { "${r.name} : $it" } }
        return Summary(after.offers.size, fresh.size, errors)
    }

    /** Poste les notifications des jeux nouveaux ; rend ceux qui attendent le resume du jour. */
    private suspend fun announce(context: Context, fresh: List<Offer>, after: AppState, now: Long, firstRun: Boolean): List<Offer> {
        val ann = Graph.store.value
        // Resume du jour (1.13.0) : ce qui n'est ni souhaite ni une deuxieme chance attend l'heure du resume.
        val plan = Digest.split(fresh, ann, now, firstRun)
        // Ce qu'on attendait d'abord, puis la deuxieme chance (1.12.0), puis le reste.
        val ordered = plan.now.sortedByDescending { (if (Rules.wished(it, after)) 2 else 0) + (if (Rules.secondChance(it, after, now) != null) 1 else 0) }
        // Une deuxieme chance ne se noie pas dans « 5 jeux gratuits » : elle est annoncee a part, au premier lancement pres.
        val chances = if (firstRun) emptyList() else ordered.filter { Rules.secondChance(it, after, now) != null }.take(3)
        chances.forEach { Notifier.newGame(context, it, ann) }
        val reste = ordered - chances.toSet()
        if (reste.isNotEmpty()) {
            if (firstRun || reste.size > 3) Notifier.summary(context, reste, ann)
            else reste.forEach { Notifier.newGame(context, it, ann) }
        }
        return plan.held
    }

    /** Ce qui agremente l'appli sans rien decider : apres la recuperation, et une panne n'en arrete aucun autre. */
    suspend fun comfort(context: Context) = withContext(Dispatchers.IO) {
        Graph.init(context)
        val now = System.currentTimeMillis()
        runCatchingSuspend { refreshRatings(now) }
        runCatchingSuspend { refreshTaste(now) }
        runCatchingSuspend { refreshChecks(now) }
        runCatchingSuspend { refreshOdds(now) }
        runCatchingSuspend { refreshRates(now) }
        runCatchingSuspend { refreshWishes(now) }
        runCatchingSuspend { announcePrices(context) }
        runCatchingSuspend { refreshCovers(now) }
        runCatchingSuspend { refreshTonight(now) }
        runCatchingSuspend { io.github.diaslamka.freegames.widget.TonightWidget.refresh(context) }
        runCatchingSuspend { io.github.diaslamka.freegames.widget.FreeNowWidget.refresh(context) }
        Unit
    }

    /** Le dernier jour d'une offre qu'on n'a pas encore : un rappel, une seule fois. */
    private suspend fun remindEnding(context: Context, now: Long) {
        val s = Graph.store.value
        if (!s.settings.notifyEnding) return
        // Les codes a echanger dont la date limite approche : une fois par jeu et par date.
        val codes = Codes.ending(s, now).filter { Codes.reminderKey(it) !in s.reminded }
        codes.forEach { Notifier.codeEnding(context, it, Family.member(s, it.member)?.name) }
        if (codes.isNotEmpty()) Graph.store.update { st -> st.copy(reminded = st.reminded + codes.associate { Codes.reminderKey(it) to now }) }
        val due = s.offers.values.filter { o ->
            o.end != null && o.isOpen(now) && o.end - now in 1..DAY_MS && o.key !in s.reminded &&
                o.store != Stores.UNKNOWN && o.keepable != false &&
                Rules.wanted(o, s)
        }
        if (due.isEmpty()) return
        Graph.store.update { st -> st.copy(reminded = (st.reminded + due.associate { it.key to now }).filterValues { now - it < 30 * DAY_MS }) }
        due.forEach { Notifier.ending(context, it, s) }
    }

    /** Les fiches Steam des souhaits, huit au plus, une fois par heure au plus. */
    suspend fun refreshOdds(now: Long) {
        val s = Graph.store.value
        if (s.oddsAt != null && now - s.oddsAt < Odds.PASS_EVERY_MS) return
        if (Odds.targets(s).none { Odds.needsInfo(s, it, now) }) return
        val next = Odds.refresh(Graph.http, s, now, Countries.of(s.settings.country).code)
        Graph.store.updateLater { st -> st.copy(odds = next, oddsAt = now) }
    }

    /** Le taux du jour (1.43.0) : une lecture par jour au plus, dans la devise du pays choisi. */
    suspend fun refreshRates(now: Long) {
        val s = Graph.store.value
        val base = Countries.of(s.settings.country).currency
        if (!Rates.due(s.rates, base, now)) return
        val next = Rates.refresh(Graph.http, s, now, base) ?: return
        if (next != s.rates) Graph.store.updateLater { st -> st.copy(rates = next) }
    }

    /** Un souhait au plus bas : une notification par souhait, trois par passage (voir PriceAlert). */
    private suspend fun announcePrices(context: Context) {
        val s = Graph.store.value
        if (!s.settings.notifyPrice) return
        val (drops, told) = PriceAlert.drops(s.wishInfo, s.priceTold)
        if (told != s.priceTold) Graph.store.updateLater { it.copy(priceTold = told) }
        val names = Wish.targets(s).associate { Wish.key(it.first) to it.first }
        drops.forEach { (key, i) -> Notifier.priceLow(context, io.github.diaslamka.freegames.model.Titles.display(names[key] ?: i.name ?: key), i, s) }
    }

    /** Les souhaits en detail (1.42.0) : six au plus, toutes les demi-heures au plus ; les prix releves s'accumulent. */
    suspend fun refreshWishes(now: Long, force: Boolean = false) {
        val s = Graph.store.value
        if (!force && s.wishAt != null && now - s.wishAt < Wish.PASS_EVERY_MS) return
        // La cle IsThereAnyDeal de l'utilisateur (1.48.0), s'il en a mis une : lue ici, jamais gardee dans l'etat.
        val itad = runCatching { ItadKey.load(Graph.app) }.getOrNull()?.let { ItadPass(it) }
        if (Wish.targets(s).none { Wish.needs(s.wishInfo[Wish.key(it.first)], now, itad != null) }) return
        val next = Wish.refresh(Graph.http, s, now, Countries.of(s.settings.country).code, itad)
        // Fusionne : un souhait ajoute ou retire pendant la lecture n'est ni perdu ni ressuscite.
        Graph.store.updateLater { st ->
            val keep = Wish.targets(st).map { Wish.key(it.first) }.toSet()
            st.copy(
                wishInfo = (st.wishInfo + next).filterKeys { it in keep }, wishAt = now,
                // Une cle refusee se dit dans les reglages ; une cle qui a servi, ou plus de cle, efface la date.
                itadRefusedAt = when {
                    itad == null -> null
                    itad.refused -> now
                    itad.worked -> null
                    else -> st.itadRefusedAt
                },
            )
        }
    }

    /** Les jaquettes qui manquent encore (1.42.0) : huit recherches Steam au plus par passage. */
    suspend fun refreshCovers(now: Long) {
        val s = Graph.store.value
        if (Covers.missing(s, now).isEmpty()) return
        val next = Covers.refresh(Graph.http, s, now, Countries.of(s.settings.country).code)
        Graph.store.updateLater { st -> st.copy(covers = st.covers + next) }
    }

    /** « Ce soir je joue a... » (1.8.0) : les fiches Steam de la pile, cent au plus, une fois par heure au plus. */
    suspend fun refreshTonight(now: Long) {
        val s = Graph.store.value
        if (!Tonight.due(s, now) || Tonight.buildPile(s).isEmpty()) return
        val (apps, titles) = Tonight.refresh(Graph.http, s, now, Countries.of(s.settings.country).code)
        Graph.store.updateLater { st -> st.copy(tonightApps = apps, tonightTitles = titles, tonightAt = now) }
    }

    /** « Tes gouts » (1.14.0) : les etiquettes des jeux que tu aimes et des offres en cours, deux lots de cinquante au plus, toutes les six heures. */
    suspend fun refreshTaste(now: Long) {
        val s = Graph.store.value
        if (!Taste.due(s, now)) return
        val next = Taste.refresh(Graph.http, s, now, Countries.of(s.settings.country).code)
        // Le profil de l'extension a pu arriver pendant la lecture : on ne l'ecrase pas.
        Graph.store.updateLater { st -> st.copy(taste = next.copy(imported = st.taste.imported)) }
    }

    /** Huit notes au plus par passage : poli envers Steam. */
    suspend fun refreshRatings(now: Long) {
        val s = Graph.store.value
        if (!s.settings.steamRatings) return
        val todo = s.offers.values.filter { it.isOpen(now) && Ratings.eligible(it) && Ratings.needs(s.ratings[Ratings.key(it)], now) }
            .distinctBy { Ratings.key(it) }.take(Ratings.PER_RUN)
        if (todo.isEmpty()) return
        val found = Ratings.fetchAll(Graph.http, todo, s.ratings, s.settings.country, now)
        if (found.isEmpty()) return
        Graph.store.updateLater { st ->
            val all = st.ratings + found
            st.copy(ratings = if (all.size > 400) all.entries.sortedByDescending { it.value.at }.take(400).associate { it.toPair() } else all)
        }
    }

    /**
     * Les fiches Steam des regles d'ecart (1.50.0) : une requete, cinquante jeux au plus, et seulement quand une regle est
     * active -- sans regle, Steam n'entend rien de plus. L'appid d'un titre d'un autre magasin vient de la note
     * qu'on vient de lire (reglage « notes Steam »).
     */
    suspend fun refreshFacts(now: Long) {
        if (!Facts.active(Graph.store.value.settings)) return
        readFacts(now)
        refreshAi(now)
    }

    private suspend fun readFacts(now: Long) {
        val s = Graph.store.value
        val todo = Facts.wanted(s, now)
        if (todo.isEmpty()) return
        val found = try {
            Facts.fetch(Graph.http, todo, now, Countries.of(s.settings.country).code)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        } ?: return
        if (found.isEmpty()) return
        Graph.store.updateLater { st -> st.copy(facts = Facts.trimmed(Facts.stored(st.facts, found))) }
    }

    /**
     * La declaration d'IA generative (1.54.0), seulement quand la case est cochee : une page par jeu, dix au plus par passage,
     * sans cookie, trente jours de cache. Rien n'est lu sans la regle, et une page non lue n'ecarte personne.
     */
    suspend fun refreshAi(now: Long) {
        val s = Graph.store.value
        if (!s.settings.skipAi) return
        val todo = Facts.wantedAi(s, now)
        if (todo.isEmpty()) return
        val found = try {
            Facts.fetchAi(Graph.http, s.facts, todo, now)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            return
        }
        if (found.isEmpty()) return
        Graph.store.updateLater { st -> st.copy(facts = Facts.storedAi(st.facts, found)) }
    }

    /** Le temps de jeu typique des jeux de la pile (1.23.0), quatre au plus par passage. */
    suspend fun refreshMedians(now: Long) {
        val s = Graph.store.value
        if (!s.settings.tonight) return
        val todo = Evening.pending(s, now)
        if (todo.isEmpty()) return
        val found = try { Evening.refresh(Graph.http, todo, now) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { return }
        if (found.isEmpty()) return
        Graph.store.updateLater { st ->
            val all = st.medians + found
            st.copy(medians = if (all.size > 600) all.entries.sortedByDescending { it.value.at }.take(600).associate { it.toPair() } else all)
        }
    }

    /**
     * Les fiches de prix Steam des offres ouvertes (1.22.0), huit au plus : l'appid
     * vient de la note qu'on vient de lire. Le meme reglage que les notes.
     */
    suspend fun refreshChecks(now: Long) {
        val s = Graph.store.value
        if (!s.settings.steamRatings) return
        val appids = s.offers.values.filter { it.isOpen(now) }.mapNotNull { Bargain.appId(it, s.ratings) }
        if (appids.isEmpty()) return
        val found = try {
            Bargain.refresh(Graph.http, appids, s.checks, now)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            return
        }
        if (found.isEmpty()) return
        Graph.store.updateLater { st -> st.copy(checks = Bargain.trimmed(st.checks + found)) }
    }

    fun openOffers(s: AppState, now: Long): List<Offer> = s.offers.values.filter { it.isOpen(now) }
}
