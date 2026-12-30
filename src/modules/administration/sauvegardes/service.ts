import "server-only";
import { constants, createReadStream, createWriteStream, existsSync } from "node:fs";
import { access, mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { genererDumpSql } from "./dump";
const NOM_VALIDE = /^[\w.-]+\.sql\.gz$/;

/** Dossier des sauvegardes (partagé avec le service de sauvegarde Docker). */
export const dossierSauvegardes = () => resolve(process.env.SAUVEGARDE_DIR || "sauvegardes");

export type FichierSauvegarde = { nom: string; taille: number; date: Date };

export async function listerSauvegardes(): Promise<FichierSauvegarde[]> {
  const dossier = dossierSauvegardes();
  if (!existsSync(dossier)) return [];
  const noms = (await readdir(dossier)).filter((n) => NOM_VALIDE.test(n));
  const fichiers = await Promise.all(
    noms.map(async (nom) => {
      const s = await stat(join(dossier, nom));
      return { nom, taille: s.size, date: s.mtime };
    }),
  );
  return fichiers.sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** Flux d'un fichier de sauvegarde ; null si le nom est invalide ou absent. */
export async function lireSauvegarde(nom: string) {
  if (!NOM_VALIDE.test(nom)) return null; // pas de « ../ » possible
  const chemin = join(dossierSauvegardes(), nom);
  if (!existsSync(chemin)) return null;
  const s = await stat(chemin);
  return { taille: s.size, flux: Readable.toWeb(createReadStream(chemin)) as ReadableStream };
}

/** « Sauvegarder maintenant » n'est proposé que si le dossier est accessible en écriture. */
export async function dossierInscriptible(): Promise<boolean> {
  try {
    await mkdir(dossierSauvegardes(), { recursive: true });
    await access(dossierSauvegardes(), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Écrit une sauvegarde complète dans le dossier (export SQL de l'application,
 * sans dépendre de mysqldump), puis ne garde que les plus récentes.
 */
export async function sauvegarderMaintenant(): Promise<string> {
  const dossier = dossierSauvegardes();
  const base = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/eglise").pathname.slice(1)) || "eglise";
  const h = new Intl.DateTimeFormat("sv-SE", { timeZone: "Indian/Antananarivo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date());
  const nom = `${base}_${h.replace(" ", "_").replace(":", "")}.sql.gz`;
  const temporaire = join(dossier, `${nom}.partiel`);
  await pipeline(Readable.from(genererDumpSql()), createGzip({ level: 9 }), createWriteStream(temporaire));
  await rename(temporaire, join(dossier, nom));
  const garder = Math.max(1, Number(process.env.SAUVEGARDE_GARDER) || 30);
  for (const f of (await listerSauvegardes()).slice(garder)) await unlink(join(dossier, f.nom));
  return nom;
}
