/** Violation d'unicité (P2002), éventuellement limitée à un champ. */
export function estViolationUnicite(e: unknown, champ?: string): boolean {
  if (!e || typeof e !== "object" || (e as { code?: string }).code !== "P2002") return false;
  if (!champ) return true;
  const meta = (e as { meta?: Record<string, unknown> }).meta;
  const texte = JSON.stringify(meta ?? {}) + String((e as Error).message ?? "");
  return texte.includes(champ);
}
