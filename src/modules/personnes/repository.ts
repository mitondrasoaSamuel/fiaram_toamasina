import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/db-factory";
import type { FiltresPersonnes } from "./schemas";

/** Champs listés (sans les octets de la photo). */
export const selectPersonne = {
  id: true,
  nom: true,
  telephone: true,
  fivorimbavaka: true,
  andraikitra: true,
  olomBoahosotra: true,
  autresInfos: true,
  photoMime: true,
  archiveeAt: true,
  modifieAt: true,
  sampana: { select: { sampana: { select: { id: true, libelle: true } } } },
} satisfies Prisma.PersonneSelect;

export type PersonneLigne = Prisma.PersonneGetPayload<{ select: typeof selectPersonne }>;

/**
 * Recherche : nom, fivorimbavaka, andraikitra (insensible à la casse et aux
 * accents grâce à la collation MySQL) et téléphone (par chiffres).
 */
export function wherePersonnes(f: FiltresPersonnes): Prisma.PersonneWhereInput {
  const and: Prisma.PersonneWhereInput[] = [{ archiveeAt: f.archivees ? { not: null } : null }];
  const q = f.q?.trim();
  if (q) {
    const ou: Prisma.PersonneWhereInput[] = [
      { nom: { contains: q } },
      { fivorimbavaka: { contains: q } },
      { andraikitra: { contains: q } },
    ];
    // « 034 12 345 » → « 3412345 », retrouvé dans « +261341234567 »
    const chiffres = q.replace(/\D/g, "").replace(/^(?:00261|261|0)/, "");
    if (chiffres.length >= 3) ou.push({ telephone: { contains: chiffres } });
    and.push({ OR: ou });
  }
  if (f.sampanaId) and.push({ sampana: { some: { sampanaId: f.sampanaId } } });
  return { AND: and };
}

export const personnesRepository = {
  lister(db: Db, f: FiltresPersonnes, skip: number, take: number) {
    return db.personne.findMany({
      where: wherePersonnes(f),
      select: selectPersonne,
      orderBy: [{ nom: "asc" }, { id: "asc" }],
      skip,
      take,
    });
  },

  compter(db: Db, f: FiltresPersonnes) {
    return db.personne.count({ where: wherePersonnes(f) });
  },

  obtenir(db: Db, id: string) {
    return db.personne.findUnique({ where: { id }, select: selectPersonne });
  },

  photo(db: Db, id: string) {
    return db.personne.findUnique({ where: { id }, select: { photo: true, photoMime: true } });
  },

  /** Valeurs déjà saisies, pour l'aide à la saisie. */
  async suggestions(db: Db) {
    const [fiv, and] = await Promise.all([
      db.personne.groupBy({ by: ["fivorimbavaka"], where: { fivorimbavaka: { not: null } }, orderBy: { fivorimbavaka: "asc" } }),
      db.personne.groupBy({ by: ["andraikitra"], where: { andraikitra: { not: null } }, orderBy: { andraikitra: "asc" } }),
    ]);
    return {
      fivorimbavaka: fiv.map((r) => r.fivorimbavaka!).slice(0, 200),
      andraikitra: and.map((r) => r.andraikitra!).slice(0, 200),
    };
  },

  sampanaActifs(db: Db, ids: number[]) {
    return db.sampana.findMany({ where: { id: { in: ids }, actif: true }, select: { id: true } });
  },

  listerSampana(db: Db) {
    return db.sampana.findMany({
      orderBy: [{ ordre: "asc" }, { libelle: "asc" }],
      include: { _count: { select: { personnes: true } } },
    });
  },
};
