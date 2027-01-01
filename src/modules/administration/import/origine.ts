const hoteDe = (url: string) => (URL.canParse(url) ? new URL(url).host : null);

function hotePublic(req: Request): string {
  const transmis = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return transmis || req.headers.get("host") || new URL(req.url).host;
}

/** Compare l'hôte de l'en-tête Origin à celui vu par le visiteur (req.url est interne derrière un proxy). */
export function memeOrigine(req: Request): boolean {
  const origine = req.headers.get("origin");
  if (!origine) return true;
  const hote = hoteDe(origine);
  return !!hote && hote === hotePublic(req).toLowerCase();
}
