/* Source de decouverte : les « freebies » d'IndieGala, des jeux a garder (2.165.0).
 *
 * CE QUI EST MESURE (2027-01-02) : https://freebies.indiegala.com/ repond 200 a un GET anonyme, liste entiere dans le HTML.
 * Une carte : .products-col-inner > a.fit-click[href=fiche], img[data-img-src], .product-title.
 *
 * TOUJOURS SANS COOKIE. Lue avec la session, cette page a fait bloquer un compte (controle d'adresse IP). Et seulement
 * si l'option est active : voir activeSourcesFor.
 *
 * Module PUR : le reseau et l'horloge sont passes en parametre. Pas de DOMParser dans un worker : on lit par motifs.
 */
import { makeOffer, STORES } from '../offer.js';
import { indiegalaSlug } from '../indiegala.js';

export const NAME = 'indiegala';
export const PAGE_URL = 'https://freebies.indiegala.com/';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };
const point = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const text = (s) => String(s || '').replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (m, d, h, n) => (d ? point(Number(d)) : h ? point(parseInt(h, 16)) : ENTITIES[n.toLowerCase()] || m))
  .replace(/\s+/g, ' ').trim();
const IMAGE = /data-img-src="(https:\/\/www\.indiegalacdn\.com\/[^"\s]+)"/i;

export function mapFreebies(html, now) {
  const offers = [];
  const dropped = [];
  const vus = new Set();
  for (const bloc of String(html || '').split(/class="products-col-inner\b/).slice(1)) {
    const lien = /<a\b[^>]*class="fit-click"[^>]*>/i.exec(bloc);
    const url = lien ? (/href="([^"]+)"/i.exec(lien[0]) || [])[1] : null;
    const slug = indiegalaSlug(url);
    const title = text((/class="[^"]*\bproduct-title"[^>]*>([\s\S]*?)<\/div>/i.exec(bloc) || [])[1]).slice(0, 200);
    if (!slug || !title) { dropped.push({ uid: slug, raison: 'fiche ou titre illisible' }); continue; }
    if (vus.has(slug)) continue;
    vus.add(slug);
    offers.push(makeOffer({
      source: NAME, sourceId: `${NAME}:${slug}`, store: STORES.INDIEGALA, storeId: slug, title,
      url: `${PAGE_URL}${slug}`, image: (IMAGE.exec(bloc) || [])[1] || null, keepable: true, seenAt: now,
    }));
  }
  return { offers, dropped };
}

export async function discover({ fetch: fetchImpl = fetch, now = Date.now() } = {}) {
  const errors = [];
  let offers = [];
  let dropped = [];
  let complete = false;
  try {
    const r = await fetchImpl(PAGE_URL, { credentials: 'omit', headers: { Accept: 'text/html' } });
    if (!r.ok) errors.push(`HTTP ${r.status}`);
    else {
      const html = await r.text();
      // La page sans une seule carte n'est pas « aucun jeu » : un defi ou une refonte y ressemble.
      if (!/class="products-col-inner\b/.test(html)) errors.push('liste des jeux absente (la page a change de forme, ou un defi l\'a remplacee)');
      else { ({ offers, dropped } = mapFreebies(html, now)); complete = offers.length > 0 && !dropped.length; }
    }
  } catch (e) {
    errors.push(String((e && e.message) || e));
  }
  return { offers, dropped, nextWindows: [], errors, usedUrl: complete ? PAGE_URL : null, complete };
}
