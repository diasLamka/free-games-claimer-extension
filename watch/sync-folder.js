/* Le dossier partage : la synchro entre PC qui ne se croisent jamais (2.153.0).
 *
 * Le relais garde un instantane 84 heures au plus. Deux ordinateurs allumes a une semaine d'ecart ne s'y voient donc pas. Un
 * dossier que OneDrive, Google Drive ou Dropbox recopie, lui, attend aussi longtemps qu'il faut.
 *
 * L'utilisateur choisit CE dossier, sur chaque PC, par la fenetre du navigateur : l'extension n'a acces a rien d'autre, et
 * aucune permission du manifeste ne change. Elle y ecrit UN fichier, le sien, et ne lit que ceux des autres PC, reconnus a leur
 * nom. Leur contenu est chiffre avec la cle du relais : ni le service de fichiers ni un autre programme ne le lit, et un
 * fichier qui n'est pas des votres ne s'ouvre pas.
 *
 * Le navigateur peut retirer l'acces quand toutes les pages de l'extension sont fermees. Le worker essaie, et s'il n'a plus le
 * droit il le note (`need`) : le tableau de bord le fait a sa place, ou propose de rendre l'acces d'un clic.
 */
import { FILE_RE, fileName } from './pc-sync.js';

const DB = 'fgc-synchro';
const STORE = 'dossier';
const MAX_FILES = 20;
const MAX_BYTES = 6 * 1024 * 1024;
/** Un fichier inchange se reecrit une fois par jour : les autres PC lisent dessus quand celui-ci a ete vu. */
const REWRITE_MS = 24 * 3600 * 1000;
const MODE = Object.freeze({ mode: 'readwrite' });

/* Une poignee de dossier ne se range pas dans chrome.storage, qui passe par du JSON : IndexedDB la garde telle quelle. */
function withStore(mode, job) {
  return new Promise((resolve, reject) => {
    const ouvre = indexedDB.open(DB, 1);
    ouvre.onupgradeneeded = () => ouvre.result.createObjectStore(STORE);
    ouvre.onerror = () => reject(ouvre.error);
    ouvre.onsuccess = () => {
      const db = ouvre.result;
      const tx = db.transaction(STORE, mode);
      const demande = job(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(demande.result); };
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onabort = tx.onerror;
    };
  });
}

export const saveFolder = (dir) => withStore('readwrite', (s) => s.put(dir, 'dir'));
export const loadFolder = () => withStore('readonly', (s) => s.get('dir'));
export const forgetFolder = () => withStore('readwrite', (s) => s.delete('dir'));

/** L'acces est-il encore donne ? Ne demande rien : `requestPermission` exige un clic. */
export async function folderAllowed(dir) {
  if (!dir) return false;
  if (typeof dir.queryPermission !== 'function') return true;
  return (await dir.queryPermission(MODE)) === 'granted';
}

export const askFolder = async (dir) => (await dir.requestPermission(MODE)) === 'granted';

/** Les instantanes des AUTRES PC, et l'age du notre (null s'il manque). */
export async function readFolder(dir, dev) {
  const texts = [];
  let mine = null;
  for await (const entry of dir.values()) {
    const m = entry.kind === 'file' ? FILE_RE.exec(entry.name) : null;
    if (!m) continue;
    const f = await entry.getFile();
    if (m[1] === dev) { mine = f.lastModified; continue; }
    if (texts.length < MAX_FILES && f.size <= MAX_BYTES) texts.push(await f.text());
  }
  return { texts, mine };
}

async function writeFile(dir, name, text) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text);
  // Le fichier n'est remplace qu'ici, d'un coup : un worker mort avant laisse l'ancien intact.
  await w.close();
}

/**
 * Un tour de dossier. `exchange(texts)` integre et rend { name, text, hash } (pc-sync.js, `exchangeFiles`) ; `hash` : celui du
 * dernier fichier ecrit. Rend ce qu'il faut retenir, ou null quand la synchro est coupee.
 */
export async function folderRound({ dir, dev, now, hash, exchange }) {
  const { texts, mine } = await readFolder(dir, dev);
  const r = await exchange(texts);
  if (!r || r.name !== fileName(dev)) return null;
  if (r.hash !== hash || mine === null || now - mine > REWRITE_MS) await writeFile(dir, r.name, r.text);
  return { name: String(dir.name || '').slice(0, 100), at: now, need: false, hash: r.hash };
}
