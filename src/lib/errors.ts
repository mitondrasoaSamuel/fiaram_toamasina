/**
 * Erreur métier attendue : son `code` est une clé de traduction
 * (namespace « errors ») affichable à l'utilisateur.
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly params?: Record<string, string | number>,
  ) {
    super(code);
    this.name = "DomainError";
  }
}

export class ForbiddenError extends DomainError {
  constructor() {
    super("forbidden");
    this.name = "ForbiddenError";
  }
}

/** Résultat renvoyé par les Server Actions au client. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      params?: Record<string, string | number>;
      fieldErrors?: Record<string, string[]>;
    };

export function ok<T>(data: T): ActionResult<T>;
export function ok(): ActionResult<undefined>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}
