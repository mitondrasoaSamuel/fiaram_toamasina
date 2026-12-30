import "dotenv/config";
import { execSync } from "node:child_process";

/** Applique les migrations à la base de test avant la suite. */
export default function setup() {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST manquant");
  if (!/_test(\?|$)/.test(new URL(url).pathname + new URL(url).search)) {
    throw new Error("DATABASE_URL_TEST doit désigner une base dont le nom finit par _test");
  }
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
