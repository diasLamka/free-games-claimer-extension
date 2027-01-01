/* Les permissions qu'on demande APRES l'installation, et jamais avant.
 *
 * L'extension n'avait aucune infrastructure pour cela : pas de clef
 * `optional_permissions` dans les deux manifestes, pas un seul appel a
 * `permissions.request`, et la note du popup disait « seulement tant que
 * Chrome est ouvert » en dur.
 *
 * Une permission optionnelle se demande sur un GESTE, et elle se retire aussi
 * facilement qu'elle s'accorde. C'est ce qui la distingue d'une permission du
 * manifeste, que l'utilisateur ne peut qu'accepter en bloc ou refuser en
 * renoncant a l'extension.
 *
 * Module PUR : il decide de ce qui s'affiche, pas de ce qui se demande. La
 * demande elle-meme exige un geste utilisateur et vit donc dans le popup.
 */

/** Les permissions optionnelles que l'extension sait demander. */
export const OPTIONAL = Object.freeze({
  /**
   * Garder le navigateur eveille pour nous.
   *
   * Chrome seulement : Firefox ne l'implemente pas, et son manifeste ne la
   * declare donc pas. Une case a cocher qui ne ferait rien la-bas serait pire
   * qu'une case absente.
   */
  BACKGROUND: 'background',
});

/** Les trois etats possibles, du point de vue de l'interface. */
export const PERMISSION = Object.freeze({
  /** Accordee : la veille survit a la fermeture de la derniere fenetre. */
  GRANTED: 'granted',
  /** Pas accordee, mais demandable. */
  OFFERED: 'offered',
  /** La plateforme ne la connait pas. Rien a proposer. */
  UNSUPPORTED: 'unsupported',
});

/**
 * Ce que l'interface doit montrer pour la permission de fond.
 *
 * Trois etats, trois phrases, et jamais de case a cocher sur une plateforme
 * qui ignore la permission : cocher sans effet est la pire des trois
 * situations, parce qu'elle fait croire que la veille tourne.
 */
export function describeBackground({ granted = false, supported = true } = {}) {
  if (!supported) {
    return { state: PERMISSION.UNSUPPORTED, note: 'backgroundUnsupported', toggle: false };
  }
  if (granted) {
    return { state: PERMISSION.GRANTED, note: 'backgroundGranted', toggle: true };
  }
  return { state: PERMISSION.OFFERED, note: 'backgroundOffered', toggle: true };
}

/**
 * Le manifeste declare-t-il cette permission comme optionnelle ?
 *
 * Demander une permission qui n'y figure pas echoue -- silencieusement dans
 * certaines versions de Chrome, ce qui est le pire cas : la case se coche, et
 * rien ne change. On lit donc le manifeste plutot que de supposer.
 */
export function declaresOptional(manifest, permission) {
  const liste = (manifest && manifest.optional_permissions) || [];
  return liste.includes(permission);
}

/**
 * Le manifeste permet-il de demander cet hote ?
 *
 * Meme piege que ci-dessus, et il a servi : de la 2.39.0 a la 2.46.0, la page
 * de collection demandait `https://steamcommunity.com/*` sans qu'aucun
 * manifeste ne le declare. Chrome refusait la demande, la page affichait
 * « acces refuse », et le temps de jeu ne s'est jamais lu.
 *
 * `origin` est un motif `https://hote/*`. Un motif du manifeste le couvre s'il
 * est identique, ou si son hote est un joker (`*` ou `*.domaine`).
 */
export function declaresOptionalOrigin(manifest, origin) {
  const cible = /^(https?):\/\/([^/]+)\/\*$/.exec(String(origin || ''));
  if (!cible) return false;
  const [, schema, hote] = cible;
  const liste = (manifest && manifest.optional_host_permissions) || [];
  return liste.some((motif) => {
    const m = /^(https?|\*):\/\/([^/]+)\/\*$/.exec(motif);
    if (!m) return false;
    if (m[1] !== '*' && m[1] !== schema) return false;
    if (m[2] === '*' || m[2] === hote) return true;
    return m[2].startsWith('*.') && (hote === m[2].slice(2) || hote.endsWith(m[2].slice(1)));
  });
}

/**
 * L'accord de Firefox pour ce qui part d'ici (2.161.0).
 *
 * Firefox 140 demande a part l'envoi de donnees. Le pays, la langue et les jeux lus sont declares `required` : Firefox les
 * annonce a l'installation. Une cle ou un jeton saisi (Telegram, Home Assistant, IsThereAnyDeal) est `optional`, donc a
 * demander au moment ou l'option s'allume. Chrome ne connait pas `data_collection` et rejette une demande qui en porte :
 * le manifeste decide, jamais le nom du navigateur.
 */
export const SECRET_DATA = 'authenticationInfo';

export function asksDataConsent(manifest) {
  const gecko = manifest && manifest.browser_specific_settings && manifest.browser_specific_settings.gecko;
  const facultatif = gecko && gecko.data_collection_permissions && gecko.data_collection_permissions.optional;
  return Array.isArray(facultatif) && facultatif.includes(SECRET_DATA);
}

/** La meme demande, avec l'envoi d'une cle ou d'un jeton quand le navigateur le demande a part. */
export function withSecretConsent(manifest, request = {}) {
  return asksDataConsent(manifest) ? { ...request, data_collection: [SECRET_DATA] } : request;
}

/**
 * L'accord est-il la, maintenant ? Relu a CHAQUE envoi d'une cle, d'un jeton ou d'une adresse privee (2.161.1) : un reglage
 * reste allume -- refus au milieu d'une saisie, sauvegarde restauree, worker endormi pendant le retrait -- ne vaut pas accord.
 * Dans le doute, rien ne part. La ou le navigateur ne demande rien a part (Chrome), la question ne se pose pas.
 */
export async function secretConsentGiven(chrome) {
  const runtime = chrome && chrome.runtime;
  if (!asksDataConsent(runtime && runtime.getManifest ? runtime.getManifest() : null)) return true;
  try { return await chrome.permissions.contains({ data_collection: [SECRET_DATA] }) === true; } catch { return false; }
}

/** Ce que rend un envoi retenu faute d'accord. */
export const NO_CONSENT = Object.freeze({ ok: false, status: 0, note: 'accord de Firefox retire ou refuse' });

/** L'utilisateur vient-il de retirer cet accord dans la page des modules ? */
export function secretConsentRemoved(removed) {
  return Boolean(removed && Array.isArray(removed.data_collection) && removed.data_collection.includes(SECRET_DATA));
}
