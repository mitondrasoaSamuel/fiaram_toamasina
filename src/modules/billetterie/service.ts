import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { aujourdhui, depuisDateDb, versDateDb } from "@/lib/dates";
import type { Db } from "@/lib/db-factory";
import { DomainError } from "@/lib/errors";
import { verrouiller } from "@/lib/locks";
import { bornesPage, construirePage } from "@/lib/pagination";
import {
  BILLETS_MAX_EVENEMENT,
  type Attribution,
  type FiltresBillets,
  type NouvelEvenement,
} from "./schemas";

/** Taille de page de la liste des billets (écran de contrôle à l'entrée). */
export const TAILLE_PAGE_BILLETS = 50;

const selectBillet = {
  id: true,
  numero: true,
  statut: true,
  payeAt: true,
  montantPaye: true,
  consommeAt: true,
  versementId: true,
  type: { select: { id: true, libelle: true, prix: true } },
  personne: {
    select: { id: true, nom: true, telephone: true, sampana: { select: { sampana: { select: { id: true, libelle: true } } } } },
  },
  _count: { select: { impressions: true } },
} satisfies Prisma.BilletSelect;

export type TicketImprimable = {
  billetId: string;
  numero: number;
  type: string | null;
  prix: number;
  evenement: string;
  date: string;
  personne: string;
  consommeAt: Date;
  duplicata: boolean;
};

async function evenementOuvert(tx: Db, evenementId: string) {
  const e = await tx.evenement.findUnique({ where: { id: evenementId } });
  if (!e) throw new DomainError("introuvable");
  return e;
}

/** Recharge les billets demandés et vérifie qu'ils appartiennent tous à l'événement. */
async function billetsDe(tx: Db, evenementId: string, billetIds: string[]) {
  const uniques = [...new Set(billetIds)];
  const billets = await tx.billet.findMany({
    where: { id: { in: uniques }, evenementId },
    include: { type: true, evenement: true, personne: { select: { nom: true } } },
    orderBy: { numero: "asc" },
  });
  if (billets.length !== uniques.length) throw new DomainError("billetInconnu");
  return billets;
}

function tickets(
  billets: { id: string; numero: number; consommeAt: Date | null; type: { libelle: string | null; prix: number }; evenement: { libelle: string; date: Date }; personne: { nom: string } | null }[],
  duplicata: boolean,
): TicketImprimable[] {
  return billets.map((b) => ({
    billetId: b.id,
    numero: b.numero,
    type: b.type.libelle,
    prix: b.type.prix,
    evenement: b.evenement.libelle,
    date: depuisDateDb(b.evenement.date),
    personne: b.personne?.nom ?? "",
    consommeAt: b.consommeAt!,
    duplicata,
  }));
}

