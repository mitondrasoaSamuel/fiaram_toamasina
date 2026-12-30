// Sauvegarde complète de la base MySQL : mysqldump compressé en .sql.gz,
// puis suppression des sauvegardes au-delà des N plus récentes.
//
// Usage :
//   node scripts/sauvegarde.mjs
// Variables (lues dans l'environnement, puis dans .env s'il existe) :
//   DATABASE_URL        mysql://utilisateur:motdepasse@hote:3306/base   (obligatoire)
//   SAUVEGARDE_DIR      dossier des sauvegardes          (défaut : ./sauvegardes)
//   SAUVEGARDE_GARDER   nombre de sauvegardes conservées (défaut : 30)
//   MYSQLDUMP_PATH      chemin de mysqldump              (défaut : « mysqldump » du PATH)
// Code de sortie 0 si tout va bien ; le nom du fichier créé est écrit sur la sortie standard.
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";

// .env minimal (sans dépendance) : n'écrase pas les variables déjà définies.
if (existsSync(".env")) {
  for (const ligne of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?(.*?)"?\s*$/.exec(ligne);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

const { DATABASE_URL, SAUVEGARDE_DIR = "sauvegardes", SAUVEGARDE_GARDER = "30", MYSQLDUMP_PATH = "mysqldump" } = process.env;
if (!DATABASE_URL) {
  console.error("DATABASE_URL manquant");
  process.exit(2);
}
const url = new URL(DATABASE_URL);
const base = decodeURIComponent(url.pathname.slice(1));
const dossier = resolve(SAUVEGARDE_DIR);
mkdirSync(dossier, { recursive: true });

// Nom horodaté à l'heure de Madagascar : eglise_2026-12-28_0630.sql.gz
const h = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Indian/Antananarivo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}).format(new Date());
const nom = `${base}_${h.replace(" ", "_").replace(":", "")}.sql.gz`;
const final = join(dossier, nom);
const temporaire = `${final}.partiel`;

const dump = spawn(
  MYSQLDUMP_PATH,
  [
    `--host=${url.hostname}`,
    `--port=${url.port || 3306}`,
    `--user=${decodeURIComponent(url.username)}`,
    "--single-transaction", // instantané cohérent sans bloquer l'application
    "--routines",
    "--triggers",
    "--events",
    "--hex-blob", // photos, signatures, logo
    "--default-character-set=utf8mb4",
    "--no-tablespaces",
    "--set-gtid-purged=OFF",
    base, // sans --databases : restaurable dans une base de n’importe quel nom
  ],
  // Le mot de passe passe par l'environnement, jamais par la ligne de commande.
  { env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) }, stdio: ["ignore", "pipe", "pipe"] },
);
let erreurs = "";
dump.stderr.on("data", (d) => (erreurs += d));
const fin = new Promise((ok) => dump.on("close", ok));
dump.on("error", (e) => {
  console.error(`Impossible de lancer mysqldump (${MYSQLDUMP_PATH}) : ${e.message}`);
  process.exit(3);
});

await pipeline(dump.stdout, createGzip({ level: 9 }), createWriteStream(temporaire));
const code = await fin;
if (code !== 0) {
  try {
    unlinkSync(temporaire);
  } catch {}
  console.error(`mysqldump a échoué (code ${code}) :\n${erreurs.replace(/\[Warning\].*\n?/g, "")}`);
  process.exit(4);
}
// Écrit sous un nom provisoire puis renommé : jamais de fichier tronqué dans la liste.
renameSync(temporaire, final);

// Rotation : on garde les N plus récentes.
const garder = Math.max(1, Number(SAUVEGARDE_GARDER) || 30);
const fichiers = readdirSync(dossier)
  .filter((f) => f.endsWith(".sql.gz"))
  .map((f) => ({ f, t: statSync(join(dossier, f)).mtimeMs }))
  .sort((a, b) => b.t - a.t);
for (const { f } of fichiers.slice(garder)) unlinkSync(join(dossier, f));

console.info(nom);
