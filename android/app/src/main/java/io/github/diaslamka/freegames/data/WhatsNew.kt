package io.github.diaslamka.freegames.data

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import io.github.diaslamka.freegames.BuildConfig
import io.github.diaslamka.freegames.notify.Notifier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * « Mise a jour 1.59.0 installee » (1.59.0) : une version posee par la veille remplacait l'appli sans un mot. On le dit
 * une fois, en notification et sur l'accueil, avec ce qui change.
 */
object WhatsNew {
    /** La version que decrit `R.string.whats_new_text` : pour une autre, on annonce la mise a jour sans nouveautes perimees. */
    const val VERSION = "1.70.0"

    private const val KEY_VERSION = "version"
    private const val KEY_UNREAD = "nouveautes"

    private val mutable = MutableStateFlow<String?>(null)

    /** La version installee dont on n'a pas encore ferme l'annonce, ou null. */
    val unread: StateFlow<String?> = mutable.asStateFlow()

    /** Vrai une seule fois par mise a jour, dans le processus qui la constate. */
    @Volatile private var fresh = false

    private fun prefs(context: Context) = context.getSharedPreferences(AppUpdate.PREFS, Context.MODE_PRIVATE)

    /** L'appli demarre : cette version est-elle nouvelle ici ? Une premiere installation n'est pas une mise a jour. */
    fun start(context: Context, current: String = BuildConfig.VERSION_NAME, updated: Boolean = replaced(context)) {
        val p = prefs(context)
        val before = p.getString(KEY_VERSION, null)
        if (before != current) {
            fresh = before != null || updated
            p.edit().putString(KEY_VERSION, current).apply { if (fresh) putString(KEY_UNREAD, current) else remove(KEY_UNREAD) }.apply()
        }
        mutable.value = p.getString(KEY_UNREAD, null)?.takeIf { it == current }
    }

    /** Android retient les deux dates : elles different des la premiere mise a jour (l'appli d'avant 1.59.0 ne notait rien). */
    private fun replaced(context: Context): Boolean = runCatching {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(context.packageName, 0).let { it.lastUpdateTime > it.firstInstallTime }
    }.getOrDefault(false)

    fun read(context: Context) {
        prefs(context).edit().remove(KEY_UNREAD).apply()
        mutable.value = null
    }

    /** La version a annoncer en notification, une fois. */
    internal fun takeFresh(): String? = mutable.value?.takeIf { fresh }.also { fresh = false }
}

/** Android vient de remplacer l'appli par sa nouvelle version ; `App` a deja note laquelle (voir [WhatsNew.start]). */
class UpdatedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        // « Disponible » et « prete » parlent de la version qu'on vient de quitter.
        Notifier.updateDoneWith(context)
        val version = WhatsNew.takeFresh() ?: return
        Graph.init(context)
        if (Graph.store.value.settings.notifyUpdate) Notifier.updated(context, version)
    }
}