export function creerBilletterieService(db: PrismaClient) {
  return {
    // ——— Événements ———

    async listerEvenements({ archives = false, q }: { archives?: boolean; q?: string } = {}) {
      const recherche = q?.trim();
      const evenements = await db.evenement.findMany({
        where: { archiveAt: archives ? { not: null } : null, ...(recherche ? { libelle: { contains: recherche } } : {}) },
        orderBy: [{ date: "desc" }, { creeAt: "desc" }],
        select: { id: true, libelle: true, date: true, archiveAt: true },
      });
      const stats = await db.billet.groupBy({
        by: ["evenementId", "statut"],
        where: { evenementId: { in: evenements.map((e) => e.id) } },
        _count: { _all: true },
      });
      return evenements.map((e) => {
        const n = (s: string) => stats.find((x) => x.evenementId === e.id && x.statut === s)?._count._all ?? 0;
        return {
          ...e,
          total: n("DISPONIBLE") + n("RESERVE") + n("PAYE") + n("CONSOMME"),
          attribues: n("RESERVE") + n("PAYE") + n("CONSOMME"),
          payes: n("PAYE") + n("CONSOMME"),
          consommes: n("CONSOMME"),
        };
      });
    },

    /** Événements proposés dans les listes (non archivés, plus récents d'abord). */
    evenementsActifs: () =>
      db.evenement.findMany({ where: { archiveAt: null }, orderBy: [{ date: "desc" }, { creeAt: "desc" }], select: { id: true, libelle: true, date: true } }),

    obtenirEvenement: (id: string) =>
      db.evenement.findUnique({ where: { id }, include: { types: { orderBy: { numeroDebut: "asc" } } } }),

    async creerEvenement(d: NouvelEvenement, utilisateurId: string) {
      return db.$transaction(
        async (tx) => {
          await verrouiller(tx, "billetterie");
          const e = await tx.evenement.create({
            data: { libelle: d.libelle, date: versDateDb(d.date), creeParId: utilisateurId },
          });
          // Numérotation continue d'un type à l'autre : 1…n1, n1+1…n1+n2, etc.
          let debut = 1;
          for (const [ordre, t] of d.types.entries()) {
            const type = await tx.typeBillet.create({
              data: { evenementId: e.id, libelle: t.libelle, prix: t.prix, quantite: t.quantite, numeroDebut: debut, numeroFin: debut + t.quantite - 1, ordre },
            });
            await tx.billet.createMany({
              data: Array.from({ length: t.quantite }, (_, i) => ({ evenementId: e.id, typeId: type.id, numero: debut + i })),
            });
            debut += t.quantite;
          }
          await audit(tx, { utilisateurId, action: "billet.evenement.creer", entite: "Evenement", entiteId: e.id, apres: d });
          return e;
        },
        { timeout: 60_000 },
      );
    },

    async modifierEvenement(d: { id: string; libelle: string; date: string }, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const avant = await evenementOuvert(tx, d.id);
        await tx.evenement.update({ where: { id: d.id }, data: { libelle: d.libelle, date: versDateDb(d.date) } });
        await audit(tx, {
          utilisateurId,
          action: "billet.evenement.modifier",
          entite: "Evenement",
          entiteId: d.id,
          avant: { libelle: avant.libelle, date: depuisDateDb(avant.date) },
          apres: { libelle: d.libelle, date: d.date },
        });
      });
    },

    /** Ajoute un type (ou un lot) : ses numéros suivent le dernier numéro existant. */
    async ajouterType(d: { evenementId: string; libelle: string | null; prix: number; quantite: number }, utilisateurId: string) {
      return db.$transaction(
        async (tx) => {
          await verrouiller(tx, "billetterie");
          await evenementOuvert(tx, d.evenementId);
          const agg = await tx.typeBillet.aggregate({ where: { evenementId: d.evenementId }, _max: { numeroFin: true, ordre: true } });
          const debut = (agg._max.numeroFin ?? 0) + 1;
          if (debut - 1 + d.quantite > BILLETS_MAX_EVENEMENT) throw new DomainError("tropDeBillets");
          const type = await tx.typeBillet.create({
            data: { evenementId: d.evenementId, libelle: d.libelle, prix: d.prix, quantite: d.quantite, numeroDebut: debut, numeroFin: debut + d.quantite - 1, ordre: (agg._max.ordre ?? 0) + 1 },
          });
          await tx.billet.createMany({
            data: Array.from({ length: d.quantite }, (_, i) => ({ evenementId: d.evenementId, typeId: type.id, numero: debut + i })),
          });
          await audit(tx, { utilisateurId, action: "billet.type.ajouter", entite: "Evenement", entiteId: d.evenementId, apres: { ...d, numeroDebut: debut } });
          return type;
        },
        { timeout: 60_000 },
      );
    },

    async archiverEvenement(id: string, archive: boolean, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const r = await tx.evenement.updateMany({ where: { id }, data: { archiveAt: archive ? new Date() : null } });
        if (r.count !== 1) throw new DomainError("introuvable");
        await audit(tx, { utilisateurId, action: archive ? "billet.evenement.archiver" : "billet.evenement.restaurer", entite: "Evenement", entiteId: id });
      });
    },

    /** Chiffres du tableau de bord d'un événement, global et par type. */
    async statistiques(evenementId: string) {
      const [types, parType, recus, nonVerses] = await Promise.all([
        db.typeBillet.findMany({ where: { evenementId }, orderBy: { numeroDebut: "asc" } }),
        db.billet.groupBy({ by: ["typeId", "statut"], where: { evenementId }, _count: { _all: true }, _sum: { montantPaye: true } }),
        db.billet.aggregate({ where: { evenementId, statut: { in: ["PAYE", "CONSOMME"] } }, _sum: { montantPaye: true } }),
        db.billet.aggregate({ where: { evenementId, statut: { in: ["PAYE", "CONSOMME"] }, versementId: null }, _sum: { montantPaye: true }, _count: { _all: true } }),
      ]);
      const lignes = types.map((t) => {
        const n = (s: string) => parType.find((x) => x.typeId === t.id && x.statut === s)?._count._all ?? 0;
        const recu = parType.filter((x) => x.typeId === t.id).reduce((s, x) => s + (x._sum.montantPaye ?? 0), 0);
        const reserves = n("RESERVE");
        return {
          id: t.id,
          libelle: t.libelle,
          prix: t.prix,
          numeroDebut: t.numeroDebut,
          numeroFin: t.numeroFin,
          total: t.quantite,
          restants: n("DISPONIBLE"),
          attribues: reserves + n("PAYE") + n("CONSOMME"),
          reserves,
          payes: n("PAYE") + n("CONSOMME"),
          consommes: n("CONSOMME"),
          recu,
          resteAEncaisser: reserves * t.prix,
        };
      });
      const somme = (k: "total" | "restants" | "attribues" | "reserves" | "payes" | "consommes" | "resteAEncaisser") =>
        lignes.reduce((s, l) => s + l[k], 0);
      return {
        total: somme("total"),
        restants: somme("restants"),
        attribues: somme("attribues"),
        reserves: somme("reserves"),
        payes: somme("payes"),
        consommes: somme("consommes"),
        recu: recus._sum.montantPaye ?? 0,
        resteAEncaisser: somme("resteAEncaisser"),
        nonVerse: nonVerses._sum.montantPaye ?? 0,
        nbNonVerses: nonVerses._count._all,
        parType: lignes,
      };
    },

    // ——— Billets ———

    async listerBillets(f: FiltresBillets) {
      const { skip, take, page } = bornesPage(f.page ?? 1, TAILLE_PAGE_BILLETS);
      const and: Prisma.BilletWhereInput[] = [{ evenementId: f.evenementId }];
      if (f.typeId) and.push({ typeId: f.typeId });
      if (f.statut) and.push({ statut: f.statut });
      if (f.sampanaId) and.push({ personne: { sampana: { some: { sampanaId: f.sampanaId } } } });
      const q = f.q?.trim();
      if (q) {
        if (/^\d{1,6}$/.test(q)) {
          // Numéro exact (ou début de téléphone).
          and.push({ OR: [{ numero: Number(q) }, ...(q.length >= 3 ? [{ personne: { telephone: { contains: q.replace(/^0/, "") } } }] : [])] });
        } else {
          const chiffres = q.replace(/\D/g, "").replace(/^(?:00261|261|0)/, "");
          and.push({
            OR: [{ personne: { nom: { contains: q } } }, ...(chiffres.length >= 3 ? [{ personne: { telephone: { contains: chiffres } } }] : [])],
          });
        }
      }
      const where = { AND: and };
      const [items, total] = await Promise.all([
        db.billet.findMany({ where, select: selectBillet, orderBy: { numero: "asc" }, skip, take }),
        db.billet.count({ where }),
      ]);
      return construirePage(items, total, page, TAILLE_PAGE_BILLETS);
    },

    billetsPersonne(evenementId: string, personneId: string) {
      return db.billet.findMany({ where: { evenementId, personneId }, select: selectBillet, orderBy: { numero: "asc" } });
    },

    /** Attribue les premiers numéros libres du type à la personne (payés ou non). */
    async attribuer(d: Attribution, utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const e = await evenementOuvert(tx, d.evenementId);
        if (e.archiveAt) throw new DomainError("evenementArchive");
        const type = await tx.typeBillet.findFirst({ where: { id: d.typeId, evenementId: d.evenementId } });
        if (!type) throw new DomainError("introuvable");
        const p = await tx.personne.findUnique({ where: { id: d.personneId }, select: { archiveeAt: true } });
        if (!p || p.archiveeAt) throw new DomainError("personneInvalide");

        const libres = await tx.billet.findMany({
          where: { evenementId: d.evenementId, typeId: d.typeId, statut: "DISPONIBLE" },
          orderBy: { numero: "asc" },
          take: d.nombre,
          select: { id: true, numero: true },
        });
        if (libres.length < d.nombre) throw new DomainError("plusAssezDeBillets", { restants: libres.length });

        const maintenant = new Date();
        const r = await tx.billet.updateMany({
          where: { id: { in: libres.map((b) => b.id) }, statut: "DISPONIBLE" },
          data: {
            statut: d.payer ? "PAYE" : "RESERVE",
            personneId: d.personneId,
            attribueAt: maintenant,
            attribueParId: utilisateurId,
            ...(d.payer ? { payeAt: maintenant, payeParId: utilisateurId, montantPaye: type.prix } : {}),
          },
        });
        // Garde-fou : aucun billet ne peut être attribué deux fois.
        if (r.count !== libres.length) throw new DomainError("conflit");
        const numeros = libres.map((b) => b.numero);
        await audit(tx, {
          utilisateurId,
          action: "billet.attribuer",
          entite: "Evenement",
          entiteId: d.evenementId,
          apres: { personneId: d.personneId, typeId: d.typeId, numeros, paye: d.payer },
        });
        return { numeros };
      });
    },

    /** Enregistre le paiement de billets réservés (au prix de leur type). */
    async payer(evenementId: string, billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const billets = await billetsDe(tx, evenementId, billetIds);
        if (billets.some((b) => b.statut !== "RESERVE")) throw new DomainError("billetPasReserve");
        const maintenant = new Date();
        for (const b of billets) {
          const r = await tx.billet.updateMany({
            where: { id: b.id, statut: "RESERVE" },
            data: { statut: "PAYE", payeAt: maintenant, payeParId: utilisateurId, montantPaye: b.type.prix },
          });
          if (r.count !== 1) throw new DomainError("conflit");
        }
        const montant = billets.reduce((s, b) => s + b.type.prix, 0);
        await audit(tx, { utilisateurId, action: "billet.payer", entite: "Evenement", entiteId: evenementId, apres: { numeros: billets.map((b) => b.numero), montant } });
        return { montant, numeros: billets.map((b) => b.numero) };
      });
    },

    /** Remet en vente des billets réservés et non payés. */
    async retirer(evenementId: string, billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const billets = await billetsDe(tx, evenementId, billetIds);
        if (billets.some((b) => b.statut !== "RESERVE")) throw new DomainError("retraitImpossible");
        const r = await tx.billet.updateMany({
          where: { id: { in: billets.map((b) => b.id) }, statut: "RESERVE" },
          data: { statut: "DISPONIBLE", personneId: null, attribueAt: null, attribueParId: null },
        });
        if (r.count !== billets.length) throw new DomainError("conflit");
        await audit(tx, {
          utilisateurId,
          action: "billet.retirer",
          entite: "Evenement",
          entiteId: evenementId,
          avant: billets.map((b) => ({ numero: b.numero, personneId: b.personneId })),
        });
        return { numeros: billets.map((b) => b.numero) };
      });
    },

    /**
     * Consommation définitive de billets payés. Enregistre l'impression
     * originale de chaque ticket et renvoie de quoi les imprimer.
     */
    async consommer(evenementId: string, billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const billets = await billetsDe(tx, evenementId, billetIds);
        if (billets.some((b) => b.statut === "CONSOMME")) throw new DomainError("dejaConsomme");
        if (billets.some((b) => b.statut !== "PAYE")) throw new DomainError("billetNonPaye");
        const maintenant = new Date();
        const r = await tx.billet.updateMany({
          where: { id: { in: billets.map((b) => b.id) }, statut: "PAYE" },
          data: { statut: "CONSOMME", consommeAt: maintenant, consommeParId: utilisateurId },
        });
        if (r.count !== billets.length) throw new DomainError("conflit");
        await tx.impressionTicket.createMany({ data: billets.map((b) => ({ billetId: b.id, duplicata: false, parId: utilisateurId })) });
        await audit(tx, { utilisateurId, action: "billet.consommer", entite: "Evenement", entiteId: evenementId, apres: { numeros: billets.map((b) => b.numero) } });
        return tickets(billets.map((b) => ({ ...b, consommeAt: maintenant })), false);
      });
    },

    /** Réimpression : toujours marquée DUPLICATA et journalisée. */
    async reimprimer(billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        const uniques = [...new Set(billetIds)];
        const billets = await tx.billet.findMany({
          where: { id: { in: uniques } },
          include: { type: true, evenement: true, personne: { select: { nom: true } } },
          orderBy: { numero: "asc" },
        });
        if (billets.length !== uniques.length) throw new DomainError("billetInconnu");
        if (billets.some((b) => b.statut !== "CONSOMME")) throw new DomainError("billetNonConsomme");
        await tx.impressionTicket.createMany({ data: billets.map((b) => ({ billetId: b.id, duplicata: true, parId: utilisateurId })) });
        await audit(tx, {
          utilisateurId,
          action: "billet.reimprimer",
          entite: "Billet",
          apres: billets.map((b) => ({ evenementId: b.evenementId, numero: b.numero })),
        });
        return tickets(billets, true);
      });
    },

    /**
     * « Verser en caisse » : un encaissement regroupant les paiements pas
     * encore versés. Chaque billet n'est versé qu'une fois.
     */
    async verser(evenementId: string, utilisateurId: string) {
      return db.$transaction(async (tx) => {
        // Toujours dans cet ordre : billetterie puis caisse.
        await verrouiller(tx, "billetterie");
        await verrouiller(tx, "caisse");
        const e = await evenementOuvert(tx, evenementId);
        const billets = await tx.billet.findMany({
          where: { evenementId, statut: { in: ["PAYE", "CONSOMME"] }, versementId: null },
          select: { id: true, montantPaye: true },
        });
        const montant = billets.reduce((s, b) => s + (b.montantPaye ?? 0), 0);
        if (billets.length === 0 || montant <= 0) throw new DomainError("rienAVerser");

        const libelle = `Billetterie : ${e.libelle}`.slice(0, 160);
        const motif = (await tx.motif.findUnique({ where: { libelle } })) ?? (await tx.motif.create({ data: { libelle } }));
        if (!motif.actif) await tx.motif.update({ where: { id: motif.id }, data: { actif: true } });

        const operation = await tx.operation.create({
          data: {
            date: versDateDb(aujourdhui()),
            type: "E",
            montant,
            motifId: motif.id,
            fanamarinana: `${billets.length} billet(s) — ${e.libelle} (${depuisDateDb(e.date).split("-").reverse().join("/")})`.slice(0, 500),
            origine: "VERSEMENT_BILLETTERIE",
            creeParId: utilisateurId,
          },
          select: { id: true, numero: true },
        });
        const versement = await tx.versement.create({
          data: { evenementId, operationId: operation.id, montant, nbBillets: billets.length, creeParId: utilisateurId },
        });
        const r = await tx.billet.updateMany({
          where: { id: { in: billets.map((b) => b.id) }, versementId: null },
          data: { versementId: versement.id },
        });
        if (r.count !== billets.length) throw new DomainError("conflit");
        await audit(tx, {
          utilisateurId,
          action: "billet.verser",
          entite: "Versement",
          entiteId: versement.id,
          apres: { evenementId, operationNumero: operation.numero, montant, nbBillets: billets.length },
        });
        return { numero: operation.numero, montant, nbBillets: billets.length };
      });
    },

    versements: (evenementId: string) =>
      db.versement.findMany({
        where: { evenementId },
        orderBy: { creeAt: "desc" },
        include: { operation: { select: { numero: true, date: true } } },
      }),
  };
}

export type BilletterieService = ReturnType<typeof creerBilletterieService>;
