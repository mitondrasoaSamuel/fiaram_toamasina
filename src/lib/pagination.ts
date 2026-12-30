export const TAILLE_PAGE = 25;

export type Page<T> = { items: T[]; total: number; page: number; pages: number };

export function bornesPage(page: number, taille = TAILLE_PAGE) {
  const p = Math.max(1, Math.floor(page));
  return { skip: (p - 1) * taille, take: taille, page: p };
}

export function construirePage<T>(items: T[], total: number, page: number, taille = TAILLE_PAGE): Page<T> {
  return { items, total, page, pages: Math.max(1, Math.ceil(total / taille)) };
}

/** Lit un paramètre d'URL simple (string) depuis searchParams. */
export function param(sp: Record<string, string | string[] | undefined>, cle: string): string | undefined {
  const v = sp[cle];
  return Array.isArray(v) ? v[0] : v;
}

/** Pagination d'une liste déjà en mémoire (listes de référence, courtes). */
export function paginerTableau<T>(tout: T[], page: number, taille = TAILLE_PAGE): Page<T> {
  const p = Math.min(Math.max(1, Math.floor(page) || 1), Math.max(1, Math.ceil(tout.length / taille)));
  return construirePage(tout.slice((p - 1) * taille, p * taille), tout.length, p, taille);
}
