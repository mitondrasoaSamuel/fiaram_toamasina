import type { Db } from "@/lib/db-factory";
import type { Identifiant } from "./identifiant";

const avecRoles = { roles: { select: { role: true } } } as const;

export const authRepository = {
  trouverParIdentifiant(db: Db, id: Identifiant) {
    return db.utilisateur.findUnique({
      where: id.type === "email" ? { email: id.valeur } : { telephone: id.valeur },
      include: avecRoles,
    });
  },

  compterEchecsDepuis(db: Db, cle: string, depuis: Date) {
    return db.tentativeConnexion.count({ where: { cle, succes: false, at: { gte: depuis } } });
  },

  enregistrerTentatives(db: Db, cles: string[], succes: boolean) {
    return db.tentativeConnexion.createMany({ data: cles.map((cle) => ({ cle, succes })) });
  },

  effacerEchecs(db: Db, cle: string) {
    return db.tentativeConnexion.deleteMany({ where: { cle, succes: false } });
  },

  creerSession(
    db: Db,
    s: { id: string; utilisateurId: string; expireAt: Date; ip?: string | null; userAgent?: string | null },
  ) {
    return db.session.create({ data: s });
  },

  trouverSession(db: Db, id: string) {
    return db.session.findUnique({
      where: { id },
      include: { utilisateur: { include: avecRoles } },
    });
  },

  prolongerSession(db: Db, id: string, expireAt: Date) {
    return db.session.update({ where: { id }, data: { expireAt, vuAt: new Date() } });
  },

  supprimerSession(db: Db, id: string) {
    return db.session.deleteMany({ where: { id } });
  },

  supprimerSessionsDe(db: Db, utilisateurId: string) {
    return db.session.deleteMany({ where: { utilisateurId } });
  },

  creerResetToken(db: Db, t: { id: string; utilisateurId: string; expireAt: Date }) {
    return db.resetToken.create({ data: t });
  },

  trouverResetToken(db: Db, id: string) {
    return db.resetToken.findUnique({ where: { id } });
  },

  /** Marque le jeton utilisé seulement s'il ne l'était pas : 1 si gagné, 0 sinon. */
  async consommerResetToken(db: Db, id: string) {
    const r = await db.resetToken.updateMany({
      where: { id, utiliseAt: null, expireAt: { gt: new Date() } },
      data: { utiliseAt: new Date() },
    });
    return r.count;
  },

  majMotDePasse(db: Db, utilisateurId: string, motDePasseHash: string) {
    return db.utilisateur.update({ where: { id: utilisateurId }, data: { motDePasseHash } });
  },

  marquerConnexion(db: Db, utilisateurId: string) {
    return db.utilisateur.update({
      where: { id: utilisateurId },
      data: { derniereConnexionAt: new Date() },
    });
  },
};
