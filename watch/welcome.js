/* Le parcours d'accueil (2.129.0) : trois gestes, et l'extension tourne toute seule.
 *
 * Une extension qu'on vient d'installer ne dit pas ce qu'il lui manque : il faut etre connecte aux
 * magasins, il faut que la page de chacun se laisse lire, et il faut qu'un premier jeu soit pris
 * pour y croire. Tout cela existait deja, mais disperse dans Reglages (les sessions, l'essai a
 * blanc) et sur la liste (« Tout recuperer »). Le parcours ne fait rien de plus : il range ces trois
 * gestes dans l'ordre, dit ou on en est, et s'efface.
 *
 *   1. se connecter a ses magasins -- l'etat des sessions, tel que la veille le mesure ;
 *   2. essayer sans rien prendre -- l'essai a blanc (watch/dry-run.js) ;
 *   3. prendre un premier jeu -- le registre des jeux recuperes.
 *
 * Module pur : il lit des donnees, il ne touche a rien. Le popup l'affiche et branche les boutons
 * sur les gestes qui existent deja.
 *
 * QUI LE VOIT. Un utilisateur qui a deja recupere des jeux n'a pas besoin d'etre accueilli : a la
 * premiere ouverture apres la mise a jour, `welcomeFlags` le range dans « deja accueilli » sans rien
 * lui montrer. Seule une installation vide voit le parcours, jusqu'a ce qu'elle le ferme.
 */
import { ACQUIRED } from './library.js';
import { PROBED_STORES, SESSION, readSession } from './session.js';
import { DRY, recognised, storesToTest } from './dry-run.js';

export const STEPS = Object.freeze({ STORES: 'stores', TEST: 'test', FIRST: 'first' });

/** Les jeux du registre qui sont a toi : pris, ou echanges contre un code. */
function acquired(library) {
  const valeurs = library && typeof library === 'object' ? Object.values(library) : [];
  return valeurs
    .filter((e) => e && typeof e === 'object' && ACQUIRED.includes(e.status))
    .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
}

/**
 * Ce qu'il faut ecrire dans les preferences d'affichage avant d'afficher quoi que ce soit, ou null.
 *
 *   - `onboarded` : l'utilisateur a deja des jeux. Le parcours ne lui est jamais montre.
 *   - `welcomeSeen` : une installation vide, la premiere fois. Le marqueur dit « c'est moi qui ai
 *     affiche le parcours » -- sans lui, un premier jeu pris pendant le parcours le ferait passer
 *     pour un ancien utilisateur, et le parcours disparaitrait sur son premier succes au lieu de
 *     le feliciter.
 */
export function welcomeFlags(ui, library) {
  const u = ui || {};
  if (u.onboarded) return null;
  if (u.welcomeSeen) return null;
  return acquired(library).length ? { onboarded: true } : { welcomeSeen: true };
}

/**
 * L'etat du parcours : visible ou non, et chacune des trois etapes.
 *
 * `behaviour` fixe les magasins qu'on reclame POUR CES REGLAGES (storesToTest) : on ne demande pas de
 * se connecter a Steam quand sa recuperation est coupee.
 */
export function welcome({ ui = {}, sessions = {}, behaviour = {}, dryRun = null, library = {} } = {}) {
  const claimed = new Set(storesToTest(behaviour || {}));
  const rows = PROBED_STORES.filter((s) => claimed.has(s)).map((s) => readSession(sessions, s));
  const stores = {
    id: STEPS.STORES,
    rows,
    /* Une session mesuree « connectee » au moins, et aucune « deconnectee » : un magasin qu'on n'a pas
       encore mesure n'est ni une reussite ni un echec, mais le parcours ne peut pas dire « fait ». */
    done: rows.length === 0 || (rows.some((r) => r.status === SESSION.OK) && !rows.some((r) => r.status === SESSION.OUT)),
  };

  const results = dryRun && dryRun.results && typeof dryRun.results === 'object' ? dryRun.results : {};
  /* Un magasin sans jeu offert en ce moment (NOTHING) n'a rien a tester : il ne compte ni pour ni contre. */
  const testable = Object.entries(results).filter(([, r]) => r && r.status !== DRY.NOTHING);
  const ready = testable.filter(([, r]) => recognised(r.status)).map(([s]) => s);
  const attention = testable.filter(([, r]) => !recognised(r.status) && r.status !== DRY.LOGIN && r.status !== DRY.CHALLENGE).map(([s]) => s);
  const test = {
    id: STEPS.TEST,
    running: Boolean(dryRun && dryRun.running),
    ready,
    total: testable.length,
    attention,
    done: Boolean(dryRun && dryRun.at && !dryRun.running && Object.keys(results).length > 0),
  };

  const mine = acquired(library);
  const first = { id: STEPS.FIRST, done: mine.length > 0, title: mine.length ? (mine[0].title || '') : '' };

  const steps = [stores, test, first];
  const done = steps.filter((s) => s.done).length;
  return {
    visible: !(ui && ui.onboarded),
    steps,
    done,
    total: steps.length,
    complete: done === steps.length,
    /* La premiere etape pas encore faite : c'est elle que le popup met en avant. */
    current: (steps.find((s) => !s.done) || {}).id || null,
  };
}
