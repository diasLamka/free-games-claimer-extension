/* Recuperer les « freebies » d'IndieGala -- en OPTION, coupee par defaut (2.165.0).
 *
 * POURQUOI UNE OPTION. Les conditions d'IndieGala interdisent l'acces automatise et laissent le site fermer un compte. Un
 * compte a deja ete bloque chez un concurrent dont l'extension lisait la liste AVEC la session, depuis le fond. Ici :
 *   - la liste se lit sans cookie (watch/sources/indiegala.js) ;
 *   - le compte n'est touche que par une vraie page, un jeu a la fois, avec le clic que ferait l'utilisateur.
 *
 * LA PREUVE. Un bouton qui change ne suffit pas : on lit ce que le SITE repond a son propre clic. Mesure sur les scripts
 * d'outils libres : `add-to-library` repond { status: 'ok' } (ajoute), 'added' (deja a vous) ou 'login' (pas de session).
 * Apres un 'ok', la fiche est rechargee : elle ne doit plus proposer « ADD TO LIBRARY ». Tout autre cas reste « pas encore
 * confirme », et le passage suivant repose la question : 'added' la tranche.
 *
 * CE QUI EST MESURE (2027-01-02, sans compte) : la fiche deconnectee porte `.header-top-notlogged` et un bouton
 * `developer-product-download-button-login`. Le bouton d'un compte connecte n'a pas ete vu : d'ou les refus au moindre
 * ecart, et la description de la zone dans le journal.
 *
 * Module pur, sauf `indiegalaPageStep`, INJECTEE dans la page et donc autonome.
 */
export const INDIEGALA_HOST = 'https://freebies.indiegala.com/' + '*';
const FICHE = /^https:\/\/freebies\.indiegala\.com\/([a-z0-9][a-z0-9-]{0,120})\/?$/i;

/** Le nom du jeu dans l'adresse de sa fiche, ou null pour toute autre page. */
export function indiegalaSlug(url) {
  const m = FICHE.exec(String(url || ''));
  return m ? m[1].toLowerCase() : null;
}

/** Deux jeux jamais plus proches que ceci, et jamais plus de ceci par jour : le rythme de quelqu'un, pas d'un robot. */
export const INDIEGALA_SPACING_MS = 20 * 60 * 1000;
export const INDIEGALA_MAX_PER_DAY = 4;

export function indiegalaGate(catalog, now, { claimedThisRun = 0 } = {}) {
  if (claimedThisRun >= 1) return { allowed: false, reason: 'un jeu IndieGala par cycle' };
  const recent = Object.values(catalog || {})
    .filter((o) => o && o.store === 'indiegala' && typeof o.lastAttemptAt === 'number')
    .map((o) => o.lastAttemptAt).filter((t) => now - t < 24 * 3600000);
  const last = recent.length ? Math.max(...recent) : null;
  if (last !== null && now - last < INDIEGALA_SPACING_MS) {
    return { allowed: false, reason: `dernier jeu IndieGala il y a ${Math.round((now - last) / 60000)} min` };
  }
  if (recent.length >= INDIEGALA_MAX_PER_DAY) return { allowed: false, reason: `${recent.length} jeux IndieGala en 24 h` };
  return { allowed: true, reason: null };
}

/**
 * L'etape jouee DANS la fiche, dans le monde de la page : la reponse du site a son propre clic ne se lit que de la.
 *
 * Rend { reason } ('non-connecte', 'deja-prise', 'bouton-absent', 'plusieurs-boutons', 'bouton-present' a blanc), ou, apres UN clic,
 * { clicked: true, answer } ou `answer` est le statut du site, null s'il n'a rien dit. `seen` decrit la zone du
 * bouton, sans rien du compte.
 */
