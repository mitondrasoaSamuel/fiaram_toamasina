import { createPrismaClient } from "@/lib/db-factory";
import { hacherMotDePasse } from "@/modules/auth/crypto";
import type { Role } from "@/generated/prisma/enums";

export const testDb = createPrismaClient(process.env.DATABASE_URL_TEST);

/** Tables vidées entre les tests (les données de référence restent). */
const TABLES = [
  "ImpressionTicket",
  "Billet",
  "Versement",
  "TypeBillet",
  "Evenement",
  "Signature",
  "Operation",
  "Motif",
  "PersonneSampana",
  "Personne",
  "TentativeConnexion",
  "ResetToken",
  "Session",
  "UtilisateurRole",
  "PhotoUtilisateur",
  "JournalAudit",
  "Utilisateur",
];

export async function viderBase() {
  if (!/_test$/.test(new URL(process.env.DATABASE_URL_TEST!).pathname)) {
    throw new Error("Refus de vider une base qui n'est pas une base de test");
  }
  // Ordre enfants → parents. Le journal (DELETE interdit par trigger) est vidé par TRUNCATE.
  for (const t of TABLES) {
    await testDb.$executeRawUnsafe(t === "JournalAudit" ? "TRUNCATE TABLE `JournalAudit`" : `DELETE FROM \`${t}\``);
  }
  // Données de référence remises dans leur état initial.
  await testDb.$executeRawUnsafe("DELETE FROM `Sampana` WHERE id > 3");
  await testDb.$executeRawUnsafe(
    "UPDATE `Sampana` SET actif = 1, libelle = ELT(id, 'Tanora', 'Dorkasy', 'FDL') WHERE id <= 3",
  );
}

export const MDP_TEST = "Mot-de-passe-test-42";

export async function creerUtilisateur(p: {
  email?: string;
  telephone?: string;
  roles?: Role[];
  actif?: boolean;
  nom?: string;
}) {
  return testDb.utilisateur.create({
    data: {
      nom: p.nom ?? "Rasoa Test",
      email: p.email ?? null,
      telephone: p.telephone ?? null,
      actif: p.actif ?? true,
      motDePasseHash: await hacherMotDePasse(MDP_TEST),
      roles: { create: (p.roles ?? ["TRESORIER"]).map((role) => ({ role })) },
    },
  });
}
