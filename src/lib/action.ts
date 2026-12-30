import "server-only";
import { z } from "zod";
import { DomainError, type ActionResult } from "./errors";

/**
 * Enveloppe commune des Server Actions : validation Zod, conversion des
 * erreurs métier en résultat affichable, journalisation des erreurs inattendues.
 */
export async function executer<S extends z.ZodType, T>(
  schema: S,
  entree: unknown,
  fn: (donnees: z.infer<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(entree);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join(".") || "_";
      (fieldErrors[k] ??= []).push(issue.message);
    }
    return { ok: false, error: "validation", fieldErrors };
  }
  try {
    return { ok: true, data: await fn(parsed.data) };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.code, params: e.params };
    // redirect() / notFound() de Next lèvent des erreurs à laisser passer.
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(e);
    return { ok: false, error: "inattendue" };
  }
}
