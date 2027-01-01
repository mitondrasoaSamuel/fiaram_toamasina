export const CHEMIN_WS = "/temps-reel";
export const CHEMIN_PUBLIER = "/temps-reel/publier";
export const MESSAGE_CHANGEMENT = JSON.stringify({ type: "changement" });

export function cheminDe(url) {
  return (url || "").split("?")[0];
}

export function estCheminWs(url) {
  return cheminDe(url) === CHEMIN_WS;
}

export function estCheminPublier(url) {
  return cheminDe(url) === CHEMIN_PUBLIER;
}

/** La publication n'est acceptée que depuis le processus Next, sur la même machine. */
export function estBoucleLocale(adresse) {
  if (!adresse) return false;
  const a = String(adresse).replace(/^::ffff:/, "");
  return a === "127.0.0.1" || a === "::1" || a === "localhost";
}
