import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { aujourdhui, depuisDateDb, versDateDb } from "@/lib/dates";
import type { Db } from "@/lib/db-factory";
import { DomainError } from "@/lib/errors";
import { decoderImage } from "@/lib/images";
import { verrouiller } from "@/lib/locks";
import { SIGNATURE_TAILLE_MAX } from "@/modules/comptabilite/schemas";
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
  responsable: { select: { id: true, nom: true, telephone: true } },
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
  /** Responsable (vendeur) du billet, s'il y en a un. */
  responsable: string | null;
  /** Consommé avant paiement : le ticket le signale. */
  nonPaye: boolean;
  consommeAt: Date;
  duplicata: boolean;
};

/** Billet consommé sans avoir été payé (argent à réclamer à l'acheteur ou au responsable). */
export const estConsommeNonPaye = (b: { statut: string; payeAt: Date | null }) => b.statut === "CONSOMME" && !b.payeAt;

/** « 1–10, 15, 20–22 » : numéros regroupés en tranches continues. */
export function tranches(numeros: number[]): { de: number; a: number }[] {
  const tries = [...numeros].sort((x, y) => x - y);
  const res: { de: number; a: number }[] = [];
  for (const n of tries) {
    const d = res.at(-1);
    if (d && n === d.a + 1) d.a = n;
    else res.push({ de: n, a: n });
  }
  return res;
}

async function evenementOuvert(tx: Db, evenementId: string) {
  const e = await tx.evenement.findUnique({ where: { id: evenementId } });
  if (!e) throw new DomainError("introuvable");
  return e;
}

export type Cloture = { nom: string; signature: string; remarque: string | null };

type PreuveCloture = { nom: string; image: Uint8Array<ArrayBuffer>; remarque: string | null };

function octetsPng(source: Uint8Array): Uint8Array<ArrayBuffer> {
  const copie = new Uint8Array(source.byteLength);
  copie.set(source);
  return copie;
}

function lireCloture(cloture?: Cloture): PreuveCloture {
  const nom = cloture?.nom.trim() ?? "";
  if (nom.length < 2 || !cloture?.signature) throw new DomainError("clotureSignatureRequise");
  const image = decoderImage(cloture.signature, ["image/png"], SIGNATURE_TAILLE_MAX);
  return { nom, image: octetsPng(image.octets), remarque: cloture.remarque?.trim() || null };
}

/** Texte du versement, avec la preuve de clôture quand elle existe. */
function preuveVersement(nb: number, libelle: string, date: Date, preuve?: PreuveCloture, mention?: string) {
  const jour = depuisDateDb(date).split("-").reverse().join("/");
  const base = `${nb} billet(s) — ${libelle} (${jour})`;
  if (!preuve) return base.slice(0, 500);
  const qui = mention ? `${mention} : ${preuve.nom}` : preuve.nom;
  return [base, qui, preuve.remarque].filter(Boolean).join(" — ").slice(0, 500);
}

/**
 * Verse en caisse les paiements pas encore versés. Les verrous billetterie
 * puis caisse doivent déjà être pris. Renvoie null s'il n'y a rien à verser.
 */
