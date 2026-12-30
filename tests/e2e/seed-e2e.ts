import "dotenv/config";
import { createPrismaClient } from "../../src/lib/db-factory";
import { hacherMotDePasse } from "../../src/modules/auth/crypto";
import { COMPTES, MDP_E2E } from "./comptes";

/** Comptes E2E dans la base de test (exécuté par tsx depuis global-setup). */
async function main() {
  const url = process.env.DATABASE_URL_TEST;
  if (!url || !/_test$/.test(new URL(url).pathname)) throw new Error("DATABASE_URL_TEST invalide");

  const db = createPrismaClient(url);
  try {
    await db.tentativeConnexion.deleteMany();
    await db.session.deleteMany();
    const hash = await hacherMotDePasse(MDP_E2E);
    for (const c of Object.values(COMPTES)) {
      const email = "email" in c ? c.email : null;
      const telephone = "telephone" in c ? c.telephone : null;
      const where = email ? { email } : { telephone: telephone! };
      const u = await db.utilisateur.upsert({
        where,
        create: { nom: c.nom, email, telephone, motDePasseHash: hash },
        update: { nom: c.nom, motDePasseHash: hash, actif: true },
      });
      await db.utilisateurRole.deleteMany({ where: { utilisateurId: u.id } });
      await db.utilisateurRole.createMany({ data: c.roles.map((role) => ({ utilisateurId: u.id, role })) });
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
