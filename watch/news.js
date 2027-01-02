/* « Quoi de neuf ? » (2.162.0) : ce qui change dans une version, avant de la prendre et une fois en place.
 *
 * Une seule source, lib/news.json, dans toutes les langues. L'extension lit le sien pour la version qui tourne, et celui du
 * depot pour une version publiee qu'elle n'a pas encore. Un test refuse une version dont le texte n'a pas ete ecrit.
 *
 * Module PUR : il recoit tout ce qu'il touche.
 */
import { LATEST_URL, compareVersions } from './self-update.js';

export const NEWS_FILE = 'lib/news.json';
export const NEWS_URL = LATEST_URL.replace(/manifest\.json$/, NEWS_FILE);
/** La version mise en place dont l'annonce n'a pas encore ete fermee : `{ version }`. */
export const KEY_NEWS = 'fgcNouveautes';
export const MAX_NEWS = 1200;

/** Le texte de CETTE version dans CETTE langue (l'anglais a defaut), ou null : jamais les nouveautes d'une autre version. */
export function newsText(news, version, locale) {
  if (!news || typeof news !== 'object' || compareVersions(news.version, version) !== 0) return null;
  const textes = news.text && typeof news.text === 'object' ? news.text : {};
  const lu = [textes[locale], textes.en].find((x) => typeof x === 'string' && x.trim());
  return lu ? lu.trim().slice(0, MAX_NEWS) : null;
}

/** Lire le fichier, ici ou dans le depot : les textes de `version`, ou null. Ne leve jamais : sans reseau, rien a montrer. */
export async function readNews({ fetch, url, version }) {
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000) });
    const news = r && r.ok ? JSON.parse(await r.text()) : null;
    return newsText(news, version, 'en') ? news : null;
  } catch {
    return null;
  }
}

/** Faut-il dire « la version X est en place » ? Seulement pour la version qui tourne. */
export function newsPending(state, running) {
  return !!state && compareVersions(state.version, running) === 0;
}