export async function indiegalaPageStep(dryRun, waitMs) {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const zone = document.querySelector('.developer-product-download') || document.querySelector('[class*="product-download"]');
  const seen = zone
    ? clean([...zone.querySelectorAll('a,button,input,p')].slice(0, 6)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className || '').split(' ')[0]} « ${clean(e.textContent || e.value).slice(0, 60)} »`).join(' | ')).slice(0, 400)
    : 'zone de telechargement absente';
  /* Mesure le 2027-01-02, compte connecte : une fois le jeu pris, la fiche dit « just go to your Library » et garde un lien
     VIDE de classe « ...button-login ». La classe seule ne dit donc pas « deconnecte » : il faut le bandeau, ou la phrase. */
  const words = clean(zone && zone.textContent);
  if (document.querySelector('.header-top-notlogged') || /must be logged/i.test(words)) return { reason: 'non-connecte', seen };
  if (!zone) return { reason: 'bouton-absent', seen };
  if (/just go to your library/i.test(words)) return { reason: 'deja-prise', seen };

  const buttons = [...zone.querySelectorAll('a,button')].filter((e) => /^add to (your )?library$/i.test(clean(e.textContent)) && e.getClientRects().length);
  if (!buttons.length) return { reason: 'bouton-absent', seen };
  if (buttons.length > 1) return { reason: 'plusieurs-boutons', seen };
  if (dryRun) return { reason: 'bouton-present', seen };

  const WANTED = /\/add-to-library\//;
  const status = (text) => {
    try { const s = JSON.parse(text).status; return typeof s === 'string' ? s.slice(0, 40) : 'illisible'; } catch { return 'illisible'; }
  };
  const proto = XMLHttpRequest.prototype;
  const open = proto.open;
  const fetchBefore = window.fetch;
  const answer = await new Promise((done) => {
    const timer = setTimeout(() => done(null), waitMs);
    const say = (s) => { clearTimeout(timer); done(s); };
    proto.open = function (method, url, ...rest) {
      if (WANTED.test(String(url))) {
        this.addEventListener('load', () => say(this.status >= 200 && this.status < 300 ? status(this.responseText) : `http-${this.status}`));
        this.addEventListener('error', () => say('reseau'));
      }
      return open.call(this, method, url, ...rest);
    };
    window.fetch = async (...args) => {
      const r = await fetchBefore.apply(window, args);
      if (WANTED.test(String((args[0] && args[0].url) || args[0]))) {
        if (r.ok) r.clone().text().then((t) => say(status(t)), () => say('illisible')); else say(`http-${r.status}`);
      }
      return r;
    };
    buttons[0].click();
  });
  proto.open = open;
  window.fetch = fetchBefore;
  return { clicked: true, answer, seen };
}

/** Ce que la page a rendu, pour le journal : jamais plus que des mots courts. */
export function describeIndiegala(step) {
  if (!step || typeof step !== 'object') return 'la page n\'a rien rendu';
  const seen = typeof step.seen === 'string' ? ` -- ${step.seen.slice(0, 400)}` : '';
  return `${String(step.reason || (step.clicked ? `reponse : ${step.answer || 'aucune'}` : '?')).slice(0, 60)}${seen}`;
}

/**
 * Le verdict, une fois la fiche relue (`after`, a blanc ; null si elle n'a pas pu l'etre). Pure.
 * « claimed » demande la parole du site ET une fiche qui ne propose plus le jeu -- ou « added », le site disant lui-meme que
 * le jeu est deja dans la bibliotheque. `ours` : notre clic d'un passage precedent attendait cette confirmation.
 */
export function judgeIndiegala(step, after, ours = false) {
  if (!step) return { verdict: 'undetermined', details: 'IndieGala : la page n\'a rien rendu' };
  if (step.reason === 'deja-prise') return { verdict: 'claimed', details: ours ? null : 'ALREADY_CLAIMED' };
  if (step.reason === 'non-connecte' || step.answer === 'login') return { verdict: 'needs_login', details: 'IndieGala demande la connexion' };
  if (!step.clicked) return { verdict: 'failed', details: `IndieGala : ${describeIndiegala(step)}`, touched: false };
  const gone = Boolean(after) && ['deja-prise', 'bouton-absent'].includes(after.reason);
  if (step.answer === 'ok' && gone) return { verdict: 'claimed', details: null };
  if (step.answer === 'added') return { verdict: 'claimed', details: ours ? null : 'ALREADY_CLAIMED' };
  return {
    verdict: 'undetermined',
    details: `IndieGala : clic fait, achat non confirme (reponse : ${step.answer || 'aucune'} ; fiche relue : ${describeIndiegala(after)})`,
  };
}
