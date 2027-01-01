import "server-only";

const MESSAGE = JSON.stringify({ type: "changement" });

/** Prévient les autres écrans ouverts. Sans passerelle, l'action locale a déjà rafraîchi. */
export async function publierChangement() {
  const base = process.env.PASSERELLE_URL;
  if (!base) return;
  try {
    await fetch(`${base}/temps-reel/publier`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: MESSAGE,
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Le temps réel est indisponible : l'écran qui a enregistré reste à jour.
  }
}