async function verserDans(tx: Db, evenementId: string, utilisateurId: string, preuve?: PreuveCloture, mention?: string) {
  const e = await evenementOuvert(tx, evenementId);
  const billets = await tx.billet.findMany({
    where: { evenementId, payeAt: { not: null }, versementId: null },
    select: { id: true, montantPaye: true },
  });
  const montant = billets.reduce((s, b) => s + (b.montantPaye ?? 0), 0);
  if (billets.length === 0 || montant <= 0) return null;

  const libelle = `Billetterie : ${e.libelle}`.slice(0, 160);
  const motif = (await tx.motif.findUnique({ where: { libelle } })) ?? (await tx.motif.create({ data: { libelle } }));
  if (!motif.actif) await tx.motif.update({ where: { id: motif.id }, data: { actif: true } });

  const operation = await tx.operation.create({
    data: {
      date: versDateDb(aujourdhui()),
      type: "E",
      montant,
      motifId: motif.id,
      fanamarinana: preuveVersement(billets.length, e.libelle, e.date, preuve, mention),
      origine: "VERSEMENT_BILLETTERIE",
      creeParId: utilisateurId,
      ...(preuve ? { signature: { create: { nomSignataire: preuve.nom, image: preuve.image } } } : {}),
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
}

/** Recharge les billets demandés et vérifie qu'ils appartiennent tous à l'événement. */
async function billetsDe(tx: Db, evenementId: string, billetIds: string[]) {
  const uniques = [...new Set(billetIds)];
  const billets = await tx.billet.findMany({
    where: { id: { in: uniques }, evenementId },
    include: { type: true, evenement: true, personne: { select: { nom: true } }, responsable: { select: { nom: true } } },
    orderBy: { numero: "asc" },
  });
  if (billets.length !== uniques.length) throw new DomainError("billetInconnu");
  return billets;
}

function tickets(
  billets: {
    id: string;
    numero: number;
    consommeAt: Date | null;
    payeAt: Date | null;
    type: { libelle: string | null; prix: number };
    evenement: { libelle: string; date: Date };
    personne: { nom: string } | null;
    responsable: { nom: string } | null;
  }[],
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
    responsable: b.responsable?.nom ?? null,
    nonPaye: !b.payeAt,
    consommeAt: b.consommeAt!,
    duplicata,
  }));
}

type Lot = { id: string; evenementId: string; libelle: string | null; prix: number };

/** Les lots vendus sous le même nom au même prix : un seul stock pour l'acheteur. */
const lotsDuMemePrix = (tx: Db, t: Lot) =>
  tx.typeBillet.findMany({ where: { evenementId: t.evenementId, libelle: t.libelle, prix: t.prix }, select: { id: true } });

/**
 * Crée des billets à la suite du dernier numéro. Ils prolongent le dernier lot
 * s'il a le même nom et le même prix, sinon ils forment un nouveau lot.
 */
async function creerBillets(tx: Db, modele: Lot, quantite: number, responsableId: string | null) {
  const { evenementId, libelle, prix } = modele;
  const dernier = await tx.typeBillet.findFirst({ where: { evenementId }, orderBy: { numeroDebut: "desc" } });
  if (!dernier) throw new DomainError("introuvable");
  const debut = dernier.numeroFin + 1;
  const fin = dernier.numeroFin + quantite;
  if (fin > BILLETS_MAX_EVENEMENT) throw new DomainError("tropDeBillets");
  let typeId = dernier.id;
  if (dernier.libelle === libelle && dernier.prix === prix) {
    await tx.typeBillet.update({ where: { id: typeId }, data: { quantite: { increment: quantite }, numeroFin: fin } });
  } else {
    const ordre = (await tx.typeBillet.aggregate({ where: { evenementId }, _max: { ordre: true } }))._max.ordre ?? 0;
    typeId = (
      await tx.typeBillet.create({ data: { evenementId, libelle, prix, quantite, numeroDebut: debut, numeroFin: fin, ordre: ordre + 1 } })
    ).id;
  }
  await tx.billet.createMany({
    data: Array.from({ length: quantite }, (_, i) => ({ evenementId, typeId, numero: debut + i, responsableId })),
  });
  return tx.billet.findMany({
    where: { evenementId, numero: { gte: debut, lte: fin } },
    select: { id: true, numero: true },
    orderBy: { numero: "asc" },
  });
}

