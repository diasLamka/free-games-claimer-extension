package io.github.diaslamka.freegames

import android.app.Application
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import io.github.diaslamka.freegames.data.Graph
import io.github.diaslamka.freegames.data.Startup
import io.github.diaslamka.freegames.notify.Notifier
import io.github.diaslamka.freegames.notify.Watchdog
import io.github.diaslamka.freegames.work.Scheduler

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        val t0 = Startup.begin()
        Graph.init(this)
        // Les jaquettes passent par le client reseau de l'appli (1.49.2) : ses delais (15 s de connexion, 25 s de lecture)
        // plutot que les 10 s de celui de Coil, trop courts sur une connexion lente.
        SingletonImageLoader.setSafe { ctx -> ImageLoader.Builder(ctx).components { add(OkHttpNetworkFetcherFactory(callFactory = { Graph.http.client })) }.build() }
        Notifier.createChannels(this)
        io.github.diaslamka.freegames.data.WhatsNew.start(this)
        io.github.diaslamka.freegames.data.AppUpdate.loadLater(this)
        Scheduler.periodic(this, Graph.store.value.settings.checkHours)
        // La sentinelle est reposee a chaque demarrage du processus -- celui d'apres un redemarrage du telephone compris, que
        // WorkManager provoque deja : l'alarme, elle, n'y survit pas.
        Watchdog.arm(this, Graph.store.value, System.currentTimeMillis())
        Scheduler.catchUp(this, Graph.store.value, keep = true)
        // La sauvegarde automatique, si elle est activee : le travail periodique survit, on le repose au cas ou.
        if (Graph.store.value.settings.backupFolder != null) Scheduler.backup(this, true)
        Startup.appInitDone(t0)
    }
}
