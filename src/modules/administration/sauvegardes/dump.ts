/**
 * Export SQL complet de la base, généré par l'application elle-même (sans
 * mysqldump) : tables, données (photos et signatures en hexadécimal),
 * contraintes et déclencheurs. Le fichier se restaure avec le client mysql :
 *   gunzip -c fichier.sql.gz | mysql -u … nom_de_base
 */
import mariadb from "mariadb";

const LOT = 200;

function connexion(url: string) {
  const u = new URL(url);
  return mariadb.createConnection({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)),
    allowPublicKeyRetrieval: true,
    // Valeurs brutes : aucune conversion de fuseau ni de type.
    dateStrings: true,
    autoJsonMap: false,
    bigIntAsNumber: false,
    decimalAsNumber: false,
    timezone: "Z",
  });
}

const ident = (n: string) => `\`${n.replace(/`/g, "``")}\``;

/** Littéral SQL sûr pour une valeur lue en base. */
function litteral(v: unknown, echapper: (s: string) => string): string {
  if (v === null || v === undefined) return "NULL";
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return v.length ? `0x${Buffer.from(v).toString("hex")}` : "''";
  if (typeof v === "bigint" || typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  // Colonnes JSON : le pilote les renvoie déjà décodées.
  if (typeof v === "object") return echapper(JSON.stringify(v));
  return echapper(String(v));
}

/** Retire le DEFINER pour que la restauration marche avec n'importe quel compte. */
const sansDefiner = (sql: string) => sql.replace(/\s+DEFINER=`[^`]*`@`[^`]*`/i, "");

/** Produit le script SQL morceau par morceau (pour l'envoyer en flux). */
export async function* genererDumpSql(url = process.env.DATABASE_URL): AsyncGenerator<string> {
  if (!url) throw new Error("DATABASE_URL manquant");
  const conn = await connexion(url);
  const echapper = (s: string) => conn.escape(s) as string;
  try {
    // Instantané cohérent, sans bloquer l'application.
    await conn.query("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await conn.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const base = decodeURIComponent(new URL(url).pathname.slice(1));
    const [{ v }] = await conn.query("SELECT VERSION() AS v");

    yield `-- Sauvegarde de la base « ${base} » (MySQL ${v})\n-- Générée le ${new Date().toISOString()} par l'application\n\n`;
    yield "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\nSET UNIQUE_CHECKS = 0;\nSET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\nSET time_zone = '+00:00';\n\n";

    const tables: { nom: string }[] = await conn.query(
      "SELECT TABLE_NAME AS nom FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
    );
    for (const { nom } of tables) {
      const [creation] = await conn.query(`SHOW CREATE TABLE ${ident(nom)}`);
      yield `-- Table ${nom}\nDROP TABLE IF EXISTS ${ident(nom)};\n${creation["Create Table"]};\n`;
      const colonnes: { c: string }[] = await conn.query(
        "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND EXTRA NOT IN ('VIRTUAL GENERATED', 'STORED GENERATED') ORDER BY ORDINAL_POSITION",
        [nom],
      );
      const liste = colonnes.map((x) => ident(x.c)).join(", ");
      let decalage = 0;
      for (;;) {
        const lignes: Record<string, unknown>[] = await conn.query(`SELECT ${liste} FROM ${ident(nom)} LIMIT ${LOT} OFFSET ${decalage}`);
        if (lignes.length === 0) break;
        const valeurs = lignes.map((l) => `(${colonnes.map((x) => litteral(l[x.c], echapper)).join(", ")})`).join(",\n");
        yield `INSERT INTO ${ident(nom)} (${liste}) VALUES\n${valeurs};\n`;
        if (lignes.length < LOT) break;
        decalage += LOT;
      }
      yield "\n";
    }

    // Déclencheurs après les données (sinon le journal d'audit refuserait l'import).
    const declencheurs: { nom: string }[] = await conn.query(
      "SELECT TRIGGER_NAME AS nom FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME",
    );
    for (const { nom } of declencheurs) {
      const [d] = await conn.query(`SHOW CREATE TRIGGER ${ident(nom)}`);
      yield `DROP TRIGGER IF EXISTS ${ident(nom)};\nDELIMITER ;;\n${sansDefiner(d["SQL Original Statement"])};;\nDELIMITER ;\n`;
    }

    yield "\nSET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n-- Fin de la sauvegarde\n";
    await conn.query("COMMIT");
  } finally {
    await conn.end();
  }
}
