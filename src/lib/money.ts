/** Montants en ariary : toujours des entiers. */

export const MONTANT_MAX = 1_000_000_000;

/** 1250000 → « 1 250 000 Ar » (espaces insécables fines). */
export function formatAriary(montant: number, { suffix = true } = {}): string {
  const s = Math.trunc(montant)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const signe = montant < 0 ? "−" : "";
  return `${signe}${s.replace("-", "")}${suffix ? " Ar" : ""}`;
}

/**
 * Lit une saisie (« 1 250 000 », « 1.250.000 », « 1250000 Ar »).
 * Renvoie null si ce n'est pas un entier positif valide.
 */
export function parseAriary(saisie: string): number | null {
  const brut = saisie.trim().replace(/\s*ar$/i, "").trim();
  // Chiffres seuls, ou groupes de 3 séparés par espace, point ou virgule
  // (« 12,5 » est refusé : pas de décimales en ariary).
  if (!/^(?:\d+|\d{1,3}(?:[\s.,]\d{3})+)$/u.test(brut)) return null;
  const n = Number(brut.replace(/\D/g, ""));
  return Number.isSafeInteger(n) ? n : null;
}
