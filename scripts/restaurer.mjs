// Restaure une sauvegarde .sql.gz dans la base de DATABASE_URL.
// ATTENTION : remplace tout le contenu de la base. Arrêter l'application avant.
//
// Usage :
//   node scripts/restaurer.mjs sauvegardes/eglise_2026-12-28_0630.sql.gz --confirmer
// Variables : DATABASE_URL (obligatoire), MYSQL_PATH (défaut : « mysql » du PATH).
import { spawn } from "node:child_process";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { pipeline } from "node:stream/promises";

if (existsSync(".env")) {
  for (const ligne of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?(.*?)"?\s*$/.exec(ligne);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

const [fichier, confirmer] = process.argv.slice(2);
const { DATABASE_URL, MYSQL_PATH = "mysql" } = process.env;
if (!fichier || !fichier.endsWith(".sql.gz") || !existsSync(fichier)) {
  console.error("Usage : node scripts/restaurer.mjs <fichier.sql.gz> --confirmer");
  process.exit(2);
}
if (!DATABASE_URL) {
  console.error("DATABASE_URL manquant");
  process.exit(2);
}
const url = new URL(DATABASE_URL);
const base = decodeURIComponent(url.pathname.slice(1));
if (confirmer !== "--confirmer") {
  console.error(`Cette commande REMPLACE tout le contenu de la base « ${base} » sur ${url.hostname}.`);
  console.error("Relancez-la avec --confirmer à la fin si c'est bien voulu.");
  process.exit(1);
}

const mysql = spawn(
  MYSQL_PATH,
  [`--host=${url.hostname}`, `--port=${url.port || 3306}`, `--user=${decodeURIComponent(url.username)}`, "--default-character-set=utf8mb4", base],
  { env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) }, stdio: ["pipe", "inherit", "inherit"] },
);
mysql.on("error", (e) => {
  console.error(`Impossible de lancer mysql (${MYSQL_PATH}) : ${e.message}`);
  process.exit(3);
});
const fin = new Promise((ok) => mysql.on("close", ok));
await pipeline(createReadStream(fichier), createGunzip(), mysql.stdin);
const code = await fin;
if (code !== 0) {
  console.error(`La restauration a échoué (code ${code}).`);
  process.exit(4);
}
console.info(`Base « ${base} » restaurée depuis ${fichier}.`);
