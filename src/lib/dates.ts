/** Dates « calendaires » au fuseau de Madagascar (UTC+3, sans heure d'été). */
export const FUSEAU = "Indian/Antananarivo";

/** Date du jour à Madagascar, au format AAAA-MM-JJ. */
export function aujourdhui(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU }).format(maintenant);
}

/** « 2026-12-27 » → Date à minuit UTC (représentation Prisma d'une colonne DATE). */
export function versDateDb(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function depuisDateDb(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const PERIODES = ["jour", "mois", "annee", "tout"] as const;
export type Periode = (typeof PERIODES)[number];

export function lirePeriode(v: unknown, defaut: Periode = "mois"): Periode {
  return (PERIODES as readonly unknown[]).includes(v) ? (v as Periode) : defaut;
}

/** Bornes inclusives [du, au] d'une période, en dates calendaires. */
export function bornesPeriode(p: Periode, maintenant = new Date()): { du: string | null; au: string | null } {
  const j = aujourdhui(maintenant);
  if (p === "jour") return { du: j, au: j };
  if (p === "mois") return { du: `${j.slice(0, 7)}-01`, au: j };
  if (p === "annee") return { du: `${j.slice(0, 4)}-01-01`, au: j };
  return { du: null, au: null };
}
