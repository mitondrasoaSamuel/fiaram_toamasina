import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ForbiddenError } from "@/lib/errors";
import { creerAuthService, SESSION_DUREE_MS, type UtilisateurSession } from "./service";
import { peut, type Permission } from "./permissions";

export const COOKIE_SESSION = "eglise_session";

export const authService = creerAuthService(db);

function cookieSecurise() {
  if (process.env.COOKIE_SECURE) return process.env.COOKIE_SECURE === "true";
  return process.env.NODE_ENV === "production";
}

export async function poserCookieSession(jeton: string) {
  (await cookies()).set(COOKIE_SESSION, jeton, {
    httpOnly: true,
    secure: cookieSecurise(),
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_DUREE_MS / 1000),
  });
}

export async function effacerCookieSession() {
  (await cookies()).delete(COOKIE_SESSION);
}

export async function lireJeton() {
  return (await cookies()).get(COOKIE_SESSION)?.value ?? null;
}

export async function metaRequete() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}

/** Utilisateur courant (mémorisé pour la durée de la requête). */
export const utilisateurCourant = cache(async (): Promise<UtilisateurSession | null> => {
  return authService.validerSession(await lireJeton());
});

/** Pour les pages : redirige vers la connexion si non authentifié. */
export async function exigerUtilisateur(): Promise<UtilisateurSession> {
  const u = await utilisateurCourant();
  if (!u) redirect("/connexion");
  return u;
}

/** Pour les pages : 403 (page « accès refusé ») si la permission manque. */
export async function exigerPermissionPage(p: Permission): Promise<UtilisateurSession> {
  const u = await exigerUtilisateur();
  if (!peut(u.roles, p)) redirect("/acces-refuse");
  return u;
}

/** Pour les Server Actions et routes : lève ForbiddenError. */
export async function exigerPermission(p: Permission): Promise<UtilisateurSession> {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, p)) throw new ForbiddenError();
  return u;
}
