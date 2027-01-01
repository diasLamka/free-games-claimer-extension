package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.sources.JSON
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * Tout l'etat dans un fichier JSON, ecrit d'un bloc : on ecrit a cote, puis
 * on renomme. Une coupure au milieu d'une ecriture laisse l'ancien fichier
 * intact, jamais un fichier a moitie ecrit.
 *
 * Un seul ecrivain a la fois (le verrou) : la veille de fond et l'ecran
 * peuvent modifier l'etat en meme temps, chacun part de la derniere version.
 *
 * Deux sortes de mise a jour (1.49.0) :
 *   - [update] ecrit tout de suite : ce qui ne doit jamais se perdre (les offres, les reglages, ce qui a ete annonce
 *     ou recupere) ;
 *   - [updateLater] publie tout de suite pour l'ecran, mais laisse l'ecriture pour plus tard : ce qu'on relit sans
 *     peine (notes, prix, jaquettes, taux). Les mises a jour de ce genre d'un meme passage partent en UNE ecriture --
 *     a la fin du passage (la note du journal est une mise a jour ordinaire), a l'arret de l'ecran, par [flush], ou
 *     au bout de [laterMs] au plus.
 * Chaque ecriture reecrit tout l'etat : les compter (et les mesurer, voir [stats]) est ce qui donne ce choix.
 */
