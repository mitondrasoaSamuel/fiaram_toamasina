import "dotenv/config";
import { execSync } from "node:child_process";

/** Prépare la base de test : migrations puis comptes E2E. */
export default function setup() {
  const url = process.env.DATABASE_URL_TEST;
  if (!url || !/_test$/.test(new URL(url).pathname)) throw new Error("DATABASE_URL_TEST invalide");
  const env = { ...process.env, DATABASE_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  // Le client Prisma généré est en ESM : exécuté via tsx.
  execSync("npx tsx tests/e2e/seed-e2e.ts", { env, stdio: "inherit" });
}
