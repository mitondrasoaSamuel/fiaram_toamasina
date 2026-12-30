import type { PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { Db } from "@/lib/db-factory";
import { DomainError } from "@/lib/errors";
import { verrouiller } from "@/lib/locks";
import { bornesPage, construirePage } from "@/lib/pagination";
import { estViolationUnicite } from "@/lib/prisma-errors";
import { genererJeton, hacherMotDePasse } from "@/modules/auth/crypto";
import type { AuthService } from "@/modules/auth/service";
import type { CreerUtilisateur, ModifierUtilisateur } from "./schemas";

/** Durée d'un lien d'activation de compte. */
export const ACTIVATION_DUREE_MS = 72 * 3600 * 1000;

const selectUtilisateur = {
  id: true,
  nom: true,
  email: true,
  telephone: true,
  actif: true,
  creeAt: true,
  derniereConnexionAt: true,
  roles: { select: { role: true } },
} as const;

function instantane(u: { nom: string; email: string | null; telephone: string | null; actif?: boolean; roles: { role: Role }[] }) {
  return { nom: u.nom, email: u.email, telephone: u.telephone, actif: u.actif, roles: u.roles.map((r) => r.role).sort() };
}

/** Lève une erreur s'il ne reste aucun administrateur actif (dans la transaction). */
async function exigerUnAdmin(tx: Db) {
  const n = await tx.utilisateur.count({ where: { actif: true, roles: { some: { role: "ADMIN" } } } });
  if (n < 1) throw new DomainError("dernierAdmin");
}

function traduireUnicite(e: unknown): never {
  if (estViolationUnicite(e, "email")) throw new DomainError("emailPris");
  if (estViolationUnicite(e, "telephone")) throw new DomainError("telephonePris");
  throw e;
}

export function creerUtilisateursService(db: PrismaClient, auth: AuthService) {
  return {
    async lister({ q, page = 1 }: { q?: string; page?: number }) {
      const { skip, take, page: p } = bornesPage(page);
      const chiffres = q?.replace(/\D/g, "").replace(/^(?:00261|261|0)/, "") ?? "";
      const where = q?.trim()
        ? {
            OR: [
              { nom: { contains: q.trim() } },
              { email: { contains: q.trim() } },
              ...(chiffres.length >= 3 ? [{ telephone: { contains: chiffres } }] : []),
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        db.utilisateur.findMany({ where, select: selectUtilisateur, orderBy: [{ actif: "desc" }, { nom: "asc" }], skip, take }),
        db.utilisateur.count({ where }),
      ]);
      return construirePage(items, total, p);
    },

    /** Crée le compte. En mode « lien », renvoie un lien d'activation (72 h). */
    async creer(d: CreerUtilisateur, adminId: string, baseUrl: string) {
      const mdp = d.mode === "motDePasse" && d.motDePasse ? d.motDePasse : genererJeton();
      const hash = await hacherMotDePasse(mdp);
      let id: string;
      try {
        id = await db.$transaction(async (tx) => {
          const u = await tx.utilisateur.create({
            data: {
              nom: d.nom,
              email: d.email,
              telephone: d.telephone,
              motDePasseHash: hash,
              roles: { create: [...new Set(d.roles)].map((role) => ({ role })) },
            },
            select: selectUtilisateur,
          });
          await audit(tx, { utilisateurId: adminId, action: "admin.utilisateur.creer", entite: "Utilisateur", entiteId: u.id, apres: instantane(u) });
          return u.id;
        });
      } catch (e) {
        traduireUnicite(e);
      }
      const lien =
        d.mode === "lien" ? await auth.creerLienReinitialisation(id, baseUrl, adminId, {}, ACTIVATION_DUREE_MS) : null;
      return { id, lien };
    },

    async modifier(d: ModifierUtilisateur, adminId: string) {
      try {
        await db.$transaction(async (tx) => {
          await verrouiller(tx, "utilisateurs");
          const avant = await tx.utilisateur.findUnique({ where: { id: d.id }, select: selectUtilisateur });
          if (!avant) throw new DomainError("introuvable");
          const roles = [...new Set(d.roles)];
          const etaitAdmin = avant.roles.some((r) => r.role === "ADMIN");
          if (d.id === adminId && etaitAdmin && !roles.includes("ADMIN")) throw new DomainError("soiMeme");

          await tx.utilisateurRole.deleteMany({ where: { utilisateurId: d.id } });
          const apres = await tx.utilisateur.update({
            where: { id: d.id },
            data: {
              nom: d.nom,
              email: d.email,
              telephone: d.telephone,
              roles: { create: roles.map((role) => ({ role })) },
            },
            select: selectUtilisateur,
          });
          await exigerUnAdmin(tx);
          await audit(tx, {
            utilisateurId: adminId,
            action: "admin.utilisateur.modifier",
            entite: "Utilisateur",
            entiteId: d.id,
            avant: instantane(avant),
            apres: instantane(apres),
          });
        });
      } catch (e) {
        traduireUnicite(e);
      }
    },

    /** Désactiver ferme immédiatement toutes les sessions du compte. */
    async basculerActif(id: string, actif: boolean, adminId: string) {
      if (id === adminId && !actif) throw new DomainError("soiMeme");
      await db.$transaction(async (tx) => {
        await verrouiller(tx, "utilisateurs");
        const r = await tx.utilisateur.updateMany({ where: { id }, data: { actif } });
        if (r.count !== 1) throw new DomainError("introuvable");
        if (!actif) {
          await tx.session.deleteMany({ where: { utilisateurId: id } });
          await exigerUnAdmin(tx);
        }
        await audit(tx, {
          utilisateurId: adminId,
          action: actif ? "admin.utilisateur.reactiver" : "admin.utilisateur.desactiver",
          entite: "Utilisateur",
          entiteId: id,
        });
      });
    },

    /** Lien de réinitialisation à transmettre (comptes sans e-mail notamment). */
    async lienReinitialisation(id: string, adminId: string, baseUrl: string) {
      const u = await db.utilisateur.findUnique({ where: { id }, select: { actif: true } });
      if (!u) throw new DomainError("introuvable");
      if (!u.actif) throw new DomainError("compteInactif");
      return auth.creerLienReinitialisation(id, baseUrl, adminId);
    },
  };
}

export type UtilisateursService = ReturnType<typeof creerUtilisateursService>;