class StateStore(
    private val file: File,
    /** Le delai au bout duquel une mise a jour differee part toute seule, si rien d'autre ne l'a ecrite avant. */
    private val laterMs: Long = LATER_MS,
) {
    companion object {
        /** Assez long pour qu'un passage de veille tienne dans une ecriture, assez court pour qu'un oubli ne coute presque rien. */
        const val LATER_MS = 20_000L
    }

    /** D'ou vient l'etat au demarrage : le fichier, rien (premiere ouverture), une copie, ou plus rien de lisible. */
    enum class Origin { FILE, NEW, COPY, RESET }

    /** Ce que le fichier d'etat coute, mesure sur ce telephone (diagnostic) : jamais de contenu, que des nombres. */
    data class Stats(
        /** La lecture du fichier au demarrage : sa taille (octets) et sa duree (ms). 0 : pas de fichier (premiere ouverture). */
        val loadBytes: Long = 0,
        val loadMs: Long = 0,
        /** Les ecritures faites depuis le demarrage du processus : leur nombre, la derniere (octets, ms) et la plus lente (ms). */
        val saves: Int = 0,
        val lastBytes: Long = 0,
        val lastMs: Long = 0,
        val slowestMs: Long = 0,
        /** Les mises a jour differees depuis le demarrage : chacune aurait ete une ecriture de plus. */
        val deferred: Int = 0,
    )

    @Volatile var origin: Origin = Origin.FILE
        private set

    /** Declare AVANT `flow` : `load()` la renseigne pendant la construction. */
    @Volatile var stats: Stats = Stats()
        private set

    private val mutex = Mutex()
    private val temp = File(file.parentFile, file.name + ".tmp")
    private val backup = File(file.parentFile, file.name + ".bak")
    private val flow = MutableStateFlow(load())

    val state: StateFlow<AppState> = flow
    val value: AppState get() = flow.value

    /** La derniere ecriture qui a echoue (disque plein, droits), ou null : l'ecran voit le changement, le fichier non. */
    @Volatile var lastSaveError: String? = null
        private set

    /** Le temps des ecritures differees ; jamais arrete : il vit autant que le processus, et ne tient aucun thread en attente. */
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** Sous le verrou : l'etat en memoire est plus recent que le fichier. */
    private var dirty = false

    /** Sous le verrou : une ecriture differee est deja programmee. */
    private var armed = false

    /** Une mise a jour qui s'ecrit tout de suite : voir la description de la classe. */
    suspend fun update(block: (AppState) -> AppState): AppState = write(block, later = false)

    /** Une mise a jour que l'ecran voit tout de suite et que le fichier recevra avec les suivantes : voir la description de la classe. */
    suspend fun updateLater(block: (AppState) -> AppState): AppState = write(block, later = true)

    /** Ecrit ce qui attend, maintenant. Sans effet quand le fichier est deja a jour. Ne se laisse pas annuler : on l'appelle en fin de travail. */
    suspend fun flush() = flushNow()

    /** Comme [flush], sans attendre : pour l'arret de l'ecran, ou aucun appelant ne peut suspendre. */
    fun flushSoon() {
        scope.launch { flushNow() }
    }

    private suspend fun write(block: (AppState) -> AppState, later: Boolean): AppState = mutex.withLock {
        // Tout d'un bloc, hors du fil de l'appelant et sans annulation possible : le bloc peut etre lourd (l'import d'une
        // sauvegarde lit plusieurs Mo de JSON) et l'appelant est souvent l'ecran ; il est pur (etat -> etat) et le verrou
        // le garde seul. Une mise a jour commencee va jusqu'au bout -- calcul, publication, ecriture -- : sinon la memoire
        // (ce que voient l'ecran et la veille) divergeait du fichier. L'annulation est constatee au retour.
        withContext(NonCancellable + Dispatchers.Default) {
            val next = block(flow.value)
            if (next != flow.value) {
                flow.value = next
                if (later) {
                    dirty = true
                    stats = stats.copy(deferred = stats.deferred + 1)
                    arm()
                } else {
                    // Un disque qui refuse (plein, droits) ne fait pas planter l'appelant : l'echec est retenu, le prochain
                    // changement reecrit tout l'etat. Cette ecriture emporte aussi tout ce qui attendait.
                    withContext(Dispatchers.IO) { persist(next) }
                }
            }
            next
        }
    }

    /** Sous le verrou. */
    private fun arm() {
        if (armed) return
        armed = true
        scope.launch {
            delay(laterMs)
            flushNow()
        }
    }

    private suspend fun flushNow() {
        withContext(NonCancellable) {
            mutex.withLock {
                armed = false
                if (dirty) {
                    withContext(Dispatchers.IO) { persist(flow.value) }
                }
            }
        }
    }

    /** Ecrit `s` et le dit dans [stats]. Appele sous le verrou, hors du fil principal. */
    private fun persist(s: AppState) {
        val t0 = System.nanoTime()
        try {
            val bytes = save(s)
            lastSaveError = null
            dirty = false
            val ms = (System.nanoTime() - t0) / 1_000_000
            stats = stats.copy(saves = stats.saves + 1, lastBytes = bytes, lastMs = ms, slowestMs = maxOf(stats.slowestMs, ms))
        } catch (e: Exception) {
            lastSaveError = e.message ?: e.javaClass.simpleName
            // Le fichier n'a pas ce changement : il reste « a ecrire », le prochain flush reessaie.
            dirty = true
        }
    }

    private fun decode(f: File): AppState? =
        if (!f.exists()) null else try {
            JSON.decodeFromString(AppState.serializer(), f.readText())
        } catch (_: Exception) {
            null
        }

    private fun load(): AppState {
        val t0 = System.nanoTime()
        val s = read()
        stats = Stats(loadBytes = file.length(), loadMs = (System.nanoTime() - t0) / 1_000_000)
        return s
    }

    private fun read(): AppState {
        if (!file.exists() && !temp.exists() && !backup.exists()) {
            origin = Origin.NEW
            return AppState()
        }
        decode(file)?.let { return it }
        // Illisible (ou perdu entre les deux renommages d'une ecriture) : l'ancien fichier est garde a cote, pour qu'on puisse
        // le relire, et l'etat repart de la copie lisible la plus recente -- le fichier temporaire s'il est complet, sinon la
        // generation precedente -- plutot que de zero. Rien de lisible nulle part : zero, plutot que planter a chaque ouverture.
        if (file.exists()) runCatching { file.copyTo(File(file.parentFile, file.name + ".illisible"), overwrite = true) }
        val copy = decode(temp) ?: decode(backup)
        origin = if (copy != null) Origin.COPY else Origin.RESET
        return copy ?: AppState()
    }

    /** Ecrit l'etat d'un bloc, et rend la taille du fichier ecrit (octets). */
    private fun save(s: AppState): Long {
        val tmp = temp
        // Sur le disque AVANT de prendre la place de l'ancien : sans cela, une coupure (batterie) laissait un fichier vide.
        java.io.FileOutputStream(tmp).use { out ->
            out.write(JSON.encodeToString(AppState.serializer(), s).toByteArray())
            out.fd.sync()
        }
        val bytes = tmp.length()
        // La generation precedente reste a cote : si le nouveau fichier se revele illisible, on repart d'elle plutot que de zero.
        if (file.exists()) runCatching { Files.move(file.toPath(), backup.toPath(), StandardCopyOption.REPLACE_EXISTING) }
        if (!tmp.renameTo(file)) {
            file.delete()
            tmp.renameTo(file)
        }
        return bytes
    }
}
