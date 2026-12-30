// Crée le premier administrateur si la base n'a aucun utilisateur.
// Identifiant : un téléphone (recommandé) ou un e-mail.
// Usage : ADMIN_TELEPHONE=034… ADMIN_PASSWORD=… [ADMIN_NOM=…] node scripts/creer-admin.mjs
// En Docker : docker compose exec -e ADMIN_TELEPHONE=… -e ADMIN_PASSWORD=… app node scripts/creer-admin.mjs
import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import mariadb from "mariadb";

const { DATABASE_URL, ADMIN_TELEPHONE, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NOM = "Administrateur" } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL manquant");
if ((!ADMIN_TELEPHONE && !ADMIN_EMAIL) || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) {
  throw new Error("ADMIN_TELEPHONE (ou ADMIN_EMAIL) et ADMIN_PASSWORD (10 caractères min.) sont requis");
}

/** Même règle que l'application : « 034 76 339 92 » → « +261347633992 ». */
function normaliserTelephone(saisie) {
  const c = saisie.replace(/[\s.\-()]/g, "");
  const m = /^(?:\+261|00261|261)(\d{9})$/.exec(c) ?? /^0(\d{9})$/.exec(c);
  if (m) return `+261${m[1]}`;
  if (/^\+\d{8,15}$/.test(c)) return c;
  throw new Error(`Téléphone invalide : ${saisie}`);
}
const telephone = ADMIN_TELEPHONE ? normaliserTelephone(ADMIN_TELEPHONE) : null;
const email = ADMIN_EMAIL ? ADMIN_EMAIL.trim().toLowerCase() : null;

const u = new URL(DATABASE_URL);
const conn = await mariadb.createConnection({
  host: u.hostname,
  port: Number(u.port || 3306),
  user: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password),
  database: u.pathname.slice(1),
  allowPublicKeyRetrieval: true,
});
try {
  const [{ n }] = await conn.query("SELECT COUNT(*) AS n FROM Utilisateur");
  if (Number(n) > 0) {
    console.info("Des utilisateurs existent déjà : rien à faire.");
  } else {
    const id = randomUUID().replace(/-/g, "").slice(0, 25);
    const mdp = await hash(ADMIN_PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await conn.beginTransaction();
    await conn.query(
      "INSERT INTO Utilisateur (id, nom, email, telephone, motDePasseHash, actif, langue, creeAt) VALUES (?, ?, ?, ?, ?, 1, 'fr', NOW(3))",
      [id, ADMIN_NOM, email, telephone, mdp],
    );
    await conn.query("INSERT INTO UtilisateurRole (utilisateurId, role) VALUES (?, 'ADMIN')", [id]);
    await conn.query(
      "INSERT INTO JournalAudit (at, utilisateurId, action, entite, entiteId, apres) VALUES (NOW(3), ?, 'admin.utilisateur.creer', 'Utilisateur', ?, ?)",
      [id, id, JSON.stringify({ telephone, email, roles: ["ADMIN"], source: "creer-admin" })],
    );
    await conn.commit();
    console.info(`Administrateur créé : ${telephone ?? email}`);
  }
} finally {
  await conn.end();
}
