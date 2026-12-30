import "server-only";
import type { z } from "zod";
import { executer } from "@/lib/action";
import { ForbiddenError, type ActionResult } from "@/lib/errors";
import { peut, type Permission } from "./permissions";
import type { UtilisateurSession } from "./service";
import { utilisateurCourant } from "./session";

/**
 * Server Action protégée : vérifie la session et la permission AVANT de
 * valider l'entrée et d'appeler le service.
 */
export async function actionProtegee<S extends z.ZodType, T>(
  permission: Permission,
  schema: S,
  entree: unknown,
  fn: (donnees: z.infer<S>, utilisateur: UtilisateurSession) => Promise<T>,
): Promise<ActionResult<T>> {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, permission)) {
    return { ok: false, error: new ForbiddenError().code };
  }
  return executer(schema, entree, (d) => fn(d, u));
}

/** Server Action réservée à un utilisateur connecté (sans permission particulière). */
export async function actionConnectee<S extends z.ZodType, T>(
  schema: S,
  entree: unknown,
  fn: (donnees: z.infer<S>, utilisateur: UtilisateurSession) => Promise<T>,
): Promise<ActionResult<T>> {
  const u = await utilisateurCourant();
  if (!u) return { ok: false, error: new ForbiddenError().code };
  return executer(schema, entree, (d) => fn(d, u));
}
