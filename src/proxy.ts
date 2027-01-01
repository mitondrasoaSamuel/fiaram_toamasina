import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtre rapide : sans cookie de session, les pages privées renvoient vers
 * la connexion. La vraie vérification (session en base, permissions) est
 * faite côté serveur dans chaque page et chaque action.
 */
const PUBLIQUES = [
  "/connexion",
  "/mot-de-passe-oublie",
  "/reinitialiser",
  "/api/fichiers/logo",
  "/api/favicon",
  "/api/temps-reel/session",
  "/robots.txt",
];

/** HTTPS imposé en production, sauf si l'application est volontairement servie en HTTP (COOKIE_SECURE=false). */
const httpsImpose = () => process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";

/** Un an, sous-domaines compris : le navigateur n'essaiera plus jamais en HTTP. */
const HSTS = "max-age=31536000; includeSubDomains";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Protocole vu par le visiteur : derrière Caddy, Nginx ou Traefik, il est dans X-Forwarded-Proto.
  const protocole = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? req.nextUrl.protocol.replace(":", "");

  if (httpsImpose() && protocole === "http" && req.headers.has("x-forwarded-proto")) {
    const url = req.nextUrl.clone();
    url.protocol = "https:";
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  const publique = PUBLIQUES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const reponse =
    publique || req.cookies.has("eglise_session") ? NextResponse.next() : NextResponse.redirect(new URL("/connexion", req.url));
  if (httpsImpose() && protocole === "https") reponse.headers.set("Strict-Transport-Security", HSTS);
  return reponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp|ico)$).*)"],
};
