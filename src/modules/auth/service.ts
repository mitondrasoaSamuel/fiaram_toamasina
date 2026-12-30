import type { PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { DomainError } from "@/lib/errors";
import { decoderImage, IMAGE_TYPES } from "@/lib/images";
import { envoyerCourriel } from "@/lib/mailer";
import {
  genererJeton,
  hacherMotDePasse,
  hashFacticeMotDePasse,
  sha256,
  verifierMotDePasse,
} from "./crypto";
import { lireIdentifiant } from "./identifiant";
import { authRepository as repo } from "./repository";

export const SESSION_DUREE_MS = 7 * 24 * 3600 * 1000;
/** On ne réécrit la session en base que si elle a plus d'un jour. */
const SESSION_RAFRAICHIR_MS = 24 * 3600 * 1000;
export const RESET_DUREE_MS = 3600 * 1000;
export const LIMITE_ECHECS_IDENTIFIANT = 5;
export const LIMITE_ECHECS_IP = 30;
export const FENETRE_ECHECS_MS = 15 * 60 * 1000;

/** Photo de profil : 600 Ko au plus (redimensionnée à 400 px par le navigateur). */
export const PHOTO_PROFIL_MAX = 600 * 1024;

export type UtilisateurSession = {
  id: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  langue: string;
  roles: Role[];
  /** URL de la photo de profil (versionnée), ou null. */
  photo: string | null;
};

type Meta = { ip?: string | null; userAgent?: string | null };

export function creerAuthService(db: PrismaClient) {
  return {
    /** Vérifie les identifiants et ouvre une session. Renvoie le jeton brut du cookie. */
    async connecter(saisie: { identifiant: string; motDePasse: string }, meta: Meta = {}) {
      const id = lireIdentifiant(saisie.identifiant);
      if (!id) throw new DomainError("identifiantsInvalides");

      const cleId = `id:${id.valeur}`;
      const cles = meta.ip ? [cleId, `ip:${meta.ip}`] : [cleId];
      const depuis = new Date(Date.now() - FENETRE_ECHECS_MS);
      const [echecsId, echecsIp] = await Promise.all([
        repo.compterEchecsDepuis(db, cleId, depuis),
        meta.ip ? repo.compterEchecsDepuis(db, `ip:${meta.ip}`, depuis) : 0,
      ]);
      if (echecsId >= LIMITE_ECHECS_IDENTIFIANT || echecsIp >= LIMITE_ECHECS_IP) {
        throw new DomainError("tropDeTentatives");
      }

      const u = await repo.trouverParIdentifiant(db, id);
      const valide = u
        ? await verifierMotDePasse(u.motDePasseHash, saisie.motDePasse)
        : (await verifierMotDePasse(await hashFacticeMotDePasse(), saisie.motDePasse), false);

      if (!u || !valide || !u.actif) {
        await db.$transaction(async (tx) => {
          await repo.enregistrerTentatives(tx, cles, false);
          await audit(tx, {
            utilisateurId: u?.id ?? null,
            action: "auth.connexion.echec",
            entite: "Utilisateur",
            entiteId: u?.id,
            apres: { identifiant: id.valeur, raison: !u ? "inconnu" : !u.actif ? "inactif" : "motDePasse" },
            ip: meta.ip,
          });
        });
        throw new DomainError("identifiantsInvalides");
      }

      const jeton = genererJeton();
      await db.$transaction(async (tx) => {
        await repo.effacerEchecs(tx, cleId);
        await repo.creerSession(tx, {
          id: sha256(jeton),
          utilisateurId: u.id,
          expireAt: new Date(Date.now() + SESSION_DUREE_MS),
          ip: meta.ip,
          userAgent: meta.userAgent?.slice(0, 255),
        });
        await repo.marquerConnexion(tx, u.id);
        await audit(tx, {
          utilisateurId: u.id,
          action: "auth.connexion",
          entite: "Utilisateur",
          entiteId: u.id,
          ip: meta.ip,
        });
      });
      return { jeton, utilisateur: versSession(u) };
    },

    /** Session valide → utilisateur ; sinon null. Prolonge la session (glissante). */
    async validerSession(jeton: string | undefined | null): Promise<UtilisateurSession | null> {
      if (!jeton) return null;
      const id = sha256(jeton);
      const s = await repo.trouverSession(db, id);
      if (!s) return null;
      const maintenant = Date.now();
      if (s.expireAt.getTime() <= maintenant || !s.utilisateur.actif) {
        await repo.supprimerSession(db, id);
        return null;
      }
      if (maintenant - s.vuAt.getTime() > SESSION_RAFRAICHIR_MS) {
        await repo.prolongerSession(db, id, new Date(maintenant + SESSION_DUREE_MS));
      }
      return versSession(s.utilisateur);
    },

    async deconnecter(jeton: string | undefined | null, meta: Meta = {}) {
      if (!jeton) return;
      const id = sha256(jeton);
      const s = await repo.trouverSession(db, id);
      await repo.supprimerSession(db, id);
      if (s) {
        await audit(db, {
          utilisateurId: s.utilisateurId,
          action: "auth.deconnexion",
          entite: "Utilisateur",
          entiteId: s.utilisateurId,
          ip: meta.ip,
        });
      }
    },

    /**
     * Mot de passe oublié. Réponse identique que le compte existe ou non.
     * Un lien est envoyé par e-mail si le compte en a un ; sinon l'administrateur
     * génère le lien depuis l'administration.
     */
    async demanderReinitialisation(identifiant: string, baseUrl: string, meta: Meta = {}) {
      const id = lireIdentifiant(identifiant);
      if (!id) return;
      const u = await repo.trouverParIdentifiant(db, id);
      if (!u || !u.actif) return;
      const lien = await this.creerLienReinitialisation(u.id, baseUrl, null, meta);
      if (u.email) {
        await envoyerCourriel({
          a: u.email,
          sujet: "Réinitialisation de votre mot de passe",
          texte:
            `Bonjour ${u.nom},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${lien}\n\n` +
            `Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
        });
      }
    },

    /** Crée un lien de réinitialisation à usage unique (1 h). */
    async creerLienReinitialisation(
      utilisateurId: string,
      baseUrl: string,
      parId: string | null,
      meta: Meta = {},
      dureeMs = RESET_DUREE_MS,
    ) {
      const jeton = genererJeton();
      await db.$transaction(async (tx) => {
        await repo.creerResetToken(tx, {
          id: sha256(jeton),
          utilisateurId,
          expireAt: new Date(Date.now() + dureeMs),
        });
        await audit(tx, {
          utilisateurId: parId ?? utilisateurId,
          action: "auth.reinitialisation.demande",
          entite: "Utilisateur",
          entiteId: utilisateurId,
          ip: meta.ip,
        });
      });
      return `${baseUrl.replace(/\/$/, "")}/reinitialiser/${jeton}`;
    },

    /** Change son propre mot de passe ; ferme les autres sessions. */
    async changerMotDePasse(
      utilisateurId: string,
      actuel: string,
      nouveau: string,
      jetonCourant: string | null,
      meta: Meta = {},
    ) {
      const u = await db.utilisateur.findUnique({ where: { id: utilisateurId } });
      if (!u || !u.actif) throw new DomainError("compteInactif");
      if (!(await verifierMotDePasse(u.motDePasseHash, actuel))) throw new DomainError("motDePasseActuelFaux");
      const nouveauHash = await hacherMotDePasse(nouveau);
      const garder = jetonCourant ? sha256(jetonCourant) : "";
      await db.$transaction(async (tx) => {
        await repo.majMotDePasse(tx, utilisateurId, nouveauHash);
        await tx.session.deleteMany({ where: { utilisateurId, id: { not: garder } } });
        await audit(tx, { utilisateurId, action: "auth.motDePasse.changer", entite: "Utilisateur", entiteId: utilisateurId, ip: meta.ip });
      });
    },

    /** Photo de profil : data URL (PNG, JPEG ou WebP) pour la changer, "" pour la retirer. */
    async changerPhoto(utilisateurId: string, dataUrl: string) {
      const img = dataUrl ? decoderImage(dataUrl, IMAGE_TYPES, PHOTO_PROFIL_MAX) : null;
      await db.$transaction(async (tx) => {
        if (img) {
          await tx.photoUtilisateur.upsert({
            where: { utilisateurId },
            create: { utilisateurId, image: img.octets, mime: img.mime },
            update: { image: img.octets, mime: img.mime },
          });
        } else {
          await tx.photoUtilisateur.deleteMany({ where: { utilisateurId } });
        }
        await tx.utilisateur.update({ where: { id: utilisateurId }, data: { photoModifieeAt: img ? new Date() : null } });
        await audit(tx, { utilisateurId, action: img ? "auth.photo.changer" : "auth.photo.retirer", entite: "Utilisateur", entiteId: utilisateurId });
      });
    },

    photo: (utilisateurId: string) => db.photoUtilisateur.findUnique({ where: { utilisateurId } }),

    async changerLangue(utilisateurId: string, langue: "fr" | "mg") {
      await db.utilisateur.update({ where: { id: utilisateurId }, data: { langue } });
    },

    async jetonReinitialisationValide(jeton: string) {
      const t = await repo.trouverResetToken(db, sha256(jeton));
      return !!t && !t.utiliseAt && t.expireAt.getTime() > Date.now();
    },

    /** Change le mot de passe et ferme toutes les sessions du compte. */
    async reinitialiser(jeton: string, motDePasse: string, meta: Meta = {}) {
      const id = sha256(jeton);
      const nouveauHash = await hacherMotDePasse(motDePasse);
      await db.$transaction(async (tx) => {
        const t = await repo.trouverResetToken(tx, id);
        if (!t || (await repo.consommerResetToken(tx, id)) !== 1) {
          throw new DomainError("lienInvalide");
        }
        const u = await repo.majMotDePasse(tx, t.utilisateurId, nouveauHash);
        await repo.supprimerSessionsDe(tx, t.utilisateurId);
        for (const v of [u.email, u.telephone]) if (v) await repo.effacerEchecs(tx, `id:${v}`);
        await audit(tx, {
          utilisateurId: t.utilisateurId,
          action: "auth.reinitialisation",
          entite: "Utilisateur",
          entiteId: t.utilisateurId,
          ip: meta.ip,
        });
      });
    },
  };
}

function versSession(u: {
  id: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  langue: string;
  photoModifieeAt?: Date | null;
  roles: { role: Role }[];
}): UtilisateurSession {
  return {
    photo: u.photoModifieeAt ? `/api/fichiers/utilisateurs/${u.id}?v=${u.photoModifieeAt.getTime()}` : null,
    id: u.id,
    nom: u.nom,
    email: u.email,
    telephone: u.telephone,
    langue: u.langue,
    roles: u.roles.map((r) => r.role),
  };
}

export type AuthService = ReturnType<typeof creerAuthService>;