export function creerBilletterieService(db: PrismaClient) {
  const service = {
    // ——— Événements ———

    async listerEvenements({ archives = false, q }: { archives?: boolean; q?: string } = {}) {
      const recherche = q?.trim();
      const evenements = await db.evenement.findMany({
        where: { archiveAt: archives ? { not: null } : null, ...(recherche ? { libelle: { contains: recherche } } : {}) },
        orderBy: [{ date: "desc" }, { creeAt: "desc" }],
        select: { id: true, libelle: true, date: true, archiveAt: true },
      });
      const ids = evenements.map((e) => e.id);
      const [stats, payes, nonPayes] = await Promise.all([
        db.billet.groupBy({ by: ["evenementId", "statut"], where: { evenementId: { in: ids } }, _count: { _all: true } }),
        // Payé = paiement enregistré (un billet consommé ne l'est pas forcément).
        db.billet.groupBy({ by: ["evenementId"], where: { evenementId: { in: ids }, payeAt: { not: null } }, _count: { _all: true } }),
        db.billet.groupBy({ by: ["evenementId"], where: { evenementId: { in: ids }, statut: "CONSOMME", payeAt: null }, _count: { _all: true } }),
      ]);
      return evenements.map((e) => {
        const n = (s: string) => stats.find((x) => x.evenementId === e.id && x.statut === s)?._count._all ?? 0;
        return {
          ...e,
          total: n("DISPONIBLE") + n("RESERVE") + n("PAYE") + n("CONSOMME"),
          attribues: n("RESERVE") + n("PAYE") + n("CONSOMME"),
          payes: payes.find((x) => x.evenementId === e.id)?._count._all ?? 0,
          consommes: n("CONSOMME"),
          consommesNonPayes: nonPayes.find((x) => x.evenementId === e.id)?._count._all ?? 0,
        };
      });
    },

    /** Événements proposés dans les listes (non archivés, plus récents d'abord). */
    evenementsActifs: () =>
      db.evenement.findMany({ where: { archiveAt: null }, orderBy: [{ date: "desc" }, { creeAt: "desc" }], select: { id: true, libelle: true, date: true } }),

    obtenirEvenement: (id: string) =>
      db.evenement.findUnique({
        where: { id },
        select: {
          id: true,
          libelle: true,
          date: true,
          archiveAt: true,
          creeAt: true,
          creeParId: true,
          clotureNom: true,
          clotureRemarque: true,
          types: { orderBy: { numeroDebut: "asc" } },
        },
      }),

    signatureCloture: (id: string) =>
      db.evenement.findUnique({ where: { id }, select: { clotureSignature: true, clotureNom: true } }),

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

    /**
     * Clôture : l'argent déjà payé et pas encore versé part en caisse, avec
     * le nom et la signature de la personne qui clôture. La réouverture
     * ne touche pas à la caisse.
     */
    async archiverEvenement(id: string, archive: boolean, utilisateurId: string, cloture?: Cloture) {
      const preuve = archive ? lireCloture(cloture) : null;
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        if (archive) await verrouiller(tx, "caisse");
        const e = await tx.evenement.findUnique({ where: { id }, select: { id: true, archiveAt: true } });
        if (!e) throw new DomainError("introuvable");
        const versement = archive && preuve ? await verserDans(tx, id, utilisateurId, preuve, "Clôture") : null;
        await tx.evenement.update({
          where: { id },
          data: archive
            ? { archiveAt: new Date(), clotureNom: preuve!.nom, clotureRemarque: preuve!.remarque, clotureSignature: preuve!.image }
            : { archiveAt: null },
        });
        await audit(tx, {
          utilisateurId,
          action: archive ? "billet.evenement.archiver" : "billet.evenement.restaurer",
          entite: "Evenement",
          entiteId: id,
          apres: archive ? { nom: preuve!.nom, remarque: preuve!.remarque, verse: versement?.montant ?? 0 } : undefined,
        });
        return versement;
      });
    },

    /** Chiffres du tableau de bord d'un événement, global et par type. */
    async statistiques(evenementId: string) {
      const paye = { payeAt: { not: null } } satisfies Prisma.BilletWhereInput;
      const [types, parType, nonPayesParType, payesParType, recus, nonVerses] = await Promise.all([
        db.typeBillet.findMany({ where: { evenementId }, orderBy: { numeroDebut: "asc" } }),
        db.billet.groupBy({ by: ["typeId", "statut"], where: { evenementId }, _count: { _all: true }, _sum: { montantPaye: true } }),
        db.billet.groupBy({ by: ["typeId"], where: { evenementId, statut: "CONSOMME", payeAt: null }, _count: { _all: true } }),
        db.billet.groupBy({ by: ["typeId"], where: { evenementId, ...paye }, _count: { _all: true } }),
        db.billet.aggregate({ where: { evenementId, ...paye }, _sum: { montantPaye: true } }),
        db.billet.aggregate({ where: { evenementId, ...paye, versementId: null }, _sum: { montantPaye: true }, _count: { _all: true } }),
      ]);
      const lignes = types.map((t) => {
        const n = (s: string) => parType.find((x) => x.typeId === t.id && x.statut === s)?._count._all ?? 0;
        const recu = parType.filter((x) => x.typeId === t.id).reduce((s, x) => s + (x._sum.montantPaye ?? 0), 0);
        const reserves = n("RESERVE");
        const consommesNonPayes = nonPayesParType.find((x) => x.typeId === t.id)?._count._all ?? 0;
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
          payes: payesParType.find((x) => x.typeId === t.id)?._count._all ?? 0,
          consommes: n("CONSOMME"),
          consommesNonPayes,
          recu,
          // Réservés + consommés sans paiement : l'argent reste à encaisser.
          resteAEncaisser: (reserves + consommesNonPayes) * t.prix,
        };
      });
      const somme = (k: "total" | "restants" | "attribues" | "reserves" | "payes" | "consommes" | "consommesNonPayes" | "resteAEncaisser") =>
        lignes.reduce((s, l) => s + l[k], 0);
      return {
        total: somme("total"),
        restants: somme("restants"),
        attribues: somme("attribues"),
        reserves: somme("reserves"),
        payes: somme("payes"),
        consommes: somme("consommes"),
        consommesNonPayes: somme("consommesNonPayes"),
        montantConsommesNonPayes: lignes.reduce((s, l) => s + l.consommesNonPayes * l.prix, 0),
        recu: recus._sum.montantPaye ?? 0,
        resteAEncaisser: somme("resteAEncaisser"),
        nonVerse: nonVerses._sum.montantPaye ?? 0,
        nbNonVerses: nonVerses._count._all,
        parType: lignes,
      };
    },

    /** Totaux de tous les événements en cours, et argent encore hors caisse. */
    async tableauDeBord() {
      const evenements = await service.listerEvenements();
      const lignes = await Promise.all(
        evenements.map(async (e) => {
          const st = await service.statistiques(e.id);
          return { ...e, recu: st.recu, resteAEncaisser: st.resteAEncaisser, nonVerse: st.nonVerse, total: st.total, attribues: st.attribues, payes: st.payes, consommes: st.consommes, restants: st.restants };
        }),
      );
      const somme = (k: "recu" | "resteAEncaisser" | "nonVerse" | "total" | "attribues" | "payes" | "consommes" | "restants") =>
        lignes.reduce((s, l) => s + l[k], 0);
      const clos = await db.billet.aggregate({
        where: { payeAt: { not: null }, versementId: null, evenement: { archiveAt: { not: null } } },
        _sum: { montantPaye: true },
      });
      return {
        evenements: lignes,
        recu: somme("recu"),
        resteAEncaisser: somme("resteAEncaisser"),
        nonVerse: somme("nonVerse"),
        nonVerseClos: clos._sum.montantPaye ?? 0,
        total: somme("total"),
        attribues: somme("attribues"),
        payes: somme("payes"),
        consommes: somme("consommes"),
        restants: somme("restants"),
      };
    },

    // ——— Billets ———

    async listerBillets(f: FiltresBillets) {
      const { skip, take, page } = bornesPage(f.page ?? 1, TAILLE_PAGE_BILLETS);
      const and: Prisma.BilletWhereInput[] = [{ evenementId: f.evenementId }];
      if (f.typeId) {
        const type = await db.typeBillet.findFirst({ where: { id: f.typeId, evenementId: f.evenementId } });
        const lots = type ? await lotsDuMemePrix(db, type) : [];
        and.push({ typeId: { in: lots.map((l) => l.id) } });
      }
      if (f.statut === "CONSOMME_NON_PAYE") and.push({ statut: "CONSOMME", payeAt: null });
      else if (f.statut) and.push({ statut: f.statut });
      if (f.responsableId === "aucun") and.push({ responsableId: null });
      else if (f.responsableId) and.push({ responsableId: f.responsableId });
      if (f.sampanaId) and.push({ personne: { sampana: { some: { sampanaId: f.sampanaId } } } });
      const q = f.q?.trim();
      if (q) {
        if (/^\d{1,6}$/.test(q)) {
          // Numéro exact (ou début de téléphone).
          and.push({ OR: [{ numero: Number(q) }, ...(q.length >= 3 ? [{ personne: { telephone: { contains: q.replace(/^0/, "") } } }] : [])] });
        } else {
          const chiffres = q.replace(/\D/g, "").replace(/^(?:00261|261|0)/, "");
          and.push({
            OR: [
              { personne: { nom: { contains: q } } },
              { responsable: { nom: { contains: q } } },
              ...(chiffres.length >= 3 ? [{ personne: { telephone: { contains: chiffres } } }] : []),
            ],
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

    /**
     * Attribue des billets d'un prix donné à une personne (payés ou non), sans
     * jamais bloquer faute de stock :
     *  1. les billets libres du stock choisi (sans responsable, ou ceux du responsable) ;
     *  2. pour un responsable à court, des billets libres sans responsable, qui lui sont confiés ;
     *  3. s'il n'en reste aucun, de nouveaux billets à la suite de la numérotation.
     */
    async attribuer(d: Attribution, utilisateurId: string) {
      return db.$transaction(
        async (tx) => {
          await verrouiller(tx, "billetterie");
          const e = await evenementOuvert(tx, d.evenementId);
          if (e.archiveAt) throw new DomainError("evenementArchive");
          const type = await tx.typeBillet.findFirst({ where: { id: d.typeId, evenementId: d.evenementId } });
          if (!type) throw new DomainError("introuvable");
          const p = await tx.personne.findUnique({ where: { id: d.personneId }, select: { archiveeAt: true } });
          if (!p || p.archiveeAt) throw new DomainError("personneInvalide");
          const responsableId = d.responsableId ?? null;
          if (responsableId && !(await tx.personne.findUnique({ where: { id: responsableId }, select: { id: true } }))) {
            throw new DomainError("personneInvalide");
          }

          const lots = (await lotsDuMemePrix(tx, type)).map((l) => l.id);
          const libres = (de: string | null, take: number) =>
            tx.billet.findMany({
              where: { evenementId: d.evenementId, typeId: { in: lots }, statut: "DISPONIBLE", responsableId: de },
              orderBy: { numero: "asc" },
              take,
              select: { id: true, numero: true },
            });
          const duStock = await libres(responsableId, d.nombre);

          let confies: typeof duStock = [];
          if (responsableId && duStock.length < d.nombre) {
            confies = await libres(null, d.nombre - duStock.length);
            if (confies.length) {
              await tx.billet.updateMany({ where: { id: { in: confies.map((b) => b.id) } }, data: { responsableId } });
            }
          }
          const manque = d.nombre - duStock.length - confies.length;
          const crees = manque > 0 ? await creerBillets(tx, type, manque, responsableId) : [];

          const pris = [...duStock, ...confies, ...crees].sort((a, b) => a.numero - b.numero);
          const maintenant = new Date();
          const r = await tx.billet.updateMany({
            where: { id: { in: pris.map((b) => b.id) }, statut: "DISPONIBLE" },
            data: {
              statut: d.payer ? "PAYE" : "RESERVE",
              personneId: d.personneId,
              attribueAt: maintenant,
              attribueParId: utilisateurId,
              ...(d.payer ? { payeAt: maintenant, payeParId: utilisateurId, montantPaye: type.prix } : {}),
            },
          });
          // Garde-fou : aucun billet ne peut être attribué deux fois.
          if (r.count !== d.nombre) throw new DomainError("conflit");
          const resultat = {
            numeros: pris.map((b) => b.numero),
            /** Billets libres sans responsable, confiés au responsable à cette occasion. */
            confies: confies.map((b) => b.numero),
            /** Billets qui n'existaient pas encore. */
            crees: crees.map((b) => b.numero),
          };
          await audit(tx, {
            utilisateurId,
            action: "billet.attribuer",
            entite: "Evenement",
            entiteId: d.evenementId,
            apres: { personneId: d.personneId, typeId: d.typeId, responsableId, paye: d.payer, ...resultat },
          });
          return resultat;
        },
        { timeout: 60_000 },
      );
    },

    /**
     * Billets libres par prix (les lots de même nom et de même prix comptent
     * ensemble) et par stock : « eglise » ou l'identifiant d'un responsable.
     */
    async stockParPrix(evenementId: string) {
      const [lots, groupes] = await Promise.all([
        db.typeBillet.findMany({ where: { evenementId }, orderBy: { numeroDebut: "asc" } }),
        db.billet.groupBy({ by: ["typeId", "responsableId"], where: { evenementId, statut: "DISPONIBLE" }, _count: { _all: true } }),
      ]);
      const types: { id: string; libelle: string | null; prix: number; libres: Record<string, number> }[] = [];
      for (const l of lots) {
        let t = types.find((x) => x.libelle === l.libelle && x.prix === l.prix);
        if (!t) types.push((t = { id: l.id, libelle: l.libelle, prix: l.prix, libres: {} }));
        for (const g of groupes.filter((g) => g.typeId === l.id)) {
          const cle = g.responsableId ?? "eglise";
          t.libres[cle] = (t.libres[cle] ?? 0) + g._count._all;
        }
      }
      return { types, prochainNumero: Math.max(0, ...lots.map((l) => l.numeroFin)) + 1 };
    },

    // ——— Responsables (vendeurs) ———

    /**
     * Confie une tranche de numéros à un responsable, qui les vend.
     * Un billet déjà confié à quelqu'un d'autre n'est pas repris.
     */
    async assignerResponsable(d: { evenementId: string; personneId: string; de: number; a: number }, utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const e = await evenementOuvert(tx, d.evenementId);
        if (e.archiveAt) throw new DomainError("evenementArchive");
        const p = await tx.personne.findUnique({ where: { id: d.personneId }, select: { archiveeAt: true, nom: true } });
        if (!p || p.archiveeAt) throw new DomainError("personneInvalide");
        const max = (await tx.typeBillet.aggregate({ where: { evenementId: d.evenementId }, _max: { numeroFin: true } }))._max.numeroFin ?? 0;
        if (d.de < 1 || d.a > max || d.de > d.a) throw new DomainError("trancheInvalide", { max });

        const dansTranche = { evenementId: d.evenementId, numero: { gte: d.de, lte: d.a } };
        const autres = await tx.billet.findMany({
          where: { ...dansTranche, responsableId: { not: null, notIn: [d.personneId] } },
          select: { numero: true, responsable: { select: { nom: true } } },
          orderBy: { numero: "asc" },
          take: 5,
        });
        if (autres.length) {
          throw new DomainError("dejaResponsable", { numeros: autres.map((b) => b.numero).join(", "), nom: autres[0]!.responsable!.nom });
        }
        const pris = await tx.billet.findMany({
          where: { ...dansTranche, statut: { not: "DISPONIBLE" }, responsableId: null },
          select: { numero: true },
          orderBy: { numero: "asc" },
          take: 5,
        });
        if (pris.length) throw new DomainError("billetDejaPris", { numeros: pris.map((b) => b.numero).join(", ") });
        const r = await tx.billet.updateMany({
          where: { ...dansTranche, responsableId: null, statut: "DISPONIBLE" },
          data: { responsableId: d.personneId },
        });
        await audit(tx, {
          utilisateurId,
          action: "billet.responsable.assigner",
          entite: "Evenement",
          entiteId: d.evenementId,
          apres: { responsableId: d.personneId, nom: p.nom, de: d.de, a: d.a, billets: r.count },
        });
        return { billets: r.count };
      });
    },

    /** Reprend une tranche à un responsable (les billets déjà payés ou consommés sans acheteur restent à lui). */
    async retirerResponsable(d: { evenementId: string; personneId: string; de: number; a: number }, utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        await evenementOuvert(tx, d.evenementId);
        const where = { evenementId: d.evenementId, numero: { gte: d.de, lte: d.a }, responsableId: d.personneId };
        // Sans acheteur, un billet payé ou consommé doit garder son responsable (qui doit l'argent).
        const bloques = await tx.billet.count({ where: { ...where, personneId: null, statut: { in: ["PAYE", "CONSOMME"] } } });
        if (bloques) throw new DomainError("responsableNecessaire", { n: bloques });
        const r = await tx.billet.updateMany({ where, data: { responsableId: null } });
        await audit(tx, {
          utilisateurId,
          action: "billet.responsable.retirer",
          entite: "Evenement",
          entiteId: d.evenementId,
          avant: { responsableId: d.personneId, de: d.de, a: d.a, billets: r.count },
        });
        return { billets: r.count };
      });
    },

    /** Bilan par responsable : ses tranches, ce qu'il a vendu, encaissé et ce qu'il doit encore. */
    async responsables(evenementId: string) {
      const billets = await db.billet.findMany({
        where: { evenementId, responsableId: { not: null } },
        select: { numero: true, statut: true, payeAt: true, montantPaye: true, responsableId: true, type: { select: { prix: true } } },
        orderBy: { numero: "asc" },
      });
      const personnes = await db.personne.findMany({
        where: { id: { in: [...new Set(billets.map((b) => b.responsableId!))] } },
        select: { id: true, nom: true, telephone: true },
      });
      return personnes
        .map((p) => {
          const siens = billets.filter((b) => b.responsableId === p.id);
          const nonPayes = siens.filter((b) => !b.payeAt && (b.statut === "RESERVE" || b.statut === "CONSOMME"));
          return {
            ...p,
            tranches: tranches(siens.map((b) => b.numero)),
            total: siens.length,
            restants: siens.filter((b) => b.statut === "DISPONIBLE").length,
            vendus: siens.filter((b) => b.statut !== "DISPONIBLE").length,
            payes: siens.filter((b) => b.payeAt).length,
            consommesNonPayes: siens.filter(estConsommeNonPaye).length,
            recu: siens.reduce((s, b) => s + (b.montantPaye ?? 0), 0),
            aEncaisser: nonPayes.reduce((s, b) => s + b.type.prix, 0),
          };
        })
        .sort((a, b) => (a.tranches[0]?.de ?? 0) - (b.tranches[0]?.de ?? 0));
    },

    /** Carte des numéros : libres, ou déjà pris (confiés, réservés, payés ou consommés). */
    async carteNumeros(evenementId: string) {
      const billets = await db.billet.findMany({
        where: { evenementId },
        select: { numero: true, statut: true, responsableId: true, responsable: { select: { nom: true } } },
        orderBy: { numero: "asc" },
      });
      const segments: { de: number; a: number; responsableId: string | null; nom: string | null; pris: boolean }[] = [];
      for (const b of billets) {
        const pris = b.statut !== "DISPONIBLE" || !!b.responsableId;
        const d = segments.at(-1);
        if (d && d.responsableId === b.responsableId && d.pris === pris && b.numero === d.a + 1) d.a = b.numero;
        else segments.push({ de: b.numero, a: b.numero, responsableId: b.responsableId, nom: b.responsable?.nom ?? null, pris });
      }
      return segments;
    },

    /** Billets consommés sans paiement : à réclamer à l'acheteur ou au responsable. */
    consommesNonPayes: (evenementId: string) =>
      db.billet.findMany({ where: { evenementId, statut: "CONSOMME", payeAt: null }, select: selectBillet, orderBy: { numero: "asc" } }),

    /**
     * Enregistre le paiement (au prix du type) de billets :
     *  • réservés à un acheteur → payés ;
     *  • confiés à un responsable, sans acheteur → payés (le responsable a réglé) ;
     *  • déjà consommés sans paiement → restent consommés, désormais payés.
     */
    async payer(evenementId: string, billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const billets = await billetsDe(tx, evenementId, billetIds);
        const encaissable = (b: (typeof billets)[number]) =>
          !b.payeAt && (b.statut === "RESERVE" || b.statut === "CONSOMME" || (b.statut === "DISPONIBLE" && !!b.responsableId));
        if (!billets.every(encaissable)) throw new DomainError("billetPasReserve");
        const maintenant = new Date();
        for (const b of billets) {
          const r = await tx.billet.updateMany({
            where: { id: b.id, statut: b.statut, payeAt: null },
            data: {
              ...(b.statut === "CONSOMME" ? {} : { statut: "PAYE" as const }),
              ...(b.statut === "DISPONIBLE" ? { attribueAt: maintenant, attribueParId: utilisateurId } : {}),
              payeAt: maintenant,
              payeParId: utilisateurId,
              montantPaye: b.type.prix,
            },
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
     * Consommation définitive. Enregistre l'impression originale de chaque
     * ticket et renvoie de quoi les imprimer.
     * Un billet non payé ne passe que si on l'accepte explicitement
     * (`nonPayes`) et s'il a un acheteur ou un responsable à qui réclamer l'argent.
     */
    async consommer(evenementId: string, billetIds: string[], utilisateurId: string, { nonPayes = false }: { nonPayes?: boolean } = {}) {
      return db.$transaction(async (tx) => {
        await verrouiller(tx, "billetterie");
        const billets = await billetsDe(tx, evenementId, billetIds);
        if (billets.some((b) => b.statut === "CONSOMME")) throw new DomainError("dejaConsomme");
        const impayes = billets.filter((b) => b.statut !== "PAYE");
        if (impayes.length && !nonPayes) throw new DomainError("billetNonPaye");
        if (impayes.some((b) => !b.personneId && !b.responsableId)) throw new DomainError("billetSansResponsable");
        const maintenant = new Date();
        const r = await tx.billet.updateMany({
          where: { id: { in: billets.map((b) => b.id) }, statut: { in: ["PAYE", "RESERVE", "DISPONIBLE"] } },
          data: { statut: "CONSOMME", consommeAt: maintenant, consommeParId: utilisateurId },
        });
        if (r.count !== billets.length) throw new DomainError("conflit");
        await tx.impressionTicket.createMany({ data: billets.map((b) => ({ billetId: b.id, duplicata: false, parId: utilisateurId })) });
        await audit(tx, {
          utilisateurId,
          action: "billet.consommer",
          entite: "Evenement",
          entiteId: evenementId,
          apres: { numeros: billets.map((b) => b.numero), nonPayes: impayes.map((b) => b.numero) },
        });
        return tickets(billets.map((b) => ({ ...b, consommeAt: maintenant })), false);
      });
    },

    /** Réimpression : toujours marquée DUPLICATA et journalisée. */
    async reimprimer(billetIds: string[], utilisateurId: string) {
      return db.$transaction(async (tx) => {
        const uniques = [...new Set(billetIds)];
        const billets = await tx.billet.findMany({
          where: { id: { in: uniques } },
          include: { type: true, evenement: true, personne: { select: { nom: true } }, responsable: { select: { nom: true } } },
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
     * encore versés. Nom et signature obligatoires. Chaque billet n'est versé qu'une fois.
     */
    async verser(evenementId: string, utilisateurId: string, preuveSaisie?: Cloture) {
      const preuve = lireCloture(preuveSaisie);
      return db.$transaction(async (tx) => {
        // Toujours dans cet ordre : billetterie puis caisse.
        await verrouiller(tx, "billetterie");
        await verrouiller(tx, "caisse");
        const v = await verserDans(tx, evenementId, utilisateurId, preuve);
        if (!v) throw new DomainError("rienAVerser");
        return v;
      });
    },

    versements: (evenementId: string) =>
      db.versement.findMany({
        where: { evenementId },
        orderBy: { creeAt: "desc" },
        include: { operation: { select: { numero: true, date: true } } },
      }),
  };
  return service;
}

export type BilletterieService = ReturnType<typeof creerBilletterieService>;
