import { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/db-factory";
import { versDateDb } from "@/lib/dates";
import type { FiltresCaisse } from "./schemas";

/**
 * Solde courant : somme signée des opérations non annulées dans l'ordre
 * chronologique (date, puis numéro de saisie).
 */
const SOLDE_COURANT = Prisma.sql`
  SELECT id, date, numero,
    CAST(SUM(IF(annuleeAt IS NULL, IF(type = 'E', montant, -montant), 0))
      OVER (ORDER BY date, numero) AS SIGNED) AS s
  FROM Operation`;

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function whereOperations(f: FiltresCaisse): Prisma.OperationWhereInput {
  const date: Prisma.DateTimeFilter = {};
  if (f.du) date.gte = versDateDb(f.du);
  if (f.au) date.lte = versDateDb(f.au);
  return {
    ...(f.du || f.au ? { date } : {}),
    ...(f.type ? { type: f.type } : {}),
    ...(f.motifId ? { motifId: f.motifId } : {}),
    ...(f.personneId ? { personneId: f.personneId } : {}),
    ...((f.annulees ?? "masquer") === "masquer" ? { annuleeAt: null } : f.annulees === "seules" ? { annuleeAt: { not: null } } : {}),
  };
}

export const selectOperation = {
  id: true,
  numero: true,
  date: true,
  type: true,
  montant: true,
  fanamarinana: true,
  origine: true,
  annuleeAt: true,
  motifAnnulation: true,
  creeAt: true,
  motif: { select: { id: true, libelle: true } },
  personne: { select: { id: true, nom: true } },
  signature: { select: { nomSignataire: true, signeeAt: true } },
  annuleePar: { select: { nom: true } },
  creePar: { select: { nom: true } },
} satisfies Prisma.OperationSelect;

export const comptaRepository = {
  /** Solde global (opérations non annulées), toutes dates. */
  async solde(db: Db): Promise<number> {
    const [e, d] = await Promise.all([
      db.operation.aggregate({ where: { type: "E", annuleeAt: null }, _sum: { montant: true } }),
      db.operation.aggregate({ where: { type: "D", annuleeAt: null }, _sum: { montant: true } }),
    ]);
    return (e._sum.montant ?? 0) - (d._sum.montant ?? 0);
  },

  /** Totaux d'une période (bornes inclusives, AAAA-MM-JJ). */
  async totaux(db: Db, du: string | null, au: string | null) {
    return comptaRepository.totauxFiltres(db, { du, au });
  },

  async totauxFiltres(db: Db, f: FiltresCaisse) {
    const rows = await db.operation.groupBy({
      by: ["type"],
      where: { ...whereOperations(f), annuleeAt: null },
      _sum: { montant: true },
      _count: { _all: true },
    });
    const get = (t: "E" | "D") => rows.find((r) => r.type === t);
    return {
      encaissements: get("E")?._sum.montant ?? 0,
      decaissements: get("D")?._sum.montant ?? 0,
      nombre: (get("E")?._count._all ?? 0) + (get("D")?._count._all ?? 0),
    };
  },

  /** Solde courant (« vola sisa ») après chacune des opérations demandées. */
  async soldesApres(db: Db, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await db.$queryRaw<{ id: string; s: bigint | number }[]>`
      SELECT id, s FROM (${SOLDE_COURANT}) t WHERE id IN (${Prisma.join(ids)})`;
    return new Map(rows.map((r) => [r.id, Number(r.s)]));
  },

  /**
   * Plus petit solde atteint si l'on insère une opération datée `date`
   * (placée après toutes celles du même jour) — avant d'en tenir compte.
   * Une sortie de montant m est possible si ce minimum est ≥ m.
   */
  async minSoldePourInsertion(db: Db, date: string): Promise<number> {
    const [r] = await db.$queryRaw<{ avant: unknown; apres: unknown }[]>`
      WITH t AS (${SOLDE_COURANT})
      SELECT
        (SELECT s FROM t WHERE date <= ${date} ORDER BY date DESC, numero DESC LIMIT 1) AS avant,
        (SELECT MIN(s) FROM t WHERE date > ${date}) AS apres`;
    const avant = n(r?.avant) ?? 0;
    const apres = n(r?.apres);
    return apres === null ? avant : Math.min(avant, apres);
  },

  /** Plus petit solde atteint à partir de l'opération (date, numero) incluse. */
  async minSoldeDepuis(db: Db, date: string, numero: number): Promise<number> {
    const [r] = await db.$queryRaw<{ m: unknown }[]>`
      WITH t AS (${SOLDE_COURANT})
      SELECT MIN(s) AS m FROM t WHERE date > ${date} OR (date = ${date} AND numero >= ${numero})`;
    return n(r?.m) ?? 0;
  },
};
