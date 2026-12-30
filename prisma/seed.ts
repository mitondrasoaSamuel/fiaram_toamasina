/**
 * Crée le premier administrateur s'il n'existe aucun utilisateur.
 * Identifiants lus dans .env : SEED_ADMIN_TELEPHONE (ou SEED_ADMIN_EMAIL), SEED_ADMIN_PASSWORD, SEED_ADMIN_NOM.
 */
import "dotenv/config";
import { createPrismaClient } from "../src/lib/db-factory";
import { hacherMotDePasse } from "../src/modules/auth/crypto";
import { normaliserTelephone } from "../src/modules/auth/identifiant";

async function main() {
  const db = createPrismaClient();
  try {
    if ((await db.utilisateur.count()) > 0) {
      console.info("Des utilisateurs existent déjà : rien à faire.");
      return;
    }
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() || null;
    const saisieTel = process.env.SEED_ADMIN_TELEPHONE?.trim();
    const telephone = saisieTel ? normaliserTelephone(saisieTel) : null;
    if (saisieTel && !telephone) throw new Error(`SEED_ADMIN_TELEPHONE invalide : ${saisieTel}`);
    const mdp = process.env.SEED_ADMIN_PASSWORD;
    if ((!email && !telephone) || !mdp || mdp.length < 10) {
      throw new Error("Définissez SEED_ADMIN_TELEPHONE (ou SEED_ADMIN_EMAIL) et SEED_ADMIN_PASSWORD (10 caractères min.) dans .env");
    }
    const u = await db.utilisateur.create({
      data: {
        nom: process.env.SEED_ADMIN_NOM ?? "Administrateur",
        email,
        telephone,
        motDePasseHash: await hacherMotDePasse(mdp),
        roles: { create: [{ role: "ADMIN" }] },
      },
    });
    await db.journalAudit.create({
      data: { utilisateurId: u.id, action: "admin.utilisateur.creer", entite: "Utilisateur", entiteId: u.id, apres: { telephone: u.telephone, email: u.email, roles: ["ADMIN"], source: "seed" } },
    });
    console.info(`Administrateur créé : ${u.telephone ?? u.email}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
