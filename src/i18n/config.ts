export const LANGUES = ["fr", "mg"] as const;
export type Langue = (typeof LANGUES)[number];
export const LANGUE_DEFAUT: Langue = "fr";
export const COOKIE_LANGUE = "NEXT_LOCALE";

export function estLangue(v: unknown): v is Langue {
  return typeof v === "string" && (LANGUES as readonly string[]).includes(v);
}
