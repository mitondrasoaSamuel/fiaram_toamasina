import { aujourdhui, bornesPeriode, type Periode } from "@/lib/dates";
import { param } from "@/lib/pagination";
import type { FiltresCaisse } from "./schemas";

export const PERIODES_CAISSE = ["jour", "mois", "annee", "an", "tout", "perso"] as const;
export type PeriodeCaisse = (typeof PERIODES_CAISSE)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
type Sp = Record<string, string | string[] | undefined>;

/** Lit les filtres de la caisse depuis l'URL (page et exports partagent la logique). */
export function lireFiltresCaisse(sp: Sp): FiltresCaisse & { periode: PeriodeCaisse } {
  const p = param(sp, "periode");
  const periode: PeriodeCaisse = (PERIODES_CAISSE as readonly string[]).includes(p ?? "") ? (p as PeriodeCaisse) : "mois";
  const an = /^\d{4}$/.test(param(sp, "an") ?? "") ? param(sp, "an")! : aujourdhui().slice(0, 4);
  const bornes =
    periode === "an"
      ? { du: `${an}-01-01`, au: `${an}-12-31` }
      : periode === "perso"
      ? {
          du: DATE.test(param(sp, "du") ?? "") ? param(sp, "du")! : null,
          au: DATE.test(param(sp, "au") ?? "") ? param(sp, "au")! : null,
        }
      : bornesPeriode(periode as Periode);
  const type = param(sp, "type");
  const motif = param(sp, "motif");
  const personne = param(sp, "personne");
  const annulees = param(sp, "annulees");
  return {
    periode,
    ...bornes,
    type: type === "E" || type === "D" ? type : undefined,
    motifId: motif && /^\d{1,9}$/.test(motif) ? Number(motif) : undefined,
    personneId: personne && personne.length <= 40 ? personne : undefined,
    annulees: annulees === "afficher" || annulees === "seules" ? annulees : "masquer",
    page: Math.max(1, Number(param(sp, "page")) || 1),
  };
}

/** Paramètres d'URL à conserver (pagination, liens d'export). */
export function paramsFiltres(sp: Sp) {
  const garder = ["periode", "du", "au", "an", "type", "motif", "personne", "annulees"];
  return Object.fromEntries(garder.map((k) => [k, param(sp, k)]).filter(([, v]) => v)) as Record<string, string>;
}
