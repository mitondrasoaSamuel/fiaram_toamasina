import type { PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { Db } from "@/lib/db-factory";
import { DomainError } from "@/lib/errors";
import { decoderImage, IMAGE_TYPES } from "@/lib/images";
import { bornesPage, construirePage } from "@/lib/pagination";
import { estViolationUnicite } from "@/lib/prisma-errors";
import { personnesRepository as repo, selectPersonne } from "./repository";
import { PHOTO_TAILLE_MAX, type FiltresPersonnes, type PersonneDonnees } from "./schemas";

/** Ce qui est journalisé pour une personne (sans photo). */
function instantane(p: { nom: string; telephone: string | null; fivorimbavaka: string | null; andraikitra: string | null; olomBoahosotra: boolean; autresInfos: string | null; sampana?: { sampana: { libelle: string } }[]; photoMime?: string | null }) {
  return {
    nom: p.nom,
    telephone: p.telephone,
    fivorimbavaka: p.fivorimbavaka,
    andraikitra: p.andraikitra,
    olomBoahosotra: p.olomBoahosotra,
    autresInfos: p.autresInfos,
    sampana: p.sampana?.map((s) => s.sampana.libelle),
    photo: p.photoMime ? "oui" : "non",
  };
}

async function verifierSampana(tx: Db, ids: number[]) {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return uniques;
  const ok = await repo.sampanaActifs(tx, uniques);
  if (ok.length !== uniques.length) throw new DomainError("sampanaInvalide");
  return uniques;
}

function photoDepuis(d: { photo?: string }) {
  if (d.photo === undefined) return undefined;
  if (d.photo === "") return { photo: null, photoMime: null };
  const img = decoderImage(d.photo, IMAGE_TYPES, PHOTO_TAILLE_MAX);
  return { photo: img.octets, photoMime: img.mime };
}

export function creerPersonnesService(db: PrismaClient) {
  return {
    async lister(f: FiltresPersonnes) {
      const { skip, take, page } = bornesPage(f.page ?? 1);
      const [items, total] = await Promise.all([repo.lister(db, f, skip, take), repo.compter(db, f)]);
      return construirePage(items, total, page);
    },

    obtenir(id: string) {
      return repo.obtenir(db, id);
    },

    suggestions() {
      return repo.suggestions(db);
    },

    async creer(d: PersonneDonnees, utilisateurId: string) {
      const photo = photoDepuis(d);
      return db.$transaction(async (tx) => {
        const sampanaIds = await verifierSampana(tx, d.sampanaIds);
        const p = await tx.personne.create({
          data: {
            nom: d.nom,
            telephone: d.telephone,
            fivorimbavaka: d.fivorimbavaka,
            andraikitra: d.andraikitra,
            olomBoahosotra: d.olomBoahosotra,
            autresInfos: d.autresInfos,
            ...photo,
            sampana: { create: sampanaIds.map((sampanaId) => ({ sampanaId })) },
          },
          select: selectPersonne,
        });
        await audit(tx, { utilisateurId, action: "personnes.creer", entite: "Personne", entiteId: p.id, apres: instantane(p) });
        return p;
      });
    },

    async modifier(d: PersonneDonnees & { id: string }, utilisateurId: string) {
      const photo = photoDepuis(d);
      return db.$transaction(async (tx) => {
        const avant = await repo.obtenir(tx, d.id);
        if (!avant) throw new DomainError("introuvable");
        if (avant.archiveeAt) throw new DomainError("personneArchivee");
        const sampanaIds = await verifierSampana(tx, d.sampanaIds);
        await tx.personneSampana.deleteMany({ where: { personneId: d.id } });
        const p = await tx.personne.update({
          where: { id: d.id },
          data: {
            nom: d.nom,
            telephone: d.telephone,
            fivorimbavaka: d.fivorimbavaka,
            andraikitra: d.andraikitra,
            olomBoahosotra: d.olomBoahosotra,
            autresInfos: d.autresInfos,
            ...photo,
            sampana: { create: sampanaIds.map((sampanaId) => ({ sampanaId })) },
          },
          select: selectPersonne,
        });
        await audit(tx, {
          utilisateurId,
          action: "personnes.modifier",
          entite: "Personne",
          entiteId: p.id,
          avant: instantane(avant),
          apres: instantane(p),
        });
        return p;
      });
    },

    /** Création minimale depuis un autre formulaire (caisse, billetterie). */
    async creerRapide(d: { nom: string; telephone: string | null }, utilisateurId: string) {
      return db.$transaction(async (tx) => {
        const p = await tx.personne.create({
          data: { nom: d.nom, telephone: d.telephone },
          select: { id: true, nom: true, telephone: true },
        });
        await audit(tx, { utilisateurId, action: "personnes.creer", entite: "Personne", entiteId: p.id, apres: { ...d, source: "rapide" } });
        return p;
      });
    },

    /** Liste courte pour les listes avec recherche (personnes actives). */
    rechercherRapide(q: string, limite = 8) {
      return db.personne.findMany({
        where: wherePersonnesRapide(q),
        select: { id: true, nom: true, telephone: true, photoMime: true },
        orderBy: { nom: "asc" },
        take: limite,
      });
    },

    async archiver(id: string, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const r = await tx.personne.updateMany({ where: { id, archiveeAt: null }, data: { archiveeAt: new Date() } });
        if (r.count !== 1) throw new DomainError("introuvable");
        await audit(tx, { utilisateurId, action: "personnes.archiver", entite: "Personne", entiteId: id });
      });
    },

    async restaurer(id: string, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const r = await tx.personne.updateMany({ where: { id, archiveeAt: { not: null } }, data: { archiveeAt: null } });
        if (r.count !== 1) throw new DomainError("introuvable");
        await audit(tx, { utilisateurId, action: "personnes.restaurer", entite: "Personne", entiteId: id });
      });
    },

    // ───── Sampana ─────

    listerSampana() {
      return repo.listerSampana(db);
    },

    async creerSampana(libelle: string, utilisateurId: string) {
      try {
        return await db.$transaction(async (tx) => {
          const max = await tx.sampana.aggregate({ _max: { ordre: true } });
          const s = await tx.sampana.create({ data: { libelle, ordre: (max._max.ordre ?? 0) + 1 } });
          await audit(tx, { utilisateurId, action: "personnes.sampana.creer", entite: "Sampana", entiteId: String(s.id), apres: { libelle } });
          return s;
        });
      } catch (e) {
        if (estViolationUnicite(e)) throw new DomainError("sampanaExiste");
        throw e;
      }
    },

    async renommerSampana(id: number, libelle: string, utilisateurId: string) {
      try {
        await db.$transaction(async (tx) => {
          const avant = await tx.sampana.findUnique({ where: { id } });
          if (!avant) throw new DomainError("introuvable");
          await tx.sampana.update({ where: { id }, data: { libelle } });
          await audit(tx, { utilisateurId, action: "personnes.sampana.renommer", entite: "Sampana", entiteId: String(id), avant: { libelle: avant.libelle }, apres: { libelle } });
        });
      } catch (e) {
        if (estViolationUnicite(e)) throw new DomainError("sampanaExiste");
        throw e;
      }
    },

    /** Un sampana désactivé reste sur les fiches existantes mais n'est plus proposé. */
    async basculerSampana(id: number, actif: boolean, utilisateurId: string) {
      await db.$transaction(async (tx) => {
        const r = await tx.sampana.updateMany({ where: { id }, data: { actif } });
        if (r.count !== 1) throw new DomainError("introuvable");
        await audit(tx, { utilisateurId, action: actif ? "personnes.sampana.activer" : "personnes.sampana.desactiver", entite: "Sampana", entiteId: String(id) });
      });
    },
  };
}

function wherePersonnesRapide(q: string) {
  const chiffres = q.replace(/\D/g, "").replace(/^(?:00261|261|0)/, "");
  const ou: { nom?: { contains: string }; telephone?: { contains: string } }[] = [];
  if (q.trim()) ou.push({ nom: { contains: q.trim() } });
  if (chiffres.length >= 3) ou.push({ telephone: { contains: chiffres } });
  return { archiveeAt: null, ...(ou.length ? { OR: ou } : {}) };
}

export type PersonnesService = ReturnType<typeof creerPersonnesService>;
