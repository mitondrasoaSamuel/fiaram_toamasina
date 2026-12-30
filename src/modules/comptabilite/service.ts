import type { PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { aujourdhui, depuisDateDb, versDateDb } from "@/lib/dates";
import type { Db } from "@/lib/db-factory";
import { DomainError } from "@/lib/errors";
import { decoderImage } from "@/lib/images";
import { verrouiller } from "@/lib/locks";
import { formatAriary } from "@/lib/money";
import { bornesPage, construirePage } from "@/lib/pagination";
import { estViolationUnicite } from "@/lib/prisma-errors";
import { comptaRepository as repo, selectOperation, whereOperations } from "./repository";
import { SIGNATURE_TAILLE_MAX, type FiltresCaisse, type Saisie } from "./schemas";

/** Nombre maximal de lignes d'un export. */
export const EXPORT_MAX = 20_000;

async function resoudreMotif(tx: Db, d: Saisie, utilisateurId: string): Promise<number> {
  if (d.motifId) {
    const m = await tx.motif.findUnique({ where: { id: d.motifId } });
    if (!m || !m.actif) throw new DomainError("motifInvalide");
    return m.id;
  }
  const libelle = d.motifLibelle!;
  // Collation insensible à la casse et aux accents : « dime » retrouve « Dîme ».
  const existant = await tx.motif.findUnique({ where: { libelle } });
  if (existant) {
    if (!existant.actif) throw new DomainError("motifInvalide");
    return existant.id;
  }
  const m = await tx.motif.create({ data: { libelle } });
  await audit(tx, { utilisateurId, action: "compta.motif.creer", entite: "Motif", entiteId: String(m.id), apres: { libelle, source: "caisse" } });
  return m.id;
}

export function creerComptaService(db: PrismaClient) {
  return {
    solde: () => repo.solde(db),

    async lister(f: FiltresCaisse) {
      const { skip, take, page } = bornesPage(f.page ?? 1);
      const where = whereOperations(f);
      const [items, total, totaux] = await Promise.all([
        db.operation.findMany({ where, select: selectOperation, orderBy: [{ date: "desc" }, { numero: "desc" }], skip, take }),
        db.operation.count({ where }),
        repo.totauxFiltres(db, f),
      ]);
      const soldes = await repo.soldesApres(db, items.map((o) => o.id));
      return {
        ...construirePage(
          items.map((o) => ({ ...o, soldeApres: soldes.get(o.id) ?? 0 })),
          total,
          page,
        ),
        totaux,
      };
    },

    /** Toutes les lignes filtrées, dans l'ordre chronologique (exports). */
    async pourExport(f: FiltresCaisse) {
      const where = whereOperations(f);
      const total = await db.operation.count({ where });
      if (total > EXPORT_MAX) throw new DomainError("exportTropGros", { max: EXPORT_MAX });
      const items = await db.operation.findMany({ where, select: selectOperation, orderBy: [{ date: "asc" }, { numero: "asc" }] });
      const soldes = await repo.soldesApres(db, items.map((o) => o.id));
      return {
        items: items.map((o) => ({ ...o, soldeApres: soldes.get(o.id) ?? 0 })),
        totaux: await repo.totauxFiltres(db, f),
      };
    },

    /**
     * Enregistre une opération. Un décaissement ne peut jamais rendre le
     * solde négatif, à aucun moment de l'historique (dates passées comprises).
     */
    async saisir(d: Saisie, utilisateurId: string, origine: "SAISIE" | "IMPORT" = "SAISIE") {
      if (d.date > aujourdhui()) throw new DomainError("dateFuture");
      // Signature facultative ; sans nom saisi, on reprend celui de la personne.
      const signature = d.signature ? decoderImage(d.signature.image, ["image/png"], SIGNATURE_TAILLE_MAX) : null;

      return db.$transaction(async (tx) => {
        await verrouiller(tx, "caisse");
        const motifId = await resoudreMotif(tx, d, utilisateurId);
        if (d.personneId) {
          const p = await tx.personne.findUnique({ where: { id: d.personneId }, select: { archiveeAt: true } });
          if (!p || p.archiveeAt) throw new DomainError("personneInvalide");
        }
        if (d.type === "D") {
          const disponible = await repo.minSoldePourInsertion(tx, d.date);
          if (disponible < d.montant) {
            throw new DomainError("soldeInsuffisant", { solde: formatAriary(Math.max(0, disponible)) });
          }
        }
        const nomSignataire = signature
          ? (d.signature?.nom ?? (d.personneId ? (await tx.personne.findUnique({ where: { id: d.personneId }, select: { nom: true } }))?.nom : null) ?? "—")
          : null;
        const op = await tx.operation.create({
          data: {
            date: versDateDb(d.date),
            type: d.type,
            montant: d.montant,
            motifId,
            personneId: d.personneId,
            fanamarinana: d.fanamarinana,
            origine,
            creeParId: utilisateurId,
            ...(signature
              ? { signature: { create: { nomSignataire: nomSignataire!, image: signature.octets } } }
              : {}),
          },
          select: { id: true, numero: true },
        });
        await audit(tx, {
          utilisateurId,
          action: d.type === "E" ? "compta.encaisser" : "compta.decaisser",
          entite: "Operation",
          entiteId: op.id,
          apres: {
            numero: op.numero,
            date: d.date,
            type: d.type,
            montant: d.montant,
            motifId,
            personneId: d.personneId,
            fanamarinana: d.fanamarinana,
            signataire: nomSignataire,
          },
        });
        return op;
      });
    },

    /** Annule (sans supprimer) : la ligne reste visible, barrée, avec son motif. */
    async annuler(id: string, motif: string, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        await verrouiller(tx, "caisse");
        const op = await tx.operation.findUnique({ where: { id }, include: { versement: { select: { id: true } } } });
        if (!op) throw new DomainError("introuvable");
        if (op.annuleeAt) throw new DomainError("dejaAnnulee");
        if (op.versement) throw new DomainError("operationVersement");
        if (op.type === "E") {
          // Retirer une entrée ne doit pas rendre le solde négatif ensuite.
          const min = await repo.minSoldeDepuis(tx, depuisDateDb(op.date), op.numero);
          if (min < op.montant) throw new DomainError("annulationImpossible");
        }
        await tx.operation.update({
          where: { id },
          data: { annuleeAt: new Date(), annuleeParId: utilisateurId, motifAnnulation: motif },
        });
        await audit(tx, {
          utilisateurId,
          action: "compta.annuler",
          entite: "Operation",
          entiteId: id,
          avant: { numero: op.numero, type: op.type, montant: op.montant },
          apres: { motifAnnulation: motif },
        });
      });
    },

    signature(operationId: string) {
      return db.signature.findUnique({ where: { operationId }, select: { image: true } });
    },

    // ——— Antony ———
    motifsActifs: () => db.motif.findMany({ where: { actif: true }, select: { id: true, libelle: true }, orderBy: { libelle: "asc" } }),

    listerMotifs: () =>
      db.motif.findMany({ orderBy: [{ actif: "desc" }, { libelle: "asc" }], include: { _count: { select: { operations: true } } } }),

    async creerMotif(libelle: string, utilisateurId: string) {
      try {
        return await db.$transaction(async (tx) => {
          const m = await tx.motif.create({ data: { libelle } });
          await audit(tx, { utilisateurId, action: "compta.motif.creer", entite: "Motif", entiteId: String(m.id), apres: { libelle } });
          return m;
        });
      } catch (e) {
        if (estViolationUnicite(e)) throw new DomainError("motifExiste");
        throw e;
      }
    },

    async renommerMotif(id: number, libelle: string, utilisateurId: string) {
      try {
        await db.$transaction(async (tx) => {
          const avant = await tx.motif.findUnique({ where: { id } });
          if (!avant) throw new DomainError("introuvable");
          await tx.motif.update({ where: { id }, data: { libelle } });
          await audit(tx, { utilisateurId, action: "compta.motif.renommer", entite: "Motif", entiteId: String(id), avant: { libelle: avant.libelle }, apres: { libelle } });
        });
      } catch (e) {
        if (estViolationUnicite(e)) throw new DomainError("motifExiste");
        throw e;
      }
    },

    async basculerMotif(id: number, actif: boolean, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const r = await tx.motif.updateMany({ where: { id }, data: { actif } });
        if (r.count !== 1) throw new DomainError("introuvable");
        await audit(tx, { utilisateurId, action: actif ? "compta.motif.activer" : "compta.motif.desactiver", entite: "Motif", entiteId: String(id) });
      });
    },
  };
}

export type ComptaService = ReturnType<typeof creerComptaService>;
